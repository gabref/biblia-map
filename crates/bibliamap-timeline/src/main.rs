//! `bibliamap-timeline check [DIR]`: validates the Timeline TOML files.

use std::{path::PathBuf, process::ExitCode};

use anyhow::Result;
use bibliamap_timeline::{load_dir, validate};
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

      /// Fail on warnings too (missing Italian text, people without dates, missing books…).
      #[arg(long, default_value_t = false)]
      strict: bool,
   },
}

fn main() -> Result<ExitCode> {
   let Command::Check { dir, strict } = Args::parse().command;
   let sources = load_dir(&dir)?;

   if sources.is_empty() {
      eprintln!("no TOML files found under {}", dir.display());
      return Ok(ExitCode::FAILURE);
   }

   let report = validate(&sources);

   for warning in &report.warnings {
      eprintln!("warning: {warning}");
   }

   for error in &report.errors {
      eprintln!("error: {error}");
   }

   let stats = &report.stats;
   println!(
      "{} files: {} regions, {} places, {} groups, {} territories ({} shape files), {} people, {} lineages, {} events, {} journeys ({} legs), {} prophecies ({} fulfilments), {} books ({} overrides covering {} chapters, {} verse sections); review: {} checked, {} pending; {} errors, {} warnings",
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
      stats.books,
      stats.overrides,
      stats.overridden_chapters,
      stats.sections,
      stats.checked,
      stats.pending,
      report.errors.len(),
      report.warnings.len()
   );

   Ok(if report.is_ok(strict) {
      ExitCode::SUCCESS
   } else {
      ExitCode::FAILURE
   })
}
