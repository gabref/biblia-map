//! Timeline data for BibliaMap: the schema of the hand-edited YAML files under `data/timeline/`,
//! and the validator that CI runs over them. See `docs/timeline/data-model.md`.

pub mod bible_ref;
pub mod date;
pub mod raw;
pub mod validate;

pub use validate::{Diagnostic, FileKind, Report, Source, Stats, load_dir, validate};
