//! Bible references in Timeline files.
//!
//! A reference is written either as a verse id (`BBCCCVVV`, e.g. `24025001`), a range of verse
//! ids (`24025001-24025014`), or as a human reference (`Jer 25:1`, `Jer 25:1-14`, `Gen 11:26-25:10`,
//! `Ps 90`, `Gen 12-15`, `Jude 3`). Book names accept the full English name and the English or
//! Italian abbreviations from `bibliamap_core::aliases`.
//!
//! Parsed references are inclusive `(start, end)` verse ids. A whole chapter uses verse `000`:
//! `Ps 90` → `(19090000, 19090000)`, `Gen 12-15` → `(1012000, 1015000)`. Verse counts per chapter
//! are not known here, so verse numbers are only checked to be >= 1.

use std::{collections::HashMap, sync::OnceLock};

use bibliamap_core::{
   BOOKS, BookMetadata,
   aliases::{AliasLanguage, normalize_search_key},
   book_by_number,
};

/// Inclusive verse-id range; verse 0 means "the whole chapter".
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BibleRef {
   pub start: i32,
   pub end: i32,
}

fn book_index() -> &'static HashMap<String, u8> {
   static INDEX: OnceLock<HashMap<String, u8>> = OnceLock::new();

   INDEX.get_or_init(|| {
      let mut index = HashMap::new();

      // English first; Italian abbreviations only fill keys that are still free, so an Italian
      // abbreviation can never change what an English one means.
      for language in [AliasLanguage::English, AliasLanguage::Italian] {
         for book in &BOOKS {
            let mut keys = vec![book.name, book.short_name, book.slug];
            keys.extend(language.aliases(book.book_number));

            for key in keys {
               index
                  .entry(normalize_search_key(key))
                  .or_insert(book.book_number);
            }
         }
      }

      index
   })
}

/// Resolves a book name or abbreviation (`Jer`, `1 Sam.`, `Psalms`, `Ger.`) to its number.
pub fn resolve_book(name: &str) -> Option<u8> {
   book_index().get(&normalize_search_key(name)).copied()
}

/// Checks a book/chapter/verse triple and builds its verse id.
pub fn verse_id(book: u8, chapter: u16, verse: u16) -> Result<i32, String> {
   let metadata = book_by_number(book).ok_or_else(|| format!("book {book} does not exist"))?;
   check_chapter(metadata, chapter)?;

   if verse > 999 {
      return Err(format!("verse {verse} is out of range"));
   }

   Ok(i32::from(book) * 1_000_000 + i32::from(chapter) * 1_000 + i32::from(verse))
}

fn check_chapter(book: &BookMetadata, chapter: u16) -> Result<(), String> {
   if chapter == 0 || chapter > book.chapters {
      return Err(format!(
         "{} has chapters 1-{}, not {chapter}",
         book.name, book.chapters
      ));
   }

   Ok(())
}

fn split_verse_id(id: i64) -> Result<(u8, u16, u16), String> {
   if !(1_000_000..=66_999_999).contains(&id) {
      return Err(format!("{id} is not a BBCCCVVV verse id"));
   }

   let book = u8::try_from(id / 1_000_000).expect("bounded above");
   let chapter = u16::try_from((id / 1_000) % 1_000).expect("bounded above");
   let verse = u16::try_from(id % 1_000).expect("bounded above");

   Ok((book, chapter, verse))
}

fn parse_numeric_id(text: &str) -> Result<i32, String> {
   let id: i64 = text
      .parse()
      .map_err(|_| format!("`{text}` is not a verse id"))?;
   let (book, chapter, verse) = split_verse_id(id)?;

   if verse == 0 {
      return Err(format!(
         "`{text}`: numeric ids need a verse; write `{} {chapter}` for a whole chapter",
         book_by_number(book).map_or("<book>", |book| book.name)
      ));
   }

   verse_id(book, chapter, verse)
}

fn parse_number(text: &str, what: &str, original: &str) -> Result<u16, String> {
   text
      .trim()
      .parse::<u16>()
      .map_err(|_| format!("`{original}`: `{}` is not a {what} number", text.trim()))
}

/// Parses `C`, `C:V` into (chapter, verse?).
fn parse_point(text: &str, original: &str) -> Result<(u16, Option<u16>), String> {
   match text.split_once(':') {
      Some((chapter, verse)) => Ok((
         parse_number(chapter, "chapter", original)?,
         Some(parse_number(verse, "verse", original)?),
      )),
      None => Ok((parse_number(text, "chapter", original)?, None)),
   }
}

fn parse_human(text: &str) -> Result<BibleRef, String> {
   // The book part ends at the first digit that follows a letter ("1 Sam 3:4" → "1 Sam").
   let mut seen_letter = false;
   let mut split = None;

   for (index, character) in text.char_indices() {
      if character.is_alphabetic() {
         seen_letter = true;
      } else if character.is_ascii_digit() && seen_letter {
         split = Some(index);
         break;
      }
   }

   let Some(split) = split else {
      return Err(format!(
         "`{text}` is not a reference; write `Jer 25:1`, `Ps 90` or `24025001`"
      ));
   };
   let book_name = text[..split].trim();
   let numbers = text[split..].trim();
   let book_number =
      resolve_book(book_name).ok_or_else(|| format!("`{text}`: unknown book `{book_name}`"))?;
   let book = book_by_number(book_number).expect("resolved books exist");
   let (first, second) = match numbers.split_once(['-', '–']) {
      Some((first, second)) => (first.trim(), Some(second.trim())),
      None => (numbers, None),
   };

   // Single-chapter books are cited by verse only: `Jude 3`, `Obad 1-4`.
   if book.chapters == 1 && !numbers.contains(':') {
      let start = parse_number(first, "verse", text)?;
      let end = match second {
         Some(second) => parse_number(second, "verse", text)?,
         None => start,
      };

      return range(
         verse_id(book_number, 1, start.max(1))?,
         verse_id(book_number, 1, end.max(1))?,
         text,
      );
   }

   let (start_chapter, start_verse) = parse_point(first, text)?;

   let (end_chapter, end_verse) = match second {
      None => (start_chapter, start_verse),
      Some(second) => match (start_verse, parse_point(second, text)?) {
         // `Jer 25:1-14`: a bare number after a verse is a verse in the same chapter.
         (Some(_), (verse, None)) => (start_chapter, Some(verse)),
         (_, (chapter, verse)) => (chapter, verse),
      },
   };

   // `Gen 12-13:4` starts at verse 1 of chapter 12.
   let start_verse = match (start_verse, end_verse) {
      (None, Some(_)) => Some(1),
      (verse, _) => verse,
   };

   for verse in [start_verse, end_verse].into_iter().flatten() {
      if verse == 0 {
         return Err(format!("`{text}`: verses start at 1"));
      }
   }

   range(
      verse_id(book_number, start_chapter, start_verse.unwrap_or(0))?,
      verse_id(book_number, end_chapter, end_verse.unwrap_or(0))?,
      text,
   )
}

fn range(start: i32, end: i32, text: &str) -> Result<BibleRef, String> {
   if start > end {
      return Err(format!("`{text}`: the range ends before it starts"));
   }

   Ok(BibleRef { start, end })
}

/// Parses one reference string (see module docs).
pub fn parse_ref(text: &str) -> Result<BibleRef, String> {
   let text = text.trim();

   if text.is_empty() {
      return Err("empty reference".to_string());
   }

   if text.chars().all(|character| character.is_ascii_digit()) {
      let id = parse_numeric_id(text)?;
      return Ok(BibleRef { start: id, end: id });
   }

   if let Some((first, second)) = text.split_once('-')
      && first
         .trim()
         .chars()
         .all(|character| character.is_ascii_digit())
      && second
         .trim()
         .chars()
         .all(|character| character.is_ascii_digit())
      && !first.trim().is_empty()
   {
      let start = parse_numeric_id(first.trim())?;
      let end = parse_numeric_id(second.trim())?;

      if start / 1_000_000 != end / 1_000_000 {
         return Err(format!("`{text}`: a range must stay within one book"));
      }

      return range(start, end, text);
   }

   parse_human(text)
}

/// Parses a chapter selector entry such as `90`, `1-41` for a given book.
pub fn parse_chapter_range(book: u8, text: &str) -> Result<(u16, u16), String> {
   let metadata = book_by_number(book).ok_or_else(|| format!("book {book} does not exist"))?;
   let text = text.trim();
   let (start, end) = match text.split_once(['-', '–']) {
      Some((start, end)) => (
         parse_number(start, "chapter", text)?,
         parse_number(end, "chapter", text)?,
      ),
      None => {
         let chapter = parse_number(text, "chapter", text)?;
         (chapter, chapter)
      }
   };

   check_chapter(metadata, start)?;
   check_chapter(metadata, end)?;

   if start > end {
      return Err(format!("chapters `{text}` end before they start"));
   }

   Ok((start, end))
}

#[cfg(test)]
mod tests {
   use super::*;

   fn parsed(text: &str) -> (i32, i32) {
      let reference = parse_ref(text).unwrap_or_else(|error| panic!("{text}: {error}"));
      (reference.start, reference.end)
   }

   #[test]
   fn parses_human_references() {
      assert_eq!(parsed("Jer 25:1"), (24025001, 24025001));
      assert_eq!(parsed("Jer. 25:1-14"), (24025001, 24025014));
      assert_eq!(parsed("Gen 11:26-25:10"), (1011026, 1025010));
      assert_eq!(parsed("Ps 90"), (19090000, 19090000));
      assert_eq!(parsed("Psalms 120-134"), (19120000, 19134000));
      assert_eq!(parsed("Gen 12-13:4"), (1012001, 1013004));
      assert_eq!(parsed("1 Sam 3:4"), (9003004, 9003004));
      assert_eq!(parsed("2 Ki 25:1-21"), (12025001, 12025021));
      assert_eq!(parsed("Jude 3"), (65001003, 65001003));
      assert_eq!(parsed("Obad 1-4"), (31001001, 31001004));
      assert_eq!(parsed("Revelation 22:21"), (66022021, 66022021));
   }

   #[test]
   fn parses_numeric_ids() {
      assert_eq!(parsed("24025001"), (24025001, 24025001));
      assert_eq!(parsed("24025001-24025014"), (24025001, 24025014));
   }

   #[test]
   fn rejects_bad_references() {
      assert!(parse_ref("Gen 51:1").unwrap_err().contains("chapters 1-50"));
      assert!(parse_ref("Xyz 1:1").unwrap_err().contains("unknown book"));
      assert!(parse_ref("67001001").is_err());
      assert!(parse_ref("24025000").is_err());
      assert!(
         parse_ref("Jer 25:14-1")
            .unwrap_err()
            .contains("before it starts")
      );
      assert!(
         parse_ref("1001001-2001001")
            .unwrap_err()
            .contains("one book")
      );
      assert!(parse_ref("Gen 1:0").is_err());
      assert!(parse_ref("hello").is_err());
   }

   #[test]
   fn parses_chapter_selectors() {
      assert_eq!(parse_chapter_range(19, "90"), Ok((90, 90)));
      assert_eq!(parse_chapter_range(19, "1-41"), Ok((1, 41)));
      assert!(parse_chapter_range(19, "151").is_err());
      assert!(parse_chapter_range(24, "30-20").is_err());
      assert!(parse_chapter_range(24, "0").is_err());
   }
}
