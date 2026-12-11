//! Validate, compile, and update review metadata for the Timeline dataset.

use std::{
   path::{Path, PathBuf},
   process::ExitCode,
};

use anyhow::Result;
use bibliamap_timeline::{
   FileKind, Report, Source,
   compile::{compile_with_report, write_output},
   load_all, mark, validate,
};
use clap::{Parser, Subcommand};

#[derive(Debug, Parser)]
#[command(author, version, about)]
struct Args {
   #[command(subcommand)]
   command: Command,
}

#[derive(Debug, Subcommand)]
enum Command {
   /// Validate schema, ids, references, chapters, dates and provenance.
   Check {
      /// Timeline data directory.
      #[arg(default_value = "data/timeline")]
      dir: PathBuf,

      #[arg(long)]
      research: Option<PathBuf>,
      #[arg(long)]
      checklists: Option<PathBuf>,

      /// Fail on warnings too (missing Italian text, people without dates, missing books…).
      #[arg(long, default_value_t = false)]
      strict: bool,
   },
   /// Compile both timeline sets and their manifest.
   Compile {
      #[arg(long, default_value = "data/timeline")]
      data: PathBuf,
      #[arg(long)]
      research: Option<PathBuf>,
      #[arg(long)]
      checklists: Option<PathBuf>,
      #[arg(long, default_value = "frontend/public/generated/timeline")]
      out: PathBuf,
   },
   /// Apply a review-marks file (the Research admin's Download ticks) to the sources.
   MarkChecked {
      marks: PathBuf,
      #[arg(long)]
      by: Option<String>,
      #[arg(long, default_value = "data/timeline")]
      data: PathBuf,
      #[arg(long)]
      research: Option<PathBuf>,
   },
}

fn sibling(dir: &Path, name: &str) -> Result<PathBuf> {
   Ok(std::path::absolute(dir)?.parent().unwrap_or(dir).join(name))
}

fn read_sources(
   dir: &Path,
   research: Option<PathBuf>,
   checklists: Option<PathBuf>,
) -> Result<Vec<Source>> {
   let research = research.unwrap_or(sibling(dir, "research")?);
   let checklists = checklists.unwrap_or(sibling(dir, "checklists")?);
   let sources = load_all(dir, &research, &checklists)?;
   if !sources.iter().any(|source| {
      !matches!(
         source.kind,
         FileKind::ArticleMeta | FileKind::ArticleBody(_) | FileKind::Checklist | FileKind::Stray
      )
   }) {
      diagnostics(&validate(&sources));
      anyhow::bail!("no TOML files found under {}", dir.display());
   }
   Ok(sources)
}

fn main() -> Result<ExitCode> {
   match Args::parse().command {
      Command::Check {
         dir,
         research,
         checklists,
         strict,
      } => {
         let sources = read_sources(&dir, research, checklists)?;
         Ok(check(&sources, strict))
      }
      Command::Compile {
         data,
         research,
         checklists,
         out,
      } => {
         let sources = read_sources(&data, research, checklists)?;
         let (report, result) = compile_with_report(&sources);
         diagnostics(&report);
         let Some((output, manifest)) = result else {
            return Ok(ExitCode::FAILURE);
         };
         write_output(&out, &output)?;
         println!(
            "wrote {} files to {}; all: {} entries, checked: {} entries",
            output.len(),
            out.display(),
            manifest.sets["all"].counts.total(),
            manifest.sets["checked"].counts.total()
         );
         Ok(ExitCode::SUCCESS)
      }
      Command::MarkChecked {
         marks,
         data,
         research,
         by,
      } => {
         let research = research.unwrap_or(sibling(&data, "research")?);
         let report = mark::run(&marks, &data, &research, by.as_deref())?;
         for line in report.changed.iter().chain(&report.unchanged) {
            println!("{line}");
         }
         println!(
            "{} changed, {} unchanged",
            report.changed.len(),
            report.unchanged.len()
         );
         Ok(ExitCode::SUCCESS)
      }
   }
}

fn check(sources: &[Source], strict: bool) -> ExitCode {
   let report = validate(sources);

   diagnostics(&report);

   let stats = &report.stats;
   println!(
      "{} files: {} regions, {} places, {} groups, {} territories ({} shape files), {} people, {} lineages, {} events, {} journeys ({} legs), {} prophecies ({} fulfilments), {} articles, {} checklist items, {} books ({} overrides covering {} chapters, {} verse sections); review: {} checked, {} pending; {} errors, {} warnings, {} unplaced people",
      sources.len(),
      stats.regions,
      stats.places,
      stats.groups,
      stats.territories,
      stats.shapes,
      stats.people,
      stats.lineages,
      stats.events,
      stats.journeys,
      stats.legs,
      stats.prophecies,
      stats.fulfilments,
      stats.articles,
      stats.checklist_items,
      stats.books,
      stats.overrides,
      stats.overridden_chapters,
      stats.sections,
      stats.checked,
      stats.pending,
      report.errors.len(),
      report.warnings.len(),
      report.unplaced.len()
   );

   if report.is_ok(strict) {
      ExitCode::SUCCESS
   } else {
      ExitCode::FAILURE
   }
}

fn diagnostics(report: &Report) {
   for warning in &report.warnings {
      eprintln!("warning: {warning}");
   }
   for person in &report.unplaced {
      eprintln!("unplaced: {person}");
   }

   for error in &report.errors {
      eprintln!("error: {error}");
   }
}
