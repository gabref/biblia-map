use super::{At, Checker, Meta, Src, raw};

impl Checker {
   #[allow(dead_code)] // used by track A
   pub(super) fn descends_from(
      &self,
      _person: &str,
      _ancestor: &str,
      _with_ancestors: bool,
   ) -> bool {
      // filled by track A
      false
   }
}

pub(super) fn check_descent(checker: &mut Checker, at: At, person: &raw::Person, _meta: Meta) {
   // filled by track A
   let id = person.id.get_ref();
   for parent in person.parents.ids() {
      if parent == id {
         checker.error(at, format!("`{id}` cannot be related to itself"));
      } else {
         checker.check_id(parent, "person", at);
      }
   }
}

pub(super) fn check_lineage(
   _checker: &mut Checker,
   _src: Src,
   _lineage: &raw::Lineage,
   _defaults: Meta,
) {
   // filled by track A
}
