mod common;

use bibliamap_timeline::FileKind;
use common::load;

#[test]
fn base_is_clean() {
   let (_, report) = load(&[]);
   assert!(report.errors.is_empty(), "{:?}", report.errors);
}

#[test]
fn new_folders_load_and_count() {
   let (sources, report) = load(&[
      (
         "lineages/kings.toml",
         r#"
[[lineages]]
id = "royal-line"
title = { en = "Royal line", it = "Linea reale" }
from = "david"
to = "solomon"
"#,
      ),
      (
         "places/bethlehem.toml",
         r#"
[[places]]
id = "bethlehem"
name = { en = "Bethlehem", it = "Betlemme" }
region = "judah"
lat = 31.70
lon = 35.20
"#,
      ),
      (
         "journeys/judah.toml",
         r#"
[[journeys]]
id = "to-bethlehem"
title = { en = "To Bethlehem", it = "A Betlemme" }
people = ["david"]
when = "1050 BCE"

[[journeys.legs]]
from = "jerusalem"
to = "bethlehem"
by = "land"
"#,
      ),
      (
         "territories/judah.toml",
         r#"
[[territories]]
id = "judah-heartland"
group = "kingdom-of-judah"
when = "997-607 BCE"
points = [[34.6, 31.0], [35.5, 31.0], [35.5, 31.8]]
"#,
      ),
   ]);
   assert!(report.errors.is_empty(), "{:?}", report.errors);
   for kind in [
      FileKind::Lineages,
      FileKind::Journeys,
      FileKind::Territories,
   ] {
      assert!(
         sources.iter().any(|source| source.kind == kind),
         "missing {kind:?}"
      );
   }
   assert_eq!(report.stats.lineages, 1);
   assert_eq!(report.stats.journeys, 1);
   assert_eq!(report.stats.legs, 1);
   assert_eq!(report.stats.territories, 1);
}

#[test]
fn parents_accept_string_table_and_list() {
   let (_, report) = load(&[(
      "people/children.toml",
      r#"
[[people]]
id = "one"
name = "One"
parents = "david"

[[people]]
id = "two"
name = "Two"
parents = [{ person = "david", kind = "legal" }]

[[people]]
id = "three"
name = "Three"
parents = ["david"]

[[people]]
id = "four"
name = "Four"
parents = { person = "david", kind = "legal" }

[[people]]
id = "five"
name = "Five"
parents = ["one", { person = "two", kind = "legal" }]
"#,
   )]);
   assert!(report.errors.is_empty(), "{:?}", report.errors);
}
