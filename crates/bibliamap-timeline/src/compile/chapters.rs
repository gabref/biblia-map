use super::Context;
use crate::Diagnostic;
use crate::compiled::{Book, Chapter};

pub(super) fn books(_ctx: &Context) -> Vec<Book> {
   // Track B, Task 8.
   Default::default()
}

pub(super) fn chapters(_ctx: &Context) -> Result<Vec<Chapter>, Vec<Diagnostic>> {
   // Track B, Task 8.
   Ok(Vec::new())
}
