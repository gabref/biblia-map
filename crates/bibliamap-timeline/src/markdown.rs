use crate::{
   compiled::Block,
   index::{Index, Lang},
};

#[derive(Default)]
pub struct MdOutput {
   pub blocks: Vec<Block>,
   pub errors: Vec<(u64, String)>,
   pub warnings: Vec<(u64, String)>,
}

pub fn parse(_text: &str, _lang: Lang, _index: &Index) -> MdOutput {
   // Track R, Task 14.
   MdOutput::default()
}
