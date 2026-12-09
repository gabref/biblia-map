//! Outgoing mail behind a trait: Resend client, fixed templates (HTML and plain text) and the
//! retrying outbox.

pub mod notices;
pub mod outbox;
pub mod resend;
pub mod templates;

pub use outbox::Recipient;
pub use resend::ResendMailer;

use std::future::Future;
use std::pin::Pin;
use std::sync::Mutex;

pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Email {
   pub to: String,
   pub subject: String,
   pub text: String,
   /// The HTML alternative; `None` sends the text alone.
   pub html: Option<String>,
   pub idempotency_key: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum MailError {
   /// Worth trying again later.
   Retry(String),
   /// Will never succeed.
   Permanent(String),
}

pub trait Mailer: Send + Sync {
   fn send<'a>(&'a self, email: &'a Email) -> BoxFuture<'a, Result<(), MailError>>;
}

/// Records mail instead of sending it.
#[derive(Default)]
pub struct FakeMailer {
   sent: Mutex<Vec<Email>>,
   fail_next: Mutex<Option<MailError>>,
}

impl FakeMailer {
   pub fn sent(&self) -> Vec<Email> {
      self.sent.lock().unwrap_or_else(|p| p.into_inner()).clone()
   }

   /// The next `send` fails with `err`; later ones succeed again.
   pub fn fail_next(&self, err: MailError) {
      *self.fail_next.lock().unwrap_or_else(|p| p.into_inner()) = Some(err);
   }
}

impl Mailer for FakeMailer {
   fn send<'a>(&'a self, email: &'a Email) -> BoxFuture<'a, Result<(), MailError>> {
      Box::pin(async move {
         if let Some(err) = self
            .fail_next
            .lock()
            .unwrap_or_else(|p| p.into_inner())
            .take()
         {
            return Err(err);
         }
         self
            .sent
            .lock()
            .unwrap_or_else(|p| p.into_inner())
            .push(email.clone());
         Ok(())
      })
   }
}

/// Drops all mail; used when `RESEND_API_KEY` is `disabled`.
pub struct NoopMailer;

impl Mailer for NoopMailer {
   fn send<'a>(&'a self, _email: &'a Email) -> BoxFuture<'a, Result<(), MailError>> {
      Box::pin(async {
         tracing::info!("mail suppressed");
         Ok(())
      })
   }
}
