//! The Resend HTTP client. Errors carry a status code or a fixed word, never an address, body or key.

use std::time::Duration;

use serde_json::json;

use super::{BoxFuture, Email, MailError, Mailer};
use crate::config::Secret;

const TIMEOUT: Duration = Duration::from_secs(10);

pub struct ResendMailer {
   client: reqwest::Client,
   api_key: Secret,
   from: String,
   base_url: String,
}

impl ResendMailer {
   /// `base_url` is `https://api.resend.com` in production; tests pass a local listener.
   pub fn new(api_key: Secret, from: String, base_url: String) -> ResendMailer {
      let client = reqwest::Client::builder()
         .timeout(TIMEOUT)
         .build()
         .unwrap_or_default();
      ResendMailer {
         client,
         api_key,
         from,
         base_url: base_url.trim_end_matches('/').to_owned(),
      }
   }
}

impl Mailer for ResendMailer {
   fn send<'a>(&'a self, email: &'a Email) -> BoxFuture<'a, Result<(), MailError>> {
      Box::pin(async move {
         let body = json!({
            "from": self.from,
            "to": [email.to],
            "subject": email.subject,
            "text": email.text,
         })
         .to_string();
         let res = self
            .client
            .post(format!("{}/emails", self.base_url))
            .bearer_auth(self.api_key.expose())
            .header("Idempotency-Key", &email.idempotency_key)
            .header(reqwest::header::CONTENT_TYPE, "application/json")
            .body(body)
            .send()
            .await
            .map_err(|err| {
               MailError::Retry(if err.is_timeout() {
                  "timeout".into()
               } else {
                  "network error".into()
               })
            })?;
         let status = res.status();
         if status.is_success() {
            Ok(())
         } else if status.as_u16() == 409 {
            let code = res
               .text()
               .await
               .ok()
               .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
               .and_then(|v| {
                  v.get("name")
                     .or_else(|| v.get("code"))
                     .and_then(|c| c.as_str().map(str::to_owned))
               })
               .filter(|c| {
                  !c.is_empty()
                     && c.len() <= 64
                     && c.bytes().all(|b| b.is_ascii_lowercase() || b == b'_')
               });
            let msg = match &code {
               Some(c) => format!("HTTP 409 {c}"),
               None => "HTTP 409".to_owned(),
            };
            if code.as_deref() == Some("concurrent_idempotent_requests") {
               Err(MailError::Retry(msg))
            } else {
               Err(MailError::Permanent(msg))
            }
         } else if status.as_u16() == 429 || status.is_server_error() {
            Err(MailError::Retry(format!("HTTP {}", status.as_u16())))
         } else {
            Err(MailError::Permanent(format!("HTTP {}", status.as_u16())))
         }
      })
   }
}
