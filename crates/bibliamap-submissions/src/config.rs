//! Configuration, read only from process environment variables.
//! `Debug` and errors name variables, never values.

use std::fmt;
use std::net::SocketAddr;
use std::path::PathBuf;

/// A string that never prints its content.
#[derive(Clone)]
pub struct Secret(String);

impl Secret {
   pub fn new(value: impl Into<String>) -> Secret {
      Secret(value.into())
   }

   pub fn expose(&self) -> &str {
      &self.0
   }
}

impl fmt::Debug for Secret {
   fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
      f.write_str("Secret([redacted])")
   }
}

#[derive(Debug, thiserror::Error)]
pub enum ConfigError {
   #[error("{0} is not set")]
   Missing(&'static str),
   #[error("{0} is invalid: {1}")]
   Invalid(&'static str, &'static str),
}

#[derive(Debug, Clone)]
pub struct Config {
   pub resend_api_key: Secret,
   pub mail_from: String,
   pub mail_to: String,
   pub challenge_secret: Secret,
   pub session_secret: Secret,
   pub database_path: PathBuf,
   /// No trailing slash.
   pub public_base_url: String,
   /// `public_base_url` reduced to `scheme://host[:port]`, lowercase, default port dropped: what a
   /// browser puts in `Origin`.
   pub public_origin: String,
   pub global_daily_limit: u32,
   pub controller_name: String,
   pub privacy_contact: String,
   pub listen_addr: SocketAddr,
   /// 100_000 in production; not an environment variable.
   pub pow_max_number: u32,
}

const MIN_SECRET_LEN: usize = 32;

/// `scheme://host[:port]` of an absolute http(s) URL in the form browsers send in `Origin`: scheme
/// and host lowercase, the scheme's default port (80, 443) dropped, no path, query or fragment.
/// `None` if it is not such a URL.
pub fn canonical_origin(url: &str) -> Option<String> {
   let (scheme, rest) = url.trim().split_once("://")?;
   let scheme = scheme.to_ascii_lowercase();
   let default_port = match scheme.as_str() {
      "https" => "443",
      "http" => "80",
      _ => return None,
   };
   let authority = rest.split(['/', '?', '#']).next()?;
   if authority.is_empty() || authority.contains(['@', ' ', '\\']) {
      return None;
   }
   let (host, port) = match authority.rfind(':') {
      Some(i) if !authority[i..].contains(']') => (&authority[..i], Some(&authority[i + 1..])),
      _ => (authority, None),
   };
   let numeric = |p: &str| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit());
   if host.is_empty() || port.is_some_and(|p| !numeric(p)) {
      return None;
   }
   let host = host.to_ascii_lowercase();
   Some(match port {
      Some(p) if p.trim_start_matches('0') != default_port => format!("{scheme}://{host}:{p}"),
      _ => format!("{scheme}://{host}"),
   })
}

impl Config {
   pub fn from_env() -> Result<Config, ConfigError> {
      Config::from_lookup(|k| std::env::var(k).ok())
   }

   pub fn from_lookup(get: impl Fn(&str) -> Option<String>) -> Result<Config, ConfigError> {
      let required = |name: &'static str| -> Result<String, ConfigError> {
         match get(name) {
            Some(v) if !v.trim().is_empty() => Ok(v),
            _ => Err(ConfigError::Missing(name)),
         }
      };
      let secret = |name: &'static str| -> Result<Secret, ConfigError> {
         let v = required(name)?;
         if v.chars().count() < MIN_SECRET_LEN {
            return Err(ConfigError::Invalid(name, "must be at least 32 characters"));
         }
         Ok(Secret(v))
      };
      let optional = |name: &'static str| get(name).filter(|v| !v.trim().is_empty());

      let public_base_url = required("PUBLIC_BASE_URL")?;
      if !(public_base_url.starts_with("https://") || public_base_url.starts_with("http://")) {
         return Err(ConfigError::Invalid(
            "PUBLIC_BASE_URL",
            "must start with http:// or https://",
         ));
      }
      let public_base_url = public_base_url.trim_end_matches('/').to_string();
      let public_origin = canonical_origin(&public_base_url).ok_or(ConfigError::Invalid(
         "PUBLIC_BASE_URL",
         "must be an http:// or https:// address with a host",
      ))?;

      let global_daily_limit = match optional("GLOBAL_DAILY_LIMIT") {
         None => 50,
         Some(v) => v.trim().parse::<u32>().map_err(|_| {
            ConfigError::Invalid("GLOBAL_DAILY_LIMIT", "must be a non-negative integer")
         })?,
      };
      let listen_addr = match optional("LISTEN_ADDR") {
         None => SocketAddr::from(([0, 0, 0, 0], 8080)),
         Some(v) => v
            .trim()
            .parse::<SocketAddr>()
            .map_err(|_| ConfigError::Invalid("LISTEN_ADDR", "must be host:port"))?,
      };

      Ok(Config {
         resend_api_key: Secret(required("RESEND_API_KEY")?),
         mail_from: required("MAIL_FROM")?,
         mail_to: required("MAIL_TO")?,
         challenge_secret: secret("CHALLENGE_SECRET")?,
         session_secret: secret("SESSION_SECRET")?,
         database_path: PathBuf::from(
            optional("DATABASE_PATH").unwrap_or_else(|| "/data/submissions.db".into()),
         ),
         public_base_url,
         public_origin,
         global_daily_limit,
         controller_name: required("CONTROLLER_NAME")?,
         privacy_contact: required("PRIVACY_CONTACT")?,
         listen_addr,
         pow_max_number: 100_000,
      })
   }

   /// The key receipt tokens are derived with, from `CHALLENGE_SECRET`.
   pub fn receipt_key(&self) -> crate::crypto::ReceiptKey {
      crate::crypto::ReceiptKey::from_secret(self.challenge_secret.expose().as_bytes())
   }

   pub fn for_tests() -> Config {
      Config {
         resend_api_key: Secret::new("test-resend-key-that-is-long-enough-xx"),
         mail_from: "BibliaMap <bibliamap@example.test>".into(),
         mail_to: "owner@example.test".into(),
         challenge_secret: Secret::new("test-challenge-secret-long-enough-xxxxxxx"),
         session_secret: Secret::new("test-session-secret-long-enough-xxxxxxxxx"),
         database_path: PathBuf::from(":memory:"),
         public_base_url: "https://bibliamap.example.test".into(),
         public_origin: "https://bibliamap.example.test".into(),
         global_daily_limit: 50,
         controller_name: "Test Controller".into(),
         privacy_contact: "privacy@example.test".into(),
         listen_addr: SocketAddr::from(([127, 0, 0, 1], 0)),
         pow_max_number: 50,
      }
   }
}

#[cfg(test)]
mod tests {
   use super::*;
   use std::collections::HashMap;

   fn full_env() -> HashMap<&'static str, String> {
      let secret = "s3cr3t-value-that-is-long-enough-xx".to_string();
      HashMap::from([
         ("RESEND_API_KEY", secret.clone()),
         ("MAIL_FROM", "BibliaMap <noreply@example.test>".to_string()),
         ("MAIL_TO", "owner@example.test".to_string()),
         ("CHALLENGE_SECRET", secret.clone()),
         ("SESSION_SECRET", secret),
         (
            "PUBLIC_BASE_URL",
            "https://bibliamap.gabudev.cloud".to_string(),
         ),
         ("CONTROLLER_NAME", "Controller".to_string()),
         ("PRIVACY_CONTACT", "privacy@example.test".to_string()),
      ])
   }

   #[test]
   fn missing_variable_is_named_without_values() {
      let mut env = full_env();
      env.remove("SESSION_SECRET");
      let err = Config::from_lookup(|k| env.get(k).cloned()).unwrap_err();
      assert_eq!(err.to_string(), "SESSION_SECRET is not set");
      env.insert("SESSION_SECRET", "short".into());
      let err = Config::from_lookup(|k| env.get(k).cloned())
         .unwrap_err()
         .to_string();
      assert!(err.starts_with("SESSION_SECRET is invalid") && !err.contains("short"));
      let ok = Config::from_lookup(|k| full_env().get(k).cloned()).unwrap();
      assert!(!format!("{ok:?}").contains("s3cr3t"));
      assert_eq!(ok.global_daily_limit, 50);
      assert_eq!(ok.listen_addr.to_string(), "0.0.0.0:8080");
      assert_eq!(ok.pow_max_number, 100_000);
   }

   #[test]
   fn the_origin_is_canonical() {
      for (url, origin) in [
         ("https://X.Example:443", "https://x.example"),
         ("https://x.example:443/", "https://x.example"),
         ("http://x.example:80/a/b?c#d", "http://x.example"),
         ("HTTPS://x.example:8443/a", "https://x.example:8443"),
         ("https://x.example:80", "https://x.example:80"),
         ("http://[::1]:8080", "http://[::1]:8080"),
         ("http://[::1]", "http://[::1]"),
      ] {
         assert_eq!(canonical_origin(url).as_deref(), Some(origin), "{url}");
      }
      for bad in [
         "ftp://x",
         "https://",
         "https://u@x.example",
         "https://x:",
         "x.example",
      ] {
         assert_eq!(canonical_origin(bad), None, "{bad}");
      }
   }

   #[test]
   fn public_base_url_loses_its_trailing_slash() {
      let mut env = full_env();
      env.insert("PUBLIC_BASE_URL", "https://bibliamap.gabudev.cloud/".into());
      let cfg = Config::from_lookup(|k| env.get(k).cloned()).unwrap();
      assert_eq!(cfg.public_base_url, "https://bibliamap.gabudev.cloud");
      env.insert("PUBLIC_BASE_URL", "ftp://x".into());
      let err = Config::from_lookup(|k| env.get(k).cloned()).unwrap_err();
      assert!(matches!(err, ConfigError::Invalid("PUBLIC_BASE_URL", _)));
   }
}
