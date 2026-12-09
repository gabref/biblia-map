//! The Resend HTTP client. Errors carry a status code or a fixed word, never an address, body or key.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde_json::json;

use super::{BoxFuture, Email, MailError, Mailer};
use crate::config::Secret;

const TIMEOUT: Duration = Duration::from_secs(10);
const ALERT_INTERVAL: Duration = Duration::from_secs(3600);

pub struct ResendMailer {
   client: reqwest::Client,
   api_key: Secret,
   from: String,
   base_url: String,
   alerts: ConfigAlerts,
}

#[derive(Default)]
struct ConfigAlerts(Mutex<[Option<Instant>; 3]>);

impl ConfigAlerts {
   /// Each configuration failure has its own cooldown. No response data is logged.
   fn due(&self, status: u16, now: Instant) -> bool {
      let index = match status {
         401 => 0,
         403 => 1,
         422 => 2,
         _ => return false,
      };
      let mut last = self.0.lock().unwrap_or_else(|e| e.into_inner());
      if last[index].is_some_and(|at| now.saturating_duration_since(at) < ALERT_INTERVAL) {
         return false;
      }
      last[index] = Some(now);
      true
   }
}

impl ResendMailer {
   /// `base_url` is `https://api.resend.com` in production; tests pass a local listener.
   pub fn new(api_key: Secret, from: String, base_url: String) -> Result<Self, reqwest::Error> {
      let client = reqwest::Client::builder().timeout(TIMEOUT).build()?;
      Ok(Self {
         client,
         api_key,
         from,
         base_url: base_url.trim_end_matches('/').to_owned(),
         alerts: ConfigAlerts::default(),
      })
   }
}

impl Mailer for ResendMailer {
   fn send<'a>(&'a self, email: &'a Email) -> BoxFuture<'a, Result<(), MailError>> {
      Box::pin(async move {
         let mut body = json!({
            "from": self.from,
            "to": [email.to],
            "subject": email.subject,
            "text": email.text,
         });
         if let Some(html) = &email.html {
            body["html"] = json!(html);
         }
         let body = body.to_string();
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
         if self.alerts.due(status.as_u16(), Instant::now()) {
            tracing::error!(
               "Resend rejected mail (HTTP {}). Check RESEND_API_KEY and the verified MAIL_FROM domain.",
               status.as_u16()
            );
         }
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
            // Any other 409 is final. One known case: an attempt reached Resend but timed out,
            // then the owner made a new receipt link before the retry, so the retry carries a
            // different body under the same Idempotency-Key. The first mail was delivered (with
            // the link that no longer works) and the row is marked failed. Rare, and the owner
            // has just made a new link to pass on anyway.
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

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn configuration_alerts_have_independent_hourly_cooldowns() {
      let alerts = ConfigAlerts::default();
      let now = Instant::now();
      for status in [401, 403, 422] {
         assert!(alerts.due(status, now));
         assert!(!alerts.due(status, now + Duration::from_secs(3599)));
         assert!(alerts.due(status, now + ALERT_INTERVAL));
         assert!(!alerts.due(status, now + ALERT_INTERVAL));
      }
      for status in [200, 400, 429, 500] {
         assert!(!alerts.due(status, now));
      }
   }
}
