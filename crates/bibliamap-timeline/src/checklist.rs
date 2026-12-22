//! Load ordered checklist sources. CSV syntax is checked by the checklist validator.
use crate::{
   FileKind, Source,
   index::{EntryKind, Index, Resolved},
   validate::{directory_entries, read_source},
};
use anyhow::Result;
use std::path::Path;

pub mod csv;

/// The entry a row covers: its `entry` cell, else the entry with the row's own id, if that is of the list's kind.
/// A town and a man can share a name, so the row `shamir` of the places is not the person `shamir`.
pub fn covered(list: &str, row: &csv::Row, index: &Index) -> Resolved {
   if !row.entry.is_empty() {
      return index.resolve_ref(&row.entry);
   }
   match index.resolve_ref(&row.id) {
      Resolved::Entry { kind, .. } if !holds(list, kind) => Resolved::Unknown,
      resolved => resolved,
   }
}

fn holds(list: &str, kind: EntryKind) -> bool {
   match list {
      "people" => kind == EntryKind::Person,
      "places" => matches!(
         kind,
         EntryKind::Place | EntryKind::Region | EntryKind::Territory
      ),
      "events" => matches!(kind, EntryKind::Event | EntryKind::Journey),
      "prophecies" => matches!(kind, EntryKind::Prophecy | EntryKind::Fulfilment),
      _ => true,
   }
}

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
