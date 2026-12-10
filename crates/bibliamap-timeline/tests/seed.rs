//! The committed seed in `data/timeline` must always validate cleanly, so `cargo test` in CI
//! doubles as the data check.

mod common;

use std::{fs, path::Path};

use bibliamap_timeline::{FileKind, compile::compile, load_all, load_dir, validate};

#[test]
fn committed_timeline_data_is_valid() {
   let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/timeline");
   let sources = load_dir(&root).expect("data/timeline is readable");
   assert!(
      !sources.is_empty(),
      "no TOML found under {}",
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

/// The design demo is fake data: it lives in `docs/`, says so, and can never be loaded as data.
#[test]
fn demo_data_is_marked_and_kept_out_of_the_real_data() {
   let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
   let path = root.join("docs/timeline/demo-data.json");
   let text = fs::read_to_string(&path).expect("docs/timeline/demo-data.json is readable");
   let demo: serde_json::Value = serde_json::from_str(&text).expect("demo data is valid JSON");

   assert_eq!(demo["demo"], serde_json::Value::Bool(true));
   assert!(
      demo["note"]
         .as_str()
         .is_some_and(|note| note.starts_with("DEMO DATA")),
      "the demo file must open with the DEMO DATA note"
   );
   assert!(text.len() < 1_500_000, "demo data is {} bytes", text.len());

   let sources = load_dir(&root.join("data/timeline")).expect("data/timeline is readable");
   assert!(
      sources
         .iter()
         .all(|source| !source.path.to_lowercase().contains("demo")),
      "demo files do not belong under data/timeline"
   );
}

/// A misnamed folder or a non-TOML file under the data directory is an error, never skipped.
#[test]
fn stray_files_in_the_data_directory_are_errors() {
   let root = tempfile::tempdir().expect("temp dir");
   let write = |path: &str, text: &str| {
      let path = root.path().join(path);
      fs::create_dir_all(path.parent().expect("has a parent")).expect("create dir");
      fs::write(path, text).expect("write file");
   };

   write(
      "regions/regions.toml",
      "[[regions]]\nid = \"egypt\"\nname = { en = \"Egypt\", it = \"Egitto\" }\n",
   );
   // A file left over from before the move to TOML must not be skipped silently.
   write("regions/old.yaml", "regions: []\n");
   write("regions/README.md", "notes");
   write(".gitkeep", "");
   write("peoples/kings.toml", "people = []\n");
   write("events/demo-data.json", "{ \"demo\": true }");
   write("demo-data.json", "{ \"demo\": true }");

   let sources = load_dir(root.path()).expect("readable");
   let strays: Vec<&str> = sources
      .iter()
      .filter(|source| source.kind == FileKind::Stray)
      .map(|source| source.path.as_str())
      .collect();
   assert_eq!(
      strays,
      [
         "demo-data.json",
         "events/demo-data.json",
         "peoples",
         "regions/old.yaml"
      ]
   );

   let report = validate(&sources);
   assert_eq!(report.errors.len(), 4, "{:?}", report.errors);
   assert_eq!(report.stats.regions, 1);
}

/// The published files must be exactly what the committed source data compiles to.
#[test]
fn committed_compiled_output_is_up_to_date() {
   let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
   let sources = load_all(
      &root.join("data/timeline"),
      &root.join("data/research"),
      &root.join("data/checklists"),
   )
   .expect("read committed timeline, research and checklist sources");
   let output = compile(&sources).expect("committed data compiles");
   common::contract::assert_output_matches(
      &root.join("frontend/public/generated/timeline"),
      &output,
   );
}

/// Era abbreviations end in a period: one that ends a sentence must not get a second ("607 B.C.E.." / "36 C.E..").
#[test]
fn research_text_has_no_doubled_era_period() {
   let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/research");
   let mut found = Vec::new();
   let mut files = 0;
   for article in fs::read_dir(&root).expect("data/research is readable") {
      let article = article.expect("research entry").path();
      if !article.is_dir() {
         continue;
      }
      for file in fs::read_dir(&article).expect("article folder is readable") {
         let path = file.expect("article file").path();
         if !matches!(
            path.extension().and_then(|e| e.to_str()),
            Some("md" | "toml")
         ) {
            continue;
         }
         files += 1;
         let text = fs::read_to_string(&path).expect("article file is UTF-8");
         for (n, line) in text.lines().enumerate() {
            // "E.." but not an ellipsis ("E...").
            if line
               .match_indices("E..")
               .any(|(i, _)| !line[i + 3..].starts_with('.'))
            {
               found.push(format!("{}:{}", path.display(), n + 1));
            }
         }
      }
   }
   assert!(files > 0, "no research files under {}", root.display());
   assert!(
      found.is_empty(),
      "doubled period after an era:\n{}",
      found.join("\n")
   );
}
