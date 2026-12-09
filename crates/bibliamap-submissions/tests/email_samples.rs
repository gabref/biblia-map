//! Renders every mail from the real templates into `docs/design/emails/` for design review: one
//! `.html` and one `.txt` per mail, and an `index.html` that lists them with their screenshots.
//!
//! The samples are compared with what the templates render now, so a template change without new
//! samples fails here. To write them again, then refresh the screenshots:
//!
//! ```text
//! UPDATE_EMAIL_SAMPLES=1 cargo test -p bibliamap-submissions --offline --test email_samples
//! flock /tmp/claude-1000/bibliamap-perf.lock node docs/design/emails/screenshots.js
//! ```

use std::path::{Path, PathBuf};

use bibliamap_submissions::admin::html::escape;
use bibliamap_submissions::config::Config;
use bibliamap_submissions::mail::templates::{self, Mail, OwnerNotice, ReceiptLink};
use bibliamap_submissions::model::{Basis, Kind, Lang};
use bibliamap_submissions::store::SourceRow;
use bibliamap_submissions::trust::Trust;

struct Sample {
   name: &'static str,
   to: &'static str,
   note: &'static str,
   mail: Mail,
}

fn dir() -> PathBuf {
   Path::new(env!("CARGO_MANIFEST_DIR")).join("../../docs/design/emails")
}

fn samples() -> Vec<Sample> {
   let cfg = Config::for_tests();
   let base = &cfg.public_base_url;
   let receipt = format!(
      "{base}/research/status/{}",
      cfg.receipt_key().token(7, 0, &[7; 16])
   );
   let admin = format!("{base}/api/admin/submissions/7");
   let trust = Trust::new(base, vec![]);
   let sources = vec![
      SourceRow {
         basis: Basis::Scripture,
         citation: "Geremia 25:1; 2 Re 23:36".into(),
         link: None,
      },
      SourceRow {
         basis: Basis::Publication,
         citation: "Perspicacia nello studio delle Scritture, vol. 1, p. 460".into(),
         link: Some("https://wol.jw.org/it/wol/d/r6/lp-i/1200002212".into()),
      },
      SourceRow {
         basis: Basis::Historical,
         citation: "Babylonian Chronicle ABC 5, obverse lines 1–8".into(),
         link: Some("https://www.livius.org/sources/content/mesopotamian-chronicles-content/abc-5-jerusalem-chronicle/".into()),
      },
   ];
   let reasons = vec!["unknown host wol.jw.org".to_owned()];
   let full = OwnerNotice {
      reference: "RS-2026-0007",
      kind: Kind::Event,
      lang: Lang::It,
      title: "Ioiachim: inizio del regno nel 628 a.E.V.",
      existing_entry: Some("https://bibliamap.gabudev.cloud/timeline?entry=jehoiakim-reign"),
      claim: "Ioiachim iniziò a regnare nel 628 a.E.V.: il suo quarto anno coincide con il primo di Nabucodonosor (Ger 25:1).",
      sources: &sources,
      reasoning: Some(
         "Il quarto anno di Ioiachim è il primo di Nabucodonosor (Ger 25:1).\nContando a ritroso dalla caduta di Gerusalemme nel 607 si arriva al 628.",
      ),
      credit_name: Some("Anna Rossi"),
      email: Some("anna.rossi@example.org"),
      spam_score: 1,
      spam_reasons: &reasons,
      receipt: ReceiptLink::Url(&receipt),
      admin_url: &admin,
      trust: &trust,
   };
   let bare = OwnerNotice {
      reference: "RS-2026-0008",
      kind: Kind::Place,
      lang: Lang::En,
      title: "Carchemish",
      existing_entry: None,
      claim: "The battle of Carchemish was fought in 625 BCE.",
      sources: &sources[..1],
      reasoning: None,
      credit_name: None,
      email: None,
      spam_score: 0,
      spam_reasons: &[],
      receipt: ReceiptLink::Missing,
      admin_url: &admin,
      trust: &trust,
   };
   let long_title = "Ioiachim".repeat(13);
   let stress = OwnerNotice {
      reference: "RS-2026-0009",
      title: &long_title[..100],
      existing_entry: Some(r"https://evil.example\wol.jw.org/timeline?entry=jehoiakim-reign"),
      claim: "See https://www.example.org/a-very-long-path-without-any-spaces-at-all/that-keeps-going-and-going/for-ever",
      reasoning: Some(
         "Averyveryveryveryveryveryveryveryveryveryveryveryveryveryverylongwordwithoutspaces. Compare https://a.example/1, https://b.example/2, https://c.example/3 and https://d.example/4.",
      ),
      ..full.clone()
   };
   let question_en = "Which edition of Insight did you use? The page numbers differ between the 1988 and 2015 printings.";
   let question_it =
      "Quale edizione di Perspicacia hai usato? I numeri di pagina cambiano tra le ristampe.";
   vec![
      Sample {
         name: "owner-new-submission",
         to: "Owner",
         note: "Every field, the contributor’s private link and the admin button.",
         mail: templates::new_submission(&full),
      },
      Sample {
         name: "owner-new-submission-minimal",
         to: "Owner",
         note: "No existing entry, reasoning, credit or email; a link that cannot be rebuilt (the server key changed).",
         mail: templates::new_submission(&bare),
      },
      Sample {
         name: "owner-new-submission-stress",
         to: "Owner",
         note: "Stress test: a 100-character unbroken title, URLs in the text, a spoofed existing-entry link, more than 5 outside sites (warning chip); outside links are text with two check links.",
         mail: templates::new_submission(&stress),
      },
      Sample {
         name: "owner-contributor-answered",
         to: "Owner",
         note: "The contributor answered a question: the answer, escaped.",
         mail: templates::contributor_answered(
            "RS-2026-0007",
            "The 2015 printing, vol. 1, p. 460. The 1988 printing has the same text on p. 462.",
            &admin,
         ),
      },
      Sample {
         name: "owner-reminder",
         to: "Owner",
         note: "A submission untouched for 12 months.",
         mail: templates::reminder("RS-2026-0007", &admin),
      },
      Sample {
         name: "admin-password-reset",
         to: "Admin",
         note: "Forgot password.",
         mail: templates::password_reset(&format!(
            "{base}/api/admin/reset/{}",
            cfg.receipt_key().token(0, 0, &[0; 16])
         )),
      },
      Sample {
         name: "contributor-question-en",
         to: "Contributor (EN)",
         note: "The owner’s question, with the private link.",
         mail: templates::question_for_you(
            "RS-2026-0007",
            Lang::En,
            question_en,
            ReceiptLink::Url(&receipt),
         ),
      },
      Sample {
         name: "contributor-question-it",
         to: "Contributor (IT)",
         note: "La domanda del titolare, con il link privato.",
         mail: templates::question_for_you(
            "RS-2026-0007",
            Lang::It,
            question_it,
            ReceiptLink::Url(&receipt),
         ),
      },
      Sample {
         name: "contributor-question-en-no-link",
         to: "Contributor (EN)",
         note: "The link cannot be rebuilt (the server key changed): no button, a pointer to the link they kept.",
         mail: templates::question_for_you(
            "RS-2026-0007",
            Lang::En,
            question_en,
            ReceiptLink::Missing,
         ),
      },
      Sample {
         name: "contributor-question-en-stress",
         to: "Contributor (EN)",
         note: "Stress test: a URL and a long word in the question.",
         mail: templates::question_for_you(
            "RS-2026-0007",
            Lang::En,
            "Did you mean https://wol.jw.org/en/wol/d/r1/lp-e/1200002212/a-very-long-path-that-keeps-going or Averyveryveryveryveryveryveryveryveryverylongword?",
            ReceiptLink::Url(&receipt),
         ),
      },
      Sample {
         name: "contributor-published-en",
         to: "Contributor (EN)",
         note: "The research is on the timeline.",
         mail: templates::published("RS-2026-0007", Lang::En, ReceiptLink::Url(&receipt)),
      },
      Sample {
         name: "contributor-published-it",
         to: "Contributor (IT)",
         note: "La ricerca è nella linea del tempo.",
         mail: templates::published("RS-2026-0007", Lang::It, ReceiptLink::Url(&receipt)),
      },
   ]
}

fn index(samples: &[Sample]) -> String {
   let mut items = String::new();
   for s in samples {
      items.push_str(&format!(
         "<section>\n<h2>{name}</h2>\n<p class=\"meta\"><b>To:</b> {to} · <b>Subject:</b> {subject}</p>\n<p>{note}</p>\n\
          <p class=\"links\"><a href=\"{name}.html\">Open the HTML</a> · <a href=\"{name}.txt\">Plain text</a></p>\n\
          <div class=\"shots\"><figure><img src=\"screenshots/{name}-375.png\" alt=\"{name} at 375 px\" loading=\"lazy\"><figcaption>375 px</figcaption></figure>\
          <figure><img src=\"screenshots/{name}-700.png\" alt=\"{name} at 700 px\" loading=\"lazy\"><figcaption>700 px</figcaption></figure>\
          <figure><img src=\"screenshots/{name}-375-dark.png\" alt=\"{name} at 375 px, forced dark\" loading=\"lazy\"><figcaption>375 px, forced dark (Chromium)</figcaption></figure></div>\n</section>\n",
         name = s.name,
         to = escape(s.to),
         subject = escape(&s.mail.subject),
         note = escape(s.note),
      ));
   }
   format!(
      "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n\
       <title>BibliaMap emails</title>\n<style>\n\
       body {{ margin: 0 auto; padding: 24px 16px 48px; max-width: 1180px; font: 15px/1.5 system-ui, sans-serif; color: #151922; background: #f3f4f1; }}\n\
       h1 {{ font-family: Georgia, serif; font-weight: 600; }}\n\
       section {{ margin: 0 0 32px; padding: 16px 20px; background: #fff; border: 1px solid #dcdedb; border-radius: 10px; }}\n\
       h2 {{ margin: 0 0 4px; font-size: 18px; }}\n.meta {{ margin: 0; color: #454c59; }}\n\
       .shots {{ display: flex; gap: 16px; align-items: flex-start; overflow-x: auto; }}\n\
       figure {{ margin: 0; }}\nfigure img {{ display: block; border: 1px solid #dcdedb; }}\n\
       figure img {{ width: 300px; }}\nfigure:nth-child(2) img {{ width: 560px; }}\n\
       figcaption {{ font-size: 13px; color: #626978; }}\n</style>\n</head>\n<body>\n\
       <h1>BibliaMap emails</h1>\n<p>Rendered from the real templates in <code>crates/bibliamap-submissions/src/mail/templates.rs</code> by <code>tests/email_samples.rs</code>. Screenshots: <code>docs/design/emails/screenshots.js</code>. Links in the samples point to a test host.</p>\n\
       {items}</body>\n</html>\n"
   )
}

#[test]
fn the_samples_match_the_templates() {
   let samples = samples();
   let mut files = vec![("index.html".to_owned(), index(&samples))];
   for s in &samples {
      files.push((format!("{}.html", s.name), s.mail.html.clone()));
      files.push((
         format!("{}.txt", s.name),
         format!("Subject: {}\n\n{}", s.mail.subject, s.mail.text),
      ));
   }
   let dir = dir();
   if std::env::var_os("UPDATE_EMAIL_SAMPLES").is_some() {
      std::fs::create_dir_all(&dir).unwrap();
      for (name, content) in &files {
         std::fs::write(dir.join(name), content).unwrap();
      }
      return;
   }
   for (name, content) in &files {
      let on_disk = std::fs::read_to_string(dir.join(name)).unwrap_or_default();
      assert!(
         on_disk == *content,
         "docs/design/emails/{name} is out of date: run UPDATE_EMAIL_SAMPLES=1 cargo test -p bibliamap-submissions --offline --test email_samples"
      );
   }
}
