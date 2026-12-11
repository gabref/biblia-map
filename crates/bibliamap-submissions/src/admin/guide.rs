use std::sync::LazyLock;

use axum::response::Response;

use super::{AdminSession, guide_markdown, html};

const GUIDE: &str = include_str!("../../../../docs/timeline/chronology-guide.md");
static GUIDE_HTML: LazyLock<String> = LazyLock::new(|| guide_markdown::render(GUIDE));

pub(super) async fn page(session: AdminSession) -> Response {
   let body = format!(
      "{}\n<main id=\"main\" class=\"page page--list\">\n\
       <p id=\"guide-status\" class=\"hint\" role=\"status\"></p>\n\
       <article id=\"guide\" lang=\"it\" aria-labelledby=\"guide-title\">\n{}</article>\n</main>",
      html::admin_bar(&session.csrf, &session.email, html::Section::Guide),
      *GUIDE_HTML,
   );
   html::checklist_page("Guide", "guide", &body)
}

pub(super) async fn script() -> Response {
   html::javascript(include_str!("guide.js"))
}
