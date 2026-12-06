use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

use bibliamap_submissions::clock::SystemClock;
use bibliamap_submissions::config::Config;
use bibliamap_submissions::db::Db;
use bibliamap_submissions::http::{AppState, app};
use bibliamap_submissions::mail::{Mailer, NoopMailer, ResendMailer, outbox};
use clap::{Parser, Subcommand};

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
}

fn main() -> ExitCode {
   // No `#[tokio::main]`: `--health` and the admin CLI use blocking reqwest, which panics inside a runtime.
   let cli = Cli::parse();
   if cli.health {
      return health();
   }
   match cli.command {
      None | Some(Command::Serve) => serve(),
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
   tracing_subscriber::fmt().with_ansi(false).init();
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
      Arc::new(ResendMailer::new(
         cfg.resend_api_key.clone(),
         cfg.mail_from.clone(),
         "https://api.resend.com".into(),
      ))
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
