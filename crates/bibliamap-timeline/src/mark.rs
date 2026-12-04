use anyhow::Result;
use std::path::Path;

#[derive(Default)]
pub struct MarkReport {
   pub changed: Vec<String>,
   pub unchanged: Vec<String>,
}

pub fn run(_marks: &Path, _data: &Path, _research: &Path, _by: Option<&str>) -> Result<MarkReport> {
   // Track M, Task 17.
   Ok(MarkReport::default())
}
