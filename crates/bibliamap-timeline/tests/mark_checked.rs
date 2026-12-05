mod common;

use bibliamap_timeline::{Source, compile, compiled::SetId, load_all, mark};
use serde_json::{Value, json};
use std::{fs, path::Path, process::Command};

fn marks(checked: &[&str], unchecked: &[&str]) -> Value {
   json!({"format": "bibliamap-review-marks", "version": 1, "by": "Owner", "date": "2024-02-29", "checked": checked, "unchecked": unchecked})
}

fn run(root: &Path, marks: &Value, by: Option<&str>) -> anyhow::Result<mark::MarkReport> {
   let path = root.join("marks.json");
   fs::write(&path, marks.to_string()).unwrap();
   mark::run(&path, &root.join("timeline"), &root.join("research"), by)
}

fn sources(root: &Path) -> Vec<Source> {
   load_all(
      &root.join("timeline"),
      &root.join("research"),
      &root.join("checklists"),
   )
   .unwrap()
}

fn snapshot(root: &Path) -> Vec<(String, String)> {
   sources(root)
      .into_iter()
      .map(|s| (s.path, s.text))
      .collect()
}

#[test]
fn rejects_a_bad_marks_file() {
   let dir = common::dataset(&[]);
   let root = dir.path();
   let original = snapshot(root);
   for (field, value) in [
      ("format", json!("review")),
      ("version", json!(2)),
      ("version", json!(999)),
      ("by", json!(null)),
      ("checked", json!(["david", 1])),
      ("by", json!(" \t")),
      ("date", json!("4/12/2026")),
      ("date", json!("2023-02-29")),
      ("checked", json!(["david", "david"])),
      ("unchecked", json!(["solomon", "solomon"])),
      ("unchecked", json!(["david"])),
   ] {
      let mut doc = marks(&["david"], &[]);
      doc[field] = value;
      let error = run(root, &doc, None).err().unwrap().to_string();
      assert!(error.contains(field), "{error}");
   }
   assert!(
      run(root, &marks(&["david"], &[]), Some("Other"))
         .err()
         .unwrap()
         .to_string()
         .contains("by")
   );
   assert_eq!(snapshot(root), original);
}

#[test]
fn refuses_unknown_and_renamed_ids_and_writes_nothing() {
   let dir = common::dataset(&[(
      "people/other.toml",
      "[[people]]\nid = 'new-name'\nformerIds = 'old-name'\nname = 'Name'\n",
   )]);
   let root = dir.path();
   let original = snapshot(root);
   for (id, message) in [
      ("missing", "unknown id `missing`"),
      ("article:missing", "unknown id `article:missing`"),
      ("book:missing", "unknown id `book:missing`"),
      ("old-name", "`old-name` was renamed: use `new-name`"),
   ] {
      let error = run(root, &marks(&["david", id], &[]), None)
         .err()
         .unwrap()
         .to_string();
      assert!(error.contains(message), "{error}");
      assert_eq!(snapshot(root), original);
   }
}

#[test]
fn ambiguous_book_slug_refuses_the_whole_batch() {
   let first = "writings/01-study.toml";
   let second = "writings/02-study.toml";
   let dir = common::dataset(&[
      (first, "book = 1\nwritten = '1513 BCE'\n"),
      (second, "book = 2\nwritten = '1513 BCE'\n"),
   ]);
   let root = dir.path();
   let before = snapshot(root);
   let error = run(root, &marks(&["david", "book:study"], &[]), None)
      .unwrap_err()
      .to_string();
   for detail in ["book:study", first, second] {
      assert!(error.contains(detail), "{error}");
   }
   assert_eq!(snapshot(root), before);
}

#[test]
fn empty_overrides_becomes_a_chapter_block_once() {
   let path = "writings/24-jeremiah.toml";
   let book = "book = 24\r\nwritten = '607 BCE'\r\n# Chapters\r\noverrides = []  # reviewed individually\r\n# Defaults\r\n[defaults]\r\nconfidence = 'high'\r\n";
   let dir = common::dataset(&[(path, book)]);
   let root = dir.path();
   let doc = marks(&["jeremiah-25"], &[]);
   let expected = book.replace(
      "overrides = []  # reviewed individually",
      "[[overrides]]  # reviewed individually\r\nchapters = 25\r\nreview = \"checked\"\r\nreviewedBy = \"Owner\"",
   );
   for counts in [(1, 0), (0, 1)] {
      let report = run(root, &doc, None).unwrap();
      assert_eq!((report.changed.len(), report.unchanged.len()), counts);
      assert_eq!(
         fs::read_to_string(root.join("timeline").join(path)).unwrap(),
         expected
      );
   }
}

#[test]
fn cli_prints_totals_after_the_marks_including_an_empty_batch() {
   let dir = common::dataset(&[]);
   let root = dir.path();
   run(root, &marks(&["david"], &[]), None).unwrap();
   for (doc, expected) in [
      (
         marks(&["david", "solomon", "judah"], &[]),
         "checked people/kings.toml solomon\nchecked regions/regions.toml judah\nunchanged people/kings.toml david\n2 changed, 1 unchanged\n",
      ),
      (marks(&[], &[]), "0 changed, 0 unchanged\n"),
   ] {
      fs::write(root.join("marks.json"), doc.to_string()).unwrap();
      let output = Command::new(env!("CARGO_BIN_EXE_bibliamap-timeline"))
         .current_dir(root)
         .args(["mark-checked", "--data", "timeline", "marks.json"])
         .output()
         .unwrap();
      assert!(
         output.status.success(),
         "{}",
         String::from_utf8_lossy(&output.stderr)
      );
      assert_eq!(String::from_utf8(output.stdout).unwrap(), expected);
   }
}

#[test]
fn refuses_an_inline_fulfilment_and_reports_invalid_source_locations() {
   let path = "prophecies/p.toml";
   let dir = common::dataset(&[(
      path,
      "[[prophecies]]\nid='promise'\ntitle='Promise'\nrefs='Jer 25'\nfulfilments=[{id='result',when='607 BCE'}]\n",
   )]);
   let root = dir.path();
   let original = snapshot(root);
   let error = run(root, &marks(&["promise", "result"], &[]), None)
      .err()
      .unwrap()
      .to_string();
   assert!(
      error.contains("`result` is not written as a [[table]]; mark it by hand"),
      "{error}"
   );
   assert_eq!(snapshot(root), original);
   fs::write(root.join("timeline").join(path), "[[prophecies]]\nid = @\n").unwrap();
   let invalid = snapshot(root);
   let error = run(root, &marks(&["david"], &[]), None)
      .err()
      .unwrap()
      .to_string();
   assert!(error.contains("prophecies/p.toml:2:"), "{error}");
   assert_eq!(snapshot(root), invalid);
}

#[test]
fn marks_a_fulfilment_an_article_and_a_chapter() {
   let prophecy = "[[prophecies]]\nid='promise'\ntitle={en='Promise',it='Promessa'}\nrefs='Jer 25'\n[[prophecies.fulfilments]]\nid='result'\nwhen='607 BCE'\n";
   let article = "id='why-607'\ntitle={en='Date',it='Data'}\nsummary={en='Summary',it='Sommario'}\nabout=['promise']\nupdated='2026-01-01'\n";
   let dir = common::dataset(&[
      ("prophecies/p.toml", prophecy),
      ("research/why-607/meta.toml", article),
      ("research/why-607/it.md", "Testo.\n"),
   ]);
   let root = dir.path();
   let checked = [
      "promise",
      "result",
      "article:why-607",
      "book:jeremiah",
      "jeremiah-25",
      "david",
      "solomon",
   ];
   let mut doc = marks(&checked, &[]);
   let by = "M. \"Ada\" #1\\2";
   doc["by"] = json!(by);
   let once = run(root, &doc, Some(by)).unwrap();
   assert_eq!(once.changed.len(), checked.len());
   let original = snapshot(root);
   let again = run(root, &doc, None).unwrap();
   assert!(again.changed.is_empty());
   assert_eq!(again.unchanged.len(), checked.len());
   assert_eq!(snapshot(root), original);

   let sources = sources(root);
   let members = compile::membership(&sources, SetId::Checked);
   for id in ["promise", "result", "article:why-607", "david", "solomon"] {
      assert!(members.contains(id), "{id}");
   }
   compile::with_resolved_writings(&sources, SetId::All, |books, chapters| {
      assert!(books.iter().find(|b| b.book == 24).unwrap().checked);
      let c = chapters.iter().find(|c| c.id == "jeremiah-25").unwrap();
      assert!(c.checked);
      assert_eq!(c.meta[0].reviewed_by, Some(by));
   });
   run(root, &marks(&[], &["jeremiah-25", "result"]), None).unwrap();
   let text = fs::read_to_string(root.join("timeline/writings/24-jeremiah.toml")).unwrap();
   assert!(text.contains("chapters = 25\nreview = \"pending\"\n"));
   assert_eq!(text.matches("reviewedBy").count(), 1);
}

#[test]
fn the_result_validates_and_reads_back() {
   let dir = common::dataset(&[]);
   let root = dir.path();
   let report = run(root, &marks(&["kingdom-of-judah"], &["judah"]), None).unwrap();
   assert_eq!(
      report.changed,
      [
         "checked groups/groups.toml kingdom-of-judah",
         "pending regions/regions.toml judah"
      ]
   );
   let check = Command::new(env!("CARGO_BIN_EXE_bibliamap-timeline"))
      .current_dir(root)
      .args(["check", "timeline", "--strict"])
      .output()
      .unwrap();
   assert!(
      check.status.success(),
      "{}",
      String::from_utf8_lossy(&check.stderr)
   );
   let output = compile::compile(&sources(root)).unwrap();
   let core = common::json(&output, "checked/core.json");
   assert!(
      core["groups"]
         .as_array()
         .unwrap()
         .iter()
         .any(|g| g["id"] == "kingdom-of-judah" && g["reviewedBy"] == "Owner")
   );
}

#[test]
fn a_later_range_that_shadows_the_mark_refuses_the_whole_batch() {
   let book = "book = 24\nwritten = '607 BCE'\n[[overrides]]\nchapters = 25\nreview = 'pending'\n[[overrides]]\nchapters = '20-26'\nreview = 'pending'\n";
   let dir = common::dataset(&[("writings/24-jeremiah.toml", book)]);
   let before = snapshot(dir.path());
   let error = run(dir.path(), &marks(&["david", "jeremiah-25"], &[]), None).unwrap_err();
   assert!(
      error
         .to_string()
         .contains("effective review for `jeremiah-25`"),
      "{error}"
   );
   assert_eq!(snapshot(dir.path()), before);
}
