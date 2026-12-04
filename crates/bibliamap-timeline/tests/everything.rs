mod common;

use bibliamap_timeline::Diagnostic;
use common::load;

// Extra files for common::BASE. The route, descent and territories link the two datasets.
const EVERYTHING: &[(&str, &str)] = &[
   (
      "regions/valley.toml",
      r#"
[[regions]]
id = "cedar-valley"
name = { en = "Cedar Valley", it = "Valle dei cedri" }
color = "c1"
"#,
   ),
   (
      "places/valley.toml",
      r#"
[[places]]
id = "upper-ford"
name = { en = "Upper Ford", it = "Guado alto" }
region = "cedar-valley"
lat = 31.80
lon = 35.25

[[places]]
id = "lower-ford"
name = { en = "Lower Ford", it = "Guado basso" }
region = "cedar-valley"
lat = 31.82
lon = 35.28
when = { to = "800 BCE" }
ended = "valley-flood"
today = { name = { en = "Old Ford", it = "Vecchio guado" }, state = "ruins" }
importance = "minor"
"#,
   ),
   (
      "groups/valley.toml",
      r#"
[[groups]]
id = "valley-tribe"
name = { en = "Valley Tribe", it = "Tribù della valle" }
kind = "tribe"
when = "990-800 BCE"
color = "c2"
"#,
   ),
   (
      "people/valley.toml",
      r#"
[[people]]
id = "valley-heir"
name = { en = "Valley Heir", it = "Erede della valle" }
born = "990 BCE"
parents = [{ person = "solomon", kind = "legal" }]

[[people]]
id = "valley-scribe"
name = { en = "Valley Scribe", it = "Scriba della valle" }
born = "850 BCE"
ancestors = [{ person = "valley-heir", refs = "Matt 1:6" }]

[[people.passages]]
refs = "Heb 11:8"
mode = "recalls"

[[people.passages]]
refs = "Gen 18:23"
mode = "speaks"
"#,
   ),
   (
      "events/valley.toml",
      r#"
[[events]]
id = "valley-era"
kind = "era"
title = { en = "Years of the fords", it = "Anni dei guadi" }
short = { en = "Fords", it = "Guadi" }
region = "cedar-valley"
when = "990-800 BCE"

[[events]]
id = "valley-flood"
title = { en = "Valley flood", it = "Inondazione della valle" }
when = "800 BCE"
place = "lower-ford"

[[events.passages]]
refs = "Gen 7:10"
"#,
   ),
   (
      "lineages/valley.toml",
      r#"
[[lineages]]
id = "valley-line"
title = { en = "Valley line", it = "Linea della valle" }
from = "david"
through = ["solomon", "valley-heir"]
to = "valley-scribe"
"#,
   ),
   (
      "journeys/valley.toml",
      r#"
[[journeys]]
id = "visit-to-the-fords"
title = { en = "Visit to the fords", it = "Visita ai guadi" }
people = ["valley-scribe"]
when = "820 BCE"
color = "c3"

[[journeys.legs]]
from = "jerusalem"
to = "upper-ford"
by = "land"
route = { points = [[35.24, 31.79]], notes = "Supposed approach along the ridge." }

[[journeys.legs]]
from = "upper-ford"
to = "lower-ford"
by = "river"
"#,
   ),
   (
      "territories/valley.toml",
      r#"
[[territories]]
id = "judah-border"
group = "kingdom-of-judah"
when = "990-800 BCE"
shape = "shapes/judah-border.geojson"

[[territories]]
id = "valley-allotment"
group = "valley-tribe"
when = "990-800 BCE"
within = ["judah-border"]
points = [[35.23, 31.78], [35.29, 31.78], [35.29, 31.84]]
"#,
   ),
   (
      "territories/shapes/judah-border.geojson",
      r#"{
  "type": "Polygon",
  "coordinates": [[[35.0,31.5],[35.5,31.5],[35.5,32.0],[35.0,32.0],[35.0,31.5]]]
}"#,
   ),
];

#[test]
fn a_dataset_with_every_new_kind_is_clean() {
   let (_, report) = load(EVERYTHING);
   let messages = |list: &[Diagnostic]| list.iter().map(ToString::to_string).collect::<Vec<_>>();
   let warnings: Vec<_> = messages(&report.warnings)
      .into_iter()
      .filter(|warning| !warning.starts_with("writings: no writing file"))
      .collect();
   assert!(report.errors.is_empty(), "{:?}", messages(&report.errors));
   assert!(warnings.is_empty(), "{warnings:?}");

   let stats = &report.stats;
   assert_eq!(
      (
         stats.lineages,
         stats.journeys,
         stats.legs,
         stats.territories,
         stats.shapes
      ),
      (1, 1, 2, 2, 1)
   );
}
