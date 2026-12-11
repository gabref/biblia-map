//! The admin area: server-rendered pages under `/api/admin/`, behind one account.

pub mod auth;
mod detail;
mod guide;
mod guide_markdown;
pub mod html;
mod labels;
pub mod pages;
mod research;
pub mod session;

pub use auth::{AdminError, create_admin};
pub use session::{AdminSession, check_post};

use axum::Router;
use axum::extract::Request;
use axum::http::{HeaderValue, StatusCode, Uri, header};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};

use crate::http::AppState;

/// Nested at `/api/admin/`. The session gate wraps every route and the fallback, and the admin
/// headers wrap the gate, so its refusals and axum's own rejections carry them too.
pub fn router(state: AppState) -> Router<AppState> {
   Router::new()
      .route("/", get(pages::list))
      .route("/submissions/{id}", get(pages::detail))
      .route("/submissions/{id}/move", post(pages::move_to))
      .route("/submissions/{id}/question", post(pages::question))
      .route("/submissions/{id}/publish", post(pages::publish))
      .route(
         "/submissions/{id}/erase",
         get(pages::erase_page).post(pages::erase),
      )
      .route("/submissions/{id}/receipt-link", post(pages::receipt_link))
      .route("/credits", get(pages::credits))
      .route("/credits/{cid}/approve", post(pages::credit_approve))
      .route("/credits/{cid}/refuse", post(pages::credit_refuse))
      .route("/credits/{cid}/edit", post(pages::credit_edit))
      .route("/credits/{cid}/clear", post(pages::credit_clear))
      .route("/trusted-sites", get(pages::trusted_sites))
      .route("/trusted-sites/add", post(pages::trusted_site_add))
      .route("/trusted-sites/remove", post(pages::trusted_site_remove))
      .route("/research", get(research::page))
      .route("/research.js", get(research::script))
      .route("/checklist.js", get(research::checklist_script))
      .route("/research/marks", get(research::marks).post(research::mark))
      .route("/research/forget", post(research::forget))
      .route("/research/by", post(research::by))
      .route("/guide", get(guide::page))
      .route("/guide.js", get(guide::script))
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
      .layer(middleware::from_fn(admin_headers))
}

/// CSP, `Referrer-Policy: same-origin` (forms must send their real `Origin`) and `nosniff` on every
/// admin response.
async fn admin_headers(req: Request, next: Next) -> Response {
   let mut res = next.run(req).await;
   let headers = res.headers_mut();
   headers
      .entry(header::CONTENT_SECURITY_POLICY)
      .or_insert(HeaderValue::from_static(html::CSP));
   headers.insert(
      header::REFERRER_POLICY,
      HeaderValue::from_static("same-origin"),
   );
   headers.insert(
      header::X_CONTENT_TYPE_OPTIONS,
      HeaderValue::from_static("nosniff"),
   );
   res
}

/// `/api/admin` without the slash: 308 to `/api/admin/`, query kept.
pub async fn to_slash(uri: Uri) -> Response {
   let location = match uri.query() {
      Some(q) => format!("/api/admin/?{q}"),
      None => "/api/admin/".to_owned(),
   };
   match HeaderValue::from_str(&location) {
      Ok(value) => (StatusCode::PERMANENT_REDIRECT, [(header::LOCATION, value)]).into_response(),
      Err(_) => html::see_other("/api/admin/"),
   }
}

/// Any other admin path, once the gate has let the request through.
async fn not_found() -> Response {
   html::message(
      StatusCode::NOT_FOUND,
      "Not found",
      "There is no admin page at this address.",
   )
}
