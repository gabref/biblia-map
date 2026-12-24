//! Serializable timeline contract v3. Field order is part of the compiled byte format.
pub use crate::date::{Precision, Qualifier};
pub use crate::index::{EntryKind, Lang, LangText};
pub use crate::raw::{
   Confidence, DescentKind, EventKind, FulfilmentKind, GroupKind, Importance, Mode as RefersToMode,
   PeriodRole as Role, PlaceKind, RelationKind, Review, Role as PersonRole, Scope, Sex, TextKind,
   TodayState, Travel as TravelBy,
};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub type VerseRange = [i32; 2];
pub type Position = [f64; 2];

#[derive(Serialize)]
#[serde(remote = "Qualifier", rename_all = "lowercase")]
enum QualifierRepr {
   Exact,
   Circa,
   Before,
   After,
   Between,
}

#[derive(Serialize)]
#[serde(remote = "Precision", rename_all = "lowercase")]
enum PrecisionRepr {
   Year,
   Decade,
   Century,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Chronology {
   Secular,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ZoneId {
   Main,
   Gap,
   Modern,
   Future,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Scale {
   Linear,
   Break,
   Ordinal,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SetId {
   All,
   Checked,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PaletteKey {
   C1,
   C2,
   C3,
   C4,
   C5,
   C6,
   C7,
   C8,
   C9,
   C10,
   C11,
   C12,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum WrittenFrom {
   Chapter,
   Composed,
   Book,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SpokenFrom {
   Prophecy,
   Chapter,
   Composed,
   Book,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PassageMode {
   Narrates,
   Speaks,
   Recalls,
   Foretells,
   Wrote,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Align {
   Left,
   Center,
   Right,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ChecklistStatus {
   Todo,
   Pending,
   Checked,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum PassageFrom {
   Refs,
   Passage,
   RefersTo,
   Prophecy,
   Writer,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PersonColor {
   Neutral,
   #[serde(untagged)]
   Palette(PaletteKey),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ChecklistEntryKind {
   Article,
   #[serde(untagged)]
   Entry(EntryKind),
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(untagged)]
pub enum PlaceEnded {
   Event { event: String },
   Text { text: LangText },
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(untagged)]
#[allow(
   clippy::large_enum_variant,
   reason = "The shared derivation API takes date variants by value."
)]
pub enum When {
   Instant(Instant),
   Span(Span),
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(untagged)]
#[allow(
   clippy::large_enum_variant,
   reason = "The shared derivation API takes date variants by value."
)]
pub enum AltDate {
   Instant(AltInstant),
   Span(AltSpan),
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Minor {
   pub people: Vec<String>,
   pub events: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Source {
   pub cite: String,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub url: Option<String>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub verses: Option<Vec<VerseRange>>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EntryMeta {
   pub confidence: Confidence,
   pub review: Review,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub reviewed_by: Option<String>,
   #[serde(skip_serializing_if = "Vec::is_empty")]
   pub contributed_by: Vec<String>,
   pub sources: Vec<Source>,
   pub unverified_links: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DateMeta {
   #[serde(skip_serializing_if = "Option::is_none")]
   pub label: Option<LangText>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub chronology: Option<Chronology>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub confidence: Option<Confidence>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub sources: Option<Vec<Source>>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AltInstant {
   pub lo: Option<i32>,
   pub hi: Option<i32>,
   #[serde(with = "QualifierRepr")]
   pub q: Qualifier,
   #[serde(with = "PrecisionRepr")]
   pub p: Precision,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub label: Option<LangText>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub chronology: Option<Chronology>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub confidence: Option<Confidence>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub sources: Option<Vec<Source>>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Instant {
   pub lo: Option<i32>,
   pub hi: Option<i32>,
   #[serde(with = "QualifierRepr")]
   pub q: Qualifier,
   #[serde(with = "PrecisionRepr")]
   pub p: Precision,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub label: Option<LangText>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub chronology: Option<Chronology>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub confidence: Option<Confidence>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub sources: Option<Vec<Source>>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub alt: Option<Vec<AltDate>>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AltSpan {
   pub from: Option<Instant>,
   pub to: Option<Instant>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub label: Option<LangText>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub chronology: Option<Chronology>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub confidence: Option<Confidence>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub sources: Option<Vec<Source>>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Span {
   pub from: Option<Instant>,
   pub to: Option<Instant>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub label: Option<LangText>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub chronology: Option<Chronology>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub confidence: Option<Confidence>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub sources: Option<Vec<Source>>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub alt: Option<Vec<AltDate>>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Zone {
   pub id: ZoneId,
   pub from: Option<i32>,
   pub to: Option<i32>,
   pub scale: Scale,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Axis {
   pub start: i32,
   pub end: i32,
   pub zones: Vec<Zone>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileRef {
   pub hash: String,
   pub bytes: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Counts {
   pub regions: usize,
   pub places: usize,
   pub groups: usize,
   pub territories: usize,
   pub people: usize,
   pub lineages: usize,
   pub events: usize,
   pub journeys: usize,
   pub prophecies: usize,
   pub fulfilments: usize,
   pub books: usize,
   pub chapters: usize,
   pub articles: usize,
}

impl Counts {
   pub fn total(&self) -> usize {
      self.regions
         + self.places
         + self.groups
         + self.territories
         + self.people
         + self.lineages
         + self.events
         + self.journeys
         + self.prophecies
         + self.fulfilments
         + self.books
         + self.chapters
         + self.articles
   }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SetManifest {
   pub data_hash: String,
   pub counts: Counts,
   pub files: BTreeMap<String, FileRef>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
   pub format: String,
   pub version: u8,
   pub languages: Vec<Lang>,
   pub passage_buckets: u8,
   pub default_set: SetId,
   pub sets: BTreeMap<String, SetManifest>,
   pub checklists: FileRef,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Region {
   pub id: String,
   pub name: LangText,
   pub short: Option<LangText>,
   pub aliases: Vec<String>,
   pub parent: Option<String>,
   pub top: String,
   pub color: PaletteKey,
   pub lat: Option<f64>,
   pub lon: Option<f64>,
   #[serde(flatten)]
   pub meta: EntryMeta,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Group {
   pub id: String,
   pub name: LangText,
   pub short: Option<LangText>,
   pub aliases: Vec<String>,
   pub kind: GroupKind,
   pub scope: Scope,
   pub importance: Importance,
   pub parent: Option<String>,
   pub when: Option<When>,
   pub regions: Vec<String>,
   pub places: Vec<String>,
   pub color: PaletteKey,
   pub territories: Vec<String>,
   pub refs: Vec<VerseRange>,
   pub tags: Vec<String>,
   #[serde(flatten)]
   pub meta: EntryMeta,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaceToday {
   pub name: Option<LangText>,
   pub state: Option<TodayState>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Place {
   pub id: String,
   pub name: LangText,
   pub aliases: Vec<String>,
   pub kind: PlaceKind,
   pub region: String,
   pub lat: Option<f64>,
   pub lon: Option<f64>,
   pub when: Option<When>,
   /// First and last year the data tells of it (null = open), for a place of world history without a `when`.
   pub known: Option<[Option<i32>; 2]>,
   pub ended: Option<PlaceEnded>,
   pub today: Option<PlaceToday>,
   pub importance: Importance,
   pub refs: Vec<VerseRange>,
   #[serde(flatten)]
   pub meta: EntryMeta,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Book {
   pub book: u8,
   pub slug: String,
   pub name: LangText,
   pub chapters: u16,
   pub written: Option<When>,
   pub composed: Option<When>,
   pub writers: Vec<String>,
   pub writers_label: Option<LangText>,
   pub place_name: Option<LangText>,
   pub regions: Vec<String>,
   pub places: Vec<String>,
   pub refers_to: Option<Vec<RefersTo>>,
   #[serde(flatten)]
   pub meta: EntryMeta,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Lineage {
   pub id: String,
   pub title: LangText,
   pub from: String,
   pub to: String,
   pub through: Vec<String>,
   pub path: Vec<String>,
   pub refs: Vec<VerseRange>,
   #[serde(flatten)]
   pub meta: EntryMeta,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelineCore {
   pub axis: Axis,
   pub redirects: BTreeMap<String, String>,
   pub minor: Minor,
   pub regions: Vec<Region>,
   pub groups: Vec<Group>,
   pub places: Vec<Place>,
   pub books: Vec<Book>,
   pub lineages: Vec<Lineage>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Event {
   pub id: String,
   pub title: LangText,
   pub kind: EventKind,
   pub short: Option<LangText>,
   pub scope: Scope,
   pub importance: Importance,
   pub when: When,
   pub regions: Vec<String>,
   pub places: Vec<String>,
   pub people: Vec<String>,
   pub groups: Vec<String>,
   pub part_of: Option<String>,
   pub parts: Vec<String>,
   pub color: Option<PaletteKey>,
   pub refs: Vec<VerseRange>,
   pub tags: Vec<String>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub summary: Option<LangText>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub text_kind: Option<TextKind>,
   #[serde(skip_serializing_if = "Vec::is_empty")]
   pub finds: Vec<String>,
   #[serde(skip_serializing_if = "Vec::is_empty")]
   pub found_by: Vec<String>,
   #[serde(flatten)]
   pub meta: EntryMeta,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelineEventsFile {
   pub events: Vec<Event>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Period {
   pub regions: Vec<String>,
   pub places: Vec<String>,
   pub when: When,
   pub role: Role,
   pub of: Option<String>,
   pub label: Option<LangText>,
   pub journey: Option<String>,
   pub confidence: Confidence,
   pub sources: Vec<Source>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ParentLink {
   pub person: String,
   pub kind: DescentKind,
   pub label: Option<LangText>,
   pub confidence: Confidence,
   pub sources: Vec<Source>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AncestorLink {
   pub person: String,
   pub kind: DescentKind,
   pub label: Option<LangText>,
   pub refs: Vec<VerseRange>,
   pub confidence: Confidence,
   pub sources: Vec<Source>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KinLink {
   pub person: String,
   pub kind: DescentKind,
   pub label: Option<LangText>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Relation {
   pub person: String,
   pub kind: RelationKind,
   pub label: Option<LangText>,
   pub confidence: Confidence,
   pub sources: Vec<Source>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RelatedFrom {
   pub person: String,
   pub kind: RelationKind,
   pub label: Option<LangText>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Person {
   pub id: String,
   pub name: LangText,
   pub short: Option<LangText>,
   pub aliases: Vec<String>,
   pub sex: Option<Sex>,
   pub scope: Scope,
   pub importance: Importance,
   pub importance_score: f64,
   pub roles: Vec<PersonRole>,
   pub color: PersonColor,
   pub born: Option<Instant>,
   pub died: Option<Instant>,
   pub region: Option<String>,
   pub periods: Vec<Period>,
   pub parents: Vec<ParentLink>,
   pub ancestors: Vec<AncestorLink>,
   pub children: Vec<KinLink>,
   pub descendants: Vec<KinLink>,
   pub spouses: Vec<String>,
   pub relations: Vec<Relation>,
   pub related_from: Vec<RelatedFrom>,
   pub groups: Vec<String>,
   pub tags: Vec<String>,
   pub refs: Vec<VerseRange>,
   pub writings: Vec<u8>,
   pub lineages: Vec<String>,
   #[serde(flatten)]
   pub meta: EntryMeta,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelinePeopleFile {
   pub people: Vec<Person>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Section {
   pub verses: [u16; 2],
   #[serde(skip_serializing_if = "Option::is_none")]
   pub written: Option<When>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub written_from: Option<WrittenFrom>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub writers: Option<Vec<String>>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub writers_label: Option<Option<LangText>>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub regions: Option<Vec<String>>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub places: Option<Vec<String>>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub place_name: Option<Option<LangText>>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub refers_to: Option<Option<Vec<RefersTo>>>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub confidence: Option<Confidence>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub sources: Option<Vec<Source>>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub review: Option<Review>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub reviewed_by: Option<String>,
   #[serde(skip_serializing_if = "Vec::is_empty")]
   pub contributed_by: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Chapter {
   pub id: String,
   pub book: u8,
   pub chapter: u16,
   pub written: Option<When>,
   pub written_from: Option<WrittenFrom>,
   pub writers: Vec<String>,
   pub writers_label: Option<LangText>,
   pub place_name: Option<LangText>,
   pub regions: Vec<String>,
   pub places: Vec<String>,
   pub refers_to: Option<Vec<RefersTo>>,
   pub prophecies: Vec<String>,
   pub sections: Vec<Section>,
   #[serde(flatten)]
   pub meta: EntryMeta,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelineChaptersFile {
   pub chapters: Vec<Chapter>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Fulfilment {
   pub id: String,
   pub kind: FulfilmentKind,
   pub event: Option<String>,
   pub when: Option<When>,
   pub future: bool,
   pub order: Option<u32>,
   pub zone: ZoneId,
   pub zone_end: Option<ZoneId>,
   pub before_writing: bool,
   pub extends: Option<String>,
   pub extended_by: Vec<String>,
   pub label: Option<LangText>,
   pub people: Vec<String>,
   pub groups: Vec<String>,
   pub regions: Vec<String>,
   pub places: Vec<String>,
   pub refs: Vec<VerseRange>,
   #[serde(flatten)]
   pub meta: EntryMeta,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Prophecy {
   pub id: String,
   pub title: LangText,
   pub refs: Vec<VerseRange>,
   pub chapters: Vec<String>,
   pub spoken: Option<When>,
   pub spoken_from: Option<SpokenFrom>,
   pub by: Vec<String>,
   pub regions: Vec<String>,
   pub places: Vec<String>,
   pub importance: Importance,
   pub tags: Vec<String>,
   pub fulfilments: Vec<Fulfilment>,
   #[serde(flatten)]
   pub meta: EntryMeta,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelinePropheciesFile {
   pub prophecies: Vec<Prophecy>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Territory {
   pub id: String,
   pub group: String,
   pub name: LangText,
   pub when: When,
   pub within: Vec<String>,
   pub divisions: Vec<String>,
   pub importance: Importance,
   pub color: PaletteKey,
   pub bbox: [f64; 4],
   pub polygons: Vec<Vec<Vec<Position>>>,
   #[serde(flatten)]
   pub meta: EntryMeta,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelineTerritoriesFile {
   pub territories: Vec<Territory>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Route {
   pub points: Vec<Position>,
   pub confidence: Confidence,
   pub sources: Vec<Source>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Leg {
   pub from: String,
   pub to: String,
   pub by: TravelBy,
   pub when: Option<When>,
   pub days: Option<u32>,
   pub people: Vec<String>,
   pub via: Vec<String>,
   pub route: Option<Route>,
   pub path: Option<Vec<Position>>,
   pub supposed: bool,
   pub distance_km: Option<u32>,
   pub refs: Vec<VerseRange>,
   pub label: Option<LangText>,
   pub confidence: Confidence,
   pub sources: Vec<Source>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Journey {
   pub id: String,
   pub title: LangText,
   pub people: Vec<String>,
   pub when: When,
   pub color: PaletteKey,
   pub importance: Importance,
   pub stops: Vec<String>,
   pub distance_km: Option<u32>,
   pub legs: Vec<Leg>,
   pub refs: Vec<VerseRange>,
   #[serde(flatten)]
   pub meta: EntryMeta,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelineJourneysFile {
   pub journeys: Vec<Journey>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Passage {
   pub mode: PassageMode,
   pub refs: Vec<VerseRange>,
   pub from: PassageFrom,
   pub chapter: Option<String>,
   pub prophecy: Option<String>,
   pub fulfilment: Option<String>,
   pub label: Option<LangText>,
   pub confidence: Confidence,
   pub sources: Vec<Source>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelinePassagesFile {
   pub by_entry: BTreeMap<String, Vec<Passage>>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArticleMeta {
   pub review: Review,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub reviewed_by: Option<String>,
   #[serde(skip_serializing_if = "Vec::is_empty")]
   pub contributed_by: Vec<String>,
   pub sources: Vec<Source>,
   pub unverified_links: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArticleSummary {
   pub id: String,
   pub title: LangText,
   pub summary: LangText,
   pub about: Vec<String>,
   pub refs: Vec<VerseRange>,
   pub updated: String,
   pub bodies: BTreeMap<String, FileRef>,
   #[serde(flatten)]
   pub meta: ArticleMeta,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResearchEntryRef {
   pub kind: EntryKind,
   pub name: LangText,
}

#[derive(Debug, Clone, PartialEq, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ResearchIndex {
   pub articles: Vec<ArticleSummary>,
   pub by_entry: BTreeMap<String, Vec<String>>,
   pub entries: BTreeMap<String, ResearchEntryRef>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArticleBody {
   pub id: String,
   pub lang: Lang,
   pub blocks: Vec<Block>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ChecklistCounts {
   pub total: usize,
   pub todo: usize,
   pub pending: usize,
   pub checked: usize,
   pub entries: usize,
   pub entries_checked: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChecklistItem {
   pub id: String,
   pub name: LangText,
   pub kind: Option<String>,
   pub first_ref: Vec<VerseRange>,
   pub other_refs: Vec<VerseRange>,
   pub what: Option<String>,
   pub needs_check: bool,
   pub entry: Option<String>,
   pub entry_kind: Option<ChecklistEntryKind>,
   pub status: ChecklistStatus,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub reviewed_by: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChecklistList {
   pub list: String,
   pub counts: ChecklistCounts,
   pub items: Vec<ChecklistItem>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ChecklistsFile {
   pub lists: Vec<ChecklistList>,
   pub counts: ChecklistCounts,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReviewMarks {
   pub format: String,
   pub version: u8,
   pub by: String,
   pub date: String,
   pub checked: Vec<String>,
   pub unchecked: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "target", rename_all = "lowercase")]
pub enum RefersTo {
   Event {
      event: String,
      at: Option<When>,
      mode: Option<RefersToMode>,
      forward: Option<bool>,
      label: Option<LangText>,
      refs: Vec<VerseRange>,
      #[serde(skip_serializing_if = "Option::is_none")]
      prophecy: Option<String>,
      confidence: Confidence,
      sources: Vec<Source>,
   },
   Person {
      person: String,
      when: Option<When>,
      at: Option<When>,
      mode: Option<RefersToMode>,
      forward: Option<bool>,
      label: Option<LangText>,
      refs: Vec<VerseRange>,
      #[serde(skip_serializing_if = "Option::is_none")]
      prophecy: Option<String>,
      confidence: Confidence,
      sources: Vec<Source>,
   },
   Period {
      when: When,
      regions: Vec<String>,
      places: Vec<String>,
      at: Option<When>,
      mode: Option<RefersToMode>,
      forward: Option<bool>,
      label: Option<LangText>,
      refs: Vec<VerseRange>,
      #[serde(skip_serializing_if = "Option::is_none")]
      prophecy: Option<String>,
      confidence: Confidence,
      sources: Vec<Source>,
   },
   Future {
      at: Option<When>,
      mode: Option<RefersToMode>,
      forward: Option<bool>,
      label: Option<LangText>,
      refs: Vec<VerseRange>,
      #[serde(skip_serializing_if = "Option::is_none")]
      prophecy: Option<String>,
      confidence: Confidence,
      sources: Vec<Source>,
   },
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Block {
   Heading {
      level: u8,
      anchor: String,
      children: Vec<Inline>,
   },
   Paragraph {
      children: Vec<Inline>,
   },
   List {
      ordered: bool,
      start: Option<u32>,
      items: Vec<Vec<Block>>,
   },
   Quote {
      children: Vec<Block>,
   },
   Table {
      align: Vec<Option<Align>>,
      head: Vec<Vec<Inline>>,
      rows: Vec<Vec<Vec<Inline>>>,
   },
   Rule,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(untagged)]
pub enum Inline {
   Text(String),
   Node(InlineNode),
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum InlineNode {
   Emphasis {
      children: Vec<Inline>,
   },
   Strong {
      children: Vec<Inline>,
   },
   Code {
      text: String,
   },
   Break,
   Link {
      href: String,
      host: String,
      children: Vec<Inline>,
   },
   Entry {
      id: String,
      kind: EntryKind,
      children: Vec<Inline>,
   },
   Verse {
      refs: Vec<VerseRange>,
      children: Vec<Inline>,
   },
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn an_instant_without_extras() {
      let instant = Instant {
         lo: Some(-606),
         hi: Some(-606),
         q: Qualifier::Exact,
         p: Precision::Year,
         ..Default::default()
      };
      assert_eq!(
         serde_json::to_string(&instant).unwrap(),
         r#"{"lo":-606,"hi":-606,"q":"exact","p":"year"}"#
      );
   }
   #[test]
   fn a_section_can_clear_an_inherited_value() {
      let mut section = Section {
         verses: [1, 3],
         ..Default::default()
      };
      assert_eq!(
         serde_json::to_string(&section).unwrap(),
         r#"{"verses":[1,3]}"#
      );
      section.writers_label = Some(None);
      assert_eq!(
         serde_json::to_string(&section).unwrap(),
         r#"{"verses":[1,3],"writersLabel":null}"#
      );
   }
   #[test]
   fn entry_metadata_is_last() {
      let lineage = Lineage {
         id: "line".into(),
         title: LangText {
            en: "Line".into(),
            it: None,
            pt: None,
         },
         from: "a".into(),
         to: "b".into(),
         through: vec![],
         path: vec![],
         refs: vec![],
         meta: EntryMeta {
            confidence: Confidence::Unverified,
            review: Review::Pending,
            reviewed_by: None,
            contributed_by: vec![],
            sources: vec![],
            unverified_links: 0,
         },
      };
      assert!(serde_json::to_string(&lineage).unwrap().ends_with(
         r#","confidence":"unverified","review":"pending","sources":[],"unverifiedLinks":0}"#
      ));
   }
}
