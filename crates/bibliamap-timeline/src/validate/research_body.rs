use super::{At, Checker, Parsed};
use crate::{index::Index, markdown};

pub(super) fn check(checker: &mut Checker, parsed: &Parsed, index: &Index) {
   for body in &parsed.bodies {
      let out = markdown::parse(&body.text, body.lang, index);
      let at = |line| At {
         path: &body.path,
         line,
      };
      for (line, message) in out.errors {
         checker.error(at(line), message);
      }
      for (line, message) in out.warnings {
         checker.warn(at(line), message);
      }
   }
}
