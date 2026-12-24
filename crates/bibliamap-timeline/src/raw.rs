//! Serde shapes of the hand-edited TOML files: this module *is* the schema.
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
use toml::Spanned;

use crate::date::{Precision, Qualifier};

// ---------------------------------------------------------------------------------------------
// Shared helpers

/// A scalar (string or integer) or a list of scalars, read as strings.
///
/// `region = "judah"` and `region = ["judah", "egypt"]` are both accepted; so are
/// `chapters = 90` and `refs = [24025001, "Jer 26:1"]`.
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

/// One string or integer, read as a string.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Scalar(pub String);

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

/// A citation, optionally linked to the page where the claim was checked.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Source {
   pub cite: String,
   pub url: Option<String>,
}

/// One citation or a list of citations. Each may be a string or a table.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Sources(pub Vec<Source>);

impl Sources {
   pub fn is_empty(&self) -> bool {
      self.0.is_empty()
   }
}

struct CitationVisitor;

impl<'de> Visitor<'de> for CitationVisitor {
   type Value = Source;

   fn expecting(&self, formatter: &mut fmt::Formatter) -> fmt::Result {
      formatter.write_str("a citation string or a source table")
   }

   fn visit_str<E: de::Error>(self, value: &str) -> Result<Source, E> {
      Ok(Source {
         cite: value.to_owned(),
         url: None,
      })
   }

   fn visit_map<A: MapAccess<'de>>(self, map: A) -> Result<Source, A::Error> {
      Source::deserialize(MapAccessDeserializer::new(map))
   }
}

// Each list element uses the same string and table forms as a single citation.
impl<'de> de::DeserializeSeed<'de> for CitationVisitor {
   type Value = Source;

   fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<Source, D::Error> {
      deserializer.deserialize_any(self)
   }
}

impl<'de> Deserialize<'de> for Sources {
   fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
      struct SourcesVisitor;

      impl<'de> Visitor<'de> for SourcesVisitor {
         type Value = Sources;

         fn expecting(&self, formatter: &mut fmt::Formatter) -> fmt::Result {
            formatter.write_str("a citation string, a source table or a list of either")
         }

         fn visit_str<E: de::Error>(self, value: &str) -> Result<Sources, E> {
            Ok(Sources(vec![CitationVisitor.visit_str(value)?]))
         }

         fn visit_map<A: MapAccess<'de>>(self, map: A) -> Result<Sources, A::Error> {
            Ok(Sources(vec![CitationVisitor.visit_map(map)?]))
         }

         fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Sources, A::Error> {
            let mut sources = Vec::new();
            while let Some(source) = seq.next_element_seed(CitationVisitor)? {
               sources.push(source);
            }
            Ok(Sources(sources))
         }
      }

      deserializer.deserialize_any(SourcesVisitor)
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
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Confidence {
   /// Directly stated in a permitted source opened and checked this session.
   High,
   /// Derived from stated data (e.g. counting regnal years) or the usual JW reading.
   Medium,
   /// An estimate, one of several views, or a guess.
   Low,
   /// Typed from memory and not yet checked against a source.
   Unverified,
}

/// Whether the project owner or a designated reviewer has checked an entry.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Review {
   #[default]
   Pending,
   Checked,
}

/// English and Italian text with an optional Portuguese translation, or English shorthand.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TextObj {
   pub en: Option<String>,
   pub it: Option<String>,
   pub pt: Option<String>,
}

pub type Text = StrOr<TextObj>;

/// Which chronology a date follows. Omitted = `jw`, the chronology of NWT/JW publications.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Chronology {
   #[default]
   Jw,
   /// Conventional secular dating (587 BCE for the fall of Jerusalem, Persian regnal years…).
   Secular,
}

/// How much an entry matters at a glance: decides what stays visible when zoomed out.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Importance {
   Major,
   #[default]
   Normal,
   Minor,
}

/// Bible history, or secular history shown on the World lane.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Scope {
   #[default]
   Bible,
   World,
}

/// Date in object form. Exactly one of `year`, `between` or `from`/`to` is used.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WhenObj {
   /// `607 BCE`, `c. 1450 BCE` …
   pub year: Option<String>,
   /// `["60 CE", "65 CE"]`: some time in this window.
   pub between: Option<Vec<String>>,
   pub qualifier: Option<Qualifier>,
   pub precision: Option<Precision>,
   /// Start of a period (an instant); omit for "unknown/open start".
   pub from: Option<Box<When>>,
   /// End of a period (an instant); omit for "unknown/open end".
   pub to: Option<Box<When>>,
   /// "4th year of Jehoiakim", "Nisan 14" …
   pub label: Option<Text>,
   /// Chronology this value follows (default `jw`).
   pub chronology: Option<Chronology>,
   /// Other datings of the same thing. The value above stays the preferred one (the one drawn);
   /// alternatives are kept with their own `chronology`, `sources` and `notes`.
   #[serde(default)]
   pub alternatives: Vec<When>,
   pub confidence: Option<Confidence>,
   /// Omitted inherits the containing record's sources; an empty list overrides them.
   pub sources: Option<Sources>,
   pub notes: Option<String>,
}

/// A date: string shorthand (`607 BCE`, `1657-1512 BCE`, `between 60 and 65 CE`) or object.
pub type When = StrOr<WhenObj>;

// ---------------------------------------------------------------------------------------------
// Files

/// Values applied to every entry of a file that does not set them itself.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Defaults {
   pub confidence: Option<Confidence>,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   #[serde(default)]
   pub sources: Sources,
   /// `world` for a file of secular history (`events/world/…`); people, events, groups and places only.
   pub scope: Option<Scope>,
}

/// `regions/*.toml`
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
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Region {
   pub id: Spanned<String>,
   /// Ids this entry had before a rename; kept so old links and pinned URLs still resolve.
   #[serde(default)]
   pub former_ids: ScalarList,
   pub name: Text,
   /// Shorter name for the chart's gutter and chips, e.g. "Samaria" for the northern kingdom's region.
   pub short: Option<Text>,
   pub parent: Option<String>,
   /// Map colour from the shared palette.
   pub color: Option<String>,
   pub lat: Option<f64>,
   pub lon: Option<f64>,
   #[serde(default)]
   pub aliases: ScalarList,
   pub confidence: Option<Confidence>,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   pub contributed_by: Option<Vec<String>>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// `places/*.toml`: points on the map, finer than regions.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PlacesFile {
   #[serde(default)]
   pub defaults: Defaults,
   #[serde(default)]
   pub notes: Option<String>,
   pub places: Vec<Place>,
}

/// What a place is; only affects its icon and whether it is labelled when zoomed out.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PlaceKind {
   /// Any settlement: city, town, village.
   #[default]
   City,
   Mountain,
   /// River, sea, lake, spring.
   Water,
   Island,
   /// A building or spot: the temple, a cave, a well.
   Site,
   /// A district smaller than a region: Goshen, the Plains of Moab.
   Area,
}

/// Present-day state of a historical place.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TodayState {
   Inhabited,
   Ruins,
   Unknown,
}

/// What occupies the site today.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Today {
   pub name: Option<Text>,
   pub state: Option<TodayState>,
}

/// A city, mountain, river or site. It belongs to exactly one region, which decides its lane.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Place {
   pub id: Spanned<String>,
   #[serde(default)]
   pub former_ids: ScalarList,
   pub name: Text,
   #[serde(default)]
   pub aliases: ScalarList,
   #[serde(default)]
   pub kind: PlaceKind,
   pub region: String,
   pub lat: Option<f64>,
   pub lon: Option<f64>,
   /// When the site was inhabited.
   pub when: Option<When>,
   /// Event id or bilingual description of how the settlement ended.
   pub ended: Option<StrOr<TextObj>>,
   pub today: Option<Today>,
   pub importance: Option<Importance>,
   #[serde(default)]
   pub refs: ScalarList,
   pub confidence: Option<Confidence>,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   pub contributed_by: Option<Vec<String>>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// `groups/*.toml`: nations, kingdoms, empires, tribes, dynasties, sects.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GroupsFile {
   #[serde(default)]
   pub defaults: Defaults,
   #[serde(default)]
   pub notes: Option<String>,
   pub groups: Vec<Group>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum GroupKind {
   #[default]
   Nation,
   Kingdom,
   Empire,
   Tribe,
   Dynasty,
   /// Religious or political party: Pharisees, Sadducees.
   Sect,
   Congregation,
   Other,
}

/// A collective that lasts in time: people hold offices in it (`periods[].of`), belong to it
/// (`groups`), and events involve it. Empires on the World lane are groups with `scope = "world"`.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Group {
   pub id: Spanned<String>,
   #[serde(default)]
   pub former_ids: ScalarList,
   pub name: Text,
   /// Shorter name for narrow views (a world power's band), e.g. "Medo-Persia".
   pub short: Option<Text>,
   #[serde(default)]
   pub aliases: ScalarList,
   #[serde(default)]
   pub kind: GroupKind,
   /// Map colour shared by the group's territories.
   pub color: Option<String>,
   /// A larger group this one belongs to (tribe → nation, dynasty → empire).
   pub parent: Option<String>,
   /// When the group existed or, for an empire, dominated.
   pub when: Option<When>,
   #[serde(default)]
   pub region: ScalarList,
   /// Capital or seat.
   #[serde(default)]
   pub place: ScalarList,
   #[serde(default)]
   pub refs: ScalarList,
   #[serde(default)]
   pub tags: ScalarList,
   pub scope: Option<Scope>,
   pub importance: Option<Importance>,
   pub confidence: Option<Confidence>,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   pub contributed_by: Option<Vec<String>>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// `territories/*.toml`
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TerritoriesFile {
   #[serde(default)]
   pub defaults: Defaults,
   pub notes: Option<String>,
   pub territories: Vec<Territory>,
}

/// Land held by one group over a span of time.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Territory {
   pub id: Spanned<String>,
   #[serde(default)]
   pub former_ids: ScalarList,
   pub group: String,
   pub when: When,
   /// Path relative to the territories directory.
   pub shape: Option<String>,
   /// Inline outline in longitude/latitude order.
   pub points: Option<Vec<[f64; 2]>>,
   /// Larger territories this one divides.
   #[serde(default)]
   pub within: ScalarList,
   pub importance: Option<Importance>,
   pub label: Option<Text>,
   pub confidence: Option<Confidence>,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   pub contributed_by: Option<Vec<String>>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// `people/*.toml`
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PeopleFile {
   #[serde(default)]
   pub defaults: Defaults,
   #[serde(default)]
   pub notes: Option<String>,
   pub people: Vec<Person>,
}

/// How a parent or ancestor is related to a person.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DescentKind {
   #[default]
   Blood,
   Legal,
}

/// A direct parent with an optional kind of descent and provenance.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ParentObj {
   pub person: String,
   pub kind: Option<DescentKind>,
   pub label: Option<Text>,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// A parent id (blood descent) or a detailed parent record.
pub type Parent = StrOr<ParentObj>;

/// Direct parents, written singly or as a list of ids and records.
#[derive(Debug, Default)]
pub struct Parents(pub Vec<Parent>);

impl Parents {
   /// Person ids in the order they appear in the file.
   pub fn ids(&self) -> impl Iterator<Item = &str> {
      self.0.iter().map(|parent| match parent {
         Parent::Str(id) => id.as_str(),
         Parent::Obj(record) => record.person.as_str(),
      })
   }
}

impl<'de> Deserialize<'de> for Parents {
   fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
      struct ParentsVisitor;

      impl<'de> Visitor<'de> for ParentsVisitor {
         type Value = Parents;

         fn expecting(&self, formatter: &mut fmt::Formatter) -> fmt::Result {
            formatter.write_str("a parent id, a parent table, or a list of either")
         }

         fn visit_str<E: de::Error>(self, value: &str) -> Result<Parents, E> {
            Ok(Parents(vec![Parent::Str(value.to_owned())]))
         }

         fn visit_map<A: MapAccess<'de>>(self, map: A) -> Result<Parents, A::Error> {
            let record = ParentObj::deserialize(MapAccessDeserializer::new(map))?;
            Ok(Parents(vec![Parent::Obj(record)]))
         }

         fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Parents, A::Error> {
            let mut parents = Vec::new();
            while let Some(parent) = seq.next_element()? {
               parents.push(parent);
            }
            Ok(Parents(parents))
         }
      }

      deserializer.deserialize_any(ParentsVisitor)
   }
}

/// Descent across generations whose direct parent links are unknown.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Ancestor {
   pub person: String,
   pub kind: Option<DescentKind>,
   pub label: Option<Text>,
   #[serde(default)]
   pub refs: ScalarList,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// How a cited passage refers to a person or event.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PassageMode {
   #[default]
   Narrates,
   Recalls,
   Foretells,
   Speaks,
}

/// Verses about an entry, optionally labelled for display.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Passage {
   #[serde(default)]
   pub refs: ScalarList,
   pub mode: Option<PassageMode>,
   pub label: Option<Text>,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Sex {
   Male,
   Female,
}

/// A person's first role determines their compiled colour.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
   Patriarch,
   Judge,
   King,
   Queen,
   Prophet,
   Priest,
   Apostle,
   Disciple,
   Ruler,
}

impl fmt::Display for Role {
   fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
      formatter.write_str(match self {
         Self::Patriarch => "patriarch",
         Self::Judge => "judge",
         Self::King => "king",
         Self::Queen => "queen",
         Self::Prophet => "prophet",
         Self::Priest => "priest",
         Self::Apostle => "apostle",
         Self::Disciple => "disciple",
         Self::Ruler => "ruler",
      })
   }
}

fn deserialize_roles<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Vec<Role>, D::Error> {
   struct RolesVisitor;

   impl<'de> Visitor<'de> for RolesVisitor {
      type Value = Vec<Role>;

      fn expecting(&self, formatter: &mut fmt::Formatter) -> fmt::Result {
         formatter.write_str("a role or a list of roles")
      }

      fn visit_str<E: de::Error>(self, value: &str) -> Result<Vec<Role>, E> {
         let role = Role::deserialize(de::value::StrDeserializer::new(value))?;
         Ok(vec![role])
      }

      fn visit_seq<A: SeqAccess<'de>>(self, seq: A) -> Result<Vec<Role>, A::Error> {
         Vec::deserialize(de::value::SeqAccessDeserializer::new(seq))
      }
   }

   deserializer.deserialize_any(RolesVisitor)
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Person {
   pub id: Spanned<String>,
   #[serde(default)]
   pub former_ids: ScalarList,
   pub name: Text,
   /// Shorter name where the context already says what the name's parenthesis adds, e.g. "Uzziah" in the
   /// "Kings of Judah" row for "Uzziah (king of Judah)".
   pub short: Option<Text>,
   #[serde(default)]
   pub aliases: ScalarList,
   pub sex: Option<Sex>,
   #[serde(default, deserialize_with = "deserialize_roles")]
   pub roles: Vec<Role>,
   pub born: Option<When>,
   pub died: Option<When>,
   /// Region the people lane groups this person under; defaults to the longest period's region.
   #[serde(default)]
   pub region: ScalarList,
   #[serde(default)]
   pub periods: Vec<Period>,
   #[serde(default)]
   pub parents: Parents,
   #[serde(default)]
   pub ancestors: Vec<Ancestor>,
   #[serde(default)]
   pub spouses: ScalarList,
   /// Other ties; children are derived from `parents`.
   #[serde(default)]
   pub relations: Vec<Relation>,
   #[serde(default)]
   pub passages: Vec<Passage>,
   /// Groups the person belongs to (tribe, nation, sect). Offices go in `periods[].of`.
   #[serde(default)]
   pub groups: ScalarList,
   #[serde(default)]
   pub refs: ScalarList,
   #[serde(default)]
   pub tags: ScalarList,
   pub scope: Option<Scope>,
   pub importance: Option<Importance>,
   pub confidence: Option<Confidence>,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   pub contributed_by: Option<Vec<String>>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// How this person relates to `person`: read "this person is the <kind> of `person`".
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RelationKind {
   Sibling,
   /// Any other kinship: nephew, cousin, in-law (say which in `label`).
   Relative,
   Companion,
   Disciple,
   /// Came after `person` in the same office.
   Successor,
   Servant,
   Opponent,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Relation {
   pub person: String,
   pub kind: RelationKind,
   pub label: Option<Text>,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// What a person was doing during a period.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PeriodRole {
   Lived,
   Reigned,
   Judged,
   Prophesied,
   /// Held an office that is none of the others: priest, cupbearer, scribe (say which in `label`).
   Served,
   Ministered,
   /// Ruled under a higher power: governor, satrap, procurator.
   Governed,
   /// Led without a throne: Moses, Joshua.
   Led,
   Exiled,
   Imprisoned,
   Travelled,
}

/// A stretch of a life spent in one place and/or in one office.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Period {
   /// Region id(s); may be omitted when `place` is given.
   #[serde(default)]
   pub region: ScalarList,
   /// Place id(s): the city or site, when known.
   #[serde(default)]
   pub place: ScalarList,
   pub when: When,
   pub role: Option<PeriodRole>,
   /// The group the office belongs to: `role = "reigned"`, `of = "kingdom-of-judah"`.
   pub of: Option<String>,
   pub label: Option<Text>,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// `lineages/*.toml`
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LineagesFile {
   #[serde(default)]
   pub defaults: Defaults,
   pub notes: Option<String>,
   pub lineages: Vec<Lineage>,
}

/// A named line of descent from an ancestor to a descendant.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Lineage {
   pub id: Spanned<String>,
   #[serde(default)]
   pub former_ids: ScalarList,
   pub title: Text,
   pub from: String,
   pub to: String,
   /// People the line passes through, in order.
   #[serde(default)]
   pub through: ScalarList,
   #[serde(default)]
   pub refs: ScalarList,
   pub confidence: Option<Confidence>,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   pub contributed_by: Option<Vec<String>>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// `events/*.toml`
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EventsFile {
   #[serde(default)]
   pub defaults: Defaults,
   #[serde(default)]
   pub notes: Option<String>,
   pub events: Vec<Event>,
}

/// A happening, or a named era drawn as a band behind the lanes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EventKind {
   #[default]
   Event,
   /// A named stretch of the axis ("Period of the Judges"); needs a period as `when`.
   Era,
}

/// What an entry is in the history of texts: the Bible's own and those of other ancient writers.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TextKind {
   /// A copy of the Bible, or of part of it, that still exists: dated when it was copied.
   Manuscript,
   /// A translation.
   Version,
   /// Work on the text: a printed or critical text, chapters and verses, a list of the books.
   Edition,
   /// An ancient author writes a work.
   Writer,
   /// Another document of the time: a stone, a tablet, a letter.
   Inscription,
   /// A text is found, deciphered or published.
   Find,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Event {
   pub id: Spanned<String>,
   #[serde(default)]
   pub former_ids: ScalarList,
   pub title: Text,
   /// Short title for an era or a text, where there is little room.
   pub short: Option<Text>,
   /// What it is, in a sentence or two of our own.
   pub summary: Option<Text>,
   /// Its place in the history of texts; absent on every other event.
   pub text_kind: Option<TextKind>,
   /// The texts a find brought back.
   #[serde(default)]
   pub finds: ScalarList,
   #[serde(default)]
   pub passages: Vec<Passage>,
   #[serde(default)]
   pub kind: EventKind,
   pub when: When,
   /// Absent = not filled in yet (warned); `region = []` = known to be unknown.
   pub region: Option<ScalarList>,
   #[serde(default)]
   pub place: ScalarList,
   #[serde(default)]
   pub people: ScalarList,
   #[serde(default)]
   pub groups: ScalarList,
   /// A larger event or era this one is a step of (a plague → the ten plagues).
   pub part_of: Option<String>,
   #[serde(default)]
   pub refs: ScalarList,
   #[serde(default)]
   pub tags: ScalarList,
   pub scope: Option<Scope>,
   pub importance: Option<Importance>,
   pub confidence: Option<Confidence>,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   pub contributed_by: Option<Vec<String>>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// `journeys/*.toml`
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct JourneysFile {
   #[serde(default)]
   pub defaults: Defaults,
   pub notes: Option<String>,
   pub journeys: Vec<Journey>,
}

/// An ordered series of legs travelled by the named people.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Journey {
   pub id: Spanned<String>,
   #[serde(default)]
   pub former_ids: ScalarList,
   pub title: Text,
   #[serde(default)]
   pub people: ScalarList,
   pub when: When,
   #[serde(default)]
   pub refs: ScalarList,
   pub color: Option<String>,
   pub importance: Option<Importance>,
   #[serde(default)]
   pub legs: Vec<Leg>,
   pub confidence: Option<Confidence>,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   pub contributed_by: Option<Vec<String>>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// Means of travel for one leg.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Travel {
   Land,
   Sea,
   River,
   Unknown,
}

/// A reconstructed path between stops, with its own provenance.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Route {
   /// Intermediate longitude/latitude points in travel order.
   #[serde(default)]
   pub points: Vec<[f64; 2]>,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// Travel between two places, optionally via named places or along a reconstructed route.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Leg {
   pub from: String,
   pub to: String,
   pub by: Travel,
   pub when: Option<When>,
   pub days: Option<u32>,
   #[serde(default)]
   pub refs: ScalarList,
   pub label: Option<Text>,
   /// Omitted inherits the journey's travellers; an empty list means nobody.
   pub people: Option<ScalarList>,
   #[serde(default)]
   pub via: ScalarList,
   pub route: Option<Route>,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// `prophecies/*.toml`
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PropheciesFile {
   #[serde(default)]
   pub defaults: Defaults,
   #[serde(default)]
   pub notes: Option<String>,
   pub prophecies: Vec<Prophecy>,
}

/// A prophecy and the ways it was, is being or will be fulfilled.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Prophecy {
   pub id: Spanned<String>,
   #[serde(default)]
   pub former_ids: ScalarList,
   pub title: Text,
   /// Where it is written. The first reference names the chapter its curves start from.
   #[serde(default)]
   pub refs: ScalarList,
   /// When it was uttered. Omitted = the date of that chapter.
   pub spoken: Option<When>,
   /// Who uttered it (person ids). Omitted = the writers of that chapter.
   #[serde(default)]
   pub by: ScalarList,
   #[serde(default)]
   pub region: ScalarList,
   #[serde(default)]
   pub place: ScalarList,
   #[serde(default)]
   pub tags: ScalarList,
   pub importance: Option<Importance>,
   pub confidence: Option<Confidence>,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   pub contributed_by: Option<Vec<String>>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
   #[serde(default)]
   pub fulfilments: Vec<Fulfilment>,
}

/// What kind of fulfilment this is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FulfilmentKind {
   /// The plain, direct fulfilment.
   #[default]
   Literal,
   /// A first or limited fulfilment, with a larger one to come.
   Partial,
   /// The larger or final fulfilment.
   Major,
   /// A person or event that prefigures something greater. It may predate the prophecy.
   Type,
   /// What a type prefigured; `extends` names the type.
   Antitype,
}

/// One fulfilment: dated (`when`), tied to an event (`event`), or still to come (`future`).
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Fulfilment {
   pub id: Spanned<String>,
   #[serde(default)]
   pub former_ids: ScalarList,
   #[serde(default)]
   pub kind: FulfilmentKind,
   pub label: Option<Text>,
   /// The event that fulfils it; its date and place are the fulfilment's.
   pub event: Option<String>,
   pub when: Option<When>,
   /// `true`: not yet fulfilled, no date on the axis.
   pub future: Option<bool>,
   /// Position among future fulfilments (1 = first to come), when an order is known.
   pub order: Option<u32>,
   /// The earlier fulfilment this one repeats on a larger scale: the type of an antitype, the
   /// partial fulfilment behind a major one. Chains are allowed.
   pub extends: Option<String>,
   #[serde(default)]
   pub people: ScalarList,
   #[serde(default)]
   pub groups: ScalarList,
   #[serde(default)]
   pub region: ScalarList,
   #[serde(default)]
   pub place: ScalarList,
   /// Where Scripture records the fulfilment.
   #[serde(default)]
   pub refs: ScalarList,
   pub confidence: Option<Confidence>,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   pub contributed_by: Option<Vec<String>>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// `writings/NN-slug.toml`: one Bible book.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct WritingFile {
   #[serde(default)]
   pub defaults: Defaults,
   pub book: Spanned<u8>,
   #[serde(default)]
   pub writers: Vec<Writer>,
   pub writers_label: Option<Text>,
   pub place: Option<WritingPlace>,
   /// When the writing was completed.
   pub written: Option<When>,
   /// The period over which the book's parts were composed (Psalms: Moses to after the exile).
   /// Chapters without their own `written` are placed "somewhere in this window".
   pub composed: Option<When>,
   pub refers_to: Option<Vec<RefersTo>>,
   pub confidence: Option<Confidence>,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   pub contributed_by: Option<Vec<String>>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
   #[serde(default)]
   pub overrides: Vec<Override>,
}

/// Chapter-level (or chapter-range) override of the book defaults; with `verses`, a section of
/// one chapter.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Override {
   /// `90`, `"1-41"`, `[3, 51, "120-134"]`
   pub chapters: Spanned<ScalarList>,
   /// `1-18` or `20`: turns the override into a *section* of the single chapter it selects.
   pub verses: Option<Scalar>,
   pub writers: Option<Vec<Writer>>,
   pub writers_label: Option<Text>,
   pub place: Option<WritingPlace>,
   pub written: Option<When>,
   pub refers_to: Option<Vec<RefersTo>>,
   pub confidence: Option<Confidence>,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   pub contributed_by: Option<Vec<String>>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WriterObj {
   pub person: String,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// `moses`, or `{ person: moses, confidence: low }`.
pub type Writer = StrOr<WriterObj>;

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WritingPlaceObj {
   #[serde(default)]
   pub region: ScalarList,
   #[serde(default)]
   pub place: ScalarList,
   pub name: Option<Text>,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// Where a text was written: a region or place id (`judah`, `rome`), or
/// `{ region: [judah, egypt], place: tahpanhes, name: { en: ..., it: ... }, confidence: low }`.
pub type WritingPlace = StrOr<WritingPlaceObj>;

/// How a text relates to what it refers to. Omitted = derived from the dates (later → foretells).
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
   /// The text tells the story of it (Exodus 14 → the Exodus).
   Narrates,
   /// The text looks back on it (Psalm 78 → the Exodus).
   Recalls,
   /// The text announces it beforehand (Jeremiah 25 → the seventy years).
   Foretells,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RefersToObj {
   pub event: Option<String>,
   /// The life of a person (narrowed by `when` if given).
   pub person: Option<String>,
   pub when: Option<When>,
   /// `true`: something not yet fulfilled, with no date on the axis.
   pub future: Option<bool>,
   #[serde(default)]
   pub region: ScalarList,
   #[serde(default)]
   pub place: ScalarList,
   /// The verses that make the reference, when it is only part of the chapter.
   #[serde(default)]
   pub refs: ScalarList,
   pub mode: Option<Mode>,
   pub label: Option<Text>,
   pub confidence: Option<Confidence>,
   #[serde(default)]
   pub sources: Sources,
   pub notes: Option<String>,
}

/// An event id, or `{ event: ... }`, `{ person: ... }`, `{ when: ..., region: ... }` or
/// `{ future: true }`.
pub type RefersTo = StrOr<RefersToObj>;

/// Metadata in research/<id>/meta.toml. Bodies are separate Markdown sources.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ArticleMeta {
   pub id: Spanned<String>,
   pub title: Spanned<Text>,
   pub summary: Spanned<Text>,
   pub about: Spanned<Vec<String>>,
   #[serde(default)]
   pub refs: ScalarList,
   pub updated: Spanned<String>,
   #[serde(default)]
   pub sources: Sources,
   pub review: Option<Review>,
   pub reviewed_by: Option<String>,
   pub contributed_by: Option<Vec<String>>,
   pub notes: Option<String>,
}
