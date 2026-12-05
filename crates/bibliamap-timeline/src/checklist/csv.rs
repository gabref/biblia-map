//! UTF-8 checklist CSV, with physical source lines for diagnostics.
use std::{iter::Peekable, str::Chars};

pub const HEADER: &str =
   "id,name_en,name_it,name_pt,kind,first_ref,other_refs,what,needs_check,entry";

#[derive(Debug)]
pub struct Record {
   pub line: u64,
   pub cells: Vec<String>,
}

type CsvError = (u64, String);

struct Reader<'a> {
   chars: Peekable<Chars<'a>>,
   line: u64,
}

impl<'a> Reader<'a> {
   fn new(text: &'a str) -> Self {
      Self {
         chars: text
            .strip_prefix('\u{feff}')
            .unwrap_or(text)
            .chars()
            .peekable(),
         line: 1,
      }
   }

   fn field(&mut self) -> Result<String, CsvError> {
      let mut field = String::new();
      if self.chars.next_if_eq(&'"').is_some() {
         let opening = self.line;
         while let Some(c) = self.chars.next() {
            if c == '"' && self.chars.next_if_eq(&'"').is_none() {
               return Ok(field);
            }
            if c == '\n' {
               self.line += 1;
            }
            field.push(c);
         }
         return Err((opening, "unterminated quote".into()));
      }
      while let Some(c) = self
         .chars
         .next_if(|c| !matches!(c, ',' | '\r' | '\n' | '"'))
      {
         field.push(c);
      }
      Ok(field)
   }

   fn record(&mut self) -> Result<Record, CsvError> {
      let line = self.line;
      let mut cells = Vec::new();
      loop {
         cells.push(self.field()?);
         match self.chars.next() {
            Some(',') => continue,
            Some('\n') => self.line += 1,
            Some('\r') if self.chars.next_if_eq(&'\n').is_some() => self.line += 1,
            Some('\r') => return Err((self.line, "expected LF after CR".into())),
            Some(_) => return Err((self.line, "malformed quotes".into())),
            None => {}
         }
         return Ok(Record { line, cells });
      }
   }

   fn records(mut self) -> impl Iterator<Item = Result<Record, CsvError>> + 'a {
      std::iter::from_fn(move || self.chars.peek().is_some().then(|| self.record()))
   }
}

pub fn read(text: &str) -> Result<Vec<Record>, (u64, String)> {
   Reader::new(text).records().collect()
}

#[derive(Debug)]
pub struct Row {
   pub line: u64,
   pub id: String,
   pub name_en: String,
   pub name_it: String,
   pub name_pt: String,
   pub kind: String,
   pub first_ref: String,
   pub other_refs: Vec<String>,
   pub what: String,
   pub needs_check: String,
   pub entry: String,
}

pub fn rows(text: &str) -> (Vec<Row>, Vec<(u64, String)>) {
   let mut records = Reader::new(text).records();
   match records.next() {
      Some(Ok(header)) if header.cells.iter().eq(HEADER.split(',')) => {}
      Some(Err(error)) => return (Vec::new(), vec![error]),
      _ => return (Vec::new(), vec![(1, format!("header must be `{HEADER}`"))]),
   }

   let mut rows = Vec::new();
   let mut errors = Vec::new();
   for record in records {
      let Record { line, cells } = match record {
         Ok(record) => record,
         Err(error) => {
            errors.push(error);
            break;
         }
      };
      if cells.len() == 1 && cells[0].is_empty() {
         continue;
      }
      let n = cells.len();
      let Ok(
         [
            id,
            name_en,
            name_it,
            name_pt,
            kind,
            first_ref,
            other_refs,
            what,
            needs_check,
            entry,
         ],
      ) = <[String; 10]>::try_from(cells)
      else {
         errors.push((line, format!("row has {n} cells, expected 10")));
         continue;
      };
      rows.push(Row {
         line,
         id,
         name_en,
         name_it,
         name_pt,
         kind,
         first_ref,
         other_refs: other_refs
            .split(';')
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
            .collect(),
         what,
         needs_check,
         entry,
      });
   }
   (rows, errors)
}

pub(crate) fn list_name(path: &str) -> &str {
   let filename = path.rsplit('/').next().unwrap_or(path);
   filename.strip_suffix(".csv").unwrap_or(filename)
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn reads_quoted_cells_and_keeps_line_numbers() {
      let records =
         read("\u{feff}a,b\r\n\"x, y\",\"say \"\"hi\"\"\"\n\"two\r\nlines\",z\r\nlast,").unwrap();
      assert_eq!(records.len(), 4);
      assert_eq!(records[0].cells, ["a", "b"]);
      assert_eq!(records[1].cells, ["x, y", "say \"hi\""]);
      assert_eq!(records[2].cells, ["two\r\nlines", "z"]);
      assert_eq!(records[3].cells, ["last", ""]);
      assert_eq!((records[2].line, records[3].line), (3, 5));
   }

   #[test]
   fn an_unterminated_quote_names_its_line() {
      assert_eq!(read("a,\"b\nc\n").unwrap_err().0, 1);
      assert_eq!(read("\"a\nb\",\"c\nd").unwrap_err().0, 2);
   }

   #[test]
   fn rejects_malformed_fields() {
      for input in ["a\nb\"c", "a\n\"b\"c"] {
         assert_eq!(read(input).unwrap_err(), (2, "malformed quotes".into()));
      }
      assert!(read("a\rb").is_err());
   }

   #[test]
   fn skips_blank_records_and_preserves_later_line_numbers() {
      let (items, errors) = rows(&format!(
         "{HEADER}\r\n\r\nrow,\"two\nlines\",,,,,,,,\n\nshort,row\n"
      ));
      assert_eq!(items.len(), 1);
      assert_eq!(items[0].line, 3);
      assert_eq!(errors, [(6, "row has 2 cells, expected 10".into())]);
   }
}
