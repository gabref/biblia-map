//! Serde shapes of the hand-edited YAML files: this module *is* the schema.
//!
//! The shapes are deliberately permissive where hand editing benefits (a field may hold a string
//! shorthand or a full object, one item or a list) and strict everywhere else: unknown fields are
//! rejected so a typo such as `refrsTo:` fails loudly instead of being ignored. Semantic checks
//! (dates, references between files, Bible references) live in `validate`.

use std::{fmt, marker::PhantomData};

use serde::{
   Deserialize, Deserializer,
   de::{self, MapAccess, SeqAccess, Visitor, value::MapAccessDeserializer},
};
use serde_saphyr::Spanned;

use crate::date::{Precision, Qualifier};

// ---------------------------------------------------------------------------------------------
// Shared helpers

/// A scalar (string or integer) or a list of scalars, read as strings.
///
/// `region: judah` and `region: [judah, egypt]` are both accepted; so are `chapters: 90` and
/// `refs: [24025001, Jer 26:1]`.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ScalarList(pub Vec<String>);

impl ScalarList {
   pub fn iter(&self) -> impl Iterator<Item = &str> {
      self.0.iter().map(String::as_str)
   }

   pub fn is_empty(&self) -> bool {
      self.0.is_empty()
   }
}

struct Scalar(String);

struct ScalarVisitor;

impl Visitor<'_> for ScalarVisitor {
   type Value = String;

   fn expecting(&self, formatter: &mut fmt::Formatter) -> fmt::Result {
      formatter.write_str("a string or a number")
   }

   fn visit_str<E: de::Error>(self, value: &str) -> Result<String, E> {
      Ok(value.to_string())
   }

   fn visit_i64<E: de::Error>(self, value: i64) -> Result<String, E> {
      Ok(value.to_string())
   }

   fn visit_u64<E: de::Error>(self, value: u64) -> Result<String, E> {
      Ok(value.to_string())
   }
}

impl<'de> Deserialize<'de> for Scalar {
   fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
      deserializer.deserialize_any(ScalarVisitor).map(Scalar)
   }
}

impl<'de> Deserialize<'de> for ScalarList {
   fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
      struct ListVisitor;

      impl<'de> Visitor<'de> for ListVisitor {
         type Value = ScalarList;

         fn expecting(&self, formatter: &mut fmt::Formatter) -> fmt::Result {
            formatter.write_str("a value or a list of values")
         }

         fn visit_str<E: de::Error>(self, value: &str) -> Result<ScalarList, E> {
            Ok(ScalarList(vec![value.to_string()]))
         }

         fn visit_i64<E: de::Error>(self, value: i64) -> Result<ScalarList, E> {
            Ok(ScalarList(vec![value.to_string()]))
         }

         fn visit_u64<E: de::Error>(self, value: u64) -> Result<ScalarList, E> {
            Ok(ScalarList(vec![value.to_string()]))
         }

         fn visit_unit<E: de::Error>(self) -> Result<ScalarList, E> {
            Ok(ScalarList::default())
         }

         fn visit_none<E: de::Error>(self) -> Result<ScalarList, E> {
            Ok(ScalarList::default())
         }

         fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<ScalarList, A::Error> {
            let mut values = Vec::new();

            while let Some(Scalar(value)) = seq.next_element()? {
               values.push(value);
            }

            Ok(ScalarList(values))
         }
      }

      deserializer.deserialize_any(ListVisitor)
   }
}

/// Either a string shorthand or the full object form `T`.
#[derive(Debug, Clone, PartialEq)]
pub enum StrOr<T> {
   Str(String),
   Obj(T),
}

impl<'de, T: Deserialize<'de>> Deserialize<'de> for StrOr<T> {
   fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
      struct StrOrVisitor<T>(PhantomData<T>);

      impl<'de, T: Deserialize<'de>> Visitor<'de> for StrOrVisitor<T> {
         type Value = StrOr<T>;

         fn expecting(&self, formatter: &mut fmt::Formatter) -> fmt::Result {
            formatter.write_str("a string or a mapping")
         }

         fn visit_str<E: de::Error>(self, value: &str) -> Result<StrOr<T>, E> {
            Ok(StrOr::Str(value.to_string()))
         }

         fn visit_i64<E: de::Error>(self, value: i64) -> Result<StrOr<T>, E> {
            Ok(StrOr::Str(value.to_string()))
         }

         fn visit_u64<E: de::Error>(self, value: u64) -> Result<StrOr<T>, E> {
            Ok(StrOr::Str(value.to_string()))
         }

         fn visit_map<A: MapAccess<'de>>(self, map: A) -> Result<StrOr<T>, A::Error> {
            T::deserialize(MapAccessDeserializer::new(map)).map(StrOr::Obj)
         }
      }

      deserializer.deserialize_any(StrOrVisitor(PhantomData))
   }
}

/// How sure we are of an assertion.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Confidence {
   /// Stated in Scripture or in a JW reference work, and checked there.
   High,
   /// Derived from stated data (e.g. counting regnal years) or the usual JW reading.
   Medium,
   /// An estimate, one of several views, or a guess.
   Low,
   /// Typed from memory and not yet checked against a source.
   Unverified,
}

/// Bilingual text: `{ en: ..., it: ... }`, or a plain string (English).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TextObj {
   pub en: Option<String>,
   pub it: Option<String>,
}

pub type Text = StrOr<TextObj>;

/// Date in object form. Exactly one of `year`, `between` or `from`/`to` is used.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WhenObj {
   /// `607 BCE`, `c. 1450 BCE` …
   pub year: Option<String>,
   /// `[60 CE, 65 CE]`: some time in this window.
   pub between: Option<Vec<String>>,
   pub qualifier: Option<Qualifier>,
   pub precision: Option<Precision>,
   /// Start of a period (an instant); omit for "unknown/open start".
   pub from: Option<Box<When>>,
   /// End of a period (an instant); omit for "unknown/open end".
   pub to: Option<Box<When>>,
   /// "4th year of Jehoiakim", "1 month" …
   pub label: Option<Text>,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: ScalarList,
   pub notes: Option<String>,
}

/// A date: string shorthand (`607 BCE`, `1657-1512 BCE`, `between 60 and 65 CE`) or object.
pub type When = StrOr<WhenObj>;

// ---------------------------------------------------------------------------------------------
// Files

/// Values applied to every entry of a file that does not set them itself.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Defaults {
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: ScalarList,
}

/// `regions/*.yaml`
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RegionsFile {
   #[serde(default)]
   pub defaults: Defaults,
   #[serde(default)]
   pub notes: Option<String>,
   pub regions: Vec<Region>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Region {
   pub id: Spanned<String>,
   pub name: Text,
   pub parent: Option<String>,
   pub lat: Option<f64>,
   pub lon: Option<f64>,
   #[serde(default)]
   pub aliases: ScalarList,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: ScalarList,
   pub notes: Option<String>,
}

/// `people/*.yaml`
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PeopleFile {
   #[serde(default)]
   pub defaults: Defaults,
   #[serde(default)]
   pub notes: Option<String>,
   pub people: Vec<Person>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Person {
   pub id: Spanned<String>,
   pub name: Text,
   #[serde(default)]
   pub aliases: ScalarList,
   pub born: Option<When>,
   pub died: Option<When>,
   /// Region the people lane groups this person under; defaults to the longest period's region.
   #[serde(default)]
   pub region: ScalarList,
   #[serde(default)]
   pub periods: Vec<Period>,
   #[serde(default)]
   pub parents: ScalarList,
   #[serde(default)]
   pub spouses: ScalarList,
   #[serde(default)]
   pub refs: ScalarList,
   #[serde(default)]
   pub tags: ScalarList,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: ScalarList,
   pub notes: Option<String>,
}

/// What a person was doing during a period.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
   Lived,
   Reigned,
   Judged,
   Prophesied,
   Served,
   Ministered,
   Exiled,
   Travelled,
}

/// A stretch of a life spent in one place (or in one office).
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Period {
   pub region: ScalarList,
   pub when: When,
   pub role: Option<Role>,
   pub label: Option<Text>,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: ScalarList,
   pub notes: Option<String>,
}

/// `events/*.yaml`
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EventsFile {
   #[serde(default)]
   pub defaults: Defaults,
   #[serde(default)]
   pub notes: Option<String>,
   pub events: Vec<Event>,
}

/// Bible events, or (later) world history.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Scope {
   #[default]
   Bible,
   World,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Event {
   pub id: Spanned<String>,
   pub title: Text,
   pub when: When,
   #[serde(default)]
   pub region: ScalarList,
   #[serde(default)]
   pub people: ScalarList,
   #[serde(default)]
   pub refs: ScalarList,
   #[serde(default)]
   pub tags: ScalarList,
   #[serde(default)]
   pub scope: Scope,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: ScalarList,
   pub notes: Option<String>,
}

/// `writings/NN-slug.yaml`: one Bible book.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct WritingFile {
   #[serde(default)]
   pub defaults: Defaults,
   pub book: Spanned<u8>,
   #[serde(default)]
   pub writers: Vec<Writer>,
   pub writers_label: Option<Text>,
   pub place: Option<Place>,
   pub written: Option<When>,
   pub refers_to: Option<Vec<RefersTo>>,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: ScalarList,
   pub notes: Option<String>,
   #[serde(default)]
   pub overrides: Vec<Override>,
}

/// Chapter-level (or chapter-range) override of the book defaults.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Override {
   /// `90`, `"1-41"`, `[3, 51, "120-134"]`
   pub chapters: Spanned<ScalarList>,
   pub writers: Option<Vec<Writer>>,
   pub writers_label: Option<Text>,
   pub place: Option<Place>,
   pub written: Option<When>,
   pub refers_to: Option<Vec<RefersTo>>,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: ScalarList,
   pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WriterObj {
   pub person: String,
   pub confidence: Option<Confidence>,
   pub notes: Option<String>,
}

/// `moses`, or `{ person: moses, confidence: low }`.
pub type Writer = StrOr<WriterObj>;

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PlaceObj {
   pub region: ScalarList,
   pub name: Option<Text>,
   pub confidence: Option<Confidence>,
   pub notes: Option<String>,
}

/// `judah`, or `{ region: [judah, egypt], name: { en: ..., it: ... }, confidence: low }`.
pub type Place = StrOr<PlaceObj>;

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RefersToObj {
   pub event: Option<String>,
   pub when: Option<When>,
   #[serde(default)]
   pub region: ScalarList,
   pub label: Option<Text>,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: ScalarList,
   pub notes: Option<String>,
}

/// An event id, or `{ event: ... }`, or `{ when: ..., region: ... }`.
pub type RefersTo = StrOr<RefersToObj>;
