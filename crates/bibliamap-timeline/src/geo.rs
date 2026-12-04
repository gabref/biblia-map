//! GeoJSON outlines used by timeline territories.

use serde_json::Value;

/// Positions in longitude/latitude order. The closing position is optional.
pub type Ring = Vec<[f64; 2]>;

#[derive(Debug, PartialEq)]
pub struct Shape {
   /// Each polygon starts with its outer ring, followed by any holes.
   pub polygons: Vec<Vec<Ring>>,
}

/// Reads a polygonal geometry, a Feature, or a FeatureCollection containing one Feature.
pub fn parse_shape(text: &str) -> Result<Shape, String> {
   let value: Value =
      serde_json::from_str(text).map_err(|error| format!("not valid JSON: {error}"))?;
   let geometry = match value["type"].as_str() {
      Some("Feature") => &value["geometry"],
      Some("FeatureCollection") => {
         let features = value["features"]
            .as_array()
            .ok_or("FeatureCollection needs a features array")?;
         let [feature] = features.as_slice() else {
            return Err(format!(
               "FeatureCollection must hold exactly one feature, found {}",
               features.len()
            ));
         };
         if feature["type"] != "Feature" {
            return Err("expected a Feature in FeatureCollection".into());
         }
         &feature["geometry"]
      }
      _ => &value,
   };

   let coordinates = &geometry["coordinates"];
   let polygons = match geometry["type"].as_str() {
      Some("Polygon") => vec![parse_polygon(coordinates)?],
      Some("MultiPolygon") => {
         let polygons = coordinates
            .as_array()
            .ok_or("MultiPolygon coordinates must be an array")?;
         if polygons.is_empty() {
            return Err("MultiPolygon has no polygons".into());
         }
         polygons
            .iter()
            .map(parse_polygon)
            .collect::<Result<_, _>>()?
      }
      Some(kind) => {
         return Err(format!(
            "expected a Polygon or MultiPolygon, found `{kind}`"
         ));
      }
      None => return Err("expected a Polygon or MultiPolygon geometry with a type".into()),
   };
   Ok(Shape { polygons })
}

fn parse_polygon(coordinates: &Value) -> Result<Vec<Ring>, String> {
   let rings = coordinates
      .as_array()
      .ok_or("Polygon coordinates must be an array")?;
   if rings.is_empty() {
      return Err("Polygon has no rings".into());
   }
   rings.iter().map(parse_ring).collect()
}

fn parse_ring(coordinates: &Value) -> Result<Ring, String> {
   let positions = coordinates.as_array().ok_or("ring must be an array")?;
   if positions.len() < 3 {
      return Err("ring needs at least 3 positions".into());
   }
   let mut ring = Ring::with_capacity(positions.len());
   for (index, position) in positions.iter().enumerate() {
      let (Some(lon), Some(lat)) = (position[0].as_f64(), position[1].as_f64()) else {
         return Err(format!("position {} is not a `[lon, lat]` pair", index + 1));
      };
      if !(-180.0..=180.0).contains(&lon) {
         return Err(format!("lon {lon} is out of range"));
      }
      if !(-90.0..=90.0).contains(&lat) {
         return Err(format!("lat {lat} is out of range"));
      }
      ring.push([lon, lat]);
   }
   Ok(ring)
}

#[cfg(test)]
mod tests {
   use super::parse_shape;

   const RING: &str = "[[34.6,31.0],[35.5,31.0],[35.5,31.8],[34.6,31.0]]";

   fn polygon() -> String {
      format!(r#"{{"type":"Polygon","coordinates":[{RING}]}}"#)
   }

   #[test]
   fn parses_geometry_feature_and_single_feature_collection() {
      let feature = format!(
         r#"{{"type":"Feature","properties":{{"name":"x"}},"geometry":{}}}"#,
         polygon()
      );
      let collection = format!(r#"{{"type":"FeatureCollection","features":[{feature}]}}"#);

      for text in [polygon(), feature, collection] {
         let shape = parse_shape(&text).unwrap_or_else(|error| panic!("{text}: {error}"));
         assert_eq!(shape.polygons.len(), 1);
         assert_eq!(shape.polygons[0][0].len(), 4);
         assert_eq!(shape.polygons[0][0][0], [34.6, 31.0]);
      }

      let multi = format!(r#"{{"type":"MultiPolygon","coordinates":[[{RING}],[{RING}]]}}"#);
      assert_eq!(parse_shape(&multi).unwrap().polygons.len(), 2);

      // An open ring and a third coordinate (height) are fine.
      let open =
         r#"{"type":"Polygon","coordinates":[[[34.6,31.0,0],[35.5,31.0,0],[35.5,31.8,0]]]}"#;
      assert_eq!(parse_shape(open).unwrap().polygons[0][0].len(), 3);
   }

   #[test]
   fn rejects_what_is_not_a_polygon() {
      let cases = [
         ("not json", "not valid JSON"),
         (
            r#"{"type":"LineString","coordinates":[[34.6,31.0],[35.5,31.0]]}"#,
            "expected a Polygon or MultiPolygon, found `LineString`",
         ),
         (
            r#"{"type":"FeatureCollection","features":[]}"#,
            "must hold exactly one feature, found 0",
         ),
         (r#"{"type":"Polygon","coordinates":[]}"#, "has no rings"),
         (
            r#"{"type":"Polygon","coordinates":[[[34.6,31.0],[35.5,31.0]]]}"#,
            "needs at least 3 positions",
         ),
         (
            r#"{"type":"Polygon","coordinates":[[[234.6,31.0],[35.5,31.0],[35.5,31.8]]]}"#,
            "lon 234.6 is out of range",
         ),
         (
            r#"{"type":"Polygon","coordinates":[[[34.6,"x"],[35.5,31.0],[35.5,31.8]]]}"#,
            "is not a `[lon, lat]` pair",
         ),
      ];

      for (text, needle) in cases {
         let error = parse_shape(text).expect_err(text);
         assert!(error.contains(needle), "{text}: {error}");
      }
   }

   #[test]
   fn keeps_holes_with_their_polygon() {
      let hole = "[[34.9,31.2],[35.0,31.2],[35.0,31.3]]";
      let multi = format!(r#"{{"type":"MultiPolygon","coordinates":[[{RING},{hole}],[{RING}]]}}"#);
      let shape = parse_shape(&multi).unwrap();
      assert_eq!(
         shape.polygons[0][1],
         [[34.9, 31.2], [35.0, 31.2], [35.0, 31.3]]
      );
      assert_eq!(shape.polygons[1], [shape.polygons[0][0].clone()]);
   }
}
