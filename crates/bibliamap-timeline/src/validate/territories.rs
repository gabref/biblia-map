use super::{At, Bounds, Checker, Meta, Src, raw};

/// The group and period of a territory, with its source location for overlap reports.
#[allow(dead_code)] // used by track E
pub(super) struct Held {
   pub id: String,
   pub group: String,
   pub span: Bounds,
   pub path: String,
   pub line: u64,
}

pub(super) fn check_territory(
   _checker: &mut Checker,
   _src: Src,
   _territory: &raw::Territory,
   _defaults: Meta,
) -> Option<Held> {
   // filled by track E
   None
}

pub(super) fn check_territory_overlaps(_checker: &mut Checker, _held: &[Held]) {
   // filled by track E
}

#[allow(dead_code)] // used by track E
pub(super) fn check_shape_path(_checker: &mut Checker, _at: At, _id: &str, _shape: &str) {
   // filled by track E
}
