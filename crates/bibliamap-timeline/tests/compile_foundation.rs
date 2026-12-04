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
      output["checklists.json"],
      br#"{"lists":[],"counts":{"total":0,"todo":0,"pending":0,"checked":0}}"#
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
