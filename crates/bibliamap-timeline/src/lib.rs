//! Timeline data for BibliaMap: the schema of the hand-edited TOML files under `data/timeline/`,
//! and the validator that CI runs over them. See `docs/timeline/data-model.md`.

pub mod bible_ref;
pub mod books;
pub mod checklist;
pub mod compile;
pub mod compiled;
pub mod date;
pub mod geo;
pub mod index;
pub mod mark;
pub mod markdown;
pub mod raw;
pub mod research;
pub mod validate;

pub use validate::{Diagnostic, FileKind, Report, Source, Stats, load_all, load_dir, validate};
