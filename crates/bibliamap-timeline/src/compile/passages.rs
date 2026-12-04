use super::Context;
use crate::compiled::Passage;
use std::collections::BTreeMap;

pub(super) fn passages(_ctx: &Context) -> BTreeMap<String, Vec<Passage>> {
   // Track C, Task 11.
   Default::default()
}
