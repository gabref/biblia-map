use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

use bibliamap_submissions::admin::create_admin;
use bibliamap_submissions::clock::SystemClock;
use bibliamap_submissions::config::Config;
use bibliamap_submissions::db::Db;
use bibliamap_submissions::http::{AppState, app};
use bibliamap_submissions::mail::{Mailer, NoopMailer, ResendMailer, outbox};
use bibliamap_submissions::tasks;
use clap::{Parser, Subcommand};
use tracing_subscriber::{
   EnvFilter, filter::filter_fn, layer::SubscriberExt, util::SubscriberInitExt,
};

#[derive(Parser)]
#[command(
   name = "bibliamap-submissions",
   about = "BibliaMap research-submissions service"
)]
struct Cli {
   /// Probe the local health endpoint and exit 0 (healthy) or 1.
   #[arg(long)]
   health: bool,
   #[command(subcommand)]
   command: Option<Command>,
}

#[derive(Subcommand)]
enum Command {
   /// Run the HTTP server (default).
   Serve,
   /// Manage the admin account.
   Admin {
      #[command(subcommand)]
      action: AdminCommand,
   },
}

#[derive(Subcommand)]
enum AdminCommand {
   /// Create the admin account, or replace it (every session ends). The password is read as one
   /// line from stdin: `read -rs PW && printf '%s\n' "$PW" | bibliamap-submissions admin create`.
   Create {
      /// The admin address; defaults to ADMIN_EMAIL.
      #[arg(long)]
      email: Option<String>,
   },
}

fn main() -> ExitCode {
   // No `#[tokio::main]`: `--health` and the admin CLI use blocking reqwest, which panics inside a runtime.
   let cli = Cli::parse();
   if cli.health {
      return health();
   }
   match cli.command {
      None | Some(Command::Serve) => serve(),
      Some(Command::Admin {
         action: AdminCommand::Create { email },
      }) => admin_create(email),
   }
}

/// Needs only `DATABASE_PATH` (and `ADMIN_EMAIL` without `--email`); runs without a runtime.
fn admin_create(email: Option<String>) -> ExitCode {
   let email = match email.or_else(|| std::env::var("ADMIN_EMAIL").ok()) {
      Some(e) if !e.trim().is_empty() => e,
      _ => {
         eprintln!("admin: give --email or set ADMIN_EMAIL");
         return ExitCode::from(2);
      }
   };
   let mut line = String::new();
   match std::io::stdin().read_line(&mut line) {
      Ok(0) => {
         eprintln!("admin: no password on stdin");
         return ExitCode::from(1);
      }
      Ok(_) => {}
      Err(_) => {
         eprintln!("admin: could not read the password from stdin");
         return ExitCode::from(1);
      }
   }
   let password = line
      .strip_suffix('\n')
      .map_or(line.as_str(), |l| l.strip_suffix('\r').unwrap_or(l));
   let path = std::env::var("DATABASE_PATH")
      .ok()
      .filter(|p| !p.trim().is_empty())
      .unwrap_or_else(|| "/data/submissions.db".into());
   let db = match Db::open(std::path::Path::new(&path)) {
      Ok(db) => db,
      Err(err) => {
         eprintln!("database: {err}");
         return ExitCode::from(1);
      }
   };
   match db.with(|conn| create_admin(conn, &email, password)) {
      Ok(()) => {
         eprintln!("admin: account saved");
         ExitCode::SUCCESS
      }
      Err(err) => {
         eprintln!("admin: {err}");
         ExitCode::from(1)
      }
   }
}

fn health() -> ExitCode {
   let addr = std::env::var("LISTEN_ADDR").unwrap_or_else(|_| "0.0.0.0:8080".into());
   let port = addr.rsplit(':').next().unwrap_or("8080");
   let url = format!("http://127.0.0.1:{port}/api/health");
   let Ok(client) = reqwest::blocking::Client::builder()
      .timeout(Duration::from_secs(2))
      .build()
   else {
      return ExitCode::from(1);
   };
   match client.get(url).send() {
      Ok(res) if res.status().is_success() => ExitCode::SUCCESS,
      _ => ExitCode::from(1),
   }
}

fn serve() -> ExitCode {
   let cfg = match Config::from_env() {
      Ok(cfg) => cfg,
      Err(err) => {
         eprintln!("config: {err}");
         return ExitCode::from(2);
      }
   };
   tracing_subscriber::registry()
      .with(
         EnvFilter::builder()
            .with_default_directive(tracing::Level::INFO.into())
            .from_env_lossy(),
      )
      // Dependency diagnostics (e.g. HTTP internals) need not follow our
      // template-only logging rule. Never enable them, even with RUST_LOG=trace.
      .with(filter_fn(|metadata| {
         let target = metadata.target();
         target == "bibliamap_submissions" || target.starts_with("bibliamap_submissions::")
      }))
      .with(tracing_subscriber::fmt::layer().with_ansi(false))
      .init();
   let db = match Db::open(&cfg.database_path) {
      Ok(db) => db,
      Err(err) => {
         eprintln!("database: {err}");
         return ExitCode::from(1);
      }
   };
   let mailer: Arc<dyn Mailer> = if cfg.resend_api_key.expose() == "disabled" {
      tracing::warn!("RESEND_API_KEY is disabled; mail is suppressed");
      Arc::new(NoopMailer)
   } else {
      match ResendMailer::new(
         cfg.resend_api_key.clone(),
         cfg.mail_from.clone(),
         "https://api.resend.com".into(),
      ) {
         Ok(mailer) => Arc::new(mailer),
         Err(_) => {
            tracing::error!("startup: failed to build the Resend HTTP client");
            return ExitCode::from(1);
         }
      }
   };
   let addr = cfg.listen_addr;
   let state = AppState::new(cfg, db, Arc::new(SystemClock), mailer);
   let runtime = match tokio::runtime::Builder::new_multi_thread()
      .enable_all()
      .build()
   {
      Ok(rt) => rt,
      Err(err) => {
         eprintln!("runtime: {err}");
         return ExitCode::from(1);
      }
   };
   let result: std::io::Result<()> = runtime.block_on(async move {
      let listener = tokio::net::TcpListener::bind(addr).await?;
      outbox::spawn_worker(state.clone());
      tasks::spawn(state.clone());
      tracing::info!("listening on {addr}");
      axum::serve(
         listener,
         app(state).into_make_service_with_connect_info::<std::net::SocketAddr>(),
      )
      .with_graceful_shutdown(shutdown_signal())
      .await
   });
   match result {
      Ok(()) => ExitCode::SUCCESS,
      Err(err) => {
         eprintln!("server: {err}");
         ExitCode::from(1)
      }
   }
}

async fn shutdown_signal() {
   use tokio::signal::unix::{SignalKind, signal};
   let term = async {
      match signal(SignalKind::terminate()) {
         Ok(mut s) => {
            s.recv().await;
         }
         Err(_) => std::future::pending::<()>().await,
      }
   };
   tokio::select! {
      _ = tokio::signal::ctrl_c() => {},
      () = term => {},
   }
}
