#![allow(dead_code)] // Each integration test uses a different subset of the shared fixtures.

use std::fs;

use bibliamap_timeline::{Report, Source, validate};

pub const BASE: &[(&str, &str)] = &[
   (
      "regions/regions.toml",
      r#"
[[regions]]
id = "judah"
name = { en = "Judah", it = "Giuda" }
"#,
   ),
   (
      "places/places.toml",
      r#"
[[places]]
id = "jerusalem"
name = { en = "Jerusalem", it = "Gerusalemme" }
region = "judah"
lat = 31.78
lon = 35.23
"#,
   ),
   (
      "groups/groups.toml",
      r#"
[[groups]]
id = "kingdom-of-judah"
name = { en = "Kingdom of Judah", it = "Regno di Giuda" }
kind = "kingdom"
when = "997-607 BCE"
place = "jerusalem"
"#,
   ),
   (
      "people/kings.toml",
      r#"
[[people]]
id = "david"
name = { en = "David", it = "Davide" }
born = "1107 BCE"

[[people]]
id = "solomon"
name = { en = "Solomon", it = "Salomone" }
born = "1037 BCE"
parents = ["david"]
"#,
   ),
];

/// Load a temporary timeline, allowing a test to add or replace fixture files.
pub fn load(extra: &[(&str, &str)]) -> (Vec<Source>, Report) {
   load_all_from(extra)
}

fn fixture(extra: &[(&str, &str)]) -> tempfile::TempDir {
   let root = tempfile::tempdir().expect("create fixture directory");
   for &(path, text) in BASE.iter().chain(extra) {
      let dir = if path.starts_with("research/") || path.starts_with("checklists/") {
         root.path().to_owned()
      } else {
         root.path().join("timeline")
      };
      let path = dir.join(path);
      fs::create_dir_all(path.parent().unwrap()).expect("create fixture directory");
      fs::write(path, text).expect("write fixture");
   }
   root
}

fn read_fixture(root: &std::path::Path) -> Vec<Source> {
   bibliamap_timeline::load_all(
      &root.join("timeline"),
      &root.join("research"),
      &root.join("checklists"),
   )
   .expect("load fixtures")
}

pub fn load_all_from(extra: &[(&str, &str)]) -> (Vec<Source>, Report) {
   let root = fixture(extra);
   let sources = read_fixture(root.path());
   let report = validate(&sources);
   (sources, report)
}

pub fn strings(list: &[bibliamap_timeline::Diagnostic]) -> Vec<String> {
   list.iter().map(ToString::to_string).collect()
}

pub fn has(list: &[String], text: &str) -> bool {
   list.iter().any(|message| message.contains(text))
}

pub mod contract;

pub fn dataset(extra: &[(&str, &str)]) -> tempfile::TempDir {
   let root = fixture(extra);
   let writings = root.path().join("timeline/writings");
   fs::create_dir_all(&writings).unwrap();
   for book in &bibliamap_core::BOOKS {
      let n = book.book_number;
      let prefix = format!("writings/{n:02}-");
      if extra
         .iter()
         .any(|(path, _)| path.starts_with(&prefix) && path.ends_with(".toml"))
      {
         continue;
      }
      let date = if n <= 39 { "1513 BCE" } else { "96 CE" };
      fs::write(
         writings.join(format!("{n:02}-{}.toml", book.slug)),
         format!("book = {n}\nwritten = \"{date}\"\n"),
      )
      .unwrap();
   }
   root
}

pub fn compile_fixture(extra: &[(&str, &str)]) -> bibliamap_timeline::compile::Output {
   let root = dataset(extra);
   let sources = read_fixture(root.path());
   bibliamap_timeline::compile::compile(&sources)
      .unwrap_or_else(|errors| panic!("{}", strings(&errors).join("\n")))
}

pub fn json(output: &bibliamap_timeline::compile::Output, path: &str) -> serde_json::Value {
   serde_json::from_slice(&output[path]).unwrap()
}
