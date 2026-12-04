mod common;

use common::{has, load_all_from, strings};
use std::{fs, process::Command};

const META: &str = r#"
id = "why-607"
title = { en = "Why 607 BCE", it = "Perché il 607 a.E.V." }
summary = { en = "The date of the fall of Jerusalem.", it = "La data della caduta di Gerusalemme." }
about = ["david", "jeremiah-25"]
refs = ["Jer 25:11-12"]
updated = "2026-11-20"
"#;

const META_PATH: &str = "research/why-607/meta.toml";
const IT_PATH: &str = "research/why-607/it.md";

#[test]
fn accepts_an_article_with_an_italian_body_only() {
   let meta =
      META.replace("2026-11-20", "2000-02-29") + "review = \"checked\"\nreviewedBy = \"Ada\"\n";
   let (_, report) = load_all_from(&[(META_PATH, &meta), (IT_PATH, "Testo.\n")]);
   assert!(report.errors.is_empty(), "{:?}", strings(&report.errors));
   assert_eq!(report.stats.articles, 1);
   assert_eq!(report.stats.checked, 1);
}

#[test]
fn rejects_broken_articles() {
   let bad = META
      .replace("\"david\"", "\"goliath\"")
      .replace("2026-11-20", "2026-02-30");
   let (_, report) = load_all_from(&[
      (META_PATH, &bad),
      (
         "research/other/meta.toml",
         &META.replace("why-607", "other-name"),
      ),
      ("research/other/en.md", "x\n"),
      ("research/other/notes.txt", ""),
      ("research/stray.md", ""),
      ("research/BadFolder/pt.md", "texto"),
      ("checklists/people.xlsx", ""),
   ]);
   let errors = strings(&report.errors);
   for expected in [
      "research/why-607/meta.toml:5: unknown id `goliath` in `about`",
      "research/why-607/meta.toml:7: `updated` must be a date written YYYY-MM-DD",
      "research/why-607: an article needs at least one body: it.md, en.md or pt.md",
      "research/other/meta.toml:2: `id` must be the folder name `other`",
      "research/other/notes.txt: does not belong here",
      "research/stray.md: does not belong here",
      "checklists/people.xlsx: does not belong here",
      "research/BadFolder: `meta.toml` is missing",
      "research/BadFolder: article folder `BadFolder` is not kebab-case",
   ] {
      assert!(has(&errors, expected), "{expected}\n{errors:?}");
   }
}

#[test]
fn title_and_summary_need_english() {
   let meta = META
      .replace("en = \"Why 607 BCE\", ", "")
      .replace("The date of the fall of Jerusalem.", " ");
   let (_, report) = load_all_from(&[(META_PATH, &meta), (IT_PATH, "x\n")]);
   let errors = strings(&report.errors);
   assert!(has(
      &errors,
      "research/why-607/meta.toml:3: `title` needs `en`"
   ));
   assert!(has(
      &errors,
      "research/why-607/meta.toml:4: `summary` needs `en`"
   ));
}

#[test]
fn about_takes_former_ids_with_a_warning() {
   let person =
      "[[people]]\nid = \"shelomoh-test\"\nformerIds = [\"shelomoh\"]\nname = \"Solomon\"\n";
   let (_, report) = load_all_from(&[
      (META_PATH, &META.replace("david", "shelomoh")),
      (IT_PATH, "x"),
      ("people/extra.toml", person),
   ]);
   assert!(report.errors.is_empty(), "{:?}", report.errors);
   assert!(has(
      &strings(&report.warnings),
      "`about` uses the former id `shelomoh`: write `shelomoh-test`"
   ));
}

#[test]
fn an_empty_about_is_a_warning() {
   let (_, report) = load_all_from(&[
      (META_PATH, &META.replace("\"david\", \"jeremiah-25\"", "")),
      (IT_PATH, "x"),
   ]);
   assert!(has(
      &strings(&report.warnings),
      "article `why-607` is not about any entry (`about = []`)"
   ));
}

#[test]
fn reports_refs_review_and_duplicate_targets_at_their_fields() {
   let meta = META
      .replace("Jer 25:11-12", "oops")
      .replace("jeremiah-25", "david")
      + "reviewedBy = \" \"\n";
   let (_, report) = load_all_from(&[(META_PATH, &meta), (IT_PATH, "x")]);
   let errors = strings(&report.errors);
   for msg in [
      ":5: `david` is listed twice",
      ":6: bad Bible reference",
      ":8: `reviewedBy` must not be blank",
   ] {
      assert!(has(&errors, msg), "{errors:?}");
   }
}

#[test]
fn check_reads_the_sibling_research_folder() {
   let root = tempfile::tempdir().unwrap();
   fs::create_dir_all(root.path().join("research/why-607")).unwrap();
   fs::create_dir(root.path().join("timeline")).unwrap();
   fs::write(
      root.path().join(META_PATH),
      META.replace("david", "goliath"),
   )
   .unwrap();
   let out = Command::new(env!("CARGO_BIN_EXE_bibliamap-timeline"))
      .arg("check")
      .arg(root.path().join("timeline"))
      .output()
      .unwrap();
   assert_eq!(out.status.code(), Some(1));
   assert!(
      String::from_utf8_lossy(&out.stderr)
         .contains("error: research/why-607/meta.toml:5: unknown id `goliath` in `about`")
   );
}

#[test]
fn an_empty_article_folder_reports_its_missing_files() {
   let root = tempfile::tempdir().unwrap();
   fs::create_dir_all(root.path().join("research/empty")).unwrap();
   fs::write(root.path().join("research/empty/.gitkeep"), "").unwrap();
   let sources =
      bibliamap_timeline::research::load_research(&root.path().join("research")).unwrap();
   let errors = strings(&bibliamap_timeline::validate(&sources).errors);
   assert!(
      has(&errors, "research/empty: `meta.toml` is missing"),
      "{errors:?}"
   );
   assert!(
      has(
         &errors,
         "research/empty: an article needs at least one body"
      ),
      "{errors:?}"
   );
}
