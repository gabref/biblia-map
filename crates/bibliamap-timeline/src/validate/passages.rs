use super::{At, Checker, Meta, raw};
use crate::bible_ref::BibleRef;

/// A citation and its location in the source file.
#[allow(dead_code)] // used by track B
pub(super) struct Cited {
   pub target: String,
   pub mode: raw::PassageMode,
   pub start: i32,
   pub end: i32,
   pub text: String,
   pub path: String,
   pub line: u64,
}

/// Inclusive verse bounds, extending a chapter endpoint through its last possible verse.
#[allow(dead_code)] // used by track B
pub(super) fn verse_span(reference: BibleRef) -> (i32, i32) {
   let end = if reference.end % 1_000 == 0 {
      reference.end + 999
   } else {
      reference.end
   };
   (reference.start, end)
}

pub(super) fn check_passages(
   _checker: &mut Checker,
   _at: At,
   _id: &str,
   _passages: &[raw::Passage],
   _is_person: bool,
   _meta: Meta,
) {
   // filled by track B
}

pub(super) fn check_passage_overlaps(_checker: &mut Checker) {
   // filled by track B
}
