//! Build the two sets in memory. Publish only after validation and derivation succeed.
mod cascade;
mod chapters;
mod checklists;
mod context;
mod core;
mod density;
mod events;
mod journeys;
mod lineages;
mod mentions;
mod passages;
mod people;
mod prophecies;
mod research;
mod simplify;
mod territories;

use anyhow::{Context as _, ensure};
use serde::Serialize;
use serde_json::ser::{CompactFormatter, Formatter};
use sha2::{Digest, Sha256};
use std::{
   collections::BTreeMap,
   fs, io,
   path::{Component, Path},
};

use crate::{
   Diagnostic, Report, Source,
   compiled::*,
   index::Index,
   validate::{parse_sources, validate},
};

pub type Output = BTreeMap<String, Vec<u8>>;

pub(crate) use context::{Context, MetaLayer, Set};
pub(crate) use territories::rounded_polygon;

/// Inspect the review membership independently of the output writers.
#[doc(hidden)]
pub fn membership(sources: &[Source], set: SetId) -> std::collections::BTreeSet<String> {
   with_context(sources, set, |ctx| ctx.members)
}

/// Inspect the per-set cascade before serializing chapters and their derived links.
#[doc(hidden)]
pub fn with_resolved_writings(
   sources: &[Source],
   set: SetId,
   inspect: impl FnOnce(&[cascade::ResolvedBook], &[cascade::ResolvedChapter]),
) {
   with_context(sources, set, |ctx| {
      inspect(&cascade::books(&ctx), &cascade::chapters(&ctx))
   });
}

fn with_context<T>(sources: &[Source], set: Set, inspect: impl FnOnce(Context) -> T) -> T {
   let mut report = Report::default();
   let parsed = parse_sources(sources, &mut report);
   assert!(report.errors.is_empty(), "{:?}", report.errors);
   inspect(Context::new(&parsed, &Index::build(&parsed), set))
}

const PASSAGE_BUCKETS: u8 = 32;

pub fn bucket(id: &str) -> String {
   let hash = id.bytes().fold(0x811c9dc5u32, |hash, byte| {
      (hash ^ u32::from(byte)).wrapping_mul(0x01000193)
   });
   format!("{:02x}", hash % u32::from(PASSAGE_BUCKETS))
}

pub(crate) fn hash16(bytes: &[u8]) -> String {
   let prefix = Sha256::digest(bytes)[..8]
      .try_into()
      .expect("8-byte prefix");
   format!("{:016x}", u64::from_be_bytes(prefix))
}

fn file_ref(bytes: &[u8]) -> FileRef {
   FileRef {
      hash: hash16(bytes),
      bytes: bytes.len(),
   }
}

struct JsonFormat;
impl Formatter for JsonFormat {
   fn write_f64<W: io::Write + ?Sized>(&mut self, writer: &mut W, value: f64) -> io::Result<()> {
      if value == 0.0 {
         writer.write_all(b"0")
      } else {
         CompactFormatter.write_f64(writer, value)
      }
   }
}

pub(crate) fn to_json<T: Serialize>(value: &T) -> Vec<u8> {
   let mut buffer = Vec::new();
   value
      .serialize(&mut serde_json::Serializer::with_formatter(
         &mut buffer,
         JsonFormat,
      ))
      .expect("compiled contract is serializable");
   buffer
}

pub(crate) struct SetFiles {
   pub files: Output,
   pub bodies: Output,
   pub counts: Counts,
}

fn axis() -> Axis {
   let zones = [
      (ZoneId::Main, Some(-4025), Some(100), Scale::Linear),
      (ZoneId::Gap, Some(100), Some(1870), Scale::Break),
      (ZoneId::Modern, Some(1870), Some(2050), Scale::Linear),
      (ZoneId::Future, None, None, Scale::Ordinal),
   ];
   Axis {
      start: -4025,
      end: 100,
      zones: zones
         .into_iter()
         .map(|(id, from, to, scale)| Zone {
            id,
            from,
            to,
            scale,
         })
         .collect(),
   }
}

fn compile_set(
   ctx: &Context,
   scores: &BTreeMap<&str, usize>,
   (mut articles, article_bodies): research::Research,
) -> Result<SetFiles, Vec<Diagnostic>> {
   let mut files = Output::new();
   let regions = core::regions(ctx);
   let groups = core::groups(ctx);
   let places = core::places(ctx);
   let books = chapters::books(ctx);
   let lineages = lineages::lineages(ctx);
   let chapters = chapters::chapters(ctx)?;
   let events = events::events(ctx);
   let people = people::people(ctx, scores);
   let prophecies = prophecies::prophecies(ctx);
   let territories = territories::territories(ctx);
   let journeys = journeys::journeys(ctx);

   let counts = Counts {
      regions: regions.len(),
      places: places.len(),
      groups: groups.len(),
      territories: territories.len(),
      people: people.len(),
      lineages: lineages.len(),
      events: events.len(),
      journeys: journeys.len(),
      prophecies: prophecies.len(),
      fulfilments: prophecies.iter().map(|p| p.fulfilments.len()).sum(),
      books: books.len(),
      chapters: chapters.len(),
      articles: articles.len(),
   };
   let (minor_events, events): (Vec<_>, Vec<_>) = events
      .into_iter()
      .partition(|e| e.importance == Importance::Minor);
   let (minor_people, people): (Vec<_>, Vec<_>) = people
      .into_iter()
      .partition(|p| p.importance == Importance::Minor);
   let mut minor = Minor {
      events: minor_events.iter().map(|e| e.id.clone()).collect(),
      people: minor_people.iter().map(|p| p.id.clone()).collect(),
   };
   minor.events.sort();
   minor.people.sort();

   let core = TimelineCore {
      axis: axis(),
      redirects: core::redirects(ctx),
      minor,
      regions,
      groups,
      places,
      books,
      lineages,
   };
   files.insert("core.json".into(), to_json(&core));
   files.insert(
      "chapters.json".into(),
      to_json(&TimelineChaptersFile { chapters }),
   );
   files.insert(
      "events.json".into(),
      to_json(&TimelineEventsFile { events }),
   );
   files.insert(
      "events-minor.json".into(),
      to_json(&TimelineEventsFile {
         events: minor_events,
      }),
   );
   files.insert(
      "people.json".into(),
      to_json(&TimelinePeopleFile { people }),
   );
   files.insert(
      "people-minor.json".into(),
      to_json(&TimelinePeopleFile {
         people: minor_people,
      }),
   );
   files.insert(
      "prophecies.json".into(),
      to_json(&TimelinePropheciesFile { prophecies }),
   );
   files.insert(
      "territories.json".into(),
      to_json(&TimelineTerritoriesFile { territories }),
   );
   files.insert(
      "journeys.json".into(),
      to_json(&TimelineJourneysFile { journeys }),
   );

   let mut buckets: BTreeMap<_, BTreeMap<_, _>> = (0..PASSAGE_BUCKETS)
      .map(|n| (format!("{n:02x}"), BTreeMap::new()))
      .collect();
   for (id, items) in passages::passages(ctx) {
      buckets
         .get_mut(&bucket(&id))
         .expect("valid bucket")
         .insert(id, items);
   }
   for (name, by_entry) in buckets {
      files.insert(
         format!("passages/{name}.json"),
         to_json(&TimelinePassagesFile { by_entry }),
      );
   }

   let mut bodies = Output::new();
   let mut summaries: BTreeMap<_, _> = articles
      .iter_mut()
      .map(|a| (a.id.as_str(), &mut a.bodies))
      .collect();
   for (path, body) in article_bodies {
      let bytes = to_json(&body);
      summaries
         .get_mut(body.id.as_str())
         .expect("body belongs to an article")
         .insert(body.lang.as_str().into(), file_ref(&bytes));
      bodies.insert(path, bytes);
   }
   files.insert(
      "research/index.json".into(),
      to_json(&research::index(ctx, &articles)),
   );
   Ok(SetFiles {
      files,
      bodies,
      counts,
   })
}

fn build(sources: &[Source]) -> Result<(Output, Manifest), Vec<Diagnostic>> {
   let parsed = parse_sources(sources, &mut Report::default());
   let index = Index::build(&parsed);
   let all = Context::new(&parsed, &index, Set::All);
   let checked = Context::new(&parsed, &index, Set::Checked);
   let research = research::research(&all);
   let scores = density::scores(&all, &research)?;
   let mut output = Output::new();
   let mut sets = BTreeMap::new();
   for (name, ctx, articles) in [
      ("all", &all, research),
      ("checked", &checked, research::research(&checked)),
   ] {
      let set = compile_set(ctx, &scores, articles)?;
      let mut lines = String::new();
      let mut files = BTreeMap::new();
      for (path, bytes) in set.files {
         let reference = file_ref(&bytes);
         use std::fmt::Write as _;
         writeln!(lines, "{path}:{}", reference.hash).unwrap();
         output.insert(format!("{name}/{path}"), bytes);
         files.insert(path, reference);
      }
      for (path, bytes) in set.bodies {
         output.insert(format!("{name}/{path}"), bytes);
      }
      sets.insert(
         name.to_owned(),
         SetManifest {
            data_hash: hash16(lines.as_bytes()),
            counts: set.counts,
            files,
         },
      );
   }

   let bytes = to_json(&checklists::checklists(&all));
   let manifest = Manifest {
      format: "bibliamap-timeline".into(),
      version: 3,
      languages: vec![Lang::En, Lang::It, Lang::Pt],
      passage_buckets: PASSAGE_BUCKETS,
      default_set: SetId::All,
      sets,
      checklists: file_ref(&bytes),
   };
   output.insert("checklists.json".into(), bytes);
   output.insert("manifest.json".into(), to_json(&manifest));
   Ok((output, manifest))
}

/// Keep warnings and manifest counts for callers that display a compile report.
pub fn compile_with_report(sources: &[Source]) -> (Report, Option<(Output, Manifest)>) {
   let mut report = validate(sources);
   let result = if report.errors.is_empty() {
      match build(sources) {
         Ok(result) => Some(result),
         Err(errors) => {
            report.errors.extend(errors);
            None
         }
      }
   } else {
      None
   };
   (report, result)
}

pub fn compile(sources: &[Source]) -> Result<Output, Vec<Diagnostic>> {
   let (report, result) = compile_with_report(sources);
   result.map(|(output, _)| output).ok_or(report.errors)
}

/// True if an existing directory contains only compiler-owned top-level files and folders.
fn existing_output(out: &Path) -> anyhow::Result<bool> {
   match out.symlink_metadata() {
      Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(false),
      result => ensure!(
         result?.is_dir(),
         "expected an output directory: {}",
         out.display()
      ),
   }
   for entry in fs::read_dir(out)? {
      let entry = entry?;
      let kind = entry.file_type()?;
      let known = match entry.file_name().to_str() {
         Some("all" | "checked") => kind.is_dir(),
         Some("manifest.json" | "checklists.json") => kind.is_file(),
         _ => false,
      };
      ensure!(
         known,
         "refusing to replace foreign output: {}",
         entry.path().display()
      );
   }
   Ok(true)
}

fn write_files(dir: &Path, output: &Output) -> anyhow::Result<()> {
   fs::create_dir(dir)?;
   for (path, bytes) in output {
      let relative = Path::new(path);
      let mut components = relative.components();
      let valid = matches!(path.as_str(), "manifest.json" | "checklists.json")
         || matches!(
            components.next().and_then(|c| c.as_os_str().to_str()),
            Some("all" | "checked")
         ) && components.clone().next().is_some()
            && components.all(|c| matches!(c, Component::Normal(_)));
      ensure!(valid, "invalid timeline output path: {path}");
      let path = dir.join(relative);
      fs::create_dir_all(path.parent().expect("file has a parent"))?;
      fs::write(&path, bytes).with_context(|| format!("failed to write {}", path.display()))?;
   }
   Ok(())
}

/// Stage new bytes beside the destination so a failed write preserves the previous generation.
pub fn write_output(out: &Path, output: &Output) -> anyhow::Result<()> {
   let out = std::path::absolute(out)?;
   let parent = out.parent().context("output needs a parent directory")?;
   let name = out.file_name().context("output needs a directory name")?;
   let mut work_name = std::ffi::OsString::from(".");
   work_name.push(name);
   work_name.push(".compile");
   let work = parent.join(work_name);
   fs::create_dir_all(&work)?;
   ensure!(
      work.symlink_metadata()?.is_dir(),
      "expected staging directory: {}",
      work.display()
   );
   // Keep the lock file in place so every writer locks the same file, even after a crash.
   let lock = fs::File::options()
      .write(true)
      .create(true)
      .truncate(false)
      .open(work.join("lock"))?;
   lock
      .try_lock()
      .with_context(|| format!("cannot lock staging directory {}", work.display()))?;

   let result = publish(&work, &out, output);
   lock.unlock()?;
   result
}

fn publish(work: &Path, out: &Path, output: &Output) -> anyhow::Result<()> {
   let next = work.join("next");
   let previous = work.join("previous");
   let mut exists = existing_output(out)?;
   if existing_output(&previous)? {
      if exists {
         fs::remove_dir_all(&previous)?;
      } else {
         fs::rename(&previous, out)?;
         exists = true;
      }
   }
   if existing_output(&next)? {
      fs::remove_dir_all(&next)?;
   }

   write_files(&next, output)?;
   if exists {
      fs::rename(out, &previous)?;
   }
   if let Err(error) = fs::rename(&next, out) {
      if exists {
         fs::rename(&previous, out)
            .with_context(|| format!("restore previous output from {}", previous.display()))?;
      }
      return Err(error.into());
   }
   if exists {
      fs::remove_dir_all(&previous)?;
   }
   Ok(())
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn hash16_is_a_sha256_prefix() {
      assert_eq!(hash16(b""), "e3b0c44298fc1c14");
   }

   #[test]
   fn negative_zero_is_written_as_zero() {
      assert_eq!(to_json(&[-0.0_f64]), b"[0]");
   }
}
