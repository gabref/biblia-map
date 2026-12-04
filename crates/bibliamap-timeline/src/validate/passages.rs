use super::{At, Checker, Meta, raw};
use crate::bible_ref::{BibleRef, parse_ref, verse_id};

/// A citation and its location in the source file.
#[derive(Clone)]
pub(super) struct Cited {
   target: String,
   mode: raw::PassageMode,
   start: i32,
   end: i32,
   text: String,
   path: String,
   line: u64,
}

impl Cited {
   pub(super) fn new(
      target: &str,
      mode: raw::PassageMode,
      span: (i32, i32),
      text: &str,
      at: At,
   ) -> Self {
      Self {
         target: target.to_owned(),
         mode,
         start: span.0,
         end: span.1,
         text: text.to_owned(),
         path: at.path.to_owned(),
         line: at.line,
      }
   }
}

impl From<raw::Mode> for raw::PassageMode {
   fn from(mode: raw::Mode) -> Self {
      match mode {
         raw::Mode::Narrates => Self::Narrates,
         raw::Mode::Recalls => Self::Recalls,
         raw::Mode::Foretells => Self::Foretells,
      }
   }
}

/// Inclusive verse bounds, extending a chapter endpoint through its last possible verse.
pub(super) fn verse_span(reference: BibleRef) -> (i32, i32) {
   let end = if reference.end % 1_000 == 0 {
      reference.end + 999
   } else {
      reference.end
   };
   (reference.start, end)
}

/// Inclusive bounds for a validated chapter selector or section.
pub(super) fn writing_span(book: u8, chapters: (u16, u16), verses: (u16, u16)) -> (i32, i32) {
   (
      verse_id(book, chapters.0, verses.0).expect("validated writing range"),
      verse_id(book, chapters.1, verses.1).expect("validated writing range"),
   )
}

pub(super) fn record_chapter_refs(
   checker: &mut Checker,
   book: u8,
   chapter: u16,
   chapter_refs: &[Cited],
   mut sections: Vec<((u16, u16), &[Cited])>,
) {
   let mut record = |refs: &[Cited], first, last| {
      if refs.is_empty() || first > last {
         return;
      }
      let (start, end) = writing_span(book, (chapter, chapter), (first, last));
      for citation in refs {
         let start = start.max(citation.start);
         let end = end.min(citation.end);
         if start <= end {
            checker.referred.push(Cited {
               start,
               end,
               ..citation.clone()
            });
         }
      }
   };

   sections.sort_by_key(|(verses, _)| verses.0);
   let mut next = 1;
   for ((first, last), refs) in sections {
      record(chapter_refs, next, first - 1);
      record(refs, first, last);
      next = next.max(last + 1);
   }
   record(chapter_refs, next, 999);
}

pub(super) fn check_passages(
   checker: &mut Checker,
   at: At,
   id: &str,
   passages: &[raw::Passage],
   is_person: bool,
   meta: Meta,
) {
   for passage in passages {
      let mode = passage.mode.unwrap_or_default();
      if passage.refs.is_empty() {
         checker.error(at, format!("`{id}`: a `passages` item needs `refs`"));
      }
      if mode == raw::PassageMode::Speaks && !is_person {
         checker.error(
            at,
            format!("`{id}`: `mode = \"speaks\"` is only for people"),
         );
      }
      checker.check_optional_text(&passage.label, "passages label", at);
      checker.check_meta(
         meta,
         passage.confidence,
         &passage.sources,
         false,
         "passages",
         at,
      );
      for text in passage.refs.iter() {
         match parse_ref(text) {
            Ok(reference) => {
               checker
                  .listed
                  .push(Cited::new(id, mode, verse_span(reference), text, at))
            }
            Err(message) => checker.error(at, format!("bad Bible reference: {message}")),
         }
      }
   }
}

pub(super) fn check_passage_overlaps(checker: &mut Checker) {
   for listed in std::mem::take(&mut checker.listed) {
      if listed.mode == raw::PassageMode::Speaks {
         continue;
      }
      if let Some(referred) = checker.referred.iter().find(|other| {
         listed.target == other.target
            && listed.mode == other.mode
            && listed.start <= other.end
            && other.start <= listed.end
      }) {
         checker.warn(
            At {
               path: &listed.path,
               line: listed.line,
            },
            format!(
               "`{}` passages `{}` are also covered by a `refersTo` at {}:{}; keep one",
               listed.target, listed.text, referred.path, referred.line,
            ),
         );
      }
   }
}

#[cfg(test)]
mod tests {
   use super::super::tests::{check, has};
   use super::verse_span;
   use crate::{FileKind, bible_ref::parse_ref};

   const BARUCH: &str = r#"
[[people]]
id = "baruch"
name = { en = "Baruch", it = "Baruc" }
{passages}
"#;

   fn baruch(passages: &str, overrides: &str) -> (Vec<String>, Vec<String>) {
      let people = BARUCH.replace("{passages}", passages);
      let writing = format!("book = 24\nwriters = []\nwritten = \"580 BCE\"\n{overrides}");
      check(&[
         ("people/scribes.toml", FileKind::People, &people),
         ("writings/24-jeremiah.toml", FileKind::Writing, &writing),
      ])
   }

   #[test]
   fn a_whole_chapter_spans_all_its_verses() {
      assert_eq!(
         verse_span(parse_ref("Jer 36").unwrap()),
         (24_036_000, 24_036_999)
      );
      assert_eq!(
         verse_span(parse_ref("Jer 36:4-8").unwrap()),
         (24_036_004, 24_036_008)
      );
   }

   #[test]
   fn accepts_passages_on_people_and_events() {
      let (errors, warnings) = check(&[
         (
            "people/scribes.toml",
            FileKind::People,
            r#"
[[people]]
id = "baruch"
name = { en = "Baruch", it = "Baruc" }

[[people.passages]]
refs = ["Jer 45:1-5"]
mode = "recalls"

[[people.passages]]
refs = "Jer 36:15"
mode = "speaks"
label = { en = "Reads the roll aloud", it = "Legge il rotolo" }
"#,
         ),
         (
            "events/more.toml",
            FileKind::Events,
            r#"
[[events]]
id = "roll-burned"
title = { en = "The roll is burned", it = "Il rotolo viene bruciato" }
when = "624 BCE"
region = "judah"

[[events.passages]]
refs = "Jer 36:27-32"
"#,
         ),
      ]);
      assert!(errors.is_empty(), "{errors:?}");
      assert!(!has(&warnings, "passages"), "{warnings:?}");
   }

   #[test]
   fn rejects_bad_passages() {
      let (errors, _) = baruch("[[people.passages]]\nrefs = []\n", "");
      assert!(
         has(&errors, "`baruch`: a `passages` item needs `refs`"),
         "{errors:?}"
      );

      let (errors, _) = baruch("[[people.passages]]\nrefs = \"Jer 99:1\"\n", "");
      assert!(has(&errors, "bad Bible reference"), "{errors:?}");

      let (errors, _) = baruch(
         "[[people.passages]]\nrefs = \"Jer 36:4\"\nmode = \"quotes\"\n",
         "",
      );
      assert!(has(&errors, "unknown variant `quotes`"), "{errors:?}");

      let (errors, _) = check(&[(
         "events/more.toml",
         FileKind::Events,
         "[[events]]\nid = \"roll-burned\"\ntitle = { en = \"Roll\", it = \"Rotolo\" }\nwhen = \"624 BCE\"\nregion = \"judah\"\n\n[[events.passages]]\nrefs = \"Jer 36:27\"\nmode = \"speaks\"\n",
      )]);
      assert!(
         has(&errors, "`mode = \"speaks\"` is only for people"),
         "{errors:?}"
      );
   }

   #[test]
   fn warns_when_passages_repeat_a_refers_to() {
      let chapter = "[[overrides]]\nchapters = 36\nrefersTo = [{ person = \"baruch\" }]\n";
      let verses = "[[overrides]]\nchapters = 36\nrefersTo = [{ person = \"baruch\", refs = \"Jer 36:4-8\" }]\n";

      // Verses inside a chapter that a refersTo covers as a whole.
      let (_, warnings) = baruch("[[people.passages]]\nrefs = \"Jer 36:4-8\"\n", chapter);
      assert!(
         has(
            &warnings,
            "`baruch` passages `Jer 36:4-8` are also covered by a `refersTo`"
         ),
         "{warnings:?}"
      );

      // A whole chapter against verses of it.
      let (_, warnings) = baruch("[[people.passages]]\nrefs = \"Jer 36\"\n", verses);
      assert!(
         has(&warnings, "are also covered by a `refersTo`"),
         "{warnings:?}"
      );

      // Other verses, another mode, or `speaks`: nothing to say.
      for passages in [
         "[[people.passages]]\nrefs = \"Jer 36:10\"\n",
         "[[people.passages]]\nrefs = \"Jer 36:4-8\"\nmode = \"recalls\"\n",
         "[[people.passages]]\nrefs = \"Jer 36:4-8\"\nmode = \"speaks\"\n",
      ] {
         let (_, warnings) = baruch(passages, verses);
         assert!(!has(&warnings, "also covered"), "{passages}: {warnings:?}");
      }
   }

   #[test]
   fn a_refers_to_of_the_wrong_kind_is_not_compared_with_passages() {
      for refers_to in ["[\"baruch\"]", "[{ event = \"baruch\" }]"] {
         let (errors, warnings) = baruch(
            "[[people.passages]]\nrefs = \"Jer 36:4\"\n",
            &format!("[[overrides]]\nchapters = 36\nrefersTo = {refers_to}\n"),
         );
         assert!(has(&errors, "not a"), "{refers_to}: {errors:?}");
         assert!(!has(&warnings, "also covered"), "{refers_to}: {warnings:?}");
      }

      // An event named as a `person`, with a passage on the same verses.
      let (errors, warnings) = check(&[
         (
            "events/more.toml",
            FileKind::Events,
            "[[events]]\nid = \"roll-burned\"\ntitle = { en = \"Roll\", it = \"Rotolo\" }\nwhen = \"624 BCE\"\nregion = \"judah\"\n\n[[events.passages]]\nrefs = \"Jer 36:4\"\n",
         ),
         (
            "writings/24-jeremiah.toml",
            FileKind::Writing,
            "book = 24\nwriters = []\nwritten = \"580 BCE\"\n[[overrides]]\nchapters = 36\nrefersTo = [{ person = \"roll-burned\" }]\n",
         ),
      ]);
      assert!(
         has(&errors, "`roll-burned` is an event, not a person"),
         "{errors:?}"
      );
      assert!(!has(&warnings, "also covered"), "{warnings:?}");
   }

   #[test]
   fn implicit_refs_cover_only_selected_chapters_and_verses() {
      let writing = r#"
[[overrides]]
chapters = ["1-2", 4]
refersTo = [{ person = "baruch", mode = "recalls" }]

[[overrides]]
chapters = 5
verses = "7-9"
refersTo = [{ person = "baruch", mode = "recalls" }]
"#;
      let (errors, warnings) = baruch(
         r#"[[people.passages]]
refs = ["Jer 2:1", "Jer 3", "Jer 4:1", "Jer 5:6", "Jer 5:9", "Jer 5:10"]
mode = "recalls""#,
         writing,
      );
      assert!(errors.is_empty(), "{errors:?}");
      let overlaps: Vec<_> = warnings
         .iter()
         .filter(|w| w.contains("also covered"))
         .collect();
      assert_eq!(overlaps.len(), 3, "{warnings:?}");
      for reference in ["Jer 2:1", "Jer 4:1", "Jer 5:9"] {
         assert!(has(
            &warnings,
            &format!("passages `{reference}` are also covered")
         ));
      }
   }

   #[test]
   fn chapter_can_clear_book_refers_to() {
      check_event_cascade(
         r#"refersTo = ["roll-burned"]
[[overrides]]
chapters = 36
refersTo = []"#,
         "Jer 36:4",
         "Jer 35:2",
      );
   }

   #[test]
   fn section_can_replace_chapter_refers_to() {
      check_event_cascade(
         r#"[[overrides]]
chapters = 36
verses = "4-8"
refersTo = ["fall-of-jerusalem"]
[[overrides]]
chapters = 36
refersTo = ["roll-burned"]"#,
         "Jer 36:4",
         "Jer 36:9",
      );
   }

   fn check_event_cascade(writing: &str, replaced: &str, covered: &str) {
      let event = format!(
         r#"[[events]]
id = "roll-burned"
title = {{ en = "Roll", it = "Rotolo" }}
when = "624 BCE"
region = "judah"
[[events.passages]]
refs = ["{replaced}", "{covered}"]"#
      );
      let writing = format!("book = 24\nwritten = \"580 BCE\"\n{writing}");
      let (errors, warnings) = check(&[
         ("events/more.toml", FileKind::Events, &event),
         ("writings/24-jeremiah.toml", FileKind::Writing, &writing),
      ]);
      assert!(errors.is_empty(), "{errors:?}");
      assert!(
         !has(
            &warnings,
            &format!("passages `{replaced}` are also covered")
         ),
         "{warnings:?}"
      );
      assert!(
         has(&warnings, &format!("passages `{covered}` are also covered")),
         "{warnings:?}"
      );
   }

   #[test]
   fn repeated_event_reports_the_effective_refers_to_location() {
      let (errors, warnings) = check(&[
         (
            "events/more.toml",
            FileKind::Events,
            r#"[[events]]
id = "roll-burned"
title = { en = "Roll", it = "Rotolo" }
when = "624 BCE"
region = "judah"
[[events.passages]]
refs = ["Jer 52:34", "Jer 51:1", "Jer 52:3", "Lam 1"]"#,
         ),
         (
            "writings/24-jeremiah.toml",
            FileKind::Writing,
            r#"book = 24
written = "580 BCE"
refersTo = ["roll-burned"]
[[overrides]]
chapters = 52
refersTo = [{ event = "roll-burned", label = { en = "The scroll", it = "Il rotolo" } }]
[[overrides]]
chapters = 52
verses = "2-4"
refersTo = [{ event = "roll-burned" }]"#,
         ),
      ]);
      assert!(errors.is_empty(), "{errors:?}");
      let overlaps: Vec<_> = warnings
         .iter()
         .filter(|w| w.contains("also covered"))
         .collect();
      assert_eq!(overlaps.len(), 3, "{warnings:?}");
      for (reference, line) in [("Jer 52:34", 5), ("Jer 51:1", 1), ("Jer 52:3", 8)] {
         let expected = format!(
            "events/more.toml:2: `roll-burned` passages `{reference}` are also covered by a `refersTo` at writings/24-jeremiah.toml:{line}; keep one"
         );
         assert!(overlaps.contains(&&expected), "{warnings:?}");
      }
   }
}
