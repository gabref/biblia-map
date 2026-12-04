mod common;

use bibliamap_timeline::FileKind;
use common::load;

/// Place `bethlehem` (region `judah`, lat 31.70, lon 35.20).
const BETHLEHEM: &str = r#"
[[places]]
id = "bethlehem"
name = { en = "Bethlehem", it = "Betlemme" }
region = "judah"
lat = 31.70
lon = 35.20
"#;
/// Journey `to-bethlehem`: people `["david"]`, one land leg from `jerusalem` to `bethlehem`.
const JOURNEY: &str = r#"
[[journeys]]
id = "to-bethlehem"
title = { en = "To Bethlehem", it = "Verso Betlemme" }
people = ["david"]
when = "1070 BCE"

[[journeys.legs]]
from = "jerusalem"
to = "bethlehem"
by = "land"
"#;

#[test]
fn loads_the_journeys_folder() {
   let (sources, report) = load(&[
      ("places/more.toml", BETHLEHEM),
      ("journeys/judah.toml", JOURNEY),
   ]);
   assert!(
      sources
         .iter()
         .any(|source| source.kind == FileKind::Journeys)
   );
   assert!(report.errors.is_empty(), "{:?}", report.errors);
   assert_eq!((report.stats.journeys, report.stats.legs), (1, 1));
}
