//! Load ordered checklist sources. CSV syntax is checked by the checklist validator.
use crate::{
   FileKind, Source,
   validate::{directory_entries, read_source},
};
use anyhow::Result;
use std::path::Path;

pub mod csv;

pub fn load_checklists(root: &Path) -> Result<Vec<Source>> {
   directory_entries(root)?
      .into_iter()
      .map(|path| {
         let kind = if path.is_file() && path.extension().is_some_and(|ext| ext == "csv") {
            FileKind::Checklist
         } else {
            FileKind::Stray
         };
         read_source(root, &path, "checklists", kind)
      })
      .collect()
}
