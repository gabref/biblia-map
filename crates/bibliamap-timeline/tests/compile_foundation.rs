mod common;
use common::{compile_fixture, contract::assert_shape, dataset, json};
use sha2::{Digest, Sha256};
use std::{fs, path::Path, process::Command};

fn hash16(bytes: &[u8]) -> String {
   Sha256::digest(bytes)
      .iter()
      .take(8)
      .map(|byte| format!("{byte:02x}"))
      .collect()
}

#[test]
fn bucket_matches_the_contract_vectors() {
   for (id, b) in [
      ("abraham", "1f"),
      ("fall-of-jerusalem", "15"),
      ("jesus", "1d"),
      ("paul", "13"),
      ("babylonian-empire", "1d"),
   ] {
      assert_eq!(bibliamap_timeline::compile::bucket(id), b);
   }
}

#[test]
fn a_small_dataset_compiles_to_every_file() {
   let output = compile_fixture(&[]);
   let manifest = json(&output, "manifest.json");
   assert_shape(&manifest, "TimelineManifest");
   assert_eq!(
      (
         manifest["format"].as_str(),
         manifest["version"].as_u64(),
         manifest["defaultSet"].as_str()
      ),
      (Some("bibliamap-timeline"), Some(3), Some("all"))
   );
   assert_eq!(manifest["languages"], serde_json::json!(["en", "it", "pt"]));
   assert_eq!(manifest["passageBuckets"], 32);
   for set in ["all", "checked"] {
      assert_shape(&manifest["sets"][set], "SetManifest");
      assert_shape(&manifest["sets"][set]["counts"], "TimelineCounts");
      let files = manifest["sets"][set]["files"].as_object().unwrap();
      assert_eq!(files.len(), 9 + 32 + 1, "{set}");
      for n in 0..32 {
         assert!(files.contains_key(&format!("passages/{n:02x}.json")));
      }
      assert_eq!(
         json(&output, &format!("{set}/passages/00.json")),
         serde_json::json!({ "byEntry": {} })
      );
      for (path, file) in files {
         assert_shape(file, "FileRef");
         let bytes = &output[&format!("{set}/{path}")];
         assert_eq!(
            (file["bytes"].as_u64(), file["hash"].as_str()),
            (Some(bytes.len() as u64), Some(hash16(bytes).as_str()))
         );
         assert!(!bytes.ends_with(b"\n") && !bytes.starts_with(&[0xef, 0xbb, 0xbf]));
      }
      let core = json(&output, &format!("{set}/core.json"));
      assert_shape(&core, "TimelineCore");
      assert_eq!(
         (core["axis"]["start"].as_i64(), core["axis"]["end"].as_i64()),
         (Some(-4025), Some(100))
      );
      assert_eq!(
         core["axis"]["zones"][1],
         serde_json::json!({"id":"gap","from":100,"to":1870,"scale":"break"})
      );
   }
   assert_eq!(
      manifest["checklists"]["hash"],
      hash16(&output["checklists.json"])
   );
   assert_eq!(
      json(&output, "checklists.json")["counts"],
      serde_json::json!({"total":5,"todo":0,"pending":5,"checked":0,"entries":5,"entriesChecked":0})
   );
}

#[test]
fn data_hash_is_the_hash_of_path_hash_lines() {
   let manifest = json(&compile_fixture(&[]), "manifest.json");
   for set in ["all", "checked"] {
      let m = &manifest["sets"][set];
      let mut lines: Vec<_> = m["files"]
         .as_object()
         .unwrap()
         .iter()
         .map(|(p, f)| format!("{p}:{}\n", f["hash"].as_str().unwrap()))
         .collect();
      lines.sort();
      assert_eq!(m["dataHash"], hash16(lines.concat().as_bytes()));
   }
}

#[test]
fn compiling_twice_gives_the_same_bytes() {
   assert_eq!(compile_fixture(&[]), compile_fixture(&[]));
}

fn run(root: &Path) -> std::process::Output {
   Command::new(env!("CARGO_BIN_EXE_bibliamap-timeline"))
      .arg("compile")
      .arg("--data")
      .arg(root.join("timeline"))
      .arg("--out")
      .arg(root.join("out"))
      .output()
      .unwrap()
}

#[test]
fn check_and_compile_require_timeline_files_even_with_siblings() {
   let root = tempfile::tempdir().unwrap();
   let timeline = root.path().join("timeline");
   fs::create_dir(root.path().join("checklists")).unwrap();
   fs::write(
      root.path().join("checklists/people.csv"),
      "id,name_en,name_it,name_pt,kind,first_ref,other_refs,what,needs_check,entry\n",
   )
   .unwrap();

   for empty_dir in [false, true] {
      if empty_dir {
         fs::create_dir(&timeline).unwrap();
      }
      for result in [
         Command::new(env!("CARGO_BIN_EXE_bibliamap-timeline"))
            .args(["check", "--strict"])
            .arg(&timeline)
            .output()
            .unwrap(),
         run(root.path()),
      ] {
         assert_eq!(result.status.code(), Some(1));
         assert!(String::from_utf8_lossy(&result.stderr).contains("no TOML files found"));
      }
      assert!(!root.path().join("out").exists());
   }

   fs::create_dir(root.path().join("research")).unwrap();
   fs::write(root.path().join("research/stray.txt"), "").unwrap();
   fs::write(root.path().join("checklists/stray.txt"), "").unwrap();
   for result in [
      Command::new(env!("CARGO_BIN_EXE_bibliamap-timeline"))
         .arg("check")
         .arg(&timeline)
         .output()
         .unwrap(),
      run(root.path()),
   ] {
      assert_eq!(result.status.code(), Some(1));
      let diagnostics = String::from_utf8_lossy(&result.stderr);
      for expected in [
         "no TOML files found",
         "research/stray.txt",
         "checklists/stray.txt",
      ] {
         assert!(diagnostics.contains(expected), "{diagnostics}");
      }
   }
   assert!(!root.path().join("out").exists());
}

#[test]
fn an_error_writes_nothing() {
   let root = dataset(&[("events/bad.toml", "[[events]]\nid = 2\n")]);
   let result = run(root.path());
   assert_eq!(result.status.code(), Some(1));
   assert!(String::from_utf8_lossy(&result.stderr).contains("error: events/bad.toml"));
   assert!(!root.path().join("out").exists());
}

#[test]
fn refuses_to_empty_a_foreign_directory() {
   let root = dataset(&[]);
   let out = root.path().join("out");
   fs::create_dir(&out).unwrap();
   fs::write(out.join("notes.txt"), "keep").unwrap();
   assert_eq!(run(root.path()).status.code(), Some(1));
   assert_eq!(fs::read_to_string(out.join("notes.txt")).unwrap(), "keep");
   assert!(!out.join("all").exists());
}

#[test]
fn replaces_stale_output_of_a_previous_compile() {
   let root = dataset(&[]);
   let out = root.path().join("out");
   assert!(run(root.path()).status.success());
   fs::write(out.join("all/stale.json"), "obsolete").unwrap();
   assert!(run(root.path()).status.success());
   assert!(!out.join("all/stale.json").exists());
   assert!(out.join("checked/research/index.json").exists());
}

#[test]
fn a_failed_write_preserves_the_previous_output() {
   use bibliamap_timeline::compile::{Output, write_output};
   let root = tempfile::tempdir().unwrap();
   let out = root.path().join("out");
   let previous = compile_fixture(&[]);
   write_output(&out, &previous).unwrap();
   // This map cannot be written: the same path would be both a file and a directory.
   let invalid = Output::from([("all/x".into(), vec![]), ("all/x/y".into(), vec![])]);
   assert!(write_output(&out, &invalid).is_err());
   assert_eq!(
      fs::read(out.join("manifest.json")).unwrap(),
      previous["manifest.json"]
   );
   assert!(!out.join("all/x").exists());
}

#[test]
fn retry_recovers_output_moved_aside_before_publication() {
   use bibliamap_timeline::compile::{Output, write_output};
   let root = tempfile::tempdir().unwrap();
   let out = root.path().join("out");
   let work = root.path().join(".out.compile");
   fs::create_dir_all(work.join("previous")).unwrap();
   fs::write(work.join("previous/manifest.json"), "old").unwrap();
   fs::create_dir(work.join("next")).unwrap();
   fs::write(work.join("next/manifest.json"), "interrupted").unwrap();

   let invalid = Output::from([("all/x".into(), vec![]), ("all/x/y".into(), vec![])]);
   assert!(write_output(&out, &invalid).is_err());
   assert_eq!(fs::read(out.join("manifest.json")).unwrap(), b"old");
   let new = Output::from([("manifest.json".into(), b"new".to_vec())]);
   write_output(&out, &new).unwrap();
   assert_eq!(fs::read(out.join("manifest.json")).unwrap(), b"new");
}

#[test]
fn retry_replaces_stale_staging_beside_live_output() {
   use bibliamap_timeline::compile::{Output, write_output};
   let root = tempfile::tempdir().unwrap();
   let out = root.path().join("out");
   fs::create_dir(&out).unwrap();
   fs::write(out.join("manifest.json"), "old").unwrap();
   let next = root.path().join(".out.compile/next/all");
   fs::create_dir_all(&next).unwrap();
   fs::write(next.join("partial.json"), "").unwrap();

   let new = Output::from([("manifest.json".into(), b"new".to_vec())]);
   write_output(&out, &new).unwrap();
   assert_eq!(fs::read(out.join("manifest.json")).unwrap(), b"new");
   assert!(!out.join("all/partial.json").exists());
   assert!(!next.exists());
}

#[test]
fn retry_leaves_a_live_publishers_staging_alone() {
   use bibliamap_timeline::compile::{Output, write_output};
   let root = tempfile::tempdir().unwrap();
   let out = root.path().join("out");
   let work = root.path().join(".out.compile");
   fs::create_dir_all(work.join("next")).unwrap();
   fs::write(work.join("next/manifest.json"), "in progress").unwrap();
   let lock = fs::File::create(work.join("lock")).unwrap();
   lock.lock().unwrap();
   let new = Output::from([("manifest.json".into(), b"new".to_vec())]);
   assert!(write_output(&out, &new).is_err());
   assert_eq!(
      fs::read(work.join("next/manifest.json")).unwrap(),
      b"in progress"
   );
   assert!(!out.exists());
   lock.unlock().unwrap();
   write_output(&out, &new).unwrap();
}

#[test]
fn checked_membership_follows_the_link_rule() {
   use bibliamap_timeline::{compile::membership, compiled::SetId};
   let (sources, report) = common::load_all_from(&[
      (
         "people/kings.toml",
         r#"
people = [
 {id="david",name="David",review="checked"},
 {id="solomon",name="Solomon",parents="david"},
 {id="rehoboam",name="Rehoboam",parents="solomon",review="checked"}
]
"#,
      ),
      (
         "territories/t.toml",
         "territories=[{id='land',group='kingdom-of-judah',when='900-800 BCE',points=[[0,0],[1,0],[0,1]],review='checked'}]",
      ),
      (
         "events/e.toml",
         "events=[{id='battle',title='Battle',when='900 BCE',region='judah'}]",
      ),
      (
         "prophecies/p.toml",
         r#"
[defaults]
review="checked"
[[prophecies]]
id="prophecy"
title="Prophecy"
refs="Ps 1"
fulfilments=[{id="f1",event="battle"},{id="f2",when="900 BCE"}]
[[prophecies]]
id="pending"
title="Pending"
review="pending"
refs="Ps 2"
fulfilments=[{id="f3",review="checked",when="800 BCE"}]
"#,
      ),
      (
         "places/p.toml",
         "places=[{id='town',name='Town',region='judah',review='checked'}]",
      ),
      (
         "journeys/j.toml",
         "journeys=[{id='trip',title='Trip',people='david',when='1050 BCE',legs=[{from='town',to='jerusalem',by='land'}],review='checked'}]",
      ),
      (
         "research/david/meta.toml",
         "id='david'\ntitle='David'\nsummary='A study'\nabout=['david']\nupdated='2026-01-01'\nreview='checked'",
      ),
      ("research/david/en.md", "A study.\n"),
   ]);
   assert!(report.errors.is_empty(), "{:?}", report.errors);
   let checked = membership(&sources, SetId::Checked);
   assert_eq!(
      checked.into_iter().collect::<Vec<_>>(),
      [
         "article:david",
         "david",
         "f2",
         "judah",
         "prophecy",
         "rehoboam",
         "town"
      ]
   );
   let all = membership(&sources, SetId::All);
   for id in [
      "battle",
      "solomon",
      "kingdom-of-judah",
      "land",
      "trip",
      "f1",
      "f3",
      "pending",
      "jerusalem",
   ] {
      assert!(all.contains(id), "{id}");
   }
}

const PSALMS: &str = r#"
book = 19
composed = "1513 BCE - c. 460 BCE"
written = "c. 460 BCE"
writersLabel = "Psalmists"
confidence = "medium"
sources = "book"
[defaults]
confidence = "low"
sources = "file"

[[overrides]]
chapters = ["3-9", "11-32"]
writers = ["david"]
confidence = "high"
written = {between=["1107 BCE", "1037 BCE"]}

[[overrides]]
chapters = 3
refersTo = []
written = {between=["1070 BCE", "1037 BCE"]}

[[overrides]]
chapters = 1
verses = "1-3"
review = "checked"

[[overrides]]
chapters = 2
verses = 5
review = "pending"

[[overrides]]
chapters = 2
verses = 4
refersTo = [{future=true,confidence="high"}]

[[overrides]]
chapters = 2
verses = "1–3"
place = "judah"

[[overrides]]
chapters = 2
review = "checked"
reviewedBy = "owner"

[[overrides]]
chapters = 4
refersTo = [{future=true}]
"#;

fn psalms() -> Vec<bibliamap_timeline::Source> {
   let (sources, report) = common::load_all_from(&[
      ("writings/19-psalms.toml", PSALMS),
      (
         "writings/01-genesis.toml",
         "book=1\nwritten='1513 BCE'\n[defaults]\nreview='checked'\nreviewedBy='owner'",
      ),
   ]);
   assert!(report.errors.is_empty(), "{:?}", report.errors);
   sources
}

#[test]
fn writers_keep_the_metadata_of_the_assertion_that_supplied_them() {
   use bibliamap_timeline::{compile::with_resolved_writings, compiled::*, raw::Writer};
   let writings = r#"
book = 19
writers = ["solomon"]
sources = "book"
[defaults]
confidence = "medium"
[[overrides]]
chapters = 2
writers = [{person="david", confidence="low", sources="writer"}, "solomon"]
sources = "override"
[[overrides]]
chapters = "1-2"
confidence = "high"
sources = "later"
"#;
   let (sources, report) = common::load_all_from(&[("writings/19-psalms.toml", writings)]);
   assert!(report.errors.is_empty(), "{:?}", report.errors);
   with_resolved_writings(&sources, SetId::All, |_, chapters| {
      for (id, expected) in [
         ("psalms-1", vec![("solomon", Confidence::Medium, "book")]),
         (
            "psalms-2",
            vec![
               ("david", Confidence::Low, "writer"),
               ("solomon", Confidence::Medium, "override"),
            ],
         ),
      ] {
         let chapter = chapters.iter().find(|c| c.id == id).unwrap();
         assert_eq!(chapter.meta[0].confidence, Some(Confidence::High));
         assert_eq!(chapter.meta[0].sources.0[0].cite, "later");
         let actual: Vec<_> = chapter
            .writers
            .iter()
            .map(|writer| {
               let person = match writer.item {
                  Writer::Str(id) => id.as_str(),
                  Writer::Obj(w) => w.person.as_str(),
               };
               let confidence = writer.chain.iter().find_map(|m| m.confidence).unwrap();
               let source = writer
                  .chain
                  .iter()
                  .find_map(|m| m.sources.0.first())
                  .unwrap();
               (person, confidence, source.cite.as_str())
            })
            .collect();
         assert_eq!(actual, expected);
      }
   });
}

#[test]
fn chapter_three_takes_both_overrides() {
   use bibliamap_timeline::{compile::with_resolved_writings, compiled::*};
   with_resolved_writings(&psalms(), SetId::All, |_, chapters| {
      let ps3 = chapters.iter().find(|c| c.id == "psalms-3").unwrap();
      assert_eq!(ps3.writers.len(), 1);
      assert_eq!(
         ps3.writers[0].item,
         &bibliamap_timeline::raw::Writer::Str("david".into())
      );
      assert!(ps3.refers_to.as_ref().unwrap().is_empty());
      assert_eq!(
         ps3.meta.iter().find_map(|m| m.confidence),
         Some(Confidence::High)
      );
      let (When::Instant(date), WrittenFrom::Chapter) = ps3.written.as_ref().unwrap() else {
         panic!("expected override window")
      };
      assert_eq!(
         (date.lo, date.hi, date.q),
         (Some(-1069), Some(-1036), Qualifier::Between)
      );
      let ps4 = chapters.iter().find(|c| c.id == "psalms-4").unwrap();
      let item = &ps4.refers_to.as_ref().unwrap()[0];
      assert_eq!(
         item.chain.iter().find_map(|m| m.confidence),
         Some(Confidence::Low)
      );
      assert_eq!(
         item
            .chain
            .iter()
            .find(|m| !m.sources.is_empty())
            .unwrap()
            .sources
            .0[0]
            .cite,
         "file"
      );
   });
}

#[test]
fn an_undated_chapter_falls_back_to_composed_then_book() {
   use bibliamap_timeline::{compile::with_resolved_writings, compiled::*};
   with_resolved_writings(&psalms(), SetId::All, |_, chapters| {
      let ps10 = chapters.iter().find(|c| c.id == "psalms-10").unwrap();
      let (When::Instant(date), WrittenFrom::Composed) = ps10.written.as_ref().unwrap() else {
         panic!("expected composition window")
      };
      assert_eq!(
         (date.lo, date.hi, date.q, date.p),
         (Some(-1512), Some(-459), Qualifier::Between, Precision::Year)
      );
      assert!(ps10.refers_to.is_none());
      assert_eq!(chapters[0].written.as_ref().unwrap().1, WrittenFrom::Book);
      assert!(
         chapters
            .iter()
            .find(|c| c.id == "exodus-1")
            .unwrap()
            .written
            .is_none()
      );
   });
}

#[test]
fn every_chapter_is_resolved() {
   use bibliamap_timeline::{compile::with_resolved_writings, compiled::SetId};
   for set in [SetId::All, SetId::Checked] {
      with_resolved_writings(&psalms(), set, |books, chapters| {
         assert_eq!(books.len(), 66);
         assert!(books.iter().map(|b| b.book).eq(1..=66));
         assert_eq!(chapters.len(), 1189);
         assert_eq!(chapters.first().unwrap().id, "genesis-1");
         assert_eq!(chapters.last().unwrap().id, "revelation-22");
         assert!(chapters.iter().map(|c| (c.book, c.chapter)).is_sorted());
      });
   }
}

#[test]
fn a_review_only_override_marks_one_chapter() {
   use bibliamap_timeline::{compile::with_resolved_writings, compiled::*};
   with_resolved_writings(&psalms(), SetId::All, |_, chapters| {
      let ps1 = chapters.iter().find(|c| c.id == "psalms-1").unwrap();
      let ps2 = chapters.iter().find(|c| c.id == "psalms-2").unwrap();
      assert!(!ps1.checked && ps2.checked);
      assert_eq!(ps2.meta.iter().find_map(|m| m.reviewed_by), Some("owner"));
      assert_eq!(
         ps2.meta.iter().find_map(|m| m.confidence),
         Some(Confidence::Medium)
      );
      assert_eq!(
         ps2.sections.iter().map(|s| s.verses).collect::<Vec<_>>(),
         [(1, 3), (4, 4), (5, 5)]
      );
      let section = &ps2.sections[1];
      assert!(section.checked);
      assert_eq!(section.written, ps2.written);
      assert_eq!(section.writers_label, ps2.writers_label);
      assert_eq!(
         section.refers_to.as_ref().unwrap()[0].chain[0].confidence,
         Some(Confidence::High)
      );
   });
}

#[test]
fn blank_in_checked_when_pending() {
   use bibliamap_timeline::{compile::with_resolved_writings, compiled::SetId};
   with_resolved_writings(&psalms(), SetId::Checked, |books, chapters| {
      assert!(!books[0].blank && books[0].checked);
      assert!(books[18].blank && !books[18].checked);
      let ps1 = chapters.iter().find(|c| c.id == "psalms-1").unwrap();
      assert!(
         ps1.blank
            && ps1.sections.is_empty()
            && ps1.written.is_none()
            && ps1.writers_label.is_none()
      );
      assert_eq!(ps1.dropped_sections, 0);
      let ps2 = chapters.iter().find(|c| c.id == "psalms-2").unwrap();
      assert!(!ps2.blank && ps2.written.is_some());
      assert_eq!(
         ps2.sections.iter().map(|s| s.verses).collect::<Vec<_>>(),
         [(1, 3), (4, 4)]
      );
      assert_eq!(ps2.dropped_sections, 1);
   });
}
