mod common;

use bibliamap_timeline::FileKind;
use common::load;

#[test]
fn loads_the_territories_folder() {
   let territory = r#"
[[territories]]
id = "judah-997"
group = "kingdom-of-judah"
when = "997-607 BCE"
points = [[34.6, 31.0], [35.5, 31.0], [35.5, 31.8]]
"#;
   let (sources, report) = load(&[("territories/judah.toml", territory)]);
   assert!(sources.iter().any(
      |source| source.path == "territories/judah.toml" && source.kind == FileKind::Territories
   ));
   assert!(report.errors.is_empty(), "{:?}", report.errors);
   assert_eq!(report.stats.territories, 1);
}

/// Territory `judah-997` of `kingdom-of-judah`, `997-607 BCE`, `shape = "shapes/judah-997.geojson"`.
const TERRITORY_WITH_SHAPE: &str = r#"
[[territories]]
id = "judah-997"
group = "kingdom-of-judah"
when = "997-607 BCE"
shape = "shapes/judah-997.geojson"
"#;
/// The same polygon as `SQUARE` in `territories.rs`.
const SQUARE: &str =
   r#"{"type":"Polygon","coordinates":[[[34.6,31.0],[35.5,31.0],[35.5,31.8],[34.6,31.0]]]}"#;

#[test]
fn loads_shape_files_only_from_the_shapes_folder() {
   let (sources, report) = load(&[
      ("territories/judah.toml", TERRITORY_WITH_SHAPE),
      ("territories/shapes/judah-997.geojson", SQUARE),
      ("places/stray.geojson", SQUARE),
   ]);
   let kind_of = |path: &str| {
      sources
         .iter()
         .find(|source| source.path == path)
         .map(|source| source.kind)
   };

   assert_eq!(
      kind_of("territories/shapes/judah-997.geojson"),
      Some(FileKind::Shape)
   );
   assert_eq!(kind_of("places/stray.geojson"), Some(FileKind::Stray));
   assert_eq!(report.errors.len(), 1, "{:?}", report.errors); // the stray file only
   assert_eq!(report.stats.shapes, 1);
}

#[test]
fn diagnoses_unreferenced_shapes_and_stray_nested_files() {
   let nested = "territories/shapes/nested/stray.geojson";
   let broken = "territories/shapes/broken.geojson";
   let (sources, report) = load(&[(nested, SQUARE), (broken, "not json")]);
   assert!(
      sources
         .iter()
         .any(|source| source.path == nested && source.kind == FileKind::Stray)
   );
   assert_eq!(report.stats.shapes, 1);
   assert_eq!(report.errors.len(), 2, "{:?}", report.errors);
   assert!(report.errors.iter().any(|error| error.path == broken
      && error.line == 0
      && error.message.contains("not valid JSON")));
}
