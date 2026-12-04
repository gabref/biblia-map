//! Timeline data for BibliaMap: the schema of the hand-edited TOML files under `data/timeline/`,
//! and the validator that CI runs over them. See `docs/timeline/data-model.md`.

pub mod bible_ref;
pub mod date;
pub mod geo;
pub mod raw;
pub mod validate;

pub use validate::{Diagnostic, FileKind, Report, Source, Stats, load_dir, validate};
