use std::fs;

use bibliamap_timeline::{Report, Source, load_dir, validate};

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
   let root = tempfile::tempdir().expect("create timeline directory");
   for &(path, text) in BASE.iter().chain(extra) {
      let path = root.path().join(path);
      fs::create_dir_all(path.parent().expect("fixture has a parent"))
         .expect("create fixture directory");
      fs::write(path, text).expect("write fixture");
   }
   let sources = load_dir(root.path()).expect("load fixtures");
   let report = validate(&sources);
   (sources, report)
}
