//! Loads `data/timeline` and checks it: schema (via `raw`), unique ids, dangling references,
//! Bible book/chapter bounds, and date sanity.

use std::{
   collections::{BTreeSet, HashMap},
   fmt, fs,
   path::{Path, PathBuf},
};

use anyhow::{Context, Result};
use bibliamap_core::{BOOK_COUNT, book_by_number};

use crate::{
   bible_ref::{parse_chapter_range, parse_ref},
   date::{self, DisplayYear, Instant, Qualifier, When, check_order, parse_instant, parse_when},
   raw::{self, ScalarList, StrOr},
};

/// Which schema a file follows; decided by its top-level directory.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FileKind {
   Regions,
   People,
   Events,
   Writing,
}

impl FileKind {
   pub const DIRECTORIES: [(&'static str, FileKind); 4] = [
      ("regions", FileKind::Regions),
      ("people", FileKind::People),
      ("events", FileKind::Events),
      ("writings", FileKind::Writing),
   ];
}

/// One YAML file to validate. `path` is only used in messages.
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
   pub regions: usize,
   pub people: usize,
   pub events: usize,
   pub books: usize,
   pub overrides: usize,
   /// Chapters covered by at least one override.
   pub overridden_chapters: usize,
}

#[derive(Debug, Default)]
pub struct Report {
   pub errors: Vec<Diagnostic>,
   pub warnings: Vec<Diagnostic>,
   pub stats: Stats,
}

impl Report {
   pub fn is_ok(&self, strict: bool) -> bool {
      self.errors.is_empty() && (!strict || self.warnings.is_empty())
   }
}

/// Reads every `*.yaml` / `*.yml` file under `root/{regions,people,events,writings}`.
pub fn load_dir(root: &Path) -> Result<Vec<Source>> {
   let mut sources = Vec::new();

   for (directory, kind) in FileKind::DIRECTORIES {
      let directory = root.join(directory);

      if !directory.is_dir() {
         continue;
      }

      let mut files = Vec::new();
      collect_yaml(&directory, &mut files)?;
      files.sort();

      for file in files {
         let text = fs::read_to_string(&file)
            .with_context(|| format!("failed to read {}", file.display()))?;
         let path = file
            .strip_prefix(root)
            .unwrap_or(&file)
            .display()
            .to_string();

         sources.push(Source { path, kind, text });
      }
   }

   Ok(sources)
}

fn collect_yaml(directory: &Path, files: &mut Vec<PathBuf>) -> Result<()> {
   for entry in
      fs::read_dir(directory).with_context(|| format!("failed to list {}", directory.display()))?
   {
      let path = entry?.path();

      if path.is_dir() {
         collect_yaml(&path, files)?;
      } else if matches!(
         path.extension().and_then(|extension| extension.to_str()),
         Some("yaml" | "yml")
      ) {
         files.push(path);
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
}

struct Checker {
   report: Report,
   declarations: HashMap<String, Declaration>,
   regions: HashMap<String, Option<String>>,
   people: BTreeSet<String>,
   events: BTreeSet<String>,
   /// People named as writers anywhere; their writings place them on the time axis.
   writers: BTreeSet<String>,
}

/// File + line context for messages.
#[derive(Clone, Copy)]
struct At<'a> {
   path: &'a str,
   line: u64,
}

impl Checker {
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

   fn declare(&mut self, id: &str, kind: &'static str, at: At) {
      if !is_kebab_case(id) {
         self.error(
            at,
            format!("id `{id}` must be kebab-case (lowercase letters, digits and single dashes)"),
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
         },
      );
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

            match (en.is_empty(), it.is_empty()) {
               (true, true) => self.error(at, format!("{what} needs `en` and/or `it`")),
               (false, true) => self.warn(at, format!("{what} `{en}` has no Italian text")),
               (true, false) => self.warn(at, format!("{what} `{it}` has no English text")),
               (false, false) => {}
            }
         }
      }
   }

   fn check_regions(&mut self, ids: &ScalarList, at: At) {
      for id in ids.iter() {
         if !self.regions.contains_key(id) {
            self.error(at, format!("unknown region `{id}`"));
         }
      }
   }

   fn check_people(&mut self, ids: &ScalarList, at: At) {
      for id in ids.iter() {
         self.check_person(id, at);
      }
   }

   fn check_person(&mut self, id: &str, at: At) {
      if !self.people.contains(id) {
         self.error(at, format!("unknown person `{id}`"));
      }
   }

   fn check_refs(&mut self, refs: &ScalarList, at: At) {
      for reference in refs.iter() {
         if let Err(message) = parse_ref(reference) {
            self.error(at, format!("bad Bible reference: {message}"));
         }
      }
   }

   fn check_when(&mut self, when: &raw::When, what: &str, at: At) -> Option<When> {
      if let StrOr::Obj(object) = when
         && let Some(label) = &object.label
      {
         self.check_text(label, &format!("{what} label"), at);
      }

      match convert_when(when).and_then(|when| check_order(&when).map(|()| when)) {
         Ok(when) => Some(when),
         Err(message) => {
            self.error(at, format!("{what}: {message}"));
            None
         }
      }
   }

   fn check_instant(&mut self, when: &raw::When, what: &str, at: At) -> Option<Instant> {
      match self.check_when(when, what, at)? {
         When::Instant(instant) => Some(instant),
         When::Span { .. } => {
            self.error(at, format!("{what} must be a single year, not a period"));
            None
         }
      }
   }

   fn check_refers_to(&mut self, items: &[raw::RefersTo], at: At) {
      for item in items {
         match item {
            StrOr::Str(event) => self.check_event(event, at),
            StrOr::Obj(object) => {
               match (&object.event, &object.when) {
                  (Some(event), None) => {
                     self.check_event(event, at);

                     if !object.region.is_empty() {
                        self.error(
                           at,
                           format!("refersTo `{event}`: the region comes from the event"),
                        );
                     }
                  }
                  (None, Some(when)) => {
                     self.check_when(when, "refersTo", at);
                     self.check_regions(&object.region, at);
                  }
                  (Some(_), Some(_)) => {
                     self.error(at, "refersTo: use either `event` or `when`, not both")
                  }
                  (None, None) => self.error(at, "refersTo: needs `event` or `when`"),
               }

               if let Some(label) = &object.label {
                  self.check_text(label, "refersTo label", at);
               }
            }
         }
      }
   }

   fn check_event(&mut self, id: &str, at: At) {
      if !self.events.contains(id) {
         self.error(at, format!("unknown event `{id}`"));
      }
   }

   fn check_writers(&mut self, writers: &[raw::Writer], at: At) {
      for writer in writers {
         match writer {
            StrOr::Str(id) => self.check_person(id, at),
            StrOr::Obj(object) => self.check_person(&object.person, at),
         }
      }
   }

   fn check_place(&mut self, place: &raw::Place, at: At) {
      match place {
         StrOr::Str(region) => self.check_regions(&ScalarList(vec![region.clone()]), at),
         StrOr::Obj(object) => {
            if object.region.is_empty() {
               self.error(at, "place needs a `region`");
            }

            self.check_regions(&object.region, at);

            if let Some(name) = &object.name {
               self.check_text(name, "place name", at);
            }
         }
      }
   }
}

/// Drops the `error: line N column M:` prefix; the diagnostic already carries path and line.
fn tidy_parse_error(message: &str) -> String {
   let message = message.strip_prefix("error: ").unwrap_or(message);

   match message.split_once(": ") {
      Some((prefix, rest)) if prefix.starts_with("line ") && prefix.contains(" column ") => {
         rest.to_string()
      }
      _ => message.to_string(),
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
            return Err("write a window as `between: [A, B]`".to_string());
         }

         if instant.qualifier != Qualifier::Exact && instant.qualifier != qualifier {
            return Err(format!(
               "`{year}` already has a qualifier; drop `qualifier: {qualifier:?}`"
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

struct Parsed {
   regions: Vec<(String, raw::RegionsFile)>,
   people: Vec<(String, raw::PeopleFile)>,
   events: Vec<(String, raw::EventsFile)>,
   writings: Vec<(String, raw::WritingFile)>,
}

fn parse_sources(sources: &[Source], report: &mut Report) -> Parsed {
   fn parse<T: for<'de> serde::Deserialize<'de>>(
      source: &Source,
      report: &mut Report,
   ) -> Option<(String, T)> {
      match serde_saphyr::from_str::<T>(&source.text) {
         Ok(value) => Some((source.path.clone(), value)),
         Err(error) => {
            report.errors.push(Diagnostic {
               path: source.path.clone(),
               line: error.location().map_or(0, |location| location.line()),
               message: tidy_parse_error(&error.to_string()),
            });
            None
         }
      }
   }

   let mut parsed = Parsed {
      regions: Vec::new(),
      people: Vec::new(),
      events: Vec::new(),
      writings: Vec::new(),
   };

   for source in sources {
      match source.kind {
         FileKind::Regions => parsed.regions.extend(parse(source, report)),
         FileKind::People => parsed.people.extend(parse(source, report)),
         FileKind::Events => parsed.events.extend(parse(source, report)),
         FileKind::Writing => parsed.writings.extend(parse(source, report)),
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
      people: BTreeSet::new(),
      events: BTreeSet::new(),
      writers: BTreeSet::new(),
   };

   // Pass 1: declare every id, so references may point forward and across files.
   for (path, file) in &parsed.regions {
      for region in &file.regions {
         let at = At {
            path,
            line: region.id.referenced.line(),
         };
         checker.declare(&region.id.value, "region", at);
         checker
            .regions
            .insert(region.id.value.clone(), region.parent.clone());
      }
   }

   for (path, file) in &parsed.people {
      for person in &file.people {
         let at = At {
            path,
            line: person.id.referenced.line(),
         };
         checker.declare(&person.id.value, "person", at);
         checker.people.insert(person.id.value.clone());
      }
   }

   for (path, file) in &parsed.events {
      for event in &file.events {
         let at = At {
            path,
            line: event.id.referenced.line(),
         };
         checker.declare(&event.id.value, "event", at);
         checker.events.insert(event.id.value.clone());
      }
   }

   for (_, file) in &parsed.writings {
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

   // Pass 2: check every entity.
   for (path, file) in &parsed.regions {
      for region in &file.regions {
         check_region(&mut checker, path, region);
      }
   }

   for (path, file) in &parsed.people {
      for person in &file.people {
         check_person(&mut checker, path, person);
      }
   }

   for (path, file) in &parsed.events {
      for event in &file.events {
         check_event(&mut checker, path, event);
      }
   }

   let mut books: HashMap<u8, String> = HashMap::new();
   let mut overridden: BTreeSet<(u8, u16)> = BTreeSet::new();

   for (path, file) in &parsed.writings {
      check_writing(&mut checker, path, file, &mut books, &mut overridden);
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

   checker.report.stats = Stats {
      regions: checker.regions.len(),
      people: checker.people.len(),
      events: checker.events.len(),
      books: books.len(),
      overrides: parsed
         .writings
         .iter()
         .map(|(_, file)| file.overrides.len())
         .sum(),
      overridden_chapters: overridden.len(),
   };

   checker.report
}

fn check_region(checker: &mut Checker, path: &str, region: &raw::Region) {
   let at = At {
      path,
      line: region.id.referenced.line(),
   };
   let id = region.id.value.as_str();

   checker.check_text(&region.name, &format!("region `{id}` name"), at);

   if let Some(parent) = &region.parent {
      if !checker.regions.contains_key(parent) {
         checker.error(at, format!("unknown parent region `{parent}`"));
      } else {
         // Walk up; more steps than regions means a cycle.
         let mut current = Some(parent.clone());
         let mut steps = 0;

         while let Some(next) = current {
            if next == id || steps > checker.regions.len() {
               checker.error(at, format!("region `{id}` is its own ancestor"));
               break;
            }

            current = checker.regions.get(&next).cloned().flatten();
            steps += 1;
         }
      }
   }

   if let Some(lat) = region.lat
      && !(-90.0..=90.0).contains(&lat)
   {
      checker.error(at, format!("lat {lat} is out of range"));
   }

   if let Some(lon) = region.lon
      && !(-180.0..=180.0).contains(&lon)
   {
      checker.error(at, format!("lon {lon} is out of range"));
   }

   if region.lat.is_some() != region.lon.is_some() {
      checker.error(at, "give both `lat` and `lon`, or neither");
   }
}

fn check_person(checker: &mut Checker, path: &str, person: &raw::Person) {
   let at = At {
      path,
      line: person.id.referenced.line(),
   };
   let id = person.id.value.as_str();

   checker.check_text(&person.name, &format!("person `{id}` name"), at);

   let born = person
      .born
      .as_ref()
      .and_then(|born| checker.check_instant(born, "born", at));
   let died = person
      .died
      .as_ref()
      .and_then(|died| checker.check_instant(died, "died", at));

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

   checker.check_regions(&person.region, at);

   for period in &person.periods {
      if period.region.is_empty() {
         checker.error(at, "period needs a `region`");
      }

      checker.check_regions(&period.region, at);

      if let Some(label) = &period.label {
         checker.check_text(label, "period label", at);
      }

      let Some(when) = checker.check_when(&period.when, "period", at) else {
         continue;
      };

      if let (Some(start), Some(birth)) = (when.earliest(), born.and_then(|born| born.earliest()))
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

      if let (Some(end), Some(death)) = (when.latest(), died.and_then(|died| died.latest()))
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

   for relative in person.parents.iter().chain(person.spouses.iter()) {
      if relative == id {
         checker.error(at, format!("`{id}` cannot be related to itself"));
      } else {
         checker.check_person(relative, at);
      }
   }

   checker.check_refs(&person.refs, at);

   if born.is_none() && died.is_none() && person.periods.is_empty() && !checker.writers.contains(id)
   {
      checker.warn(
         at,
         format!(
            "`{id}` has no born, died, periods or writings, so it cannot be placed on the time axis"
         ),
      );
   }
}

fn check_event(checker: &mut Checker, path: &str, event: &raw::Event) {
   let at = At {
      path,
      line: event.id.referenced.line(),
   };
   let id = event.id.value.as_str();

   checker.check_text(&event.title, &format!("event `{id}` title"), at);
   checker.check_when(&event.when, "when", at);

   if event.region.is_empty() {
      checker.warn(at, format!("event `{id}` has no region"));
   }

   checker.check_regions(&event.region, at);
   checker.check_people(&event.people, at);
   checker.check_refs(&event.refs, at);
}

fn check_writing(
   checker: &mut Checker,
   path: &str,
   file: &raw::WritingFile,
   books: &mut HashMap<u8, String>,
   overridden: &mut BTreeSet<(u8, u16)>,
) {
   let book_number = file.book.value;
   let at = At {
      path,
      line: file.book.referenced.line(),
   };
   let Some(book) = book_by_number(book_number) else {
      checker.error(at, format!("book {book_number} does not exist (1-66)"));
      return;
   };

   if let Some(previous) = books.insert(book_number, path.to_string()) {
      checker.error(
         at,
         format!("{} is already described in {previous}", book.name),
      );
   }

   let expected_prefix = format!("{book_number:02}-");
   let file_name = Path::new(path)
      .file_name()
      .and_then(|name| name.to_str())
      .unwrap_or_default();

   if !file_name.starts_with(&expected_prefix) {
      checker.warn(
         at,
         format!(
            "file for {} should be named {expected_prefix}{}.yaml",
            book.name, book.slug
         ),
      );
   }

   checker.check_writers(&file.writers, at);

   if let Some(label) = &file.writers_label {
      checker.check_text(label, "writersLabel", at);
   }

   if let Some(place) = &file.place {
      checker.check_place(place, at);
   }

   match &file.written {
      Some(written) => {
         checker.check_when(written, "written", at);
      }
      None => checker.warn(at, format!("{} has no `written` date yet", book.name)),
   }

   if let Some(refers_to) = &file.refers_to {
      checker.check_refers_to(refers_to, at);
   }

   for item in &file.overrides {
      let at = At {
         path,
         line: item.chapters.referenced.line(),
      };

      if item.chapters.value.is_empty() {
         checker.error(at, "override needs `chapters`");
      }

      for selector in item.chapters.value.iter() {
         match parse_chapter_range(book_number, selector) {
            Ok((start, end)) => {
               overridden.extend((start..=end).map(|chapter| (book_number, chapter)));
            }
            Err(message) => checker.error(at, message),
         }
      }

      let sets_something = item.writers.is_some()
         || item.writers_label.is_some()
         || item.place.is_some()
         || item.written.is_some()
         || item.refers_to.is_some()
         || item.confidence.is_some()
         || !item.sources.is_empty()
         || item.notes.is_some();

      if !sets_something {
         checker.warn(at, "override changes nothing");
      }

      if let Some(writers) = &item.writers {
         checker.check_writers(writers, at);
      }

      if let Some(label) = &item.writers_label {
         checker.check_text(label, "writersLabel", at);
      }

      if let Some(place) = &item.place {
         checker.check_place(place, at);
      }

      if let Some(written) = &item.written {
         checker.check_when(written, "written", at);
      }

      if let Some(refers_to) = &item.refers_to {
         checker.check_refers_to(refers_to, at);
      }
   }
}

#[cfg(test)]
mod tests {
   use super::*;

   fn source(path: &str, kind: FileKind, text: &str) -> Source {
      Source {
         path: path.to_string(),
         kind,
         text: text.to_string(),
      }
   }

   const REGIONS: &str = "
regions:
  - id: canaan
    name: { en: Canaan, it: Canaan }
  - id: judah
    name: { en: Judah, it: Giuda }
    parent: canaan
";

   const PEOPLE: &str = "
people:
  - id: jeremiah
    name: { en: Jeremiah, it: Geremia }
    periods:
      - region: judah
        when: 647-607 BCE
        role: prophesied
";

   const EVENTS: &str = "
events:
  - id: fall-of-jerusalem
    title: { en: Jerusalem destroyed, it: Gerusalemme distrutta }
    when: 607 BCE
    region: judah
    people: [jeremiah]
    refs: [2 Ki 25:1-21, Jer 52]
";

   fn messages(report: &Report) -> Vec<String> {
      report.errors.iter().map(ToString::to_string).collect()
   }

   fn base_sources() -> Vec<Source> {
      vec![
         source("regions/regions.yaml", FileKind::Regions, REGIONS),
         source("people/prophets.yaml", FileKind::People, PEOPLE),
         source("events/exile.yaml", FileKind::Events, EVENTS),
      ]
   }

   #[test]
   fn accepts_a_valid_dataset() {
      let mut sources = base_sources();
      sources.push(source(
         "writings/24-jeremiah.yaml",
         FileKind::Writing,
         "
book: 24
writers: [jeremiah]
place: { region: [judah], name: { en: Judah, it: Giuda } }
written: 580 BCE
refersTo:
  - when: 647-580 BCE
    region: judah
overrides:
  - chapters: 25
    written:
      year: 625 BCE
      label: { en: 4th year of Jehoiakim, it: 4° anno di Ioiachim }
    sources: [Jer 25:1]
  - chapters: [39, 52]
    refersTo: [fall-of-jerusalem]
  - chapters: 1-3
    refersTo: []
",
      ));

      let report = validate(&sources);
      assert!(report.errors.is_empty(), "{:?}", messages(&report));
      assert_eq!(report.stats.overridden_chapters, 6);
      assert_eq!(report.stats.books, 1);
   }

   #[test]
   fn reports_dangling_references_and_duplicates() {
      let mut sources = base_sources();
      sources.push(source(
         "events/more.yaml",
         FileKind::Events,
         "
events:
  - id: jeremiah
    title: { en: Clash, it: Conflitto }
    when: 600 BCE
    region: babylon
    people: [baruch]
  - id: Bad_Id
    title: { en: X, it: X }
    when: 600 BCE
    region: judah
",
      ));

      let report = validate(&sources);
      let errors = messages(&report);
      assert!(
         errors
            .iter()
            .any(|error| error.contains("duplicate id `jeremiah`"))
      );
      assert!(
         errors
            .iter()
            .any(|error| error.contains("unknown region `babylon`"))
      );
      assert!(
         errors
            .iter()
            .any(|error| error.contains("unknown person `baruch`"))
      );
      assert!(errors.iter().any(|error| error.contains("kebab-case")));
      // Messages point at the line of the offending entry.
      assert!(
         errors
            .iter()
            .any(|error| error.starts_with("events/more.yaml:3:"))
      );
   }

   #[test]
   fn reports_bad_dates_chapters_and_refs() {
      let mut sources = base_sources();
      sources.push(source(
         "people/bad.yaml",
         FileKind::People,
         "
people:
  - id: someone
    name: { en: Someone, it: Qualcuno }
    born: 600 BCE
    died: 650 BCE
    refs: [Gen 51:1]
  - id: zero
    name: { en: Zero, it: Zero }
    born: 0 CE
",
      ));
      sources.push(source(
         "writings/19-psalms.yaml",
         FileKind::Writing,
         "
book: 19
written: 460-1513 BCE
overrides:
  - chapters: 151
    writers: [jeremiah]
  - chapters: 90
    refersTo: [no-such-event]
",
      ));

      let report = validate(&sources);
      let errors = messages(&report);
      assert!(
         errors
            .iter()
            .any(|error| error.contains("born (600 BCE) after died (650 BCE)"))
      );
      assert!(errors.iter().any(|error| error.contains("chapters 1-50")));
      assert!(errors.iter().any(|error| error.contains("no year 0")));
      assert!(
         errors
            .iter()
            .any(|error| error.contains("period starts (460 BCE) after it ends"))
      );
      assert!(
         errors
            .iter()
            .any(|error| error.contains("chapters 1-150, not 151"))
      );
      assert!(
         errors
            .iter()
            .any(|error| error.contains("unknown event `no-such-event`"))
      );
   }

   #[test]
   fn rejects_unknown_fields_with_a_location() {
      let sources = vec![source(
         "regions/regions.yaml",
         FileKind::Regions,
         "regions:\n  - id: egypt\n    nmae: Egypt\n",
      )];

      let report = validate(&sources);
      assert_eq!(report.errors.len(), 1, "{:?}", messages(&report));
      assert!(report.errors[0].message.contains("nmae"));
      assert_eq!(report.errors[0].line, 3);
   }

   #[test]
   fn converts_object_dates() {
      let parse = |yaml: &str| {
         let raw: raw::When = serde_saphyr::from_str(yaml).expect("valid yaml");
         convert_when(&raw)
      };

      assert!(matches!(
         parse("{ year: 625 BCE, label: { en: 4th year of Jehoiakim } }"),
         Ok(When::Instant(Instant { lo: Some(-624), .. }))
      ));
      assert!(matches!(
         parse("{ year: 1000 BCE, qualifier: before }"),
         Ok(When::Instant(Instant {
            lo: None,
            hi: Some(-999),
            ..
         }))
      ));
      assert!(matches!(
         parse("{ to: 1513 BCE }"),
         Ok(When::Span {
            from: None,
            to: Some(_)
         })
      ));
      assert!(matches!(
         parse("{ between: [60, 65 CE] }"),
         Ok(When::Instant(Instant {
            lo: Some(60),
            hi: Some(65),
            ..
         }))
      ));
      assert!(parse("{ year: 625 BCE, from: 630 BCE }").is_err());
      assert!(parse("{ year: c. 625 BCE, qualifier: before }").is_err());
      assert!(parse("{ from: 630-620 BCE }").is_err());
   }
}
