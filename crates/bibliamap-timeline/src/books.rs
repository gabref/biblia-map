//! Stable URL pins and display names for Bible books and chapters.

use bibliamap_core::{BOOKS, book_by_number};

pub const NAMES_IT: [&str; 66] = [
   "Genesi",
   "Esodo",
   "Levitico",
   "Numeri",
   "Deuteronomio",
   "Giosuè",
   "Giudici",
   "Rut",
   "1 Samuele",
   "2 Samuele",
   "1 Re",
   "2 Re",
   "1 Cronache",
   "2 Cronache",
   "Esdra",
   "Neemia",
   "Ester",
   "Giobbe",
   "Salmi",
   "Proverbi",
   "Ecclesiaste",
   "Cantico dei Cantici",
   "Isaia",
   "Geremia",
   "Lamentazioni",
   "Ezechiele",
   "Daniele",
   "Osea",
   "Gioele",
   "Amos",
   "Abdia",
   "Giona",
   "Michea",
   "Naum",
   "Abacuc",
   "Sofonia",
   "Aggeo",
   "Zaccaria",
   "Malachia",
   "Matteo",
   "Marco",
   "Luca",
   "Giovanni",
   "Atti",
   "Romani",
   "1 Corinti",
   "2 Corinti",
   "Galati",
   "Efesini",
   "Filippesi",
   "Colossesi",
   "1 Tessalonicesi",
   "2 Tessalonicesi",
   "1 Timoteo",
   "2 Timoteo",
   "Tito",
   "Filemone",
   "Ebrei",
   "Giacomo",
   "1 Pietro",
   "2 Pietro",
   "1 Giovanni",
   "2 Giovanni",
   "3 Giovanni",
   "Giuda",
   "Rivelazione",
];

pub fn chapter_id(book: u8, chapter: u16) -> String {
   format!(
      "{}-{chapter}",
      book_by_number(book).expect("valid book number").slug
   )
}

pub fn parse_chapter_id(id: &str) -> Option<(u8, u16)> {
   let (slug, number) = id.rsplit_once('-')?;
   let book = BOOKS.iter().find(|book| book.slug == slug)?;
   let chapter = number.parse::<u16>().ok()?;
   ((1..=book.chapters).contains(&chapter) && number == chapter.to_string())
      .then_some((book.book_number, chapter))
}

pub fn book_name(book: u8) -> (String, String) {
   let metadata = book_by_number(book).expect("valid book number");
   (
      metadata.name.to_owned(),
      NAMES_IT[usize::from(book - 1)].to_owned(),
   )
}

pub fn chapter_name(book: u8, chapter: u16) -> (String, String) {
   let (en, it) = book_name(book);
   (format!("{en} {chapter}"), format!("{it} {chapter}"))
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn chapter_ids_use_the_english_slug() {
      assert_eq!(chapter_id(24, 25), "jeremiah-25");
      assert_eq!(chapter_id(9, 3), "1-samuel-3");
      assert_eq!(parse_chapter_id("song-of-solomon-2"), Some((22, 2)));
      for invalid in ["jeremiah-53", "jeremiah-0", "jeremiah-01", "jeremiah-+1"] {
         assert_eq!(parse_chapter_id(invalid), None);
      }
      assert_eq!(
         chapter_name(24, 25),
         ("Jeremiah 25".into(), "Geremia 25".into())
      );
   }

   #[test]
   fn italian_names_match_the_generated_dataset() {
      let books: Vec<serde_json::Value> = serde_json::from_str(include_str!(
         "../../../frontend/public/generated/nwtsty-i/books.json"
      ))
      .unwrap();
      assert_eq!(books.len(), NAMES_IT.len());
      for (i, book) in books.iter().enumerate() {
         assert_eq!(book["bookNumber"], i + 1);
         assert_eq!(book["name"], NAMES_IT[i]);
      }
   }
}
