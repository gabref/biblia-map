//! Loads `data/timeline` and checks it: schema (via `raw`), unique ids, dangling references,
//! Bible book/chapter bounds, date sanity and a few cross-entity consistency rules.

mod checklists;
mod descent;
mod journeys;
mod passages;
mod research;
mod research_body;
mod territories;

use std::{
   collections::{BTreeMap, BTreeSet, HashMap, HashSet},
   fmt, fs,
   path::{Path, PathBuf},
};

use anyhow::{Context, Result};
use bibliamap_core::{BOOK_COUNT, book_by_number};
use toml::Spanned;

use crate::{
   bible_ref::{parse_chapter_range, parse_ref},
   date::{
      self, DisplayYear, Instant, Precision, Qualifier, When, check_order, parse_instant,
      parse_when,
   },
   index::{Index, Lang, LangText},
   raw::{self, Confidence, Review, ScalarList, Sources, StrOr},
};

/// Map colour keys shared by regions, groups and journeys.
pub const PALETTE: [&str; 12] = [
   "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "c10", "c11", "c12",
];

/// Which schema a file follows.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FileKind {
   Regions,
   Places,
   Groups,
   Territories,
   Shape,
   People,
   Lineages,
   Events,
   Journeys,
   Prophecies,
   Writing,
   ArticleMeta,
   ArticleBody(Lang),
   Checklist,
   /// A file that does not belong in the data directory (wrong folder, wrong extension).
   Stray,
}

impl FileKind {
   pub const DIRECTORIES: &'static [(&'static str, FileKind)] = &[
      ("regions", FileKind::Regions),
      ("places", FileKind::Places),
      ("groups", FileKind::Groups),
      ("territories", FileKind::Territories),
      ("people", FileKind::People),
      ("lineages", FileKind::Lineages),
      ("events", FileKind::Events),
      ("journeys", FileKind::Journeys),
      ("prophecies", FileKind::Prophecies),
      ("writings", FileKind::Writing),
   ];
}

/// One input file with its relative path.
#[derive(Debug, Clone)]
pub struct Source {
   pub path: String,
   pub kind: FileKind,
   pub text: String,
}

/// An error or warning, pointing at a file and (when known) a line.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Diagnostic {
   pub path: String,
   pub line: u64,
   pub message: String,
}

impl fmt::Display for Diagnostic {
   fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
      if self.line > 0 {
         write!(formatter, "{}:{}: {}", self.path, self.line, self.message)
      } else {
         write!(formatter, "{}: {}", self.path, self.message)
      }
   }
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Stats {
   pub checked: usize,
   pub pending: usize,
   pub regions: usize,
   pub places: usize,
   pub groups: usize,
   pub territories: usize,
   pub shapes: usize,
   pub people: usize,
   pub lineages: usize,
   pub events: usize,
   pub journeys: usize,
   pub legs: usize,
   pub prophecies: usize,
   pub fulfilments: usize,
   pub articles: usize,
   pub checklist_items: usize,
   pub books: usize,
   pub overrides: usize,
   /// Overrides with `verses`: sections of a chapter.
   pub sections: usize,
   /// Chapters covered by at least one override.
   pub overridden_chapters: usize,
}

#[derive(Debug, Default)]
pub struct Report {
   pub errors: Vec<Diagnostic>,
   pub warnings: Vec<Diagnostic>,
   /// People with no date of their own: known only through family links (shown in the trees,
   /// placed later by the genealogy estimator or by research). Not a warning: `--strict` ignores them.
   pub unplaced: Vec<Diagnostic>,
   pub stats: Stats,
}

impl Report {
   pub fn is_ok(&self, strict: bool) -> bool {
      self.errors.is_empty() && (!strict || self.warnings.is_empty())
   }
}

/// `a person`, `an event`.
fn with_article(noun: &str) -> String {
   let article = if noun.starts_with(['a', 'e', 'i', 'o', 'u']) {
      "an"
   } else {
      "a"
   };

   format!("{article} {noun}")
}

/// Reads the TOML files under [`FileKind::DIRECTORIES`] and `territories/shapes/*.geojson`.
///
/// Anything else found under `root` (an unknown folder such as `peoples/`, a `.json` file, a
/// leftover `.yaml`) comes back as a [`FileKind::Stray`] source, which [`validate`] reports as an
/// error: a misnamed folder must not be skipped silently. Markdown and hidden files are ignored.
pub fn load_dir(root: &Path) -> Result<Vec<Source>> {
   let mut sources = Vec::new();
   let mut strays = Vec::new();
   let shapes_dir = root.join("territories/shapes");

   for &(directory, kind) in FileKind::DIRECTORIES {
      let directory = root.join(directory);

      if !directory.is_dir() {
         continue;
      }

      let mut files = Vec::new();
      collect_files(&directory, &shapes_dir, &mut files, &mut strays)?;
      files.sort_by_cached_key(|file| relative(root, file));

      for file in files {
         let text = fs::read_to_string(&file)
            .with_context(|| format!("failed to read {}", file.display()))?;

         let (path, kind) = if extension(&file) == "geojson" {
            (
               format!("territories/shapes/{}", relative(&shapes_dir, &file)),
               FileKind::Shape,
            )
         } else {
            (relative(root, &file), kind)
         };
         sources.push(Source { path, kind, text });
      }
   }

   if root.is_dir() {
      for entry in
         fs::read_dir(root).with_context(|| format!("failed to list {}", root.display()))?
      {
         let path = entry?.path();
         let name = file_name(&path);
         let known = FileKind::DIRECTORIES
            .iter()
            .any(|(directory, _)| *directory == name);

         if !(is_ignorable(&path) || path.is_dir() && known) {
            strays.push(path);
         }
      }
   }

   strays.sort();
   sources.extend(strays.into_iter().map(|path| Source {
      path: relative(root, &path),
      kind: FileKind::Stray,
      text: String::new(),
   }));

   Ok(sources)
}

pub fn load_all(timeline: &Path, research: &Path, checklists: &Path) -> Result<Vec<Source>> {
   let mut sources = load_dir(timeline)?;
   sources.extend(crate::research::load_research(research)?);
   sources.extend(crate::checklist::load_checklists(checklists)?);
   Ok(sources)
}

/// Visit siblings in a stable order. Research and checklist roots are optional.
pub(crate) fn directory_entries(dir: &Path) -> Result<Vec<PathBuf>> {
   let entries = match fs::read_dir(dir) {
      Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
      result => result.with_context(|| format!("failed to list {}", dir.display()))?,
   };
   let mut paths = entries
      .map(|entry| entry.map(|e| e.path()))
      .collect::<std::io::Result<Vec<_>>>()?;
   paths.sort();
   Ok(paths)
}

pub(crate) fn read_source(
   root: &Path,
   path: &Path,
   prefix: &str,
   kind: FileKind,
) -> Result<Source> {
   let text = if kind == FileKind::Stray {
      String::new()
   } else {
      fs::read_to_string(path).with_context(|| format!("failed to read {}", path.display()))?
   };
   Ok(Source {
      path: format!("{prefix}/{}", relative(root, path)),
      text,
      kind,
   })
}

fn relative(root: &Path, path: &Path) -> String {
   path
      .strip_prefix(root)
      .unwrap_or(path)
      .components()
      .map(|component| component.as_os_str().to_string_lossy())
      .collect::<Vec<_>>()
      .join("/")
}

fn file_name(path: &Path) -> &str {
   path
      .file_name()
      .and_then(|name| name.to_str())
      .unwrap_or_default()
}

fn extension(path: &Path) -> &str {
   path
      .extension()
      .and_then(|extension| extension.to_str())
      .unwrap_or_default()
}

/// Hidden files (`.gitkeep`, `.DS_Store`) and Markdown notes may sit next to the data.
fn is_ignorable(path: &Path) -> bool {
   file_name(path).starts_with('.') || (path.is_file() && extension(path) == "md")
}

fn collect_files(
   directory: &Path,
   shapes_dir: &Path,
   files: &mut Vec<PathBuf>,
   strays: &mut Vec<PathBuf>,
) -> Result<()> {
   for entry in
      fs::read_dir(directory).with_context(|| format!("failed to list {}", directory.display()))?
   {
      let path = entry?.path();

      if is_ignorable(&path) {
         continue;
      }

      if path.is_dir() {
         collect_files(&path, shapes_dir, files, strays)?;
      } else if extension(&path) == "toml"
         || (directory == shapes_dir && extension(&path) == "geojson")
      {
         files.push(path);
      } else {
         strays.push(path);
      }
   }

   Ok(())
}

/// Where an id was declared.
#[derive(Debug, Clone)]
struct Declaration {
   kind: &'static str,
   path: String,
   line: u64,
   /// For a former id: the id the entry has now.
   renamed_to: Option<String>,
}

/// Effective `confidence`/`sources` of a record after the fallback rule (own value, else the
/// containing record, else the file's `defaults`).
#[derive(Debug, Clone, Copy, Default)]
struct Meta {
   confidence: Option<Confidence>,
   sourced: bool,
}

impl Meta {
   fn defaults(defaults: &raw::Defaults) -> Self {
      Self {
         confidence: defaults.confidence,
         sourced: !defaults.sources.is_empty(),
      }
   }

   fn child(self, confidence: Option<Confidence>, sources: &Sources) -> Self {
      Self {
         confidence: confidence.or(self.confidence),
         sourced: self.sourced || !sources.is_empty(),
      }
   }
}

/// Review fields inherited by an entry. Only the presence of the reviewer affects validation.
#[derive(Clone, Copy)]
struct EntryReview {
   status: Review,
   has_reviewer: bool,
}

/// Earliest and latest year something can have happened; `None` = unknown or open.
type Bounds = (Option<i32>, Option<i32>);

/// The chronology starts with Adam's creation in 4026 BCE; an earlier year is a typo.
const EARLIEST_YEAR: i32 = -4025;
/// Nothing in the data is later than this (1914 CE fits); a later year is a typo.
const LATEST_YEAR: i32 = 2100;
/// Longest chapter (Psalm 119).
const MAX_VERSE: u16 = 176;

/// How far a fuzzy year may be from the truth before a cross-check complains: a `c.` year gets
/// five years, a year known to the decade or century gets that much.
fn slack(instant: &Instant) -> i32 {
   match (instant.qualifier, instant.precision) {
      (_, Precision::Century) => 100,
      (_, Precision::Decade) => 10,
      (Qualifier::Circa, Precision::Year) => 5,
      (_, Precision::Year) => 0,
   }
}

fn lower_of(instant: &Instant) -> Option<i32> {
   instant.lo.map(|year| year - slack(instant))
}

fn upper_of(instant: &Instant) -> Option<i32> {
   instant.hi.map(|year| year + slack(instant))
}

/// Hard bounds of a value: an open end (`before …`, `{ to: … }`) gives `None`.
fn bounds(when: &When) -> Bounds {
   match when {
      When::Instant(instant) => (lower_of(instant), upper_of(instant)),
      When::Span { from, to } => (
         from.as_ref().and_then(lower_of),
         to.as_ref().and_then(upper_of),
      ),
   }
}

/// Bounds as written, without the slack of fuzzy years; for checks where wider is stricter.
fn written_bounds(when: &When) -> Bounds {
   match when {
      When::Instant(instant) => (instant.lo, instant.hi),
      When::Span { from, to } => (from.and_then(|i| i.lo), to.and_then(|i| i.hi)),
   }
}

fn instants(when: &When) -> impl Iterator<Item = Instant> {
   let (first, second) = match when {
      When::Instant(instant) => (Some(*instant), None),
      When::Span { from, to } => (*from, *to),
   };

   first.into_iter().chain(second)
}

struct Checker {
   report: Report,
   declarations: HashMap<String, Declaration>,
   /// Region → parent.
   regions: HashMap<String, Option<String>>,
   /// Place → region.
   places: HashMap<String, String>,
   /// Places with both latitude and longitude.
   located: HashSet<String>,
   /// Group → parent.
   groups: HashMap<String, Option<String>>,
   /// Territory → enclosing territories.
   within: HashMap<String, Vec<String>>,
   /// Shape file paths, including malformed files. True if an outer ring collapses.
   shape_collapses: HashMap<String, bool>,
   people: BTreeSet<String>,
   parents_of: HashMap<String, Vec<String>>,
   ancestors_of: HashMap<String, Vec<String>>,
   referred: Vec<passages::Cited>,
   listed: Vec<passages::Cited>,
   /// Event → `partOf`.
   events: HashMap<String, Option<String>>,
   /// The events that are texts, or the finding of one.
   texts: HashMap<String, raw::TextKind>,
   /// Person → (born, died) bounds, for "was the writer alive?" checks.
   lifespans: HashMap<String, Bounds>,
   event_bounds: HashMap<String, Bounds>,
   group_bounds: HashMap<String, Bounds>,
   /// Fulfilment → the fulfilment it `extends`.
   fulfilments: HashMap<String, Option<String>>,
   fulfilment_bounds: HashMap<String, Bounds>,
   /// Fulfilments marked `future = true`.
   future_fulfilments: HashSet<String>,
   /// (book, chapter) → when its content originated, for chapters dated by an override.
   chapter_written: HashMap<(u8, u16), Bounds>,
   /// People named as writers anywhere; their writings place them on the time axis.
   writers: BTreeSet<String>,
   /// Places with a dated event or group: these tell the map when to draw a place of world history.
   told_places: HashSet<String>,
}

/// File + line context for messages.
#[derive(Clone, Copy)]
pub(crate) struct At<'a> {
   pub(crate) path: &'a str,
   pub(crate) line: u64,
}

impl Checker {
   fn check_color(&mut self, color: &Option<String>, at: At) {
      if let Some(value) = color
         && !PALETTE.contains(&value.as_str())
      {
         self.error(at, format!("unknown colour `{value}`: use `c1` to `c12`"));
      }
   }

   fn error(&mut self, at: At, message: impl Into<String>) {
      self.report.errors.push(Diagnostic {
         path: at.path.to_string(),
         line: at.line,
         message: message.into(),
      });
   }

   fn warn(&mut self, at: At, message: impl Into<String>) {
      self.report.warnings.push(Diagnostic {
         path: at.path.to_string(),
         line: at.line,
         message: message.into(),
      });
   }

   fn unplaced(&mut self, at: At, message: impl Into<String>) {
      self.report.unplaced.push(Diagnostic {
         path: at.path.to_string(),
         line: at.line,
         message: message.into(),
      });
   }

   fn declare(&mut self, id: &str, kind: &'static str, renamed_to: Option<&str>, at: At) {
      if !is_kebab_case(id) {
         self.error(
            at,
            format!("id `{id}` must be kebab-case (lowercase letters, digits and single dashes)"),
         );
      }

      if let Some((book, chapter)) = crate::books::parse_chapter_id(id) {
         let (name, _) = crate::books::chapter_name(book, chapter);
         self.error(
            at,
            format!("`{id}` is a chapter id ({name}); choose another id"),
         );
      }

      if let Some(previous) = self.declarations.get(id) {
         let message = format!(
            "duplicate id `{id}` (already used by a {} at {}:{})",
            previous.kind, previous.path, previous.line
         );
         self.error(at, message);
         return;
      }

      self.declarations.insert(
         id.to_string(),
         Declaration {
            kind,
            path: at.path.to_string(),
            line: at.line,
            renamed_to: renamed_to.map(str::to_string),
         },
      );
   }

   /// Declares an entry and the ids it used to have.
   fn declare_entry(&mut self, id: &str, former: &ScalarList, kind: &'static str, at: At) {
      self.declare(id, kind, None, at);

      for old in former.iter() {
         self.declare(old, "former id", Some(id), at);
      }
   }

   /// Checks that `id` names an entry of the given kind; explains renames and mixed-up kinds.
   fn check_id(&mut self, id: &str, kind: &'static str, at: At) -> bool {
      let message = match self.declarations.get(id) {
         Some(declaration) if declaration.kind == kind => return true,
         Some(Declaration {
            renamed_to: Some(current),
            ..
         }) => format!("{kind} `{id}` was renamed: use `{current}`"),
         Some(declaration) => format!(
            "`{id}` is {}, not {}",
            with_article(declaration.kind),
            with_article(kind)
         ),
         None => format!("unknown {kind} `{id}`"),
      };

      self.error(at, message);
      false
   }

   fn check_ids(&mut self, ids: &ScalarList, kind: &'static str, at: At) {
      for id in ids.iter() {
         self.check_id(id, kind, at);
      }
   }

   fn check_text(&mut self, text: &raw::Text, what: &str, at: At) {
      match text {
         StrOr::Str(value) => {
            if value.trim().is_empty() {
               self.error(at, format!("{what} is empty"));
            } else {
               self.warn(
                  at,
                  format!("{what} `{value}` has no Italian text; write {{ en: ..., it: ... }}"),
               );
            }
         }
         StrOr::Obj(object) => {
            let en = object.en.as_deref().map(str::trim).unwrap_or_default();
            let it = object.it.as_deref().map(str::trim).unwrap_or_default();

            if object.pt.as_deref().is_some_and(|pt| pt.trim().is_empty()) {
               self.warn(at, format!("{what} has no Portuguese text"));
            }

            match (en.is_empty(), it.is_empty()) {
               (true, true) => self.error(at, format!("{what} has no English text (`en` is required)")),
               (false, true) => self.warn(at, format!("{what} `{en}` has no Italian text")),
               (true, false) => self.error(
                  at,
                  format!("{what} `{it}` has no English text; `en` is the base, write {{ en = ..., it = ... }}"),
               ),
               (false, false) => {}
            }
         }
      }
   }

   fn check_optional_text(&mut self, text: &Option<raw::Text>, what: &str, at: At) {
      if let Some(text) = text {
         self.check_text(text, what, at);
      }
   }

   fn check_sources(&mut self, sources: &Sources, at: At) {
      for source in &sources.0 {
         if source.cite.trim().is_empty() {
            self.error(at, "a source needs `cite`");
         }
         if let Some(url) = &source.url
            && (!url.starts_with("https://") || url.contains(char::is_whitespace))
         {
            self.error(at, "source link must be an `https://` address");
         }
      }
   }

   fn check_reviewer(&mut self, reviewer: Option<&str>, at: At) {
      if reviewer.is_some_and(|name| name.trim().is_empty()) {
         self.error(at, "`reviewedBy` must not be blank");
      }
   }

   fn check_contributors(&mut self, ids: Option<&[String]>, at: At) {
      let Some(ids) = ids else { return };
      if ids.is_empty() {
         self.error(at, "`contributedBy` must not be empty");
      }
      let mut seen = BTreeSet::new();
      for id in ids {
         let valid = id.len() == 12
            && id.starts_with("c_")
            && id[2..]
               .bytes()
               .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit());
         if !valid {
            self.error(
               at,
               format!("contributor id `{id}` must be `c_` and 10 characters from a-z and 0-9"),
            );
         } else if !seen.insert(id) {
            self.error(at, format!("contributor id `{id}` is listed twice"));
         }
      }
   }

   fn check_defaults(&mut self, defaults: &raw::Defaults, src: Src) -> EntryReview {
      let at = At {
         path: src.path,
         line: 0,
      };
      self.check_sources(&defaults.sources, at);
      self.check_reviewer(defaults.reviewed_by.as_deref(), at);
      EntryReview {
         status: defaults.review.unwrap_or_default(),
         has_reviewer: defaults.reviewed_by.is_some(),
      }
   }

   fn check_review(
      &mut self,
      parent: EntryReview,
      review: Option<Review>,
      reviewed_by: Option<&str>,
      at: At,
   ) -> EntryReview {
      self.check_reviewer(reviewed_by, at);
      let effective = EntryReview {
         status: review.unwrap_or(parent.status),
         has_reviewer: reviewed_by.is_some() || parent.has_reviewer,
      };
      match effective.status {
         Review::Checked => {
            self.report.stats.checked += 1;
            if !effective.has_reviewer {
               self.warn(at, "`checked` needs `reviewedBy`: say who checked it");
            }
         }
         Review::Pending => {
            self.report.stats.pending += 1;
            if effective.has_reviewer {
               self.warn(at, "`reviewedBy` without `review = \"checked\"`");
            }
         }
      }
      effective
   }

   /// Applies the fallback rule and enforces "`high` means checked against a source".
   ///
   /// `top` is true for entries (a person, an event, an override…), which are checked even when
   /// their `high` comes from the file's `defaults`; nested records are checked only when they
   /// set `confidence` themselves, so one missing source is reported once.
   fn check_meta(
      &mut self,
      parent: Meta,
      confidence: Option<Confidence>,
      sources: &Sources,
      top: bool,
      what: &str,
      at: At,
   ) -> Meta {
      self.check_sources(sources, at);
      let meta = parent.child(confidence, sources);

      if (top || confidence.is_some()) && meta.confidence == Some(Confidence::High) && !meta.sourced
      {
         self.warn(
            at,
            format!(
               "{what} is `confidence = \"high\"` but cites no source; add `sources` or use `medium`"
            ),
         );
      }

      meta
   }

   fn check_tags(&mut self, tags: &ScalarList, at: At) {
      for tag in tags.iter() {
         if !is_kebab_case(tag) {
            self.error(at, format!("tag `{tag}` must be kebab-case"));
         }
      }
   }

   fn is_within(&self, region: &str, ancestor: &str) -> bool {
      let mut current = Some(region.to_string());
      let mut steps = 0;

      while let Some(id) = current {
         if id == ancestor {
            return true;
         }

         if steps > self.regions.len() {
            return false;
         }

         current = self.regions.get(&id).cloned().flatten();
         steps += 1;
      }

      false
   }

   /// Checks `region:` and `place:` ids, and that a place lies in (or around) the regions given.
   fn check_location(&mut self, regions: &ScalarList, places: &ScalarList, at: At) {
      self.check_ids(regions, "region", at);

      for place in places.iter() {
         if !self.check_id(place, "place", at) || regions.is_empty() {
            continue;
         }

         let Some(home) = self.places.get(place).cloned() else {
            continue;
         };
         let related = regions
            .iter()
            .any(|region| self.is_within(&home, region) || self.is_within(region, &home));

         if !related {
            self.warn(
               at,
               format!(
                  "place `{place}` is in `{home}`, not in `{}`; drop `region` (it comes from the place) or fix one of them",
                  regions.0.join("`, `")
               ),
            );
         }
      }
   }

   fn check_refs(&mut self, refs: &ScalarList, at: At) {
      for reference in refs.iter() {
         if let Err(message) = parse_ref(reference) {
            self.error(at, format!("bad Bible reference: {message}"));
         }
      }
   }

   /// Labels, provenance and alternative datings of a date in object form (recursively).
   fn check_when_extras(
      &mut self,
      when: &raw::When,
      what: &str,
      at: At,
      parent: Meta,
      alternative: bool,
   ) {
      let StrOr::Obj(object) = when else {
         if alternative {
            self.error(at, format!(
               "{what}: write it as a table with its own `sources`, `notes` or `chronology`, so it is clear where it comes from"
            ));
         }

         return;
      };

      self.check_optional_text(&object.label, &format!("{what} label"), at);
      let empty = Sources::default();
      let sources = object.sources.as_ref().unwrap_or(&empty);
      let meta = self.check_meta(parent, object.confidence, sources, false, what, at);

      if alternative {
         if !object.alternatives.is_empty() {
            self.error(
               at,
               format!("{what}: an alternative cannot have alternatives of its own"),
            );
         }

         if sources.is_empty() && object.notes.is_none() && object.chronology.is_none() {
            self.error(
               at,
               format!("{what} needs its own `sources`, `notes` or `chronology`"),
            );
         }
      } else {
         let name = format!("{what} alternative");

         for other in &object.alternatives {
            match convert_when(other).and_then(|when| check_order(&when).map(|()| when)) {
               Ok(when) => self.check_plausible(&when, &name, at),
               Err(message) => self.error(at, format!("{name}: {message}")),
            }

            self.check_when_extras(other, &name, at, Meta::default(), true);
         }
      }

      for endpoint in [&object.from, &object.to].into_iter().flatten() {
         self.check_when_extras(endpoint, what, at, meta, alternative);
      }
   }

   fn check_plausible(&mut self, when: &When, what: &str, at: At) {
      for instant in instants(when) {
         for year in [instant.lo, instant.hi].into_iter().flatten() {
            if year < EARLIEST_YEAR {
               self.warn(
                  at,
                  format!(
                     "{what}: {} is before 4026 BCE, where this chronology starts",
                     DisplayYear(year)
                  ),
               );
            } else if year > LATEST_YEAR {
               self.warn(
                  at,
                  format!(
                     "{what}: {} is suspiciously late; check the year",
                     DisplayYear(year)
                  ),
               );
            } else {
               continue;
            }

            return;
         }
      }
   }

   fn check_when(&mut self, when: &raw::When, what: &str, at: At, meta: Meta) -> Option<When> {
      self.check_when_extras(when, what, at, meta, false);

      match convert_when(when).and_then(|when| check_order(&when).map(|()| when)) {
         Ok(when) => {
            self.check_plausible(&when, what, at);
            Some(when)
         }
         Err(message) => {
            self.error(at, format!("{what}: {message}"));
            None
         }
      }
   }

   fn check_instant(
      &mut self,
      when: &raw::When,
      what: &str,
      at: At,
      meta: Meta,
   ) -> Option<Instant> {
      match self.check_when(when, what, at, meta)? {
         When::Instant(instant) => Some(instant),
         When::Span { .. } => {
            self.error(at, format!("{what} must be a single year, not a period"));
            None
         }
      }
   }

   fn check_refers_to(
      &mut self,
      items: &[raw::RefersTo],
      book: &bibliamap_core::BookMetadata,
      at: At,
      meta: Meta,
   ) -> Vec<passages::Cited> {
      let mut citations = Vec::new();
      let book_span = passages::writing_span(book.book_number, (1, book.chapters), (1, 999));
      for item in items {
         let object = match item {
            StrOr::Str(event) => {
               if !self.check_id(event, "event", at) {
                  continue;
               }
               citations.push(passages::Cited::new(
                  event,
                  raw::PassageMode::Narrates,
                  book_span,
                  "",
                  at,
               ));
               continue;
            }
            StrOr::Obj(object) => object,
         };
         let meta = self.check_meta(
            meta,
            object.confidence,
            &object.sources,
            false,
            "refersTo",
            at,
         );
         let has_place = !object.region.is_empty() || !object.place.is_empty();

         if object.future == Some(false) {
            self.error(at, "refersTo: write `future = true` or drop `future`");
         }

         let target = match (
            &object.event,
            &object.person,
            &object.when,
            object.future == Some(true),
         ) {
            (Some(event), None, None, false) => {
               let known = self.check_id(event, "event", at);

               if has_place {
                  self.error(
                     at,
                     format!("refersTo `{event}`: the region comes from the event"),
                  );
               }
               known.then_some(event.as_str())
            }
            (Some(_), _, Some(_), _) => {
               self.error(at, "refersTo: use either `event` or `when`, not both");
               None
            }
            (None, person, when, false) if person.is_some() || when.is_some() => {
               let known = person
                  .as_ref()
                  .is_some_and(|person| self.check_id(person, "person", at));

               if let Some(when) = when {
                  self.check_when(when, "refersTo", at, meta);
               }

               self.check_location(&object.region, &object.place, at);
               person.as_deref().filter(|_| known)
            }
            (None, None, None, true) => {
               if has_place {
                  self.error(at, "refersTo: `future = true` takes no region or place");
               }
               None
            }
            (None, None, None, false) => {
               self.error(
                  at,
                  "refersTo: needs `event`, `person`, `when` or `future = true`",
               );
               None
            }
            _ => {
               self.error(at, "refersTo: use one target per item: `event`, `person` (with an optional `when`), `when`, or `future = true`");
               None
            }
         };

         let mode = object.mode.map(raw::PassageMode::from).unwrap_or_default();
         if let Some(target) = target
            && object.refs.is_empty()
         {
            citations.push(passages::Cited::new(target, mode, book_span, "", at));
         }

         for reference in object.refs.iter() {
            match parse_ref(reference) {
               Ok(parsed) if parsed.start / 1_000_000 != i32::from(book.book_number) => self.error(
                  at,
                  format!("refersTo refs `{reference}` must be verses of this book"),
               ),
               Ok(parsed) => {
                  if let Some(target) = target {
                     citations.push(passages::Cited::new(
                        target,
                        mode,
                        passages::verse_span(parsed),
                        reference,
                        at,
                     ));
                  }
               }
               Err(message) => self.error(at, format!("bad Bible reference: {message}")),
            }
         }

         self.check_optional_text(&object.label, "refersTo label", at);
      }
      citations
   }

   fn check_writers(&mut self, writers: &[raw::Writer], at: At, meta: Meta) {
      for writer in writers {
         match writer {
            StrOr::Str(id) => {
               self.check_id(id, "person", at);
            }
            StrOr::Obj(object) => {
               self.check_id(&object.person, "person", at);
               self.check_meta(
                  meta,
                  object.confidence,
                  &object.sources,
                  false,
                  "writer",
                  at,
               );
            }
         }
      }
   }

   fn check_writing_place(&mut self, place: &raw::WritingPlace, at: At, meta: Meta) {
      match place {
         StrOr::Str(id) => {
            let kind = self
               .declarations
               .get(id)
               .map(|declaration| declaration.kind);

            if !matches!(kind, Some("region" | "place")) {
               // Reports "unknown", "renamed" or "is a person, not a region".
               self.check_id(id, "region", at);
            }
         }
         StrOr::Obj(object) => {
            if object.region.is_empty() && object.place.is_empty() {
               self.error(at, "place needs a `region` or a `place`");
            }

            self.check_location(&object.region, &object.place, at);
            self.check_optional_text(&object.name, "place name", at);
            self.check_meta(meta, object.confidence, &object.sources, false, "place", at);
         }
      }
   }

   fn check_coordinates(&mut self, lat: Option<f64>, lon: Option<f64>, at: At) {
      if let Some(lat) = lat
         && !(-90.0..=90.0).contains(&lat)
      {
         self.error(at, format!("lat {lat} is out of range"));
      }

      if let Some(lon) = lon
         && !(-180.0..=180.0).contains(&lon)
      {
         self.error(at, format!("lon {lon} is out of range"));
      }

      if lat.is_some() != lon.is_some() {
         self.error(at, "give both `lat` and `lon`, or neither");
      }
   }

   /// Reports a parent chain (`parent:`, `partOf:`) that loops back to `id`.
   fn check_no_cycle(
      &mut self,
      id: &str,
      parent: &str,
      parents: impl Fn(&Self, &str) -> Option<String>,
      what: &str,
      at: At,
   ) {
      let mut current = Some(parent.to_string());
      let mut steps = 0;

      while let Some(next) = current {
         if next == id || steps > self.declarations.len() {
            self.error(at, format!("{what} `{id}` is its own ancestor"));
            return;
         }

         current = parents(self, &next);
         steps += 1;
      }
   }
}

fn is_kebab_case(id: &str) -> bool {
   !id.is_empty()
      && !id.starts_with('-')
      && !id.ends_with('-')
      && !id.contains("--")
      && id.chars().all(|character| {
         character.is_ascii_lowercase() || character.is_ascii_digit() || character == '-'
      })
}

/// Converts a raw date (string or object form) into a normalized [`When`].
///
/// Only the preferred value is converted; `alternatives` are checked by the validator and
/// carried through by the compile step.
pub fn convert_when(raw: &raw::When) -> Result<When, String> {
   let object = match raw {
      StrOr::Str(text) => return parse_when(text),
      StrOr::Obj(object) => object,
   };
   let forms = [
      object.year.is_some(),
      object.between.is_some(),
      object.from.is_some() || object.to.is_some(),
   ]
   .into_iter()
   .filter(|used| *used)
   .count();

   if forms != 1 {
      return Err("use exactly one of `year`, `between`, or `from`/`to`".to_string());
   }

   if let Some(year) = &object.year {
      let mut instant = parse_instant(year)?;

      if let Some(qualifier) = object.qualifier {
         if qualifier == Qualifier::Between {
            return Err("write a window as `between = [A, B]`".to_string());
         }

         if instant.qualifier != Qualifier::Exact && instant.qualifier != qualifier {
            return Err(format!(
               "`{year}` already has a qualifier; drop the `qualifier` field"
            ));
         }

         let base = instant.lo.or(instant.hi).expect("a year has a bound");
         instant = Instant::year(base, qualifier);
      }

      instant.precision = object.precision.unwrap_or_default();
      return Ok(When::Instant(instant));
   }

   if object.qualifier.is_some() {
      return Err("`qualifier` goes with `year`".to_string());
   }

   if let Some(window) = &object.between {
      let [first, second] = window.as_slice() else {
         return Err("`between` takes exactly two years".to_string());
      };
      let mut instant = date::between(first, second, &format!("between {first} and {second}"))?;
      instant.precision = object.precision.unwrap_or_default();
      return Ok(When::Instant(instant));
   }

   if object.precision.is_some() {
      return Err("`precision` goes on the `from`/`to` years, not on the period".to_string());
   }

   let endpoint = |value: &Option<Box<raw::When>>, name: &str| -> Result<Option<Instant>, String> {
      match value.as_deref() {
         None => Ok(None),
         Some(value) => match convert_when(value)? {
            When::Instant(instant) => Ok(Some(instant)),
            When::Span { .. } => Err(format!("`{name}` must be a single year")),
         },
      }
   };

   Ok(When::Span {
      from: endpoint(&object.from, "from")?,
      to: endpoint(&object.to, "to")?,
   })
}

/// Bounds of a raw date, or "unknown" when it does not parse (the error is reported elsewhere).
fn raw_bounds(when: Option<&raw::When>) -> Bounds {
   when
      .and_then(|when| convert_when(when).ok())
      .map_or((None, None), |when| bounds(&when))
}

/// One parsed file, with what is needed to turn byte offsets into line numbers.
pub(crate) struct Loaded<T> {
   pub(crate) path: String,
   /// Byte offset at which each line starts.
   pub(crate) line_starts: Vec<usize>,
   pub(crate) data: T,
}

impl<T> Loaded<T> {
   pub(crate) fn parts(&self) -> (Src<'_>, &T) {
      (
         Src {
            path: &self.path,
            line_starts: &self.line_starts,
         },
         &self.data,
      )
   }
}

/// The file an entry comes from: its path for messages, and its line table.
#[derive(Clone, Copy)]
pub(crate) struct Src<'a> {
   pub(crate) path: &'a str,
   pub(crate) line_starts: &'a [usize],
}

impl<'a> Src<'a> {
   /// Where a spanned value was written.
   pub(crate) fn at<T>(self, value: &Spanned<T>) -> At<'a> {
      At {
         path: self.path,
         line: line_of(self.line_starts, value.span().start),
      }
   }
}

pub(crate) fn line_starts(text: &str) -> Vec<usize> {
   std::iter::once(0)
      .chain(text.match_indices('\n').map(|(index, _)| index + 1))
      .collect()
}

/// 1-based line of a byte offset.
pub(crate) fn line_of(line_starts: &[usize], offset: usize) -> u64 {
   line_starts.partition_point(|start| *start <= offset) as u64
}

#[allow(dead_code)] // Read by the body validator and exporter in Track R.
pub(crate) struct Body {
   pub path: String,
   pub article: String,
   pub lang: Lang,
   pub text: String,
}

#[derive(Default)]
pub(crate) struct Parsed {
   pub(crate) regions: Vec<Loaded<raw::RegionsFile>>,
   pub(crate) places: Vec<Loaded<raw::PlacesFile>>,
   pub(crate) groups: Vec<Loaded<raw::GroupsFile>>,
   pub(crate) territories: Vec<Loaded<raw::TerritoriesFile>>,
   pub(crate) people: Vec<Loaded<raw::PeopleFile>>,
   pub(crate) lineages: Vec<Loaded<raw::LineagesFile>>,
   pub(crate) events: Vec<Loaded<raw::EventsFile>>,
   pub(crate) journeys: Vec<Loaded<raw::JourneysFile>>,
   pub(crate) prophecies: Vec<Loaded<raw::PropheciesFile>>,
   pub(crate) writings: Vec<Loaded<raw::WritingFile>>,
   pub(crate) shapes: BTreeMap<String, String>,
   pub(crate) articles: Vec<Loaded<raw::ArticleMeta>>,
   pub(crate) bodies: Vec<Body>,
   pub(crate) checklists: Vec<(String, String)>,
   // A malformed meta.toml still exists for the folder-level checks.
   article_folders: BTreeMap<String, (bool, bool)>,
   article_field_lines: BTreeMap<String, BTreeMap<String, u64>>,
}

pub(crate) fn parse_sources(sources: &[Source], report: &mut Report) -> Parsed {
   fn parse<T: serde::de::DeserializeOwned>(
      source: &Source,
      report: &mut Report,
   ) -> Option<Loaded<T>> {
      let line_starts = line_starts(&source.text);

      match toml::from_str::<T>(&source.text) {
         Ok(data) => Some(Loaded {
            path: source.path.clone(),
            line_starts,
            data,
         }),
         Err(error) => {
            report.errors.push(Diagnostic {
               path: source.path.clone(),
               line: error
                  .span()
                  .map_or(0, |span| line_of(&line_starts, span.start)),
               message: error.message().to_string(),
            });
            None
         }
      }
   }

   let mut parsed = Parsed::default();
   for source in sources {
      let article = source
         .path
         .strip_prefix("research/")
         .and_then(|path| path.split_once('/'))
         .map(|(folder, _)| folder);
      if let Some(folder) = article {
         let (meta, body) = parsed.article_folders.entry(folder.to_owned()).or_default();
         *meta |= source.kind == FileKind::ArticleMeta;
         *body |= matches!(source.kind, FileKind::ArticleBody(_));
      }
      match source.kind {
         FileKind::Regions => parsed.regions.extend(parse(source, report)),
         FileKind::Places => parsed.places.extend(parse(source, report)),
         FileKind::Groups => parsed.groups.extend(parse(source, report)),
         FileKind::Territories => parsed.territories.extend(parse(source, report)),
         FileKind::Shape => {
            parsed
               .shapes
               .insert(source.path.clone(), source.text.clone());
         }
         FileKind::People => parsed.people.extend(parse(source, report)),
         FileKind::Lineages => parsed.lineages.extend(parse(source, report)),
         FileKind::Events => parsed.events.extend(parse(source, report)),
         FileKind::Journeys => parsed.journeys.extend(parse(source, report)),
         FileKind::Prophecies => parsed.prophecies.extend(parse(source, report)),
         FileKind::Writing => parsed.writings.extend(parse(source, report)),
         FileKind::ArticleMeta => {
            if let Some(file) = parse(source, report) {
               // Optional fields have unspanned raw types. Keep their TOML locations
               // separately so their diagnostics point to the submitted field.
               let fields: BTreeMap<String, Spanned<serde::de::IgnoredAny>> =
                  toml::from_str(&source.text).expect("already parsed as article metadata");
               let lines = fields
                  .into_iter()
                  .map(|(name, value)| (name, line_of(&file.line_starts, value.span().start)))
                  .collect();
               parsed
                  .article_field_lines
                  .insert(source.path.clone(), lines);
               parsed.articles.push(file);
            }
         }
         FileKind::ArticleBody(lang) => parsed.bodies.push(Body {
            path: source.path.clone(),
            article: article.unwrap_or_default().into(),
            lang,
            text: source.text.clone(),
         }),
         FileKind::Checklist => parsed
            .checklists
            .push((source.path.clone(), source.text.clone())),
         // An empty article directory is diagnosed by check_articles at its folder path.
         FileKind::Stray if article.is_some() && source.path.ends_with('/') => {}
         FileKind::Stray
            if source.path.starts_with("research/") || source.path.starts_with("checklists/") =>
         {
            report.errors.push(Diagnostic {
               path: source.path.clone(),
               line: 0,
               message: "does not belong here".into(),
            })
         }
         FileKind::Stray => report.errors.push(Diagnostic {
            path: source.path.clone(),
            line: 0,
            message: format!(
               "does not belong here: timeline data is `.toml` files under {}",
               FileKind::DIRECTORIES
                  .iter()
                  .map(|(name, _)| format!("{name}/"))
                  .collect::<Vec<_>>()
                  .join(", ")
            ),
         }),
      }
   }

   parsed
}

/// Validates a set of sources. Never panics on bad input; everything ends up in the report.
pub fn validate(sources: &[Source]) -> Report {
   let mut report = Report::default();
   let parsed = parse_sources(sources, &mut report);
   let mut checker = Checker {
      report,
      declarations: HashMap::new(),
      regions: HashMap::new(),
      places: HashMap::new(),
      located: HashSet::new(),
      groups: HashMap::new(),
      within: HashMap::new(),
      shape_collapses: HashMap::new(),
      people: BTreeSet::new(),
      parents_of: HashMap::new(),
      ancestors_of: HashMap::new(),
      referred: Vec::new(),
      listed: Vec::new(),
      events: HashMap::new(),
      texts: HashMap::new(),
      lifespans: HashMap::new(),
      event_bounds: HashMap::new(),
      group_bounds: HashMap::new(),
      fulfilments: HashMap::new(),
      fulfilment_bounds: HashMap::new(),
      future_fulfilments: HashSet::new(),
      chapter_written: HashMap::new(),
      writers: BTreeSet::new(),
      told_places: HashSet::new(),
   };

   // Pass 1: check entry reviews and declare ids before resolving cross-file references.
   for (src, file) in parsed.regions.iter().map(Loaded::parts) {
      let defaults = checker.check_defaults(&file.defaults, src);
      for region in &file.regions {
         let at = src.at(&region.id);
         checker.check_review(defaults, region.review, region.reviewed_by.as_deref(), at);
         checker.check_contributors(region.contributed_by.as_deref(), at);
         checker.declare_entry(region.id.get_ref(), &region.former_ids, "region", at);
         checker
            .regions
            .insert(region.id.get_ref().clone(), region.parent.clone());
      }
   }

   for (src, file) in parsed.places.iter().map(Loaded::parts) {
      let defaults = checker.check_defaults(&file.defaults, src);
      for place in &file.places {
         let at = src.at(&place.id);
         checker.check_review(defaults, place.review, place.reviewed_by.as_deref(), at);
         checker.check_contributors(place.contributed_by.as_deref(), at);
         checker.declare_entry(place.id.get_ref(), &place.former_ids, "place", at);
         if place.lat.is_some() && place.lon.is_some() {
            checker.located.insert(place.id.get_ref().clone());
         }
         checker
            .places
            .insert(place.id.get_ref().clone(), place.region.clone());
      }
   }

   for (src, file) in parsed.groups.iter().map(Loaded::parts) {
      let defaults = checker.check_defaults(&file.defaults, src);
      for group in &file.groups {
         let at = src.at(&group.id);
         checker.check_review(defaults, group.review, group.reviewed_by.as_deref(), at);
         checker.check_contributors(group.contributed_by.as_deref(), at);
         checker.declare_entry(group.id.get_ref(), &group.former_ids, "group", at);
         checker
            .groups
            .insert(group.id.get_ref().clone(), group.parent.clone());
         checker
            .group_bounds
            .insert(group.id.get_ref().clone(), raw_bounds(group.when.as_ref()));
      }
   }

   for (src, file) in parsed.people.iter().map(Loaded::parts) {
      let defaults = checker.check_defaults(&file.defaults, src);
      for person in &file.people {
         let at = src.at(&person.id);
         checker.check_review(defaults, person.review, person.reviewed_by.as_deref(), at);
         checker.check_contributors(person.contributed_by.as_deref(), at);
         checker.declare_entry(person.id.get_ref(), &person.former_ids, "person", at);
         checker.people.insert(person.id.get_ref().clone());
         checker.parents_of.insert(
            person.id.get_ref().clone(),
            person.parents.ids().map(str::to_owned).collect(),
         );
         checker.ancestors_of.insert(
            person.id.get_ref().clone(),
            person
               .ancestors
               .iter()
               .map(|ancestor| ancestor.person.clone())
               .collect(),
         );
         checker.lifespans.insert(
            person.id.get_ref().clone(),
            (
               raw_bounds(person.born.as_ref()).0,
               raw_bounds(person.died.as_ref()).1,
            ),
         );
      }
   }

   for (src, file) in parsed.events.iter().map(Loaded::parts) {
      let defaults = checker.check_defaults(&file.defaults, src);
      for event in &file.events {
         let at = src.at(&event.id);
         checker.check_review(defaults, event.review, event.reviewed_by.as_deref(), at);
         checker.check_contributors(event.contributed_by.as_deref(), at);
         checker.declare_entry(event.id.get_ref(), &event.former_ids, "event", at);
         checker
            .events
            .insert(event.id.get_ref().clone(), event.part_of.clone());
         if let Some(kind) = event.text_kind {
            checker.texts.insert(event.id.get_ref().clone(), kind);
         }
         checker
            .event_bounds
            .insert(event.id.get_ref().clone(), raw_bounds(Some(&event.when)));
      }
   }

   for (src, file) in parsed.prophecies.iter().map(Loaded::parts) {
      let defaults = checker.check_defaults(&file.defaults, src);
      for prophecy in &file.prophecies {
         let at = src.at(&prophecy.id);
         let review = checker.check_review(
            defaults,
            prophecy.review,
            prophecy.reviewed_by.as_deref(),
            at,
         );
         checker.check_contributors(prophecy.contributed_by.as_deref(), at);
         checker.declare_entry(prophecy.id.get_ref(), &prophecy.former_ids, "prophecy", at);

         for fulfilment in &prophecy.fulfilments {
            let at = src.at(&fulfilment.id);
            checker.check_review(
               review,
               fulfilment.review,
               fulfilment.reviewed_by.as_deref(),
               at,
            );
            checker.check_contributors(fulfilment.contributed_by.as_deref(), at);
            let id = fulfilment.id.get_ref();
            checker.declare_entry(id, &fulfilment.former_ids, "fulfilment", at);
            checker
               .fulfilments
               .insert(id.clone(), fulfilment.extends.clone());

            // The date of a fulfilment is its own `when`, or that of its event.
            let bounds = match (&fulfilment.when, &fulfilment.event) {
               (Some(when), _) => raw_bounds(Some(when)),
               (None, Some(event)) => checker.event_bounds.get(event).copied().unwrap_or_default(),
               (None, None) => (None, None),
            };
            checker.fulfilment_bounds.insert(id.clone(), bounds);

            if fulfilment.future == Some(true) {
               checker.future_fulfilments.insert(id.clone());
            }
         }
      }
   }

   for (src, file) in parsed.lineages.iter().map(Loaded::parts) {
      let defaults = checker.check_defaults(&file.defaults, src);
      for lineage in &file.lineages {
         let at = src.at(&lineage.id);
         checker.check_review(defaults, lineage.review, lineage.reviewed_by.as_deref(), at);
         checker.check_contributors(lineage.contributed_by.as_deref(), at);
         checker.declare_entry(lineage.id.get_ref(), &lineage.former_ids, "lineage", at);
      }
   }

   for (src, file) in parsed.journeys.iter().map(Loaded::parts) {
      let defaults = checker.check_defaults(&file.defaults, src);
      for journey in &file.journeys {
         let at = src.at(&journey.id);
         checker.check_review(defaults, journey.review, journey.reviewed_by.as_deref(), at);
         checker.check_contributors(journey.contributed_by.as_deref(), at);
         checker.declare_entry(journey.id.get_ref(), &journey.former_ids, "journey", at);
      }
   }

   for (src, file) in parsed.territories.iter().map(Loaded::parts) {
      let defaults = checker.check_defaults(&file.defaults, src);
      for territory in &file.territories {
         let at = src.at(&territory.id);
         checker.check_review(
            defaults,
            territory.review,
            territory.reviewed_by.as_deref(),
            at,
         );
         checker.check_contributors(territory.contributed_by.as_deref(), at);
         let id = territory.id.get_ref();
         checker.declare_entry(id, &territory.former_ids, "territory", at);
         checker
            .within
            .insert(id.clone(), territory.within.0.clone());
      }
   }

   for (src, file) in parsed.writings.iter().map(Loaded::parts) {
      let defaults = checker.check_defaults(&file.defaults, src);
      checker.check_review(
         defaults,
         file.review,
         file.reviewed_by.as_deref(),
         src.at(&file.book),
      );
      checker.check_contributors(file.contributed_by.as_deref(), src.at(&file.book));
      for item in &file.overrides {
         checker.check_review(
            defaults,
            item.review,
            item.reviewed_by.as_deref(),
            src.at(&item.chapters),
         );
         checker.check_contributors(item.contributed_by.as_deref(), src.at(&item.chapters));
      }

      let overrides = file
         .overrides
         .iter()
         .filter_map(|item| item.writers.as_ref());

      for writer in file.writers.iter().chain(overrides.flatten()) {
         let id = match writer {
            StrOr::Str(id) => id,
            StrOr::Obj(object) => &object.person,
         };
         checker.writers.insert(id.clone());
      }
   }

   for (path, text) in &parsed.shapes {
      let collapsed = match crate::geo::parse_shape(text) {
         Ok(shape) => shape
            .polygons
            .iter()
            .any(|rings| crate::compile::rounded_polygon(rings).is_none()),
         Err(message) => {
            checker.error(At { path, line: 0 }, message);
            false
         }
      };
      checker.shape_collapses.insert(path.clone(), collapsed);
   }

   let index = Index::build(&parsed);

   // Pass 2: check every entity.
   for (src, file) in parsed.regions.iter().map(Loaded::parts) {
      check_no_scope(&mut checker, src, &file.defaults);
      let meta = Meta::defaults(&file.defaults);

      for region in &file.regions {
         check_region(&mut checker, src, region, meta);
      }
   }

   for (src, file) in parsed.places.iter().map(Loaded::parts) {
      let meta = Meta::defaults(&file.defaults);

      for place in &file.places {
         check_place(&mut checker, src, place, meta);
      }
   }

   for (src, file) in parsed.groups.iter().map(Loaded::parts) {
      let meta = Meta::defaults(&file.defaults);

      for group in &file.groups {
         check_group(&mut checker, src, group, meta);
      }
   }

   for (src, file) in parsed.people.iter().map(Loaded::parts) {
      let meta = Meta::defaults(&file.defaults);

      for person in &file.people {
         check_person(&mut checker, src, person, meta);
      }
   }

   for (src, file) in parsed.events.iter().map(Loaded::parts) {
      let meta = Meta::defaults(&file.defaults);

      for event in &file.events {
         check_event(&mut checker, src, event, meta);
      }
   }

   for (src, file) in parsed.lineages.iter().map(Loaded::parts) {
      check_no_scope(&mut checker, src, &file.defaults);
      let meta = Meta::defaults(&file.defaults);
      for lineage in &file.lineages {
         descent::check_lineage(&mut checker, src, lineage, meta);
      }
   }

   for (src, file) in parsed.journeys.iter().map(Loaded::parts) {
      check_no_scope(&mut checker, src, &file.defaults);
      let meta = Meta::defaults(&file.defaults);
      for journey in &file.journeys {
         journeys::check_journey(&mut checker, src, journey, meta);
      }
   }

   let mut held = Vec::new();
   for (src, file) in parsed.territories.iter().map(Loaded::parts) {
      check_no_scope(&mut checker, src, &file.defaults);
      let meta = Meta::defaults(&file.defaults);
      for territory in &file.territories {
         if let Some(entry) = territories::check_territory(&mut checker, src, territory, meta) {
            held.push(entry);
         }
      }
   }
   territories::check_territory_overlaps(&mut checker, &held);

   let mut books: HashMap<u8, String> = HashMap::new();
   let mut overridden: BTreeSet<(u8, u16)> = BTreeSet::new();

   for (src, file) in parsed.writings.iter().map(Loaded::parts) {
      check_no_scope(&mut checker, src, &file.defaults);
      check_writing(&mut checker, src, file, &mut books, &mut overridden);
   }

   if !parsed.writings.is_empty() {
      let missing: Vec<String> = (1..=BOOK_COUNT as u8)
         .filter(|book| !books.contains_key(book))
         .map(|book| book_by_number(book).expect("book exists").name.to_string())
         .collect();

      if !missing.is_empty() {
         checker.warn(
            At {
               path: "writings",
               line: 0,
            },
            format!("no writing file yet for: {}", missing.join(", ")),
         );
      }
   }

   // Prophecies come last: they are checked against the resolved dates of their chapters.
   for (src, file) in parsed.prophecies.iter().map(Loaded::parts) {
      check_no_scope(&mut checker, src, &file.defaults);
      let meta = Meta::defaults(&file.defaults);

      for prophecy in &file.prophecies {
         check_prophecy(&mut checker, src, prophecy, meta);
      }
   }

   let overrides = || parsed.writings.iter().flat_map(|file| &file.data.overrides);
   let prophecies = || {
      parsed
         .prophecies
         .iter()
         .flat_map(|file| &file.data.prophecies)
   };

   let journeys = || parsed.journeys.iter().flat_map(|file| &file.data.journeys);
   checker.report.stats = Stats {
      regions: checker.regions.len(),
      places: checker.places.len(),
      groups: checker.groups.len(),
      territories: parsed
         .territories
         .iter()
         .map(|file| file.data.territories.len())
         .sum(),
      shapes: sources
         .iter()
         .filter(|source| source.kind == FileKind::Shape)
         .count(),
      people: checker.people.len(),
      lineages: parsed
         .lineages
         .iter()
         .map(|file| file.data.lineages.len())
         .sum(),
      events: checker.events.len(),
      journeys: journeys().count(),
      legs: journeys().map(|journey| journey.legs.len()).sum(),
      prophecies: prophecies().count(),
      fulfilments: prophecies()
         .map(|prophecy| prophecy.fulfilments.len())
         .sum(),
      books: books.len(),
      overrides: overrides().count(),
      sections: overrides().filter(|item| item.verses.is_some()).count(),
      overridden_chapters: overridden.len(),
      ..checker.report.stats
   };

   for (src, file) in parsed.places.iter().map(Loaded::parts) {
      if file.defaults.scope != Some(raw::Scope::World) {
         continue;
      }
      for place in &file.places {
         let id = place.id.get_ref();
         if !checker.told_places.contains(id) {
            checker.warn(
               src.at(&place.id),
               format!("no event or group is at `{id}`: the map cannot tell when to draw it"),
            );
         }
      }
   }

   research::check_articles(&mut checker, &parsed, &index);
   checklists::check_checklists(&mut checker, &parsed, &index);
   passages::check_passage_overlaps(&mut checker);
   checker.report
}

fn check_no_scope(checker: &mut Checker, src: Src, defaults: &raw::Defaults) {
   if defaults.scope.is_some() {
      checker.error(
         At {
            path: src.path,
            line: 0,
         },
         "`scope` under `[defaults]` only applies to people, events, groups and places",
      );
   }
}

fn check_region(checker: &mut Checker, src: Src, region: &raw::Region, defaults: Meta) {
   let at = src.at(&region.id);
   let id = region.id.get_ref().as_str();
   let what = format!("region `{id}`");

   checker.check_text(&region.name, &format!("{what} name"), at);
   if let Some(short) = &region.short {
      checker.check_text(short, &format!("{what} short"), at);
      check_shorter(checker, short, &region.name, &what, at);
   }
   checker.check_color(&region.color, at);
   checker.check_meta(
      defaults,
      region.confidence,
      &region.sources,
      true,
      &what,
      at,
   );

   if let Some(parent) = &region.parent
      && checker.check_id(parent, "region", at)
   {
      checker.check_no_cycle(
         id,
         parent,
         |checker, id| checker.regions.get(id).cloned().flatten(),
         "region",
         at,
      );
   }

   checker.check_coordinates(region.lat, region.lon, at);
}

fn check_place(checker: &mut Checker, src: Src, place: &raw::Place, defaults: Meta) {
   let at = src.at(&place.id);
   let what = format!("place `{}`", place.id.get_ref());

   checker.check_text(&place.name, &format!("{what} name"), at);
   let meta = checker.check_meta(defaults, place.confidence, &place.sources, true, &what, at);
   checker.check_id(&place.region, "region", at);
   checker.check_coordinates(place.lat, place.lon, at);
   checker.check_refs(&place.refs, at);

   if let Some(when) = &place.when {
      checker.check_when(when, "when", at, meta);
   }
   if let Some(ended) = &place.ended {
      match ended {
         StrOr::Str(event) => {
            checker.check_id(event, "event", at);
         }
         StrOr::Obj(_) => checker.check_text(ended, &format!("{what} ended"), at),
      }
   }
   if let Some(today) = &place.today {
      checker.check_optional_text(&today.name, &format!("{what} today.name"), at);
      if today.name.is_none() && today.state.is_none() {
         checker.error(at, format!("{what}: `today` needs `name` or `state`"));
      }
   }
   if place.importance.is_some() && (place.lat.is_none() || place.lon.is_none()) {
      checker.warn(
         at,
         format!("{what} has `importance` but no coordinates, so the map cannot place it"),
      );
   }
}

fn check_group(checker: &mut Checker, src: Src, group: &raw::Group, defaults: Meta) {
   let at = src.at(&group.id);
   let id = group.id.get_ref().as_str();
   let what = format!("group `{id}`");

   checker.check_text(&group.name, &format!("{what} name"), at);
   if let Some(short) = &group.short {
      checker.check_text(short, &format!("{what} short"), at);
      check_shorter(checker, short, &group.name, &what, at);
   }
   checker.check_color(&group.color, at);
   let meta = checker.check_meta(defaults, group.confidence, &group.sources, true, &what, at);

   if let Some(parent) = &group.parent
      && checker.check_id(parent, "group", at)
   {
      checker.check_no_cycle(
         id,
         parent,
         |checker, id| checker.groups.get(id).cloned().flatten(),
         "group",
         at,
      );
   }

   if let Some(when) = &group.when {
      checker.check_when(when, "when", at, meta);
      checker
         .told_places
         .extend(group.place.iter().map(str::to_owned));
   }

   checker.check_location(&group.region, &group.place, at);
   checker.check_refs(&group.refs, at);
   checker.check_tags(&group.tags, at);
}

/// A short name stands in for the name where the name does not fit, so in every language the
/// reader sees it (`short[lang] ?? short.en` against `name[lang] ?? name.en`) it must be shorter.
fn check_shorter(checker: &mut Checker, short: &raw::Text, name: &raw::Text, what: &str, at: At) {
   let (short, name) = (LangText::from_raw(short), LangText::from_raw(name));
   for lang in [Lang::En, Lang::It, Lang::Pt] {
      let given = match lang {
         Lang::En => true,
         Lang::It => short.it.is_some() || name.it.is_some(),
         Lang::Pt => short.pt.is_some() || name.pt.is_some(),
      };
      let (s, n) = (short.get(lang).trim(), name.get(lang).trim());
      if given && !s.is_empty() && !n.is_empty() && s.chars().count() >= n.chars().count() {
         checker.error(
            at,
            format!(
               "{what} short `{s}` ({}) is not shorter than its name `{n}`",
               lang.as_str()
            ),
         );
      }
   }
}

fn check_person(checker: &mut Checker, src: Src, person: &raw::Person, defaults: Meta) {
   let at = src.at(&person.id);
   let id = person.id.get_ref().as_str();
   let what = format!("person `{id}`");
   if person.importance.is_some() {
      checker.error(
         at,
         format!("{what} cannot set `importance`. Remove it. The compiler derives the grade from named verses and article length."),
      );
   }

   checker.check_text(&person.name, &format!("{what} name"), at);
   if let Some(short) = &person.short {
      checker.check_text(short, &format!("{what} short"), at);
      check_shorter(checker, short, &person.name, &what, at);
   }
   let mut seen_roles = HashSet::new();
   for role in &person.roles {
      if !seen_roles.insert(role) {
         checker.warn(at, format!("role `{role}` is listed twice"));
      }
   }
   let meta = checker.check_meta(
      defaults,
      person.confidence,
      &person.sources,
      true,
      &what,
      at,
   );

   let born = person
      .born
      .as_ref()
      .and_then(|born| checker.check_instant(born, "born", at, meta));
   let died = person
      .died
      .as_ref()
      .and_then(|died| checker.check_instant(died, "died", at, meta));

   if let (Some(born), Some(died)) = (born, died)
      && let (Some(start), Some(end)) = (born.lo, died.hi)
      && start > end
   {
      checker.error(
         at,
         format!(
            "born ({}) after died ({})",
            DisplayYear(start),
            DisplayYear(end)
         ),
      );
   }

   checker.check_ids(&person.region, "region", at);

   for period in &person.periods {
      if period.region.is_empty() && period.place.is_empty() {
         checker.error(at, "period needs a `region` or a `place`");
      }

      checker.check_location(&period.region, &period.place, at);
      checker.check_optional_text(&period.label, "period label", at);
      let meta = checker.check_meta(
         meta,
         period.confidence,
         &period.sources,
         false,
         "period",
         at,
      );

      let office = period
         .of
         .as_ref()
         .filter(|group| checker.check_id(group, "group", at));

      let Some(when) = checker.check_when(&period.when, "period", at, meta) else {
         continue;
      };

      if let Some(group) = office
         && is_outside(
            bounds(&when),
            checker.group_bounds.get(group).copied().unwrap_or_default(),
         )
      {
         checker.warn(
            at,
            format!("`{id}` holds an office `of = \"{group}\"` outside that group's dates"),
         );
      }

      if let (Some(start), Some(birth)) = (when.earliest(), born.and_then(|born| born.lo))
         && start < birth
      {
         checker.warn(
            at,
            format!(
               "`{id}` period starts ({}) before birth ({})",
               DisplayYear(start),
               DisplayYear(birth)
            ),
         );
      }

      if let (Some(end), Some(death)) = (when.latest(), died.and_then(|died| died.hi))
         && end > death
      {
         checker.warn(
            at,
            format!(
               "`{id}` period ends ({}) after death ({})",
               DisplayYear(end),
               DisplayYear(death)
            ),
         );
      }
   }

   descent::check_descent(checker, at, person, meta);
   let relations = person
      .relations
      .iter()
      .map(|relation| relation.person.as_str());

   for relative in person.spouses.iter().chain(relations) {
      if relative == id {
         checker.error(at, format!("`{id}` cannot be related to itself"));
      } else {
         checker.check_id(relative, "person", at);
      }
   }

   for relation in &person.relations {
      checker.check_optional_text(&relation.label, "relation label", at);
      checker.check_meta(
         meta,
         relation.confidence,
         &relation.sources,
         false,
         "relation",
         at,
      );
   }

   checker.check_ids(&person.groups, "group", at);
   checker.check_refs(&person.refs, at);
   passages::check_passages(checker, at, id, &person.passages, true, meta);
   checker.check_tags(&person.tags, at);

   if born.is_none() && died.is_none() && person.periods.is_empty() && !checker.writers.contains(id)
   {
      checker.unplaced(
         at,
         format!(
            "`{id}` has no born, died, periods or writings, so it cannot be placed on the time axis"
         ),
      );
   }
}

fn check_event(checker: &mut Checker, src: Src, event: &raw::Event, defaults: Meta) {
   let at = src.at(&event.id);
   let id = event.id.get_ref().as_str();
   let what = format!("event `{id}`");

   checker.check_text(&event.title, &format!("{what} title"), at);
   checker.check_optional_text(&event.short, &format!("{what} short"), at);
   if let Some(short) = &event.short
      && event.kind != raw::EventKind::Era
   {
      if event.text_kind.is_some() {
         check_shorter(checker, short, &event.title, &what, at);
      } else {
         checker.error(at, format!("{what}: `short` is only for eras and texts"));
      }
   }
   check_text_history(checker, event, &what, at);
   let meta = checker.check_meta(defaults, event.confidence, &event.sources, true, &what, at);
   let when = checker.check_when(&event.when, "when", at, meta);

   if event.kind == raw::EventKind::Era && matches!(when, Some(When::Instant(_))) {
      checker.error(
         at,
         format!("era `{id}` needs a period (`A-B`), not a single year"),
      );
   }

   if event.region.is_none() && event.place.is_empty() {
      checker.warn(
         at,
         format!("event `{id}` has no region or place; write `region = []` if it is not known"),
      );
   }

   let no_region = ScalarList::default();
   checker
      .told_places
      .extend(event.place.iter().map(str::to_owned));
   checker.check_location(
      event.region.as_ref().unwrap_or(&no_region),
      &event.place,
      at,
   );
   checker.check_ids(&event.people, "person", at);
   checker.check_ids(&event.groups, "group", at);
   checker.check_refs(&event.refs, at);
   passages::check_passages(checker, at, id, &event.passages, false, meta);
   checker.check_tags(&event.tags, at);

   if let Some(parent) = &event.part_of
      && checker.check_id(parent, "event", at)
   {
      checker.check_no_cycle(
         id,
         parent,
         |checker, id| checker.events.get(id).cloned().flatten(),
         "event",
         at,
      );

      let parent_bounds = checker
         .event_bounds
         .get(parent)
         .copied()
         .unwrap_or_default();

      if is_outside(when.as_ref().map_or((None, None), bounds), parent_bounds) {
         checker.warn(
            at,
            format!("`{id}` is `partOf = \"{parent}\"` but falls outside its dates"),
         );
      }
   }
}

/// Longest `summary`, in characters: it is read in a card beside the chart.
const SUMMARY_MAX: usize = 240;

fn check_text_history(checker: &mut Checker, event: &raw::Event, what: &str, at: At) {
   checker.check_optional_text(&event.summary, &format!("{what} summary"), at);
   if let Some(summary) = &event.summary {
      let summary = LangText::from_raw(summary);
      for lang in [Lang::En, Lang::It, Lang::Pt] {
         let length = summary.get(lang).chars().count();
         if length > SUMMARY_MAX {
            checker.error(
               at,
               format!("{what} summary ({lang:?}) has {length} characters: {SUMMARY_MAX} at most"),
            );
         }
      }
   }
   if event.text_kind.is_some() {
      if event.kind == raw::EventKind::Era {
         checker.error(at, format!("{what}: an era has no `textKind`"));
      }
      if event.summary.is_none() {
         checker.warn(
            at,
            format!("{what} has a `textKind` but no `summary`: say what it is"),
         );
      }
   }
   if event.finds.is_empty() {
      return;
   }
   if event.text_kind != Some(raw::TextKind::Find) {
      checker.error(
         at,
         format!("{what}: `finds` is only for `textKind = \"find\"`"),
      );
   }
   checker.check_ids(&event.finds, "event", at);
   let found = raw_bounds(Some(&event.when));
   let mut listed = HashSet::new();
   for id in event.finds.iter() {
      if !listed.insert(id) {
         checker.error(at, format!("{what} finds `{id}` twice"));
      }
      match checker.texts.get(id) {
         None if !checker.events.contains_key(id) => {}
         None | Some(raw::TextKind::Find) => checker.error(
            at,
            format!("{what} `finds` `{id}`, which is no text: it needs a `textKind` of its own"),
         ),
         Some(_) => {
            let written = checker.event_bounds.get(id).copied().unwrap_or_default();
            if matches!((found.1, written.0), (Some(found), Some(written)) if found < written) {
               checker.error(at, format!("{what} finds `{id}` before it was written"));
            }
         }
      }
   }
}

fn check_prophecy(checker: &mut Checker, src: Src, prophecy: &raw::Prophecy, defaults: Meta) {
   let at = src.at(&prophecy.id);
   let id = prophecy.id.get_ref().as_str();
   let what = format!("prophecy `{id}`");

   checker.check_text(&prophecy.title, &format!("{what} title"), at);
   let meta = checker.check_meta(
      defaults,
      prophecy.confidence,
      &prophecy.sources,
      true,
      &what,
      at,
   );

   if prophecy.refs.is_empty() {
      checker.error(
         at,
         format!("{what} needs `refs`: the verses where it is written"),
      );
   }

   checker.check_refs(&prophecy.refs, at);
   checker.check_ids(&prophecy.by, "person", at);
   checker.check_location(&prophecy.region, &prophecy.place, at);
   checker.check_tags(&prophecy.tags, at);

   // When the prophecy was given: its own `spoken`, else the date of the chapter of its first
   // reference when that chapter is dated itself. A book's completion year proves nothing.
   let spoken = match &prophecy.spoken {
      Some(spoken) => checker
         .check_when(spoken, "spoken", at, meta)
         .map_or((None, None), |when| bounds(&when)),
      None => prophecy
         .refs
         .iter()
         .next()
         .and_then(|reference| parse_ref(reference).ok())
         .and_then(|reference| {
            let book = u8::try_from(reference.start / 1_000_000).ok()?;
            let chapter = u16::try_from((reference.start / 1_000) % 1_000).ok()?;
            checker.chapter_written.get(&(book, chapter)).copied()
         })
         .unwrap_or_default(),
   };

   for fulfilment in &prophecy.fulfilments {
      check_fulfilment(checker, src, fulfilment, spoken.0, meta);
   }
}

fn check_fulfilment(
   checker: &mut Checker,
   src: Src,
   fulfilment: &raw::Fulfilment,
   spoken: Option<i32>,
   prophecy: Meta,
) {
   let at = src.at(&fulfilment.id);
   let id = fulfilment.id.get_ref().as_str();
   let what = format!("fulfilment `{id}`");
   let meta = checker.check_meta(
      prophecy,
      fulfilment.confidence,
      &fulfilment.sources,
      false,
      &what,
      at,
   );

   checker.check_optional_text(&fulfilment.label, &format!("{what} label"), at);

   if fulfilment.future == Some(false) {
      checker.error(
         at,
         format!("{what}: write `future = true` or drop `future`"),
      );
   }

   let future = fulfilment.future == Some(true);
   let targets = [
      fulfilment.event.is_some(),
      fulfilment.when.is_some(),
      future,
   ];

   if targets.into_iter().filter(|set| *set).count() != 1 {
      checker.error(
         at,
         format!("{what} needs exactly one of `event`, `when` or `future = true`"),
      );
   }

   if fulfilment.order.is_some() && !future {
      checker.error(
         at,
         format!("{what}: `order` ranks future fulfilments; it needs `future = true`"),
      );
   }

   if let Some(event) = &fulfilment.event {
      checker.check_id(event, "event", at);
   }

   if let Some(when) = &fulfilment.when {
      checker.check_when(when, "when", at, meta);
   }

   checker.check_location(&fulfilment.region, &fulfilment.place, at);
   checker.check_ids(&fulfilment.people, "person", at);
   checker.check_ids(&fulfilment.groups, "group", at);
   checker.check_refs(&fulfilment.refs, at);

   let end = checker
      .fulfilment_bounds
      .get(id)
      .copied()
      .unwrap_or_default()
      .1;

   if fulfilment.kind != raw::FulfilmentKind::Type
      && let (Some(end), Some(spoken)) = (end, spoken)
      && end < spoken
   {
      checker.error(
         at,
         format!(
            "{what} ends ({}) before the prophecy was given ({}); only `kind = \"type\"` may come first",
            DisplayYear(end),
            DisplayYear(spoken)
         ),
      );
   }

   match &fulfilment.extends {
      Some(earlier) if earlier == id => {
         checker.error(at, format!("{what} cannot extend itself"));
      }
      Some(earlier) => {
         if !checker.check_id(earlier, "fulfilment", at) {
            return;
         }

         checker.check_no_cycle(
            id,
            earlier,
            |checker, id| checker.fulfilments.get(id).cloned().flatten(),
            "fulfilment",
            at,
         );

         if !future && checker.future_fulfilments.contains(earlier) {
            checker.error(
               at,
               format!("{what} is dated but extends `{earlier}`, which is still future"),
            );
         }

         let earlier_start = checker
            .fulfilment_bounds
            .get(earlier)
            .copied()
            .unwrap_or_default()
            .0;

         if let (Some(end), Some(earlier_start)) = (end, earlier_start)
            && end < earlier_start
         {
            checker.error(
               at,
               format!(
                  "{what} ends ({}) before `{earlier}`, the fulfilment it extends, begins ({})",
                  DisplayYear(end),
                  DisplayYear(earlier_start)
               ),
            );
         }
      }
      None if fulfilment.kind == raw::FulfilmentKind::Antitype => checker.error(
         at,
         format!("{what} is an antitype: `extends` must name its type"),
      ),
      None => {}
   }
}

/// True when `inner` starts before or ends after `outer`, as far as both are known.
fn is_outside(inner: Bounds, outer: Bounds) -> bool {
   let early = matches!((inner.0, outer.0), (Some(inner), Some(outer)) if inner < outer);
   let late = matches!((inner.1, outer.1), (Some(inner), Some(outer)) if inner > outer);

   early || late
}

/// One chapter's worth of "who wrote it, and when did its content originate".
#[derive(Clone, Copy)]
struct Origin<'a> {
   writers: &'a [raw::Writer],
   /// Only a chapter-level `written` (with its line); the book's completion date says nothing
   /// about whether a writer was alive.
   written: Option<(&'a raw::When, u64)>,
}

/// Parses `1-18` or `20` into an inclusive verse range.
fn parse_verses(text: &str) -> Result<(u16, u16), String> {
   let number = |part: &str| {
      part
         .trim()
         .parse::<u16>()
         .ok()
         .filter(|verse| (1..=MAX_VERSE).contains(verse))
         .ok_or_else(|| format!("verses `{text}`: write `1-18` or `20`"))
   };
   let (start, end) = match text.split_once(['-', '–']) {
      Some((start, end)) => (number(start)?, number(end)?),
      None => (number(text)?, number(text)?),
   };

   if start > end {
      return Err(format!("verses `{text}` end before they start"));
   }

   Ok((start, end))
}

fn check_writing(
   checker: &mut Checker,
   src: Src,
   file: &raw::WritingFile,
   books: &mut HashMap<u8, String>,
   overridden: &mut BTreeSet<(u8, u16)>,
) {
   let book_number = *file.book.get_ref();
   let at = src.at(&file.book);
   let Some(book) = book_by_number(book_number) else {
      checker.error(at, format!("book {book_number} does not exist (1-66)"));
      return;
   };

   if let Some(previous) = books.insert(book_number, src.path.to_string()) {
      checker.error(
         at,
         format!("{} is already described in {previous}", book.name),
      );
   }

   let expected_prefix = format!("{book_number:02}-");

   if !file_name(Path::new(src.path)).starts_with(&expected_prefix) {
      checker.warn(
         at,
         format!(
            "file for {} should be named {expected_prefix}{}.toml",
            book.name, book.slug
         ),
      );
   }

   let defaults = Meta::defaults(&file.defaults);
   let meta = checker.check_meta(
      defaults,
      file.confidence,
      &file.sources,
      true,
      book.name,
      at,
   );

   checker.check_writers(&file.writers, at, meta);
   checker.check_optional_text(&file.writers_label, "writersLabel", at);

   if let Some(place) = &file.place {
      checker.check_writing_place(place, at, meta);
   }

   let written = match &file.written {
      Some(written) => checker.check_when(written, "written", at, meta),
      None => {
         checker.warn(at, format!("{} has no `written` date yet", book.name));
         None
      }
   };

   if let Some(composed) = &file.composed {
      match checker.check_when(composed, "composed", at, meta) {
         Some(When::Instant(instant)) if instant.qualifier != Qualifier::Between => checker.error(
            at,
            "composed is the period over which the book was written: use `A-B` or `between A and B`; the completion year goes in `written`",
         ),
         Some(composed) => {
            if let (Some(end), Some(completed)) =
               (bounds(&composed).1, written.as_ref().and_then(|when| bounds(when).1))
               && end > completed
            {
               checker.warn(
                  at,
                  format!(
                     "composed ends ({}) after the book was completed ({})",
                     DisplayYear(end),
                     DisplayYear(completed)
                  ),
               );
            }
         }
         None => {}
      }
   }

   let book_refs = checker.check_refers_to(
      file.refers_to.as_deref().unwrap_or_default(),
      book,
      at,
      meta,
   );

   struct CheckedOverride<'a> {
      item: &'a raw::Override,
      chapters: Vec<(u16, u16)>,
      verses: Option<(u16, u16)>,
      refs: Option<Vec<passages::Cited>>,
   }
   let mut overrides = Vec::new();
   let mut sections: BTreeMap<u16, Vec<(u16, u16)>> = BTreeMap::new();

   for item in &file.overrides {
      let at = src.at(&item.chapters);
      let mut selected = Vec::new();

      if item.chapters.get_ref().is_empty() {
         checker.error(at, "override needs `chapters`");
      }

      for selector in item.chapters.get_ref().iter() {
         match parse_chapter_range(book_number, selector) {
            Ok((start, end)) => {
               overridden.extend((start..=end).map(|chapter| (book_number, chapter)));
               selected.push((start, end));
            }
            Err(message) => checker.error(at, message),
         }
      }

      let mut verse_bounds = None;
      if let Some(raw::Scalar(verses)) = &item.verses {
         match (parse_verses(verses), selected.as_slice()) {
            (Ok(verses), [(start, end)]) if start == end => {
               let taken = sections.entry(*start).or_default();

               if taken
                  .iter()
                  .any(|(first, last)| verses.0 <= *last && *first <= verses.1)
               {
                  checker.error(
                     at,
                     format!(
                        "verses {}-{} overlap another section of chapter {start}",
                        verses.0, verses.1
                     ),
                  );
               }

               taken.push(verses);
               verse_bounds = Some(verses);
            }
            (Ok(_), _) => checker.error(
               at,
               "`verses` needs exactly one chapter in `chapters` (a section belongs to one chapter)",
            ),
            (Err(message), _) => checker.error(at, message),
         }
      }

      let sets_something = item.writers.is_some()
         || item.writers_label.is_some()
         || item.place.is_some()
         || item.written.is_some()
         || item.refers_to.is_some()
         || item.review.is_some()
         || item.reviewed_by.is_some()
         || item.contributed_by.is_some()
         || item.confidence.is_some()
         || !item.sources.is_empty()
         || item.notes.is_some();

      if !sets_something {
         checker.warn(at, "override changes nothing");
      }

      // An override is its own assertion: it falls back to the file defaults, not to the book.
      let meta = checker.check_meta(
         defaults,
         item.confidence,
         &item.sources,
         true,
         "override",
         at,
      );

      if let Some(writers) = &item.writers {
         checker.check_writers(writers, at, meta);
      }

      checker.check_optional_text(&item.writers_label, "writersLabel", at);

      if let Some(place) = &item.place {
         checker.check_writing_place(place, at, meta);
      }

      if let Some(written) = &item.written {
         checker.check_when(written, "written", at, meta);
      }

      let refs = item
         .refers_to
         .as_ref()
         .map(|items| checker.check_refers_to(items, book, at, meta));
      overrides.push(CheckedOverride {
         item,
         chapters: selected,
         verses: verse_bounds,
         refs,
      });
   }

   // Resolve the cascade chapter by chapter and check that each writer was alive when the
   // chapter (or section) originated. One warning per (override, writer).
   let mut reported: BTreeSet<(u64, String)> = BTreeSet::new();

   for chapter in 1..=book.chapters {
      let covering = || {
         overrides.iter().filter(move |entry| {
            entry
               .chapters
               .iter()
               .any(|(start, end)| (*start..=*end).contains(&chapter))
         })
      };
      let mut origin = Origin {
         writers: &file.writers,
         written: None,
      };
      let mut chapter_refs = book_refs.as_slice();
      for entry in covering().filter(|entry| entry.item.verses.is_none()) {
         origin = refine(origin, entry.item, src);
         if let Some(refs) = &entry.refs {
            chapter_refs = refs;
         }
      }

      check_alive(checker, src, origin, &mut reported);

      if let Some((written, _)) = origin.written {
         checker
            .chapter_written
            .insert((book_number, chapter), raw_bounds(Some(written)));
      }

      let mut section_refs = Vec::new();
      for entry in covering().filter(|entry| entry.item.verses.is_some()) {
         check_alive(checker, src, refine(origin, entry.item, src), &mut reported);
         if let (Some(verses), Some(refs)) = (entry.verses, entry.refs.as_deref()) {
            section_refs.push((verses, refs));
         }
      }
      passages::record_chapter_refs(checker, book_number, chapter, chapter_refs, section_refs);
   }
}

fn refine<'a>(origin: Origin<'a>, item: &'a raw::Override, src: Src) -> Origin<'a> {
   Origin {
      writers: item.writers.as_deref().unwrap_or(origin.writers),
      written: item
         .written
         .as_ref()
         .map(|written| (written, src.at(&item.chapters).line))
         .or(origin.written),
   }
}

fn check_alive(
   checker: &mut Checker,
   src: Src,
   origin: Origin,
   reported: &mut BTreeSet<(u64, String)>,
) {
   let Some((written, line)) = origin.written else {
      return;
   };
   let (start, end) = raw_bounds(Some(written));

   for writer in origin.writers {
      let id = match writer {
         StrOr::Str(id) => id,
         StrOr::Obj(object) => &object.person,
      };
      let (born, died) = checker.lifespans.get(id).copied().unwrap_or_default();
      let message = match (start, end, born, died) {
         (Some(start), _, _, Some(died)) if start > died => format!(
            "`{id}` died in {}, before this was written ({}); check `writers` or `written`",
            DisplayYear(died),
            DisplayYear(start)
         ),
         (_, Some(end), Some(born), _) if end < born => format!(
            "`{id}` was born in {}, after this was written ({}); check `writers` or `written`",
            DisplayYear(born),
            DisplayYear(end)
         ),
         _ => continue,
      };

      if reported.insert((line, id.clone())) {
         checker.warn(
            At {
               path: src.path,
               line,
            },
            message,
         );
      }
   }
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn relative_joins_nested_path_components_with_slashes() {
      let root = Path::new("timeline");
      let file = root
         .join("territories")
         .join(".")
         .join("shapes")
         .join("judah.geojson");
      assert_eq!(relative(root, &file), "territories/shapes/judah.geojson");
   }

   #[test]
   fn an_entry_id_may_not_be_a_chapter_id() {
      let (errors, _) = check(&[(
         "events/e.toml",
         FileKind::Events,
         r#"
[[events]]
id = "jeremiah-25"
formerIds = ["genesis-1"]
title = { en = "X", it = "X" }
when = "607 BCE"
region = []
"#,
      )]);
      for (id, name) in [("jeremiah-25", "Jeremiah 25"), ("genesis-1", "Genesis 1")] {
         assert!(
            has(
               &errors,
               &format!("`{id}` is a chapter id ({name}); choose another id")
            ),
            "{errors:?}"
         );
      }
   }

   fn source(path: &str, kind: FileKind, text: &str) -> Source {
      Source {
         path: path.to_string(),
         kind,
         text: text.to_string(),
      }
   }

   const REGIONS: &str = r#"
[[regions]]
id = "canaan"
name = { en = "Canaan", it = "Canaan" }

[[regions]]
id = "judah"
name = { en = "Judah", it = "Giuda" }
parent = "canaan"
"#;

   const PLACES: &str = r#"
[[places]]
id = "jerusalem"
name = { en = "Jerusalem", it = "Gerusalemme" }
region = "judah"
lat = 31.78
lon = 35.23
"#;

   const GROUPS: &str = r#"
[[groups]]
id = "kingdom-of-judah"
name = { en = "Kingdom of Judah", it = "Regno di Giuda" }
kind = "kingdom"
when = "997-607 BCE"
place = "jerusalem"
"#;

   const PEOPLE: &str = r#"
[[people]]
id = "jeremiah"
name = { en = "Jeremiah", it = "Geremia" }

[[people.periods]]
region = "judah"
when = "647-607 BCE"
role = "prophesied"
"#;

   const EVENTS: &str = r#"
[[events]]
id = "fall-of-jerusalem"
title = { en = "Jerusalem destroyed", it = "Gerusalemme distrutta" }
when = "607 BCE"
region = "judah"
people = ["jeremiah"]
refs = ["2 Ki 25:1-21", "Jer 52"]
"#;

   /// Validates the base dataset (regions, places, groups, one person, one event) plus the given
   /// files; returns (errors, warnings).
   pub(super) fn check(extra: &[(&str, FileKind, &str)]) -> (Vec<String>, Vec<String>) {
      let mut sources = vec![
         source("regions/regions.toml", FileKind::Regions, REGIONS),
         source("places/places.toml", FileKind::Places, PLACES),
         source("groups/groups.toml", FileKind::Groups, GROUPS),
         source("people/prophets.toml", FileKind::People, PEOPLE),
         source("events/exile.toml", FileKind::Events, EVENTS),
      ];
      sources.extend(
         extra
            .iter()
            .map(|(path, kind, text)| source(path, *kind, text)),
      );

      let report = validate(&sources);
      // "No writing file yet for 65 books" is expected in these small datasets.
      let warnings = report
         .warnings
         .iter()
         .map(ToString::to_string)
         .filter(|warning| !warning.starts_with("writings: no writing file"))
         .collect();

      (
         report.errors.iter().map(ToString::to_string).collect(),
         warnings,
      )
   }

   pub(super) fn has(messages: &[String], needle: &str) -> bool {
      messages.iter().any(|message| message.contains(needle))
   }

   #[test]
   fn accepts_a_valid_dataset() {
      let sources = [
         source("regions/regions.toml", FileKind::Regions, REGIONS),
         source("people/prophets.toml", FileKind::People, PEOPLE),
         source("events/exile.toml", FileKind::Events, EVENTS),
         source(
            "writings/24-jeremiah.toml",
            FileKind::Writing,
            r#"
book = 24
writers = ["jeremiah"]
place = { region = ["judah"], name = { en = "Judah", it = "Giuda" } }
written = "580 BCE"
refersTo = [{ when = "647-580 BCE", region = "judah" }]

[[overrides]]
chapters = 25
sources = ["Jer 25:1"]

[overrides.written]
year = "625 BCE"
label = { en = "4th year of Jehoiakim", it = "4° anno di Ioiachim" }

[[overrides]]
chapters = [39, 52]
refersTo = ["fall-of-jerusalem"]

[[overrides]]
chapters = "1-3"
refersTo = []
"#,
         ),
      ];

      let report = validate(&sources);
      assert!(report.errors.is_empty(), "{:?}", report.errors);
      assert_eq!(report.stats.overridden_chapters, 6);
      assert_eq!(report.stats.overrides, 3);
      assert_eq!(report.stats.books, 1);
   }

   #[test]
   fn reports_dangling_references_and_duplicates() {
      let (errors, _) = check(&[(
         "events/more.toml",
         FileKind::Events,
         r#"
[[events]]
id = "jeremiah"
title = { en = "Clash", it = "Conflitto" }
when = "600 BCE"
region = "babylon"
people = ["baruch"]

[[events]]
id = "Bad_Id"
title = { en = "X", it = "X" }
when = "600 BCE"
region = "judah"
"#,
      )]);

      assert!(has(&errors, "duplicate id `jeremiah`"), "{errors:?}");
      assert!(has(&errors, "unknown region `babylon`"));
      assert!(has(&errors, "unknown person `baruch`"));
      assert!(has(&errors, "kebab-case"));
      // Messages point at the line of the offending entry's id.
      assert!(has(&errors, "events/more.toml:3: duplicate id"));
      assert!(has(&errors, "events/more.toml:10: id `Bad_Id`"));
   }

   #[test]
   fn reports_bad_dates_chapters_and_refs() {
      let (errors, _) = check(&[
         (
            "people/bad.toml",
            FileKind::People,
            r#"
[[people]]
id = "someone"
name = { en = "Someone", it = "Qualcuno" }
born = "600 BCE"
died = "650 BCE"
refs = ["Gen 51:1"]

[[people]]
id = "zero"
name = { en = "Zero", it = "Zero" }
born = "0 CE"
"#,
         ),
         (
            "writings/19-psalms.toml",
            FileKind::Writing,
            r#"
book = 19
written = "460-1513 BCE"

[[overrides]]
chapters = 151
writers = ["jeremiah"]

[[overrides]]
chapters = 90
refersTo = ["no-such-event"]
"#,
         ),
      ]);

      assert!(
         has(&errors, "born (600 BCE) after died (650 BCE)"),
         "{errors:?}"
      );
      assert!(has(&errors, "chapters 1-50"));
      assert!(has(&errors, "no year 0"));
      assert!(has(&errors, "period starts (460 BCE) after it ends"));
      assert!(has(&errors, "chapters 1-150, not 151"));
      assert!(has(&errors, "unknown event `no-such-event`"));
   }

   #[test]
   fn rejects_unknown_fields_and_syntax_errors_with_a_location() {
      let report = validate(&[source(
         "regions/regions.toml",
         FileKind::Regions,
         "[[regions]]\nid = \"egypt\"\nnmae = \"Egypt\"\n",
      )]);
      assert_eq!(report.errors.len(), 1, "{:?}", report.errors);
      assert!(report.errors[0].message.contains("nmae"));
      assert_eq!(report.errors[0].line, 3);

      // An unquoted string is the commonest slip when coming from YAML.
      let report = validate(&[source(
         "regions/regions.toml",
         FileKind::Regions,
         "[[regions]]\nid = egypt\n",
      )]);
      assert_eq!(report.errors.len(), 1, "{:?}", report.errors);
      assert_eq!(report.errors[0].line, 2);
   }

   #[test]
   fn converts_object_dates() {
      #[derive(serde::Deserialize)]
      struct Holder {
         when: raw::When,
      }

      let parse = |value: &str| {
         let holder: Holder = toml::from_str(&format!("when = {value}")).expect("valid TOML");
         convert_when(&holder.when)
      };

      assert!(matches!(
         parse(r#"{ year = "625 BCE", label = { en = "4th year of Jehoiakim" } }"#),
         Ok(When::Instant(Instant { lo: Some(-624), .. }))
      ));
      assert!(matches!(
         parse(r#"{ year = "1000 BCE", qualifier = "before" }"#),
         Ok(When::Instant(Instant {
            lo: None,
            hi: Some(-999),
            ..
         }))
      ));
      assert!(matches!(
         parse(r#"{ to = "1513 BCE" }"#),
         Ok(When::Span {
            from: None,
            to: Some(_)
         })
      ));
      assert!(matches!(
         parse(r#"{ between = ["60", "65 CE"] }"#),
         Ok(When::Instant(Instant {
            lo: Some(60),
            hi: Some(65),
            ..
         }))
      ));
      assert!(matches!(
         parse(r#""1657-1512 BCE""#),
         Ok(When::Span {
            from: Some(_),
            to: Some(_)
         })
      ));
      assert!(parse(r#"{ year = "625 BCE", from = "630 BCE" }"#).is_err());
      assert!(parse(r#"{ year = "c. 625 BCE", qualifier = "before" }"#).is_err());
      assert!(parse(r#"{ from = "630-620 BCE" }"#).is_err());
      // A bare number has no era, whether typed as a string or as a TOML integer.
      assert!(parse("607").is_err());
   }

   // ------------------------------------------------------------------------------------------
   // Places, groups, renames, alternative datings, provenance

   #[test]
   fn accepts_places_groups_offices_and_relations() {
      let (errors, warnings) = check(&[
         (
            "people/kings.toml",
            FileKind::People,
            r#"
[defaults]
confidence = "medium"
scope = "bible"

[[people]]
id = "josiah"
name = { en = "Josiah", it = "Giosia" }
born = "667 BCE"
died = "628 BCE"
groups = ["kingdom-of-judah"]
relations = [{ person = "jeremiah", kind = "companion" }]

[[people.periods]]
place = "jerusalem"
when = "659-628 BCE"
role = "reigned"
of = "kingdom-of-judah"
label = { en = "King of Judah", it = "Re di Giuda" }
"#,
         ),
         (
            "events/world/empires.toml",
            FileKind::Events,
            r#"
[defaults]
confidence = "unverified"
scope = "world"

[[events]]
id = "era-kingdom"
title = { en = "Divided kingdom", it = "Regno diviso" }
kind = "era"
when = "997-607 BCE"
region = "judah"

[[events]]
id = "passover-of-josiah"
title = { en = "Josiah’s Passover", it = "La Pasqua di Giosia" }
when = "642 BCE"
place = "jerusalem"
partOf = "era-kingdom"
groups = ["kingdom-of-judah"]
people = ["josiah"]
scope = "bible"
"#,
         ),
      ]);

      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");
   }

   #[test]
   fn checks_places_against_regions_and_kinds_of_id() {
      let (errors, warnings) = check(&[(
         "events/more.toml",
         FileKind::Events,
         r#"
[[events]]
id = "a"
title = { en = "A", it = "A" }
when = "600 BCE"
place = "nowhere"

[[events]]
id = "b"
title = { en = "B", it = "B" }
when = "600 BCE"
region = "jerusalem"

[[events]]
id = "c"
title = { en = "C", it = "C" }
when = "600 BCE"
region = "canaan"
place = "jerusalem"
groups = ["jeremiah"]
tags = ["Not Kebab"]
"#,
      )]);

      assert!(has(&errors, "unknown place `nowhere`"), "{errors:?}");
      assert!(has(&errors, "`jerusalem` is a place, not a region"));
      assert!(has(&errors, "`jeremiah` is a person, not a group"));
      assert!(has(&errors, "tag `Not Kebab` must be kebab-case"));
      // Jerusalem is in Judah, a child of Canaan: related, so no warning for `c`.
      assert!(warnings.is_empty(), "{warnings:?}");

      let (errors, warnings) = check(&[
         (
            "regions/more.toml",
            FileKind::Regions,
            "[[regions]]\nid = \"egypt\"\nname = { en = \"Egypt\", it = \"Egitto\" }\n",
         ),
         (
            "events/more.toml",
            FileKind::Events,
            r#"
[[events]]
id = "d"
title = { en = "D", it = "D" }
when = "600 BCE"
region = "egypt"
place = "jerusalem"
"#,
         ),
      ]);

      assert!(errors.is_empty(), "{errors:?}");
      assert!(has(
         &warnings,
         "place `jerusalem` is in `judah`, not in `egypt`"
      ));
   }

   #[test]
   fn explains_renamed_ids_and_rejects_reused_ones() {
      let (errors, _) = check(&[(
         "people/more.toml",
         FileKind::People,
         r#"
[[people]]
id = "baruch-son-of-neriah"
formerIds = ["baruch"]
name = { en = "Baruch", it = "Baruc" }
born = "650 BCE"
relations = [{ person = "jeremiah", kind = "servant" }]

[[people]]
id = "someone"
formerIds = ["jeremiah"]
name = { en = "Someone", it = "Qualcuno" }
born = "650 BCE"
parents = ["baruch"]
"#,
      )]);

      assert!(has(
         &errors,
         "person `baruch` was renamed: use `baruch-son-of-neriah`"
      ));
      assert!(has(&errors, "duplicate id `jeremiah`"), "{errors:?}");
      assert_eq!(errors.len(), 2, "{errors:?}");
   }

   #[test]
   fn checks_alternative_datings() {
      let run = |when: &str| {
         let text = format!(
            r#"
[[events]]
id = "destruction"
title = {{ en = "Destruction", it = "Distruzione" }}
region = "judah"
{when}
"#
         );

         check(&[("events/more.toml", FileKind::Events, &text)]).0
      };

      assert!(
         run(r#"when = { year = "607 BCE", alternatives = [{ year = "587 BCE", chronology = "secular" }] }"#)
            .is_empty()
      );
      // The same thing as sub-tables, and an alternative for one end of a period.
      assert!(
         run("[events.when]\nyear = \"607 BCE\"\n\n[[events.when.alternatives]]\nyear = \"587 BCE\"\nnotes = \"secular\"\n")
            .is_empty()
      );
      assert!(
         run(r#"when = { from = { year = "609 BCE", alternatives = [{ year = "589 BCE", notes = "secular count" }] }, to = "607 BCE" }"#)
            .is_empty()
      );
      assert!(has(
         &run(r#"when = { year = "607 BCE", alternatives = ["587 BCE"] }"#),
         "write it as a table"
      ));
      assert!(has(
         &run(r#"when = { year = "607 BCE", alternatives = [{ year = "587 BCE" }] }"#),
         "needs its own `sources`, `notes` or `chronology`"
      ));
      assert!(has(
         &run(r#"when = { year = "607 BCE", alternatives = [{ year = "587", notes = "x" }] }"#),
         "when alternative: `587` has no era"
      ));
      assert!(has(
         &run(
            r#"when = { year = "607 BCE", alternatives = [{ year = "587 BCE", notes = "x", alternatives = [{ year = "586 BCE", notes = "y" }] }] }"#
         ),
         "cannot have alternatives of its own"
      ));
   }

   #[test]
   fn high_confidence_needs_a_source() {
      let run = |defaults: &str, extra: &str| {
         let text = format!(
            r#"
[defaults]
{defaults}

[[people]]
id = "someone"
name = {{ en = "Someone", it = "Qualcuno" }}
born = {{ year = "650 BCE"{extra} }}
"#
         );

         check(&[("people/more.toml", FileKind::People, &text)]).1
      };

      assert!(run(r#"confidence = "medium""#, "").is_empty());
      assert!(has(
         &run(r#"confidence = "high""#, ""),
         "person `someone` is `confidence = \"high\"` but cites no source"
      ));
      assert!(run("confidence = \"high\"\nsources = \"it-1 p. 460\"", "").is_empty());
      // A nested value is reported only when it claims `high` itself.
      let nested = run(r#"confidence = "medium""#, r#", confidence = "high""#);
      assert!(
         has(&nested, "born is `confidence = \"high\"`"),
         "{nested:?}"
      );
      assert_eq!(nested.len(), 1);
      assert!(
         run(
            r#"confidence = "medium""#,
            r#", confidence = "high", sources = ["Jer 1:2"]"#
         )
         .is_empty()
      );
   }

   #[test]
   fn open_birth_and_death_bounds_do_not_clash_with_periods() {
      let (_, warnings) = check(&[(
         "people/more.toml",
         FileKind::People,
         r#"
[[people]]
id = "elder"
name = { en = "Elder", it = "Anziano" }
born = "before 778 BCE"
died = "after 900 BCE"
periods = [{ region = "judah", when = "830-785 BCE", role = "lived" }]

[[people]]
id = "early"
name = { en = "Early", it = "Presto" }
born = "778 BCE"
died = "800 BCE"
periods = [{ region = "judah", when = "830-785 BCE", role = "lived" }]
"#,
      )]);

      assert!(!has(&warnings, "`elder` period starts"), "{warnings:?}");
      assert!(!has(&warnings, "`elder` period ends"), "{warnings:?}");
      assert!(
         has(
            &warnings,
            "`early` period starts (830 BCE) before birth (778 BCE)"
         ),
         "{warnings:?}"
      );
      assert!(
         has(
            &warnings,
            "`early` period ends (785 BCE) after death (800 BCE)"
         ),
         "{warnings:?}"
      );
   }

   #[test]
   fn a_person_with_no_dates_is_listed_as_unplaced_not_warned() {
      let sources = [
         source("regions/regions.toml", FileKind::Regions, REGIONS),
         source(
            "people/family.toml",
            FileKind::People,
            r#"
[[people]]
id = "linked-only"
name = { en = "Linked only", it = "Solo legato" }
"#,
         ),
      ];

      let report = validate(&sources);

      assert!(report.errors.is_empty(), "{:?}", report.errors);
      assert!(report.warnings.is_empty(), "{:?}", report.warnings);
      assert!(report.is_ok(true));
      assert_eq!(report.unplaced.len(), 1, "{:?}", report.unplaced);
      assert!(
         report.unplaced[0]
            .to_string()
            .contains("`linked-only` has no born, died, periods or writings"),
         "{:?}",
         report.unplaced
      );
   }

   #[test]
   fn checks_eras_parts_offices_and_implausible_years() {
      let (errors, warnings) = check(&[
         (
            "events/more.toml",
            FileKind::Events,
            r#"
[[events]]
id = "era-x"
title = { en = "X", it = "X" }
kind = "era"
when = "700 BCE"
region = "judah"

[[events]]
id = "loop-a"
title = { en = "A", it = "A" }
when = "650 BCE"
region = "judah"
partOf = "loop-b"

[[events]]
id = "loop-b"
title = { en = "B", it = "B" }
when = "650 BCE"
region = "judah"
partOf = "loop-a"

[[events]]
id = "late-part"
title = { en = "Late", it = "Tardi" }
when = "500 BCE"
region = "judah"
partOf = "fall-of-jerusalem"

[[events]]
id = "typo"
title = { en = "Typo", it = "Refuso" }
when = "6070 BCE"
region = []

[[events]]
id = "nowhere"
title = { en = "Nowhere", it = "Nessun luogo" }
when = "650 BCE"
"#,
         ),
         (
            "people/more.toml",
            FileKind::People,
            r#"
[[people]]
id = "latecomer"
name = { en = "Latecomer", it = "Ritardatario" }
periods = [{ region = "judah", when = "610-590 BCE", role = "reigned", of = "kingdom-of-judah" }]
"#,
         ),
         (
            "regions/more.toml",
            FileKind::Regions,
            "regions = []\n\n[defaults]\nscope = \"world\"\n",
         ),
      ]);

      assert!(has(&errors, "era `era-x` needs a period"), "{errors:?}");
      assert!(has(&errors, "event `loop-a` is its own ancestor"));
      assert!(has(
         &errors,
         "`scope` under `[defaults]` only applies to people, events, groups and places"
      ));
      assert!(has(
         &warnings,
         "`late-part` is `partOf = \"fall-of-jerusalem\"` but falls outside"
      ));
      assert!(
         has(&warnings, "6070 BCE is before 4026 BCE"),
         "{warnings:?}"
      );
      // `region = []` says "not known"; leaving it out says "not filled in yet".
      assert!(has(&warnings, "event `nowhere` has no region or place"));
      assert!(!has(&warnings, "event `typo` has no region"));
      assert!(has(
         &warnings,
         "`latecomer` holds an office `of = \"kingdom-of-judah\"` outside"
      ));
   }

   #[test]
   fn rejects_scope_under_defaults_in_lineage_journey_and_territory_files() {
      for (path, kind, key) in [
         ("lineages/more.toml", FileKind::Lineages, "lineages"),
         ("journeys/more.toml", FileKind::Journeys, "journeys"),
         (
            "territories/more.toml",
            FileKind::Territories,
            "territories",
         ),
      ] {
         let text = format!("{key} = []\n\n[defaults]\nscope = \"world\"\n");
         let (errors, _) = check(&[(path, kind, &text)]);
         assert_eq!(
            errors,
            [format!(
               "{path}: `scope` under `[defaults]` only applies to people, events, groups and places"
            )],
            "{path}"
         );
      }
   }

   // ------------------------------------------------------------------------------------------
   // Writings: composed, sections, refersTo, writers

   const DAVID: &str = r#"
[[people]]
id = "david"
name = { en = "David", it = "Davide" }
born = "1107 BCE"
died = "1037 BCE"
"#;

   fn psalms(overrides: &str) -> (Vec<String>, Vec<String>) {
      let text = format!(
         "book = 19\nwriters = []\nwritten = \"c. 460 BCE\"\ncomposed = \"1513 BCE - c. 460 BCE\"\n{overrides}"
      );

      check(&[
         ("people/more.toml", FileKind::People, DAVID),
         ("writings/19-psalms.toml", FileKind::Writing, &text),
      ])
   }

   #[test]
   fn accepts_sections_and_every_kind_of_refers_to() {
      let (errors, warnings) = psalms(
         r#"
[[overrides]]
chapters = 72
writers = ["david"]
written = { between = ["1040 BCE", "1037 BCE"] }
place = "jerusalem"
refersTo = [
  { person = "david", when = "1040-1037 BCE", mode = "narrates" },
  { event = "fall-of-jerusalem", mode = "foretells", refs = "Ps 72:1-4" },
  { when = "1034-1027 BCE", place = "jerusalem" },
  { future = true, label = { en = "Earth-wide peace", it = "Pace su tutta la terra" } },
]

[[overrides]]
chapters = 72
verses = "18-19"
writers = []

[[overrides]]
chapters = 72
verses = 20
notes = "Colophon of the collection of David's prayers."
"#,
      );

      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");
   }

   #[test]
   fn rejects_bad_sections_composed_and_refers_to() {
      let (errors, _) = psalms(
         r#"
[[overrides]]
chapters = "1-2"
verses = "1-3"
notes = "x"

[[overrides]]
chapters = 3
verses = "1-5"
notes = "x"

[[overrides]]
chapters = 3
verses = "5-8"
notes = "x"

[[overrides]]
chapters = 4
verses = "9-2"
notes = "x"

[[overrides]]
chapters = 5
refersTo = [
  { event = "fall-of-jerusalem", person = "david" },
  { future = true, region = "judah" },
  { person = "david", refs = "Jer 1:1" },
  { label = { en = "X", it = "X" } },
  { future = false },
]
"#,
      );

      assert!(
         has(&errors, "`verses` needs exactly one chapter"),
         "{errors:?}"
      );
      assert!(has(
         &errors,
         "verses 5-8 overlap another section of chapter 3"
      ));
      assert!(has(&errors, "verses `9-2` end before they start"));
      assert!(has(&errors, "use one target per item"));
      assert!(has(&errors, "`future = true` takes no region or place"));
      assert!(has(
         &errors,
         "refersTo refs `Jer 1:1` must be verses of this book"
      ));
      assert!(has(
         &errors,
         "needs `event`, `person`, `when` or `future = true`"
      ));
      assert!(has(&errors, "write `future = true` or drop `future`"));

      let proverbs = |composed: &str| {
         let text = format!("book = 20\nwritten = \"c. 717 BCE\"\ncomposed = \"{composed}\"\n");
         check(&[("writings/20-proverbs.toml", FileKind::Writing, &text)])
      };

      let (errors, warnings) = proverbs("700 BCE");
      assert!(has(
         &errors,
         "composed is the period over which the book was written"
      ));
      assert!(warnings.is_empty(), "{warnings:?}");

      let (_, warnings) = proverbs("1037-600 BCE");
      assert!(has(
         &warnings,
         "composed ends (600 BCE) after the book was completed"
      ));
   }

   #[test]
   fn warns_when_a_writer_was_not_alive() {
      let (errors, warnings) = psalms(
         r#"
[[overrides]]
chapters = ["3-9", "11-32"]
writers = ["david"]

[[overrides]]
chapters = "3-5"
written = "1000 BCE"

[[overrides]]
chapters = 6
written = "c. 1035 BCE"

[[overrides]]
chapters = 7
verses = "1-5"
written = { year = "1110 BCE", qualifier = "before" }

[[overrides]]
chapters = 90
written = "900 BCE"
"#,
      );

      assert!(errors.is_empty(), "{errors:?}");
      // Reported once for the override, not once per chapter; `c.` years get some slack; an
      // unnamed writer (Ps 90 here) is not checked.
      assert_eq!(warnings.len(), 2, "{warnings:?}");
      assert!(has(
         &warnings,
         "`david` died in 1037 BCE, before this was written (1000 BCE)"
      ));
      assert!(has(
         &warnings,
         "`david` was born in 1107 BCE, after this was written (1110 BCE)"
      ));
      assert!(
         has(&warnings, "writings/19-psalms.toml:11:"),
         "{warnings:?}"
      );
   }

   #[test]
   fn reports_stray_files() {
      let report = validate(&[
         source("regions/regions.toml", FileKind::Regions, REGIONS),
         source("peoples/kings.toml", FileKind::Stray, ""),
      ]);

      assert_eq!(report.errors.len(), 1);
      assert!(
         report.errors[0]
            .to_string()
            .starts_with("peoples/kings.toml: does not belong here")
      );
      for (directory, _) in FileKind::DIRECTORIES {
         assert!(report.errors[0].message.contains(&format!("{directory}/")));
      }
   }

   // ------------------------------------------------------------------------------------------
   // Prophecies and their fulfilments

   const JEREMIAH: &str = r#"
book = 24
writers = ["jeremiah"]
written = "580 BCE"

[[overrides]]
chapters = 25
written = "625 BCE"
"#;

   fn prophecies(text: &str) -> (Vec<String>, Vec<String>) {
      check(&[
         ("writings/24-jeremiah.toml", FileKind::Writing, JEREMIAH),
         ("prophecies/prophecies.toml", FileKind::Prophecies, text),
      ])
   }

   #[test]
   fn accepts_prophecies_with_several_fulfilments() {
      let (errors, warnings) = prophecies(
         r#"
[defaults]
confidence = "medium"

[[prophecies]]
id = "seventy-years"
title = { en = "Seventy years of desolation", it = "Settant’anni di desolazione" }
refs = ["Jer 25:11-12", "Jer 29:10"]
by = ["jeremiah"]
place = "jerusalem"
importance = "major"

[[prophecies.fulfilments]]
id = "jerusalem-falls"
event = "fall-of-jerusalem"
refs = ["2 Chr 36:20-21"]

[[prophecies.fulfilments]]
id = "seventy-years-run"
kind = "partial"
when = "607-537 BCE"
region = "judah"
people = ["jeremiah"]
groups = ["kingdom-of-judah"]

[[prophecies.fulfilments]]
id = "greater-desolation"
kind = "major"
extends = "seventy-years-run"
when = "1914 CE"
label = { en = "Modern-day parallel", it = "Parallelo moderno" }
confidence = "low"

[[prophecies.fulfilments]]
id = "final-restoration"
kind = "antitype"
extends = "greater-desolation"
future = true
order = 1

[[prophecies]]
id = "undated-oracle"
title = { en = "An oracle", it = "Un oracolo" }
refs = "Jer 30:1-3"
spoken = "c. 620 BCE"

[[prophecies.fulfilments]]
id = "earlier-pattern"
kind = "type"
when = "1513 BCE"
"#,
      );

      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");
   }

   #[test]
   fn rejects_broken_fulfilments() {
      let (errors, _) = prophecies(
         r#"
[[prophecies]]
id = "no-refs"
title = { en = "No refs", it = "Senza riferimenti" }

[[prophecies]]
id = "seventy-years"
title = { en = "Seventy years", it = "Settant’anni" }
refs = "Jer 25:11"
by = ["nobody"]

[[prophecies.fulfilments]]
id = "too-early"
when = "700 BCE"

[[prophecies.fulfilments]]
id = "two-targets"
event = "fall-of-jerusalem"
when = "607 BCE"

[[prophecies.fulfilments]]
id = "no-target"
order = 2

[[prophecies.fulfilments]]
id = "orphan-antitype"
kind = "antitype"
future = true

[[prophecies.fulfilments]]
id = "loop-a"
when = "600 BCE"
extends = "loop-b"

[[prophecies.fulfilments]]
id = "loop-b"
when = "590 BCE"
extends = "loop-a"

[[prophecies.fulfilments]]
id = "backwards"
when = "620 BCE"
extends = "too-late"

[[prophecies.fulfilments]]
id = "too-late"
when = "539 BCE"
extends = "fall-of-jerusalem"

[[prophecies.fulfilments]]
id = "one-day"
future = true

[[prophecies.fulfilments]]
id = "after-the-future"
kind = "major"
when = "1914 CE"
extends = "one-day"

[[prophecies.fulfilments]]
id = "jeremiah"
event = "no-such-event"
"#,
      );

      assert!(
         has(&errors, "prophecy `no-refs` needs `refs`"),
         "{errors:?}"
      );
      assert!(has(&errors, "unknown person `nobody`"));
      // Jer 25 is dated 625 BCE by its override, so 700 BCE cannot fulfil it.
      assert!(has(
         &errors,
         "fulfilment `too-early` ends (700 BCE) before the prophecy was given (625 BCE)"
      ));
      assert!(has(
         &errors,
         "`two-targets` needs exactly one of `event`, `when` or `future = true`"
      ));
      assert!(has(&errors, "`no-target` needs exactly one of"));
      assert!(has(&errors, "`order` ranks future fulfilments"));
      assert!(has(
         &errors,
         "`orphan-antitype` is an antitype: `extends` must name its type"
      ));
      assert!(has(&errors, "fulfilment `loop-a` is its own ancestor"));
      assert!(has(
         &errors,
         "`backwards` ends (620 BCE) before `too-late`, the fulfilment it extends, begins (539 BCE)"
      ));
      assert!(has(
         &errors,
         "`fall-of-jerusalem` is an event, not a fulfilment"
      ));
      assert!(has(
         &errors,
         "`after-the-future` is dated but extends `one-day`, which is still future"
      ));
      assert!(has(&errors, "duplicate id `jeremiah`"));
      assert!(has(&errors, "unknown event `no-such-event`"));
      // Each message points at the fulfilment's own line.
      assert!(has(
         &errors,
         "prophecies/prophecies.toml:13: fulfilment `too-early`"
      ));
   }

   #[test]
   fn a_book_completion_date_does_not_bound_a_prophecy() {
      // Jeremiah 30 has no date of its own: the book was completed in 580 BCE, but the words
      // may have been spoken long before, so an earlier fulfilment is not an error.
      let (errors, _) = prophecies(
         r#"
[[prophecies]]
id = "oracle"
title = { en = "An oracle", it = "Un oracolo" }
refs = "Jer 30:1-3"

[[prophecies.fulfilments]]
id = "early"
when = "607 BCE"
"#,
      );

      assert!(errors.is_empty(), "{errors:?}");
   }

   const NINEVEH: &str = r#"
[[places]]
id = "nineveh"
name = { en = "Nineveh", it = "Ninive" }
region = "canaan"
lat = 36.36
lon = 43.15
"#;

   fn nineveh(extra: &str) -> (Vec<String>, Vec<String>) {
      let text = format!("{NINEVEH}{extra}");
      check(&[("places/more.toml", FileKind::Places, &text)])
   }

   #[test]
   fn accepts_places_in_time() {
      let (errors, warnings) = nineveh(
         r#"when = { to = "632 BCE" }
ended = "fall-of-jerusalem"
today = { name = { en = "Ruins near Mosul", it = "Rovine presso Mosul" }, state = "ruins" }
importance = "major"
"#,
      );
      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");

      let (errors, _) = nineveh(
         "ended = { en = \"Abandoned\", it = \"Abbandonata\" }\ntoday = { state = \"inhabited\" }\n",
      );
      assert!(errors.is_empty(), "{errors:?}");
   }

   #[test]
   fn rejects_bad_places_in_time() {
      let (errors, _) = nineveh("ended = \"nobody-knows\"\n");
      assert!(has(&errors, "unknown event `nobody-knows`"), "{errors:?}");

      let (errors, _) = nineveh("today = {}\n");
      assert!(
         has(&errors, "place `nineveh`: `today` needs `name` or `state`"),
         "{errors:?}"
      );

      let (errors, _) = nineveh("today = { state = \"gone\" }\n");
      assert!(has(&errors, "unknown variant `gone`"), "{errors:?}");

      let (errors, _) = nineveh("when = \"632-700 BCE\"\n");
      assert!(!errors.is_empty(), "a period that ends before it starts");
   }

   #[test]
   fn a_place_of_world_history_needs_something_there() {
      let place = "[defaults]\nscope = \"world\"\n\n[[places]]\nid = \"kyoto\"\nname = { en = \"Kyoto\", it = \"Kyoto\" }\nregion = \"canaan\"\n";
      let (errors, warnings) = check(&[("places/world.toml", FileKind::Places, place)]);
      assert!(errors.is_empty(), "{errors:?}");
      assert!(
         has(&warnings, "no event or group is at `kyoto`"),
         "{warnings:?}"
      );

      // A person’s stay there does not tell the map when to draw it.
      let (_, warnings) = check(&[
         ("places/world.toml", FileKind::Places, place),
         (
            "people/world/99-more.toml",
            FileKind::People,
            "[[people]]\nid = \"basho\"\nname = { en = \"Basho\", it = \"Basho\" }\nsex = \"male\"\n\n[[people.periods]]\nplace = \"kyoto\"\nwhen = \"50 CE\"\nrole = \"lived\"\n",
         ),
      ]);
      assert!(
         has(&warnings, "no event or group is at `kyoto`"),
         "{warnings:?}"
      );

      let (_, warnings) = check(&[
         ("places/world.toml", FileKind::Places, place),
         (
            "events/world/99-more.toml",
            FileKind::Events,
            "[defaults]\nscope = \"world\"\n\n[[events]]\nid = \"new-capital\"\ntitle = { en = \"A new capital\", it = \"Una nuova capitale\" }\nwhen = \"50 CE\"\nplace = \"kyoto\"\n",
         ),
      ]);
      assert!(!has(&warnings, "`kyoto`"), "{warnings:?}");
   }

   #[test]
   fn warns_about_a_zoom_level_without_coordinates() {
      let (_, warnings) = check(&[(
         "places/more.toml",
         FileKind::Places,
         "[[places]]\nid = \"ophir\"\nname = { en = \"Ophir\", it = \"Ofir\" }\nregion = \"canaan\"\nimportance = \"minor\"\n",
      )]);
      assert!(
         has(
            &warnings,
            "place `ophir` has `importance` but no coordinates"
         ),
         "{warnings:?}"
      );
   }

   #[test]
   fn accepts_palette_keys_and_rejects_anything_else() {
      let region = |color: &str| {
         let text = format!(
            "[[regions]]\nid = \"egypt\"\nname = {{ en = \"Egypt\", it = \"Egitto\" }}\ncolor = \"{color}\"\n"
         );
         check(&[("regions/more.toml", FileKind::Regions, &text)]).0
      };
      assert!(region("c1").is_empty());
      assert!(region("c12").is_empty());

      for bad in ["c13", "c0", "#aa3311", "red", "C1", ""] {
         assert!(has(&region(bad), "unknown colour"), "{bad}");
      }

      let (errors, _) = check(&[(
         "groups/more.toml",
         FileKind::Groups,
         "[[groups]]\nid = \"tribe-of-judah\"\nname = { en = \"Tribe of Judah\", it = \"Tribù di Giuda\" }\nkind = \"tribe\"\nregion = \"judah\"\ncolor = \"purple\"\n",
      )]);
      assert!(
         has(&errors, "unknown colour `purple`: use `c1` to `c12`"),
         "{errors:?}"
      );
   }

   #[test]
   fn only_eras_and_texts_take_a_short_name() {
      let event = |kind: &str| {
         let text = format!(
            "[[events]]\nid = \"divided-kingdom\"\ntitle = {{ en = \"The divided kingdom\", it = \"Il regno diviso\" }}\nshort = {{ en = \"Two kingdoms\", it = \"Due regni\" }}\nwhen = \"997-607 BCE\"\nregion = \"judah\"\n{kind}"
         );
         check(&[("events/more.toml", FileKind::Events, &text)]).0
      };
      assert!(event("kind = \"era\"\n").is_empty());
      assert!(has(
         &event(""),
         "event `divided-kingdom`: `short` is only for eras and texts"
      ));
   }

   #[test]
   fn the_history_of_texts() {
      let scroll = |extra: &str| {
         format!(
            "[[events]]\nid = \"great-scroll\"\ntitle = {{ en = \"The great scroll\", it = \"Il grande rotolo\" }}\nwhen = \"c. 125 BCE\"\nregion = \"judah\"\n{extra}"
         )
      };
      let run = |text: &str| check(&[("events/world/texts.toml", FileKind::Events, text)]);
      let summary = "summary = { en = \"A copy of Isaiah.\", it = \"Una copia di Isaia.\" }\n";
      let manuscript = scroll(&format!(
         "textKind = \"manuscript\"\nshort = {{ en = \"Scroll\", it = \"Rotolo\" }}\n{summary}"
      ));
      let found = |year: &str, finds: &str| {
         format!(
            "{manuscript}\n[[events]]\nid = \"scroll-found\"\ntitle = {{ en = \"The scroll is found\", it = \"Si trova il rotolo\" }}\nwhen = \"{year}\"\nregion = \"judah\"\ntextKind = \"find\"\n{summary}finds = [\"{finds}\"]\n"
         )
      };

      let (errors, warnings) = run(&found("1947 CE", "great-scroll"));
      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");

      let (errors, _) = run(&found("1947 CE", "great-scroll\", \"great-scroll"));
      let twice = "event `scroll-found` finds `great-scroll` twice";
      assert!(has(&errors, twice), "{errors:?}");
      let (errors, _) = run(&found("200 BCE", "great-scroll"));
      let early = "event `scroll-found` finds `great-scroll` before it was written";
      assert!(has(&errors, early), "{errors:?}");
      let (errors, _) = run(&found("1947 CE", "fall-of-jerusalem"));
      assert!(
         has(&errors, "`finds` `fall-of-jerusalem`, which is no text"),
         "{errors:?}"
      );
      let (errors, _) = run(&found("1947 CE", "lost-scroll"));
      assert!(has(&errors, "unknown event `lost-scroll`"), "{errors:?}");

      let (_, warnings) = run(&scroll("textKind = \"manuscript\"\n"));
      assert!(
         has(&warnings, "has a `textKind` but no `summary`"),
         "{warnings:?}"
      );
      let long = "a".repeat(241);
      let (errors, _) = run(&scroll(&format!(
         "summary = {{ en = \"{long}\", it = \"b\" }}\n"
      )));
      assert!(
         has(&errors, "has 241 characters: 240 at most"),
         "{errors:?}"
      );
      let (errors, _) = run(&scroll(&format!(
         "textKind = \"version\"\n{summary}finds = [\"great-scroll\"]\n"
      )));
      assert!(has(&errors, "`finds` is only for"), "{errors:?}");
      let (errors, _) = run(&scroll("textKind = \"scroll\"\n"));
      assert!(has(&errors, "unknown variant `scroll`"), "{errors:?}");
      let short = "short = { en = \"The great scroll of Isaiah\", it = \"Rotolo\" }\n";
      let (errors, _) = run(&scroll(&format!(
         "textKind = \"manuscript\"\n{summary}{short}"
      )));
      assert!(has(&errors, "(en) is not shorter"), "{errors:?}");
   }

   #[test]
   fn a_group_short_name_is_shorter_than_its_name() {
      let group = |short: &str| {
         let text = format!(
            "[[groups]]\nid = \"medo-persian-empire\"\nname = {{ en = \"Medo-Persian Empire\", it = \"Impero medo-persiano\" }}\nshort = {short}\nkind = \"empire\"\n"
         );
         check(&[("groups/more.toml", FileKind::Groups, &text)])
      };
      let (errors, warnings) = group("{ en = \"Medo-Persia\", it = \"Medo-Persia\" }");
      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");

      let (errors, _) = group("{ en = \"Medo-Persian Empire\", it = \"Medo-Persia\" }");
      assert!(
         has(
            &errors,
            "group `medo-persian-empire` short `Medo-Persian Empire` (en) is not shorter than its name `Medo-Persian Empire`"
         ),
         "{errors:?}"
      );

      // The Italian reader sees `short.it ?? short.en` against `name.it ?? name.en`.
      let (errors, _) =
         group("{ en = \"Medo-Persia\", it = \"L’impero dei Medi e dei Persiani\" }");
      assert!(has(&errors, "(it) is not shorter"), "{errors:?}");

      let (errors, warnings) = group("\"Medo-Persia\"");
      assert!(errors.is_empty(), "{errors:?}");
      assert!(
         has(&warnings, "short `Medo-Persia` has no Italian text"),
         "{warnings:?}"
      );

      let (errors, _) = group("{ it = \"Medo-Persia\" }");
      assert!(
         has(&errors, "short `Medo-Persia` has no English text"),
         "{errors:?}"
      );
   }

   #[test]
   fn a_region_short_name_is_shorter_than_its_name() {
      let region = |short: &str| {
         let text = format!(
            "[[regions]]\nid = \"samaria-north\"\nname = {{ en = \"Samaria (northern kingdom of Israel)\", it = \"Samaria (regno settentrionale d'Israele)\" }}\nshort = {short}\n"
         );
         check(&[("regions/more.toml", FileKind::Regions, &text)])
      };
      let (errors, _) = region("{ en = \"Samaria\", it = \"Samaria\" }");
      assert!(errors.is_empty(), "{errors:?}");
      let (errors, _) =
         region("{ en = \"Samaria (northern kingdom of Israel)\", it = \"Samaria\" }");
      assert!(
         has(
            &errors,
            "region `samaria-north` short `Samaria (northern kingdom of Israel)` (en) is not shorter"
         ),
         "{errors:?}"
      );
   }

   #[test]
   fn a_person_short_name_is_shorter_than_its_name() {
      let person = |short: &str| {
         let text = format!(
            "[[people]]\nid = \"uzziah-king-of-judah\"\nname = {{ en = \"Uzziah (king of Judah)\", it = \"Uzzia (re di Giuda)\" }}\nshort = {short}\nborn = \"829 BCE\"\n"
         );
         check(&[("people/more.toml", FileKind::People, &text)])
      };
      let (errors, _) = person("{ en = \"Uzziah\", it = \"Uzzia\" }");
      assert!(errors.is_empty(), "{errors:?}");
      let (errors, _) = person("{ en = \"Uzziah\", it = \"Uzzia (re di Giuda)\" }");
      assert!(
         has(
            &errors,
            "person `uzziah-king-of-judah` short `Uzzia (re di Giuda)` (it) is not shorter"
         ),
         "{errors:?}"
      );
   }

   /// Spec §9: nothing in the validator may tie world history to the main axis (to 100 CE).
   #[test]
   fn world_history_after_100_ce_is_clean() {
      let (errors, warnings) = check(&[
         (
            "regions/more.toml",
            FileKind::Regions,
            "[[regions]]\nid = \"anatolia\"\nname = { en = \"Anatolia\", it = \"Anatolia\" }\n",
         ),
         (
            "groups/world.toml",
            FileKind::Groups,
            "[[groups]]\nid = \"ottoman-empire\"\nname = { en = \"Ottoman Empire\", it = \"Impero ottomano\" }\nkind = \"empire\"\nscope = \"world\"\nwhen = \"1299-1922 CE\"\nregion = \"anatolia\"\n",
         ),
         (
            "events/world.toml",
            FileKind::Events,
            "[[events]]\nid = \"fall-of-constantinople\"\ntitle = { en = \"Fall of Constantinople\", it = \"Caduta di Costantinopoli\" }\nscope = \"world\"\nwhen = \"1453 CE\"\nregion = \"anatolia\"\ngroups = [\"ottoman-empire\"]\n",
         ),
      ]);
      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");
   }

   const EVENT: &str = "[[events]]\nid = \"e\"\ntitle = { en = \"X\", it = \"X\" }\nwhen = \"607 BCE\"\nregion = []\n";

   #[test]
   fn contributed_by_takes_contributor_ids() {
      let toml =
         format!("{EVENT}contributedBy = [\"c_a1b2c3d4e5\", \"C_bad\", \"c_a1b2c3d4e5\"]\n");
      let (errors, _) = check(&[("events/e.toml", FileKind::Events, toml.as_str())]);
      assert!(
         has(
            &errors,
            "contributor id `C_bad` must be `c_` and 10 characters from a-z and 0-9"
         ),
         "{errors:?}"
      );
      assert!(
         has(&errors, "contributor id `c_a1b2c3d4e5` is listed twice"),
         "{errors:?}"
      );
      assert!(!has(&errors, "contributor id `c_a1b2c3d4e5` must be"));
   }

   #[test]
   fn contributed_by_is_never_empty_and_never_in_defaults() {
      let empty = format!("{EVENT}contributedBy = []\n");
      let (errors, _) = check(&[("events/e.toml", FileKind::Events, empty.as_str())]);
      assert!(
         has(&errors, "`contributedBy` must not be empty"),
         "{errors:?}"
      );
      let defaults = format!("[defaults]\ncontributedBy = [\"c_a1b2c3d4e5\"]\n{EVENT}");
      let (errors, _) = check(&[("events/e.toml", FileKind::Events, defaults.as_str())]);
      assert!(has(&errors, "contributedBy"), "{errors:?}"); // unknown field in [defaults]
   }
}
