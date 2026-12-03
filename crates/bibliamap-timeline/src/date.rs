//! Year parsing for the Timeline data.
//!
//! Source files spell every year with an explicit era (`"607 BCE"`, `"29 CE"`), never with a
//! sign, so a hand-edited year can never be off by one: there is no year 0 to type. Parsed years
//! are **astronomical** integers (1 BCE = 0, 2 BCE = -1, 607 BCE = -606, 1 CE = 1), which is what
//! the frontend needs to subtract years: 607 BCE → 537 BCE is `-536 - -606 = 70` years, and
//! 2 BCE → 29 CE is `29 - -1 = 30` years.
//!
//! Grammar (case-insensitive, see `docs/timeline/data-model.md`):
//!
//! ```text
//! year     = N era                       607 BCE · 29 CE · 607 a.E.V. · 33 E.V.
//! instant  = [qualifier] year            c. 1450 BCE · before 1000 BCE · after 443 BCE
//!          | "between" year "and" year   between 60 and 65 CE
//! span     = instant sep instant         1657-1512 BCE · c. 1450 BCE - c. 1120 BCE · 2 BCE-33 CE
//! sep      = "-" | "–" | "—" | " to "
//! ```
//!
//! The first year of a span or `between` may omit its era: it then takes the era of the second.

use std::fmt;

use serde::Deserialize;

/// How a single year should be read.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Qualifier {
   /// The year itself.
   #[default]
   Exact,
   /// About that year (`c.` in the NWT tables).
   Circa,
   /// Before that year (`b.`); no earliest bound.
   Before,
   /// After that year (`a.`); no latest bound.
   After,
   /// Some time between two years (window); produced by `between A and B`.
   Between,
}

/// How finely the year is known. Only affects rendering (how wide the fuzz is drawn).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Precision {
   #[default]
   Year,
   Decade,
   Century,
}

/// One moment in time, possibly fuzzy. Years are astronomical (see module docs).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Instant {
   /// Earliest possible year, `None` when open (e.g. `before 1000 BCE`).
   pub lo: Option<i32>,
   /// Latest possible year, `None` when open (e.g. `after 443 BCE`).
   pub hi: Option<i32>,
   pub qualifier: Qualifier,
   pub precision: Precision,
}

impl Instant {
   pub fn year(year: i32, qualifier: Qualifier) -> Self {
      let (lo, hi) = match qualifier {
         Qualifier::Before => (None, Some(year)),
         Qualifier::After => (Some(year), None),
         _ => (Some(year), Some(year)),
      };

      Self {
         lo,
         hi,
         qualifier,
         precision: Precision::Year,
      }
   }

   /// Earliest year we can put a number on.
   pub fn earliest(&self) -> Option<i32> {
      self.lo.or(self.hi)
   }

   /// Latest year we can put a number on.
   pub fn latest(&self) -> Option<i32> {
      self.hi.or(self.lo)
   }
}

/// A date-ish value: either one (fuzzy) moment, or a period with optional open ends.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum When {
   Instant(Instant),
   Span {
      from: Option<Instant>,
      to: Option<Instant>,
   },
}

impl When {
   pub fn earliest(&self) -> Option<i32> {
      match self {
         When::Instant(instant) => instant.earliest(),
         When::Span { from, to } => from
            .and_then(|from| from.earliest())
            .or_else(|| to.and_then(|to| to.earliest())),
      }
   }

   pub fn latest(&self) -> Option<i32> {
      match self {
         When::Instant(instant) => instant.latest(),
         When::Span { from, to } => to
            .and_then(|to| to.latest())
            .or_else(|| from.and_then(|from| from.latest())),
      }
   }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Era {
   BCE,
   CE,
}

/// Highest year number accepted in either era; anything larger is a typo.
pub const MAX_YEAR: u32 = 9999;

/// Converts an era year to an astronomical year. `year` must be >= 1.
pub fn to_astronomical(year: u32, era: Era) -> i32 {
   let year = i32::try_from(year).expect("year is bounded by MAX_YEAR");

   match era {
      Era::BCE => 1 - year,
      Era::CE => year,
   }
}

/// Formats an astronomical year back to the source spelling (`-606` → `607 BCE`).
pub struct DisplayYear(pub i32);

impl fmt::Display for DisplayYear {
   fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
      if self.0 <= 0 {
         write!(formatter, "{} BCE", 1 - self.0)
      } else {
         write!(formatter, "{} CE", self.0)
      }
   }
}

fn parse_era(token: &str) -> Option<Era> {
   let key: String = token
      .chars()
      .filter(|character| !matches!(character, '.' | ' '))
      .flat_map(char::to_lowercase)
      .collect();

   match key.as_str() {
      // English (NWT: B.C.E.), plain BC, Italian (TNM: a.E.V.) and a.C.
      "bce" | "bc" | "aev" | "ac" => Some(Era::BCE),
      "ce" | "ad" | "ev" | "dc" => Some(Era::CE),
      _ => None,
   }
}

/// Qualifier prefixes, longest first so `circa` wins over `c.`.
const QUALIFIER_PREFIXES: [(&str, Qualifier); 13] = [
   ("prima dell'", Qualifier::Before),
   ("prima del ", Qualifier::Before),
   ("dopo l'", Qualifier::After),
   ("dopo il ", Qualifier::After),
   ("before ", Qualifier::Before),
   ("after ", Qualifier::After),
   ("circa ", Qualifier::Circa),
   ("ca.", Qualifier::Circa),
   ("ca ", Qualifier::Circa),
   ("c.", Qualifier::Circa),
   ("~", Qualifier::Circa),
   ("b.", Qualifier::Before),
   ("a.", Qualifier::After),
];

/// Strips an optional qualifier prefix.
fn split_qualifier(text: &str) -> (Qualifier, &str) {
   // ASCII lowercasing keeps byte offsets valid in `text`.
   let lower = text.to_ascii_lowercase();

   for (prefix, qualifier) in QUALIFIER_PREFIXES {
      if lower.starts_with(prefix) {
         return (qualifier, text[prefix.len()..].trim_start());
      }
   }

   (Qualifier::Exact, text)
}

/// Parses `N [era]` into the year number and its era (if written).
fn parse_bare_year(text: &str) -> Result<(u32, Option<Era>), String> {
   let text = text.trim();
   let digits_end = text
      .find(|character: char| !character.is_ascii_digit())
      .unwrap_or(text.len());

   if digits_end == 0 {
      return Err(format!(
         "`{text}` is not a year; write it like `607 BCE` or `29 CE`"
      ));
   }

   let year: u32 = text[..digits_end]
      .parse()
      .map_err(|_| format!("`{text}`: year is too large"))?;
   let rest = text[digits_end..].trim();

   if year == 0 {
      return Err(format!(
         "`{text}`: there is no year 0 (1 BCE is followed by 1 CE)"
      ));
   }

   if year > MAX_YEAR {
      return Err(format!("`{text}`: year {year} is out of range"));
   }

   if rest.is_empty() {
      return Ok((year, None));
   }

   parse_era(rest)
      .map(|era| (year, Some(era)))
      .ok_or_else(|| format!("`{text}`: unknown era `{rest}` (use BCE or CE)"))
}

/// Parses a single year that must carry its era, e.g. `607 BCE`. Returns an astronomical year.
pub fn parse_year(text: &str) -> Result<i32, String> {
   match parse_bare_year(text)? {
      (year, Some(era)) => Ok(to_astronomical(year, era)),
      (_, None) => Err(missing_era(text)),
   }
}

fn missing_era(text: &str) -> String {
   format!(
      "`{}` has no era: write `{} BCE` or `{} CE`",
      text.trim(),
      text.trim(),
      text.trim()
   )
}

/// An instant whose era may still be missing (first half of a span).
struct LooseInstant {
   qualifier: Qualifier,
   year: u32,
   era: Option<Era>,
}

fn parse_loose_instant(text: &str) -> Result<LooseInstant, String> {
   let (qualifier, rest) = split_qualifier(text.trim());
   let (year, era) = parse_bare_year(rest)?;

   Ok(LooseInstant {
      qualifier,
      year,
      era,
   })
}

impl LooseInstant {
   fn resolve(self, fallback: Option<Era>, original: &str) -> Result<Instant, String> {
      let era = self.era.or(fallback).ok_or_else(|| missing_era(original))?;

      Ok(Instant::year(
         to_astronomical(self.year, era),
         self.qualifier,
      ))
   }
}

/// Parses a single instant such as `c. 1450 BCE` or `between 60 and 65 CE`.
pub fn parse_instant(text: &str) -> Result<Instant, String> {
   match parse_when(text)? {
      When::Instant(instant) => Ok(instant),
      When::Span { .. } => Err(format!(
         "`{}` is a period; a single moment is expected here",
         text.trim()
      )),
   }
}

/// Finds the earliest span separator.
fn find_separator(text: &str) -> Option<(usize, usize)> {
   let lower = text.to_ascii_lowercase();
   let mut best: Option<(usize, usize)> = None;

   for separator in [" to ", "–", "—", "-"] {
      if let Some(index) = lower.find(separator)
         && best.is_none_or(|(current, _)| index < current)
      {
         best = Some((index, separator.len()));
      }
   }

   best
}

/// Parses any date string: an instant, a `between` window or a span.
pub fn parse_when(text: &str) -> Result<When, String> {
   let trimmed = text.trim();

   if trimmed.is_empty() {
      return Err("empty date".to_string());
   }

   let lower = trimmed.to_ascii_lowercase();

   if let Some(rest) = lower.strip_prefix("between ") {
      let offset = trimmed.len() - rest.len();
      let Some(and) = rest.find(" and ") else {
         return Err(format!(
            "`{trimmed}`: write `between <year> and <year> <era>`"
         ));
      };
      let first = &trimmed[offset..offset + and];
      let second = &trimmed[offset + and + " and ".len()..];

      return between(first, second, trimmed).map(When::Instant);
   }

   if let Some((index, length)) = find_separator(trimmed) {
      let first = trimmed[..index].trim();
      let second = trimmed[index + length..].trim();

      if first.is_empty() || second.is_empty() {
         return Err(format!("`{trimmed}`: a period needs a year on both sides"));
      }

      let to = parse_loose_instant(second)?;
      let to_era = to.era;
      let to = to.resolve(None, second)?;
      let from = parse_loose_instant(first)?.resolve(to_era, first)?;

      return Ok(When::Span {
         from: Some(from),
         to: Some(to),
      });
   }

   parse_loose_instant(trimmed)?
      .resolve(None, trimmed)
      .map(When::Instant)
}

/// Builds a `between` window, the first year inheriting the era of the second.
pub fn between(first: &str, second: &str, original: &str) -> Result<Instant, String> {
   let last = parse_loose_instant(second)?;
   let first = parse_loose_instant(first)?;

   if first.qualifier != Qualifier::Exact || last.qualifier != Qualifier::Exact {
      return Err(format!(
         "`{original}`: the years of a `between` window take no qualifier"
      ));
   }

   let last_era = last.era;
   let hi = last.resolve(None, second)?.lo;
   let lo = first.resolve(last_era, original)?.lo;

   Ok(Instant {
      lo,
      hi,
      qualifier: Qualifier::Between,
      precision: Precision::Year,
   })
}

/// Checks the internal order of a parsed value; returns a message when it is reversed.
pub fn check_order(when: &When) -> Result<(), String> {
   match when {
      When::Instant(instant) => check_instant_order(instant),
      When::Span { from, to } => {
         if let Some(from) = from {
            check_instant_order(from)?;
         }

         if let Some(to) = to {
            check_instant_order(to)?;
         }

         // Compare only bounds that exist: `before 600 BCE - 650 BCE` is fine (the start may be
         // any year before 600), `after 600 BCE - 650 BCE` is not.
         if let (Some(start), Some(end)) = (from.and_then(|from| from.lo), to.and_then(|to| to.hi))
            && start > end
         {
            return Err(format!(
               "period starts ({}) after it ends ({})",
               DisplayYear(start),
               DisplayYear(end)
            ));
         }

         Ok(())
      }
   }
}

fn check_instant_order(instant: &Instant) -> Result<(), String> {
   if let (Some(lo), Some(hi)) = (instant.lo, instant.hi)
      && lo > hi
   {
      return Err(format!(
         "window starts ({}) after it ends ({})",
         DisplayYear(lo),
         DisplayYear(hi)
      ));
   }

   Ok(())
}

#[cfg(test)]
mod tests {
   use super::*;

   fn instant(text: &str) -> Instant {
      parse_instant(text).unwrap_or_else(|error| panic!("{text}: {error}"))
   }

   #[test]
   fn converts_eras_to_astronomical_years() {
      assert_eq!(parse_year("1 BCE"), Ok(0));
      assert_eq!(parse_year("2 BCE"), Ok(-1));
      assert_eq!(parse_year("607 BCE"), Ok(-606));
      assert_eq!(parse_year("1 CE"), Ok(1));
      assert_eq!(parse_year("29 C.E."), Ok(29));
      assert_eq!(parse_year("1513 B.C.E."), Ok(-1512));
      assert_eq!(parse_year("607 a.E.V."), Ok(-606));
      assert_eq!(parse_year("33 E.V."), Ok(33));
   }

   #[test]
   fn seventy_years_and_thirty_years_come_out_right() {
      let fall = parse_year("607 BCE").unwrap();
      let return_ = parse_year("537 BCE").unwrap();
      assert_eq!(return_ - fall, 70);

      let birth = parse_year("2 BCE").unwrap();
      let baptism = parse_year("29 CE").unwrap();
      assert_eq!(baptism - birth, 30);
   }

   #[test]
   fn rejects_year_zero_missing_era_and_garbage() {
      assert!(parse_year("0 BCE").unwrap_err().contains("no year 0"));
      assert!(parse_year("0 CE").is_err());
      assert!(parse_year("607").unwrap_err().contains("no era"));
      assert!(parse_year("607 BC E").is_ok());
      assert!(parse_year("607 XYZ").unwrap_err().contains("unknown era"));
      assert!(parse_year("BCE").is_err());
      assert!(parse_year("99999 BCE").is_err());
   }

   #[test]
   fn parses_qualifiers() {
      assert_eq!(instant("c. 1450 BCE").qualifier, Qualifier::Circa);
      assert_eq!(instant("ca. 1450 a.E.V.").qualifier, Qualifier::Circa);

      let before = instant("b. 1000 BCE");
      assert_eq!(before.qualifier, Qualifier::Before);
      assert_eq!((before.lo, before.hi), (None, Some(-999)));

      let after = instant("after 443 BCE");
      assert_eq!((after.lo, after.hi), (Some(-442), None));
      assert_eq!(instant("dopo il 443 a.E.V.").qualifier, Qualifier::After);
      assert_eq!(instant("prima del 62 E.V.").qualifier, Qualifier::Before);
   }

   #[test]
   fn parses_spans_with_era_inheritance() {
      let When::Span { from, to } = parse_when("1657-1512 BCE").unwrap() else {
         panic!("expected a span");
      };
      assert_eq!(from.unwrap().lo, Some(-1656));
      assert_eq!(to.unwrap().lo, Some(-1511));

      let When::Span { from, to } = parse_when("2 BCE – 33 CE").unwrap() else {
         panic!("expected a span");
      };
      assert_eq!(from.unwrap().lo, Some(-1));
      assert_eq!(to.unwrap().lo, Some(33));

      let When::Span { from, to } = parse_when("c. 1450 BCE to c. 1120 BCE").unwrap() else {
         panic!("expected a span");
      };
      assert_eq!(from.unwrap().qualifier, Qualifier::Circa);
      assert_eq!(to.unwrap().qualifier, Qualifier::Circa);

      assert!(parse_when("1657-1512").unwrap_err().contains("no era"));
      assert!(parse_when("1657 BCE-").is_err());
   }

   #[test]
   fn parses_between_windows() {
      let window = instant("between 60 and 65 CE");
      assert_eq!(window.qualifier, Qualifier::Between);
      assert_eq!((window.lo, window.hi), (Some(60), Some(65)));
      assert!(parse_when("between c. 60 and 65 CE").is_err());
      assert!(check_order(&parse_when("between 65 and 60 CE").unwrap()).is_err());
   }

   #[test]
   fn detects_reversed_periods() {
      assert!(check_order(&parse_when("1512-1657 BCE").unwrap()).is_err());
      assert!(check_order(&parse_when("1657-1512 BCE").unwrap()).is_ok());
      assert!(check_order(&parse_when("33 CE - 2 BCE").unwrap()).is_err());
      // Open-ended qualifiers only compare the bounds that exist.
      assert!(check_order(&parse_when("after 600 BCE - 650 BCE").unwrap()).is_err());
      assert!(check_order(&parse_when("before 600 BCE - 650 BCE").unwrap()).is_ok());
   }

   #[test]
   fn displays_years_back_in_source_form() {
      assert_eq!(DisplayYear(-606).to_string(), "607 BCE");
      assert_eq!(DisplayYear(0).to_string(), "1 BCE");
      assert_eq!(DisplayYear(29).to_string(), "29 CE");
   }
}
