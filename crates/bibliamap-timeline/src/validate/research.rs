use super::{At, Checker, EntryReview, Loaded, Parsed, is_kebab_case, research_body};
use crate::{index::Index, raw};
use std::collections::BTreeSet;

/// Paths of the research pages of the site, which an article id would shadow.
const RESERVED_IDS: [&str; 3] = ["submit", "status", "privacy"];

fn valid_date(date: &str) -> bool {
   let bytes = date.as_bytes();
   if bytes.len() != 10
      || bytes[4] != b'-'
      || bytes[7] != b'-'
      || !bytes
         .iter()
         .enumerate()
         .all(|(i, b)| i == 4 || i == 7 || b.is_ascii_digit())
   {
      return false;
   }
   let year: u32 = date[..4].parse().unwrap();
   let month: u8 = date[5..7].parse().unwrap();
   let day: u8 = date[8..].parse().unwrap();
   let days = match month {
      1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
      4 | 6 | 9 | 11 => 30,
      2 if year.is_multiple_of(400) || year.is_multiple_of(4) && !year.is_multiple_of(100) => 29,
      2 => 28,
      _ => 0,
   };
   (1..=days).contains(&day)
}

fn check_text(checker: &mut Checker, value: &raw::Text, field: &str, at: At) {
   let en = match value {
      raw::Text::Str(en) => Some(en.as_str()),
      raw::Text::Obj(t) => {
         if t.pt.as_ref().is_some_and(|pt| pt.trim().is_empty()) {
            checker.warn(at, format!("{field} has no Portuguese text"));
         }
         t.en.as_deref()
      }
   };
   if en.is_none_or(|en| en.trim().is_empty()) {
      checker.error(at, format!("`{field}` needs `en`"));
   }
}

pub(super) fn check_articles(checker: &mut Checker, parsed: &Parsed, index: &Index) {
   for (folder, &(meta, body)) in &parsed.article_folders {
      let path = format!("research/{folder}");
      let at = At {
         path: &path,
         line: 0,
      };
      if !is_kebab_case(folder) {
         checker.error(at, format!("article folder `{folder}` is not kebab-case"));
      }
      if !meta {
         checker.error(at, "`meta.toml` is missing");
      }
      if !body {
         checker.error(
            at,
            "an article needs at least one body: it.md, en.md or pt.md",
         );
      }
   }
   let mut ids = BTreeSet::new();
   for (src, meta) in parsed.articles.iter().map(Loaded::parts) {
      let folder = src.path.split('/').nth(1).unwrap_or_default();
      let id = meta.id.get_ref();
      if id != folder {
         checker.error(
            src.at(&meta.id),
            format!("`id` must be the folder name `{folder}`"),
         );
      }
      if RESERVED_IDS.contains(&id.as_str()) {
         checker.error(
            src.at(&meta.id),
            format!("article id `{id}` is reserved for the research pages; choose another"),
         );
      }
      if !ids.insert(id) {
         checker.error(src.at(&meta.id), format!("duplicate article id `{id}`"));
      }
      check_text(checker, meta.title.get_ref(), "title", src.at(&meta.title));
      check_text(
         checker,
         meta.summary.get_ref(),
         "summary",
         src.at(&meta.summary),
      );
      let at = src.at(&meta.about);
      let mut seen = BTreeSet::new();
      for target in meta.about.get_ref() {
         let effective = if let Some(current) = index.redirect(target) {
            checker.warn(
               at,
               format!("`about` uses the former id `{target}`: write `{current}`"),
            );
            current
         } else {
            if index.entry(target).is_none() && index.chapter(target).is_none() {
               checker.error(at, format!("unknown id `{target}` in `about`"));
            }
            target
         };
         if !seen.insert(effective) {
            checker.error(at, format!("`{target}` is listed twice in `about`"));
         }
      }
      if seen.is_empty() {
         checker.warn(
            at,
            format!("article `{id}` is not about any entry (`about = []`)"),
         );
      }
      if !valid_date(meta.updated.get_ref()) {
         checker.error(
            src.at(&meta.updated),
            "`updated` must be a date written YYYY-MM-DD",
         );
      }
      let lines = &parsed.article_field_lines[src.path];
      let field = |key| At {
         path: src.path,
         line: lines.get(key).copied().unwrap_or(src.at(&meta.id).line),
      };
      checker.check_refs(&meta.refs, field("refs"));
      checker.check_sources(&meta.sources, field("sources"));
      checker.check_contributors(meta.contributed_by.as_deref(), field("contributedBy"));
      checker.check_review(
         EntryReview {
            status: raw::Review::Pending,
            has_reviewer: false,
         },
         meta.review,
         meta.reviewed_by.as_deref(),
         field(if meta.reviewed_by.is_some() {
            "reviewedBy"
         } else {
            "review"
         }),
      );
   }
   checker.report.stats.articles = parsed.articles.len();
   research_body::check(checker, parsed, index);
}
