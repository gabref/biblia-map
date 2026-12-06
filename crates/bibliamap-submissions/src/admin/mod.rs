//! The admin area: server-rendered pages under `/api/admin/`, behind one account.

pub mod auth;
pub mod html;
pub mod session;

pub use auth::{AdminError, create_admin};
pub use session::{AdminSession, check_post};

use axum::Router;
use axum::http::StatusCode;
use axum::middleware;
use axum::response::Response;
use axum::routing::{get, post};

use crate::http::AppState;

/// Nested at `/api/admin/`. The session gate wraps every route and the fallback.
pub fn router(state: AppState) -> Router<AppState> {
   Router::new()
      .route("/", get(home))
      .route("/admin.css", get(html::stylesheet))
      .route("/login", get(auth::login_page).post(auth::login_submit))
      .route("/logout", post(auth::logout))
      .route("/forgot", get(auth::forgot_page).post(auth::forgot_submit))
      .route(
         "/reset/{token}",
         get(auth::reset_page).post(auth::reset_submit),
      )
      .fallback(not_found)
      .layer(middleware::from_fn_with_state(state, session::gate))
}

/// `GET /api/admin/`: a placeholder until the review queue exists.
async fn home(session: AdminSession) -> Response {
   let body = format!(
      "{}\n<main>\n<h1>Submissions</h1>\n<p class=\"muted\">The review queue is not built yet.</p>\n</main>",
      html::admin_bar(&session.csrf)
   );
   html::page("Submissions", &body)
}

/// Any other admin path, once the gate has let the request through.
async fn not_found() -> Response {
   html::message(
      StatusCode::NOT_FOUND,
      "Not found",
      "There is no admin page at this address.",
   )
}
