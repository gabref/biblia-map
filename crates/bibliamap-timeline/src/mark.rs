//! Apply review marks to the original TOML bytes after validating the whole batch.
use std::{
   cmp::Reverse,
   collections::{BTreeMap, BTreeSet},
   fs,
   io::{Read, Seek, Write},
   ops::Range,
   path::Path,
};

use anyhow::{Context as _, Result, anyhow, bail, ensure};
use toml::de::{DeTable, DeValue};

use crate::{
   Report, Source,
   compile::{Context, Set, with_resolved_writings},
   compiled::ReviewMarks,
   index::{EntryKind, Index, Resolved},
   load_all,
   raw::Review,
   validate::{Parsed, line_of, line_starts, parse_sources, validate},
};

#[derive(Debug, Default)]
pub struct MarkReport {
   pub changed: Vec<String>,
   pub unchanged: Vec<String>,
}

pub enum Action {
   Check { by: String },
   Uncheck,
}

impl Action {
   fn state(&self) -> &'static str {
      match self {
         Self::Check { .. } => "checked",
         Self::Uncheck => "pending",
      }
   }

   fn reviewer(&self) -> Option<String> {
      match self {
         Self::Check { by } => Some(
            serde_json::to_string(by)
               .expect("serializing a string")
               .replace('\u{7f}', "\\u007f"),
         ),
         Self::Uncheck => None,
      }
   }

   fn matches(&self, review: Review, by: Option<&str>) -> bool {
      match self {
         Self::Check { by: expected } => review == Review::Checked && by == Some(expected),
         Self::Uncheck => review == Review::Pending && by.is_none(),
      }
   }
}

fn newline(text: &str) -> &'static str {
   if text
      .split_once('\n')
      .is_some_and(|(first, _)| first.ends_with('\r'))
   {
      "\r\n"
   } else {
      "\n"
   }
}

fn field(table: &DeTable, key: &str) -> Option<Range<usize>> {
   let (key, value) = table.get_key_value(key)?;
   Some(key.span().start..value.span().end)
}

fn line_start(text: &str, position: usize) -> usize {
   let prefix = &text[..position];
   match prefix.rfind('\n') {
      Some(i) => i + 1,
      None if prefix.starts_with('\u{feff}') => '\u{feff}'.len_utf8(),
      None => 0,
   }
}

fn edit_table(text: &str, table: &DeTable, anchor: &str, action: &Action) -> String {
   let anchor = field(table, anchor).expect("located the target by its anchor");
   let review = field(table, "review");
   let by = field(table, "reviewedBy");
   let status = format!("review = \"{}\"", action.state());
   let mut edits = Vec::new();
   let insert_after = review.as_ref().unwrap_or(&anchor);
   let mut insert = Vec::new();
   if let Some(span) = &review {
      edits.push((span.clone(), status));
   } else {
      insert.push(status);
   }
   match (action.reviewer(), by) {
      (Some(name), Some(span)) => edits.push((span, format!("reviewedBy = {name}"))),
      (Some(name), None) => insert.push(format!("reviewedBy = {name}")),
      (None, Some(span)) => {
         let end = text[span.end..]
            .find('\n')
            .map_or(text.len(), |i| span.end + i + 1);
         edits.push((line_start(text, span.start)..end, String::new()));
      }
      (None, None) => {}
   }
   if !insert.is_empty() {
      // Insert before the anchor's line ending, past its value and trailing comment.
      let end = text[insert_after.end..]
         .find('\n')
         .map_or(text.len(), |i| insert_after.end + i);
      let eol = if text[..end].ends_with('\r') {
         "\r\n"
      } else if end == text.len() {
         newline(text)
      } else {
         "\n"
      };
      let pos = end - usize::from(text[..end].ends_with('\r'));
      let indent = &text[line_start(text, insert_after.start)..insert_after.start];
      let mut lines = String::new();
      for assignment in insert {
         lines.push_str(eol);
         lines.push_str(indent);
         lines.push_str(&assignment);
      }
      edits.push((pos..pos, lines));
   }
   edits.sort_by_key(|(span, _)| Reverse(span.start));
   let mut output = text.to_owned();
   for (span, replacement) in edits {
      output.replace_range(span, &replacement);
   }
   output
}

/// Find actual table entries by their spanned id. Header-looking text in strings has no table span.
fn edit_entry(
   text: &str,
   id_line: u64,
   expected_id: Option<&str>,
   action: &Action,
) -> Result<String, String> {
   let root = DeTable::parse(text).map_err(|e| e.to_string())?;
   let starts = line_starts(text);
   let target_id = |table: &DeTable| {
      let id = table.get("id")?;
      let name = id.get_ref().as_str()?;
      (line_of(&starts, id.span().start) == id_line && expected_id.is_none_or(|s| s == name))
         .then(|| name.to_owned())
   };
   if target_id(root.get_ref()).is_some() {
      return Ok(edit_table(text, root.get_ref(), "id", action));
   }
   for value in root.get_ref().values() {
      let Some(entries) = value.get_ref().as_array() else {
         continue;
      };
      for entry in entries {
         let fulfilments = entry
            .get_ref()
            .as_table()
            .and_then(|t| t.get("fulfilments"))
            .and_then(|v| v.get_ref().as_array());
         for record in std::iter::once(entry).chain(fulfilments.into_iter().flatten()) {
            let Some(table) = record.get_ref().as_table() else {
               continue;
            };
            if let Some(name) = target_id(table) {
               if !text[record.span()].starts_with("[[") {
                  return Err(format!(
                     "`{name}` is not written as a [[table]]; mark it by hand"
                  ));
               }
               return Ok(edit_table(text, table, "id", action));
            }
         }
      }
   }
   Err(format!("no entry id on line {id_line}"))
}

pub fn apply(text: &str, id_line: u64, action: &Action) -> Result<String, String> {
   edit_entry(text, id_line, None, action)
}

fn single_chapter(value: &DeValue, book: u8, chapter: u16) -> bool {
   let selects = |value: &DeValue| match value {
      DeValue::String(s) => {
         crate::bible_ref::parse_chapter_range(book, s) == Ok((chapter, chapter))
      }
      DeValue::Integer(n) => u16::from_str_radix(n.as_str(), n.radix()) == Ok(chapter),
      _ => false,
   };
   match value {
      DeValue::Array(items) => !items.is_empty() && items.iter().all(|v| selects(v.get_ref())),
      scalar => selects(scalar),
   }
}

fn chapter_fields(chapter: u16, action: &Action, eol: &str) -> String {
   let mut fields = format!("chapters = {chapter}{eol}review = \"{}\"", action.state());
   if let Some(by) = action.reviewer() {
      fields.push_str(&format!("{eol}reviewedBy = {by}"));
   }
   fields
}

fn insert_chapter(
   text: &str,
   chapter: u16,
   action: &Action,
   empty: Option<(usize, Range<usize>)>,
) -> String {
   let mut out = text.to_owned();
   if let Some((key, array)) = empty {
      let tail = &text[array.end..];
      let (line, rest) = tail.split_once('\n').unwrap_or((tail, ""));
      let comment = line.trim_end_matches('\r');
      let inside = &text[array.start + 1..array.end - 1];
      let comments = if inside.contains('\n') { inside } else { "" };
      let next = rest
         .lines()
         .map(str::trim)
         .find(|s| !s.is_empty() && !s.starts_with('#'));
      if next.is_none_or(|s| s.starts_with('[')) {
         let eol = if tail.contains('\n') {
            newline(tail)
         } else {
            newline(text)
         };
         let fields = chapter_fields(chapter, action, eol);
         out.replace_range(
            key..array.end + comment.len(),
            &format!("[[overrides]]{comments}{comment}{eol}{fields}"),
         );
         return out;
      }
      // A table here would capture the remaining root fields. Leave comments in place.
      if comments.is_empty() && comment.trim().is_empty() {
         out.replace_range(line_start(text, key)..text.len() - rest.len(), "");
      } else {
         out.replace_range(key..array.end, comments);
      }
   }
   let eol = newline(text);
   if !out.is_empty() && !out.ends_with('\n') {
      out.push_str(eol);
   }
   let fields = chapter_fields(chapter, action, eol);
   out.push_str(&format!("{eol}[[overrides]]{eol}{fields}{eol}"));
   out
}

pub fn apply_chapter(text: &str, chapter: u16, action: &Action) -> Result<String, String> {
   let root = DeTable::parse(text).map_err(|e| e.to_string())?;
   if let Some((key, overrides)) = root.get_ref().get_key_value("overrides") {
      if overrides.get_ref().as_array().is_some_and(|a| a.is_empty()) {
         return Ok(insert_chapter(
            text,
            chapter,
            action,
            Some((key.span().start, overrides.span())),
         ));
      }
      // An inline array cannot be extended with a [[table]] declaration in TOML.
      if !text[overrides.span()].starts_with("[[") {
         return Err(format!(
            "chapter `{chapter}` has inline overrides; mark it by hand"
         ));
      }
      let book = root
         .get_ref()
         .get("book")
         .and_then(|v| v.get_ref().as_integer())
         .and_then(|n| u8::from_str_radix(n.as_str(), n.radix()).ok())
         .ok_or("missing or invalid book number")?;
      for record in overrides.get_ref().as_array().into_iter().flatten().rev() {
         let table = record.get_ref().as_table().ok_or("invalid override")?;
         if !table.contains_key("verses")
            && table
               .get("chapters")
               .is_some_and(|v| single_chapter(v.get_ref(), book, chapter))
         {
            return Ok(edit_table(text, table, "chapters", action));
         }
      }
   }
   Ok(insert_chapter(text, chapter, action, None))
}

fn read_marks(path: &Path, by: Option<&str>) -> Result<ReviewMarks> {
   let bytes = fs::read(path).with_context(|| format!("failed to read {}", path.display()))?;
   let marks: ReviewMarks = serde_json::from_slice(&bytes).map_err(|error| {
      // Serde reports a bad value's type and position but may omit its field name.
      if let Ok(serde_json::Value::Object(fields)) = serde_json::from_slice(&bytes) {
         for (key, value) in fields {
            let valid = match key.as_str() {
               "format" | "by" | "date" => value.is_string(),
               "version" => value.as_u64().is_some_and(|v| u8::try_from(v).is_ok()),
               "checked" | "unchecked" => value
                  .as_array()
                  .is_some_and(|a| a.iter().all(|v| v.is_string())),
               _ => false,
            };
            if !valid {
               return anyhow!("invalid `{key}` in {}: {error}", path.display());
            }
         }
      }
      anyhow!("invalid marks file {}: {error}", path.display())
   })?;
   ensure!(
      marks.format == "bibliamap-review-marks",
      "invalid `format`: expected bibliamap-review-marks"
   );
   ensure!(marks.version == 1, "invalid `version`: expected 1");
   ensure!(!marks.by.trim().is_empty(), "`by` must not be blank");
   ensure!(
      by.is_none_or(|name| name == marks.by),
      "--by must equal the marks file's `by`"
   );
   ensure!(
      marks.date.len() == 10
         && marks
            .date
            .parse::<toml::value::Datetime>()
            .is_ok_and(|d| d.date.is_some() && d.time.is_none()),
      "invalid `date`: expected YYYY-MM-DD"
   );
   let mut seen = BTreeSet::new();
   for (field, ids) in [("checked", &marks.checked), ("unchecked", &marks.unchecked)] {
      for id in ids {
         ensure!(seen.insert(id), "duplicate id `{id}` in `{field}`");
      }
   }
   Ok(marks)
}

#[derive(Clone, Copy)]
enum Target {
   Entry(u64),
   Book(u8),
   Chapter(u16),
}

fn writing_slug(path: &str) -> Option<&str> {
   Path::new(path)
      .file_stem()?
      .to_str()?
      .split_once('-')
      .map(|(_, slug)| slug)
}

fn resolve<'a>(id: &str, index: &'a Index, parsed: &'a Parsed) -> Result<(&'a str, Target)> {
   if let Some(slug) = id.strip_prefix("book:") {
      let mut matches = parsed
         .writings
         .iter()
         .filter(|f| writing_slug(&f.path) == Some(slug));
      if let Some(file) = matches.next() {
         if let Some(other) = matches.next() {
            bail!(
               "ambiguous book mark `{id}` matches {} and {}",
               file.path,
               other.path
            );
         }
         return Ok((&file.path, Target::Book(*file.data.book.get_ref())));
      }
   } else {
      match index.resolve_ref(id) {
         Resolved::Entry {
            former: Some(_),
            id: current,
            ..
         } => bail!("`{id}` was renamed: use `{current}`"),
         Resolved::Entry {
            kind: EntryKind::Chapter,
            ..
         } => {
            let (book, chapter) = index.chapter(id).expect("resolved chapter");
            let file = parsed
               .writings
               .iter()
               .find(|f| *f.data.book.get_ref() == book)
               .ok_or_else(|| anyhow!("no writing file for `{id}`"))?;
            return Ok((&file.path, Target::Chapter(chapter)));
         }
         Resolved::Entry { .. } => {
            let entry = index.entry(id).expect("resolved entry");
            return Ok((&entry.path, Target::Entry(entry.line)));
         }
         Resolved::Article { id } => {
            let article = index.article(&id).expect("resolved article");
            return Ok((&article.path, Target::Entry(article.line)));
         }
         _ => {}
      }
   }
   bail!("unknown id `{id}`")
}

fn validated(sources: &[Source]) -> Result<Parsed> {
   let report = validate(sources);
   ensure!(
      report.errors.is_empty(),
      "{}",
      report
         .errors
         .iter()
         .map(ToString::to_string)
         .collect::<Vec<_>>()
         .join("\n")
   );
   Ok(parse_sources(sources, &mut Report::default()))
}

struct Mark<'a> {
   id: &'a str,
   action: &'a Action,
   target: Target,
   source: usize,
   changed: bool,
}

impl Mark<'_> {
   fn edit(&self, text: &str) -> Result<String, String> {
      match self.target {
         Target::Entry(line) => edit_entry(
            text,
            line,
            Some(self.id.strip_prefix("article:").unwrap_or(self.id)),
            self.action,
         ),
         Target::Chapter(chapter) => apply_chapter(text, chapter, self.action),
         Target::Book(_) => {
            let root = DeTable::parse(text).map_err(|e| e.to_string())?;
            Ok(edit_table(text, root.get_ref(), "book", self.action))
         }
      }
   }
}

fn verify(sources: &[Source], marks: &[Mark]) -> Result<()> {
   let parsed = validated(sources)?;
   let index = Index::build(&parsed);
   let ctx = Context::new(&parsed, &index, Set::All);
   let mut reviews = BTreeMap::new();
   macro_rules! collect_entries {
      ($($kind:ident),+) => {$(
         for file in &parsed.$kind {
            for entry in &file.data.$kind {
               reviews.insert(entry.id.get_ref().clone(), ctx.effective_review(&[entry.into(), (&file.data.defaults).into()]));
            }
         }
      )+};
   }
   collect_entries!(
      regions,
      places,
      groups,
      territories,
      people,
      lineages,
      events,
      journeys,
      prophecies
   );
   for file in &parsed.prophecies {
      for prophecy in &file.data.prophecies {
         for f in &prophecy.fulfilments {
            reviews.insert(
               f.id.get_ref().clone(),
               ctx.effective_review(&[f.into(), prophecy.into(), (&file.data.defaults).into()]),
            );
         }
      }
   }
   for file in &parsed.articles {
      let a = &file.data;
      reviews.insert(
         format!("article:{}", a.id.get_ref()),
         (a.review.unwrap_or_default(), a.reviewed_by.clone()),
      );
   }
   if marks
      .iter()
      .any(|m| matches!(m.target, Target::Chapter(_) | Target::Book(_)))
   {
      with_resolved_writings(sources, Set::All, |books, chapters| {
         for m in marks {
            if let Target::Book(n) = m.target {
               let book = &books[usize::from(n - 1)];
               reviews.insert(m.id.into(), ctx.effective_review(&book.chain));
            }
         }
         for chapter in chapters {
            reviews.insert(chapter.id.clone(), ctx.effective_review(&chapter.meta));
         }
      });
   }
   for mark in marks {
      ensure!(
         reviews
            .get(mark.id)
            .is_some_and(|(review, by)| mark.action.matches(*review, by.as_deref())),
         "effective review for `{}` does not match the mark",
         mark.id
      );
   }
   Ok(())
}

pub fn run(marks: &Path, data: &Path, research: &Path, by: Option<&str>) -> Result<MarkReport> {
   let doc = read_marks(marks, by)?;
   let check = Action::Check { by: doc.by };
   let checklists = std::path::absolute(data)?.with_file_name("checklists");
   let mut sources = load_all(data, research, &checklists)?;
   let parsed = validated(&sources)?;
   let index = Index::build(&parsed);
   let paths: BTreeMap<_, _> = sources
      .iter()
      .enumerate()
      .map(|(i, s)| (s.path.as_str(), i))
      .collect();
   let mut marks = Vec::new();
   for (ids, action) in [(&doc.checked, &check), (&doc.unchecked, &Action::Uncheck)] {
      for id in ids {
         let (path, target) = resolve(id, &index, &parsed)?;
         marks.push(Mark {
            id,
            action,
            target,
            source: paths[path],
            changed: false,
         });
      }
   }

   // Work upwards in each file: the original index line of the next entry remains valid.
   let mut order: Vec<_> = (0..marks.len()).collect();
   order.sort_by_key(|&i| {
      Reverse(match marks[i].target {
         Target::Entry(line) => line,
         _ => 0,
      })
   });
   let mut originals = BTreeMap::new();
   for i in order {
      let mark = &mut marks[i];
      let source = &mut sources[mark.source];
      let next = mark
         .edit(&source.text)
         .map_err(|e| anyhow!("{}: {e}", source.path))?;
      if next != source.text {
         let previous = std::mem::replace(&mut source.text, next);
         originals.entry(mark.source).or_insert(previous);
         mark.changed = true;
      }
   }
   verify(&sources, &marks)?;
   write_changes(data, research, &sources, &originals, replace)?;

   let mut report = MarkReport::default();
   for m in marks {
      let path = &sources[m.source].path;
      if m.changed {
         report
            .changed
            .push(format!("{} {path} {}", m.action.state(), m.id));
      } else {
         report.unchanged.push(format!("unchanged {path} {}", m.id));
      }
   }
   Ok(report)
}

fn replace(file: &mut fs::File, text: &str) -> std::io::Result<()> {
   file.rewind()?;
   file.write_all(text.as_bytes())?;
   file.set_len(text.len() as u64)?;
   file.flush()
}

fn write_changes(
   data: &Path,
   research: &Path,
   sources: &[Source],
   originals: &BTreeMap<usize, String>,
   mut replace: impl FnMut(&mut fs::File, &str) -> std::io::Result<()>,
) -> Result<()> {
   let mut files = Vec::new();
   for (&i, original) in originals {
      let source = &sources[i];
      let path = match source.path.strip_prefix("research/") {
         Some(relative) => research.join(relative),
         None => data.join(&source.path),
      };
      let mut file = fs::OpenOptions::new()
         .read(true)
         .write(true)
         .open(&path)
         .with_context(|| format!("failed to open {}", path.display()))?;
      file
         .try_lock()
         .with_context(|| format!("failed to lock {}", path.display()))?;
      let mut current = String::new();
      file.read_to_string(&mut current)?;
      ensure!(
         current == *original,
         "{} changed since it was read",
         path.display()
      );
      files.push((i, file));
   }
   for pos in 0..files.len() {
      let (i, file) = &mut files[pos];
      if let Err(error) = replace(file, &sources[*i].text) {
         let path = &sources[*i].path;
         let mut failures = Vec::new();
         for (j, f) in files[..=pos].iter_mut().rev() {
            if let Err(restore) = replace(f, &originals[j]) {
               failures.push(format!("failed to restore {}: {restore}", sources[*j].path));
            }
         }
         if !failures.is_empty() {
            bail!("failed to write {path}: {error}\n{}", failures.join("\n"));
         }
         return Err(error).with_context(|| format!("failed to write {path}"));
      }
   }
   Ok(())
}

#[cfg(test)]
mod tests {
   use super::*;

   const FILE: &str = "[defaults]\nreview = \"pending\"   # keep\n\n# Kings\n[[people]]\nid = \"david\"     # the king\nname = { en = \"David\", it = \"Davide\" }\nreview   = \"pending\" # was unsure\n\n[[people.periods]]\nregion = \"judah\"\nwhen = \"1077-1037 BCE\"\n\n[[people]]\nid = \"solomon\"\nname = { en = \"Solomon\", it = \"Salomone\" }\n";

   fn check() -> Action {
      Action::Check { by: "Owner".into() }
   }

   #[test]
   fn rollback_continues_after_restore_errors() {
      let dir = tempfile::tempdir().unwrap();
      let mut originals = BTreeMap::new();
      let mut sources = Vec::new();
      for (i, path) in ["first.toml", "second.toml", "third.toml"]
         .into_iter()
         .enumerate()
      {
         let original = format!("original {path}");
         fs::write(dir.path().join(path), &original).unwrap();
         originals.insert(i, original);
         sources.push(Source {
            path: path.into(),
            kind: crate::FileKind::People,
            text: format!("updated {path}"),
         });
      }
      let error = write_changes(
         dir.path(),
         dir.path(),
         &sources,
         &originals,
         |file, text| match text {
            "updated third.toml" => Err(std::io::Error::other("write error")),
            "original third.toml" | "original second.toml" => {
               Err(std::io::Error::other("restore error"))
            }
            _ => replace(file, text),
         },
      )
      .unwrap_err();
      assert_eq!(
         fs::read_to_string(dir.path().join("first.toml")).unwrap(),
         "original first.toml"
      );
      let message = format!("{error:#}");
      for detail in [
         "third.toml",
         "write error",
         "failed to restore third.toml",
         "failed to restore second.toml",
      ] {
         assert!(message.contains(detail), "{message}");
      }
   }

   #[test]
   fn empty_override_array_before_a_root_field_keeps_its_comments_and_scope() {
      let book =
         "book = 24\noverrides = [ # chapters\n  # none yet\n]  # end\nwritten = '607 BCE'\n";
      let once = apply_chapter(book, 25, &check()).unwrap();
      for comment in ["# chapters", "  # none yet", "  # end"] {
         assert_eq!(once.matches(comment).count(), 1);
      }
      let root = DeTable::parse(&once).unwrap();
      assert_eq!(
         root.get_ref()["written"].get_ref().as_str(),
         Some("607 BCE")
      );
      assert_eq!(apply_chapter(&once, 25, &check()).unwrap(), once);
   }

   #[test]
   fn marks_only_the_entry_lines() {
      assert_eq!(
         apply(FILE, 6, &check()).unwrap(),
         FILE.replace(
            "review   = \"pending\" # was unsure",
            "review = \"checked\" # was unsure\nreviewedBy = \"Owner\""
         )
      );
   }

   #[test]
   fn inserts_after_the_id_when_missing() {
      assert_eq!(
         apply(FILE, 15, &check()).unwrap(),
         FILE.replace(
            "id = \"solomon\"",
            "id = \"solomon\"\nreview = \"checked\"\nreviewedBy = \"Owner\""
         )
      );
   }

   #[test]
   fn article_id_at_the_top_edits_only_root_fields() {
      let input = "\u{feff}id = 'why-607'\n[title]\nen = 'Study'\n";
      assert_eq!(
         apply(input, 1, &check()).unwrap(),
         input.replace(
            "[title]",
            "review = \"checked\"\nreviewedBy = \"Owner\"\n[title]"
         )
      );
   }

   #[test]
   fn is_idempotent() {
      let once = apply(FILE, 6, &check()).unwrap();
      assert_eq!(apply(&once, 6, &check()).unwrap(), once);
   }

   #[test]
   fn uncheck_sets_pending_and_removes_the_reviewer() {
      let original = "[[people]]\r\n  id = 'a'\r\n  reviewedBy = 'A # B'  # old\r\n  review = 'checked'   # keep";
      assert_eq!(
         apply(original, 2, &Action::Uncheck).unwrap(),
         "[[people]]\r\n  id = 'a'\r\n  review = \"pending\"   # keep"
      );
   }

   #[test]
   fn defaults_are_never_edited() {
      for action in [check(), Action::Uncheck] {
         assert!(
            apply(FILE, 6, &action)
               .unwrap()
               .starts_with(&FILE[..FILE.find("# Kings").unwrap()])
         );
      }
   }

   #[test]
   fn header_and_review_text_inside_multiline_strings_are_untouched() {
      let input = "[[people]]\r\n  id = 'a'\r\nnotes = '''\r\n[[people]]\r\nreview = 'pending'\r\n'''\r\n  review  = 'pending'  # state\r\n";
      assert_eq!(
         apply(input, 2, &check()).unwrap(),
         input.replace(
            "  review  = 'pending'  # state",
            "  review = \"checked\"  # state\r\n  reviewedBy = \"Owner\""
         )
      );
   }

   #[test]
   fn a_chapter_gets_its_own_override() {
      let book = "book = 1\n[[overrides]]\nchapters = '1-4'\nreview = 'pending'\n[[overrides]]\nchapters = 3\nverses = '1-3'\n";
      let expected = format!(
         "{book}\n[[overrides]]\nchapters = 3\nreview = \"checked\"\nreviewedBy = \"Owner\"\n"
      );
      assert_eq!(apply_chapter(book, 3, &check()).unwrap(), expected);
      for selector in ["3", "'3'", "[3]", "[\n  3,\n]", "'3–3'"] {
         let input = format!("{book}[[overrides]]\nchapters = {selector} # only three\n");
         let once = apply_chapter(&input, 3, &check()).unwrap();
         assert_eq!(
            once,
            format!("{input}review = \"checked\"\nreviewedBy = \"Owner\"\n")
         );
         assert_eq!(apply_chapter(&once, 3, &check()).unwrap(), once);
      }
   }
}
