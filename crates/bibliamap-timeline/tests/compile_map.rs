mod common;

use common::{compile_fixture, contract::assert_shape, json};
use serde_json::json;

const GROUPS: &str = r#"
[defaults]
review = 'checked'
[[groups]]
id = 'kingdom-of-judah'
name = {en='Kingdom of Judah', it='Regno di Giuda'}
color = 'c4'
[[groups]]
id = 'valley-tribe'
name = 'Valley Tribe'
kind = 'tribe'
"#;

const TERRITORIES: &str = r#"
[defaults]
review = 'checked'
sources = 'Map reference'
[[territories]]
id = 'valley-allotment'
group = 'valley-tribe'
when = '990-800 BCE'
within = ['judah-border']
label = 'The allotment'
points = [[35.23,31.78],[35.29,31.78],[35.29,31.84]]
[[territories]]
id = 'judah-border'
group = 'kingdom-of-judah'
when = '990-800 BCE'
shape = 'shapes/judah-border.geojson'
review = 'pending'
[[territories]]
id = 'early-border'
group = 'kingdom-of-judah'
when = {to='990 BCE'}
points = [[35,31],[36,31],[36,32]]
"#;

const BORDER: &str =
   r#"{"type":"Polygon","coordinates":[[[35,31.5],[35.5,31.5],[35.5,32],[35,32],[35,31.5]]]}"#;

fn territory_fixture() -> bibliamap_timeline::compile::Output {
   compile_fixture(&[
      ("groups/groups.toml", GROUPS),
      ("territories/valley.toml", TERRITORIES),
      ("territories/shapes/judah-border.geojson", BORDER),
   ])
}

#[test]
fn territory_from_a_shape_file() {
   let out = territory_fixture();
   let all = json(&out, "all/territories.json");
   let border = &all["territories"][1];
   assert_shape(border, "Territory");
   assert_eq!(border["id"], "judah-border");
   assert_eq!(
      border["polygons"],
      json!([[[[35.0, 31.5], [35.5, 31.5], [35.5, 32.0], [35.0, 32.0]]]])
   );
   assert_eq!(border["bbox"], json!([35.0, 31.5, 35.5, 32.0]));
   assert_eq!(border["divisions"], json!(["valley-allotment"]));
   assert_eq!(border["name"]["it"], "Regno di Giuda");
   assert_eq!(border["importance"], "normal");
   assert_eq!(border["color"], "c4");
   let allotment = &all["territories"][2];
   assert_eq!(allotment["name"]["en"], "The allotment");
   assert_eq!(allotment["within"], json!(["judah-border"]));
   assert_eq!(
      allotment["polygons"],
      json!([[[[35.23, 31.78], [35.29, 31.78], [35.29, 31.84]]]])
   );
   let checked = json(&out, "checked/territories.json");
   let rows = checked["territories"].as_array().unwrap();
   assert_eq!(rows.len(), 2);
   assert_eq!(rows[1]["id"], "valley-allotment");
   assert_eq!(rows[1]["within"], json!([]));
   assert_eq!(rows[1]["unverifiedLinks"], 1);
   assert_eq!(rows[1]["sources"], json!([{"cite":"Map reference"}]));
}

#[test]
fn territories_ordered_by_group_then_start() {
   let all = json(&territory_fixture(), "all/territories.json");
   let ids: Vec<_> = all["territories"]
      .as_array()
      .unwrap()
      .iter()
      .map(|t| t["id"].as_str().unwrap())
      .collect();
   assert_eq!(ids, ["early-border", "judah-border", "valley-allotment"]);
}

const THIN_RING: &str = "[[0,0],[1,-0.0004],[3,0],[2,0.0004]]";

#[test]
fn collapsed_outer_rings_have_the_same_diagnostic_in_both_commands() {
   let root = common::dataset(&[
      (
         "territories/tiny.toml",
         "[[territories]]\nid='tiny'\ngroup='kingdom-of-judah'\nwhen='900 BCE'\npoints=[[0,0],[0.0001,0],[0,0.0001]]",
      ),
      (
         "territories/thin.toml",
         "[[territories]]\nid='thin'\ngroup='kingdom-of-judah'\nwhen='890 BCE'\nshape='shapes/thin.geojson'",
      ),
      (
         "territories/shapes/thin.geojson",
         &format!(
            r#"{{"type":"MultiPolygon","coordinates":[[[[0,0],[0,1],[1,1]]],[{THIN_RING}]]}}"#
         ),
      ),
   ]);
   for args in [
      &["check", "--strict", "timeline"][..],
      &["compile", "--data", "timeline", "--out", "out"],
   ] {
      let output = std::process::Command::new(env!("CARGO_BIN_EXE_bibliamap-timeline"))
         .current_dir(root.path())
         .args(args)
         .output()
         .unwrap();
      let stderr = String::from_utf8(output.stderr).unwrap();
      let mut errors: Vec<_> = stderr
         .lines()
         .filter(|line| line.starts_with("error:"))
         .collect();
      errors.sort_unstable();
      assert_eq!(
         errors,
         [
            "error: territories/thin.toml:2: territory `thin`: outline too small to keep at 3 decimals",
            "error: territories/tiny.toml:2: territory `tiny`: outline too small to keep at 3 decimals",
         ],
         "{args:?}: {stderr}"
      );
      assert_eq!(output.status.code(), Some(1));
   }
}

#[test]
fn rounded_zero_area_holes_are_dropped() {
   let outer = "[[-1,-1],[40,-1],[40,40],[-1,40]]";
   let diagonal = "[[34.3,31.2],[34.301,31.2026],[34.303,31.209],[34.302,31.2064]]";
   let shape = format!(r#"{{"type":"Polygon","coordinates":[{outer},{THIN_RING},{diagonal}]}}"#);
   let out = compile_fixture(&[
      (
         "territories/border.toml",
         "[[territories]]\nid='border'\ngroup='kingdom-of-judah'\nwhen='900 BCE'\nshape='shapes/border.geojson'",
      ),
      ("territories/shapes/border.geojson", &shape),
   ]);
   let territories = json(&out, "all/territories.json");
   assert_eq!(
      territories["territories"][0]["polygons"],
      json!([[[[-1., -1.], [40., -1.], [40., 40.], [-1., 40.]]]])
   );
}

const PLACES: &str = r#"
[defaults]
review = 'checked'
[[places]]
id = 'jerusalem'
name = 'Jerusalem'
region = 'judah'
lat = 31.78
lon = 35.23
[[places]]
id = 'upper-ford'
name = 'Upper Ford'
region = 'judah'
lat = 31.80
lon = 35.25
[[places]]
id = 'lower-ford'
name = 'Lower Ford'
region = 'judah'
lat = 31.82
lon = 35.28
[[places]]
id = 'ridge'
name = 'Ridge'
region = 'judah'
lat = 31.9
lon = 35.6
review = 'pending'
[[places]]
id = 'lost-ford'
name = 'Lost Ford'
region = 'judah'
"#;

const JOURNEY: &str = r#"
[defaults]
review = 'checked'
sources = 'Journey reference'
confidence = 'medium'
[[journeys]]
id = 'visit-to-the-fords'
title = 'Visit to the fords'
people = ['david', 'solomon']
when = '820 BCE'
color = 'c3'
confidence = 'high'
refs = 'Gen 1:1'
[[journeys.legs]]
from = 'jerusalem'
to = 'upper-ford'
by = 'land'
via = 'ridge'
when = '820 BCE'
days = 2
label = 'Approach'
refs = 'Gen 1:2'
sources = 'Ridge reference'
route = {points=[[35.24,31.79]],confidence='low'}
[[journeys.legs]]
from = 'upper-ford'
to = 'lower-ford'
by = 'river'
"#;

fn journey_fixture(text: &str) -> bibliamap_timeline::compile::Output {
   compile_fixture(&[
      ("places/places.toml", PLACES),
      (
         "people/kings.toml",
         "people=[{id='david',name='David',review='checked'}, {id='solomon',name='Solomon'}]",
      ),
      ("journeys/valley.toml", text),
   ])
}

fn haversine_km(path: &[[f64; 2]]) -> u32 {
   path
      .windows(2)
      .map(|pair| {
         let [lon1, lat1] = pair[0].map(f64::to_radians);
         let [lon2, lat2] = pair[1].map(f64::to_radians);
         let a = ((lat2 - lat1) * 0.5).sin().powi(2)
            + lat1.cos() * lat2.cos() * ((lon2 - lon1) * 0.5).sin().powi(2);
         2. * 6371.0088 * a.sqrt().atan2((1. - a).sqrt())
      })
      .sum::<f64>()
      .round() as u32
}

#[test]
fn visit_to_the_fords() {
   let out = journey_fixture(JOURNEY);
   let all = json(&out, "all/journeys.json");
   let j = &all["journeys"][0];
   assert_shape(j, "Journey");
   assert_eq!(j["stops"], json!(["jerusalem", "upper-ford", "lower-ford"]));
   assert_eq!(j["color"], "c3");
   assert_eq!(j["refs"], json!([[1001001, 1001001]]));
   let first = &j["legs"][0];
   let second = &j["legs"][1];
   assert_shape(first, "Leg");
   assert_shape(&first["route"], "Route");
   let ridge_path = [[35.23, 31.78], [35.24, 31.79], [35.25, 31.80]];
   let river_path = [[35.25, 31.80], [35.28, 31.82]];
   assert_eq!(first["via"], json!(["ridge"]));
   assert_eq!(first["route"]["points"], json!([[35.24, 31.79]]));
   assert_eq!(first["path"], json!(ridge_path));
   assert_eq!(first["supposed"], true);
   assert_eq!(first["confidence"], "high");
   assert_eq!(first["route"]["confidence"], "low");
   assert_eq!(
      first["route"]["sources"],
      json!([{"cite":"Ridge reference"}])
   );
   assert_eq!(first["days"], 2);
   assert_eq!(first["label"]["en"], "Approach");
   assert_eq!(first["refs"], json!([[1001002, 1001002]]));
   assert_eq!(first["when"], j["when"]);
   assert_eq!(second["path"], json!(river_path));
   assert_eq!(second["supposed"], false);
   assert!(second["route"].is_null());
   assert!(second["when"].is_null());
   assert_eq!(second["sources"], json!([{"cite":"Journey reference"}]));
   let first_km = haversine_km(&ridge_path);
   let second_km = haversine_km(&river_path);
   assert_eq!(first["distanceKm"], first_km);
   assert_eq!(second["distanceKm"], second_km);
   assert_eq!(j["distanceKm"], first_km + second_km);
   let checked = json(&out, "checked/journeys.json");
   let j = &checked["journeys"][0];
   assert_eq!(j["people"], json!(["david"]));
   assert_eq!(j["legs"][1]["people"], j["people"]);
   assert_eq!(j["legs"][0]["via"], json!([]));
   assert_eq!(j["unverifiedLinks"], 2); // One written traveller and one via place.
}

#[test]
fn a_leg_to_a_place_without_coordinates_has_no_path() {
   let text = format!(
      "{JOURNEY}\n[[journeys.legs]]\nfrom='lower-ford'\nto='lost-ford'\nby='land'\nroute={{points=[[35.3,31.9]]}}"
   );
   let out = journey_fixture(&text);
   let all = json(&out, "all/journeys.json");
   let j = &all["journeys"][0];
   let leg = &j["legs"][2];
   assert!(leg["path"].is_null());
   assert!(leg["distanceKm"].is_null());
   assert!(leg["route"].is_object());
   assert_eq!(leg["supposed"], false);
   assert!(j["distanceKm"].is_null());
}

#[test]
fn leg_people_apply_to_that_leg_only() {
   let text = JOURNEY.replace("days = 2", "days = 2\npeople = ['solomon']");
   let out = journey_fixture(&text);
   let all = json(&out, "all/journeys.json");
   let j = &all["journeys"][0];
   assert_eq!(j["legs"][0]["people"], json!(["solomon"]));
   assert_eq!(j["legs"][1]["people"], json!(["david", "solomon"]));
   let checked = json(&out, "checked/journeys.json");
   let j = &checked["journeys"][0];
   assert_eq!(j["legs"][0]["people"], json!([]));
   assert_eq!(j["legs"][1]["people"], json!(["david"]));
   assert_eq!(j["unverifiedLinks"], 3);
}

#[test]
fn via_paths_and_distances_are_rebuilt_from_member_places() {
   let text = format!("{JOURNEY}via=['lost-ford','ridge']\n");
   let out = journey_fixture(&text);
   for (set, path) in [
      ("all", vec![[35.25, 31.80], [35.6, 31.9], [35.28, 31.82]]),
      ("checked", vec![[35.25, 31.80], [35.28, 31.82]]),
   ] {
      let file = json(&out, &format!("{set}/journeys.json"));
      let leg = &file["journeys"][0]["legs"][1];
      assert_eq!(leg["path"], json!(path));
      assert_eq!(leg["distanceKm"], haversine_km(&path));
      assert_eq!(leg["supposed"], false);
   }
}

#[test]
fn multipolygon_bounds_follow_the_exported_rings() {
   let shape = r#"{"type":"MultiPolygon","coordinates":[
      [[[1,1],[2,1],[2,2],[1,2]]],
      [[[-2,-2],[-1.5,-2.004],[-1,-2],[-1,-1],[-2,-1]],
       [[-1.8,-1.8],[-1.8,-1.6],[-1.6,-1.8]]]
   ]}"#;
   let out = compile_fixture(&[
      ("groups/groups.toml", GROUPS),
      ("territories/valley.toml", TERRITORIES),
      ("territories/shapes/judah-border.geojson", shape),
   ]);
   let all = json(&out, "all/territories.json");
   let border = &all["territories"][1];
   assert_eq!(border["bbox"], json!([-2.0, -2.0, 2.0, 2.0]));
   let polygons = border["polygons"].as_array().unwrap();
   assert_eq!(polygons.len(), 2);
   assert_eq!(polygons[0].as_array().unwrap().len(), 1);
   assert_eq!(polygons[1].as_array().unwrap().len(), 2);
}

#[test]
fn the_total_sums_rounded_legs_and_required_stops_control_membership() {
   let text = format!("{JOURNEY}
[[journeys]]
id='across-and-back'
title='Across and back'
when='820 BCE'
people='david'
legs=[{{from='upper-ford',to='lower-ford',by='river'}},{{from='lower-ford',to='upper-ford',by='river'}}]
[[journeys]]
id='ridge-visit'
title='Ridge visit'
when='820 BCE'
people='david'
legs=[{{from='upper-ford',to='ridge',by='land'}}]
");
   let out = journey_fixture(&text);
   let all = json(&out, "all/journeys.json");
   let j = &all["journeys"][1];
   assert_eq!(j["id"], "across-and-back");
   // Each crossing measures 3.60 km. Rounding just the return trip would give 7.
   assert_eq!(j["distanceKm"], 8);
   assert_eq!(all["journeys"][2]["id"], "ridge-visit");
   let checked = json(&out, "checked/journeys.json");
   assert_eq!(checked["journeys"].as_array().unwrap().len(), 2);
   assert_eq!(checked["journeys"][1]["id"], "across-and-back");
}
