//! The committed seed in `data/timeline` must always validate cleanly, so `cargo test` in CI
//! doubles as the data check.

use std::path::Path;

use bibliamap_timeline::{load_dir, validate};

#[test]
fn committed_timeline_data_is_valid() {
   let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/timeline");
   let sources = load_dir(&root).expect("data/timeline is readable");
   assert!(
      !sources.is_empty(),
      "no YAML found under {}",
      root.display()
   );

   let report = validate(&sources);
   let errors: Vec<String> = report.errors.iter().map(ToString::to_string).collect();
   let warnings: Vec<String> = report.warnings.iter().map(ToString::to_string).collect();

   assert!(errors.is_empty(), "timeline errors:\n{}", errors.join("\n"));
   assert!(
      warnings.is_empty(),
      "timeline warnings:\n{}",
      warnings.join("\n")
   );
   assert_eq!(
      report.stats.books, 66,
      "every Bible book has a writings file"
   );
}
