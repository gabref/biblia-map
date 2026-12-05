use super::{Context, context::Links, simplify};
use crate::{
   compiled::Territory,
   geo::{self, Ring},
   raw,
};
use std::collections::BTreeMap;

pub(crate) fn rounded_polygon(rings: &[Ring]) -> Option<Vec<Ring>> {
   let mut result = Vec::new();
   for (index, points) in rings.iter().enumerate() {
      let mut ring = simplify::ring(points);
      let area = simplify::rounded_area_twice(&ring);
      // Rings with fewer than three distinct points also have zero area.
      if area == 0 {
         if index == 0 {
            return None;
         }
         continue;
      }
      if (index == 0 && area < 0) || (index > 0 && area > 0) {
         ring[1..].reverse();
      }
      result.push(ring);
   }
   Some(result)
}

fn outline(ctx: &Context, t: &raw::Territory) -> Option<Vec<Vec<Ring>>> {
   if let Some(points) = &t.points {
      return Some(vec![rounded_polygon(std::slice::from_ref(points))?]);
   }
   let path = format!(
      "territories/{}",
      t.shape.as_ref().expect("validated shape path")
   );
   let shape = geo::parse_shape(&ctx.parsed.shapes[&path]).expect("validated GeoJSON");
   shape
      .polygons
      .iter()
      .map(|rings| rounded_polygon(rings))
      .collect()
}

fn bbox(polygons: &[Vec<Ring>]) -> [f64; 4] {
   let [lon, lat] = polygons[0][0][0];
   let mut bounds = [lon, lat, lon, lat];
   for &[x, y] in polygons.iter().flatten().flatten() {
      bounds = [
         bounds[0].min(x),
         bounds[1].min(y),
         bounds[2].max(x),
         bounds[3].max(y),
      ];
   }
   bounds
}

pub(super) fn territories(ctx: &Context) -> Vec<Territory> {
   let mut by_id = BTreeMap::new();
   for file in &ctx.parsed.territories {
      for t in &file.data.territories {
         let id = t.id.get_ref();
         if !ctx.has(id) {
            continue;
         }
         let info = ctx.index.entry(id).expect("indexed territory");
         let polygons = outline(ctx, t).expect("validated territory outline");
         let mut links = Links::default();
         by_id.insert(
            id,
            Territory {
               id: id.clone(),
               group: t.group.clone(),
               name: info.name.clone(),
               when: ctx.when(&t.when),
               within: ctx.list(t.within.iter(), &mut links),
               divisions: Vec::new(),
               importance: t.importance.unwrap_or_default(),
               color: ctx.group_color(&t.group),
               bbox: bbox(&polygons),
               polygons,
               meta: ctx.meta(&[t.into(), (&file.data.defaults).into()], &links),
            },
         );
      }
   }
   let mut ordered: Vec<_> = ctx
      .parsed
      .groups
      .iter()
      .flat_map(|file| &file.data.groups)
      .flat_map(|group| ctx.territories_of(group.id.get_ref()))
      .map(|t| {
         by_id
            .remove(t.id.get_ref())
            .expect("compiled member territory")
      })
      .collect();
   let mut divisions: BTreeMap<String, Vec<String>> = BTreeMap::new();
   for t in &ordered {
      for parent in &t.within {
         let children = divisions.entry(parent.clone()).or_default();
         if children.last() != Some(&t.id) {
            children.push(t.id.clone());
         }
      }
   }
   for t in &mut ordered {
      t.divisions = divisions.remove(&t.id).unwrap_or_default();
   }
   ordered
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn rings_are_wound_by_rfc_7946() {
      let outer = vec![[0., 0.], [0., 2.], [2., 2.], [2., 0.]];
      let hole = vec![[0.5, 0.5], [1.5, 0.5], [1., 1.5]];
      let result = rounded_polygon(&[outer, hole]).unwrap();
      assert_eq!(result.len(), 2);
      assert_eq!(result[0], [[0., 0.], [2., 0.], [2., 2.], [0., 2.]]);
      assert_eq!(result[1], [[0.5, 0.5], [1., 1.5], [1.5, 0.5]]);
   }

   #[test]
   fn a_collapsed_hole_is_dropped() {
      let outer = vec![[0., 0.], [2., 0.], [2., 2.], [0., 2.]];
      let collapsed = vec![[1., 1.], [1.0001, 1.], [1., 1.0001]];
      assert_eq!(
         rounded_polygon(&[outer.clone(), collapsed]).unwrap(),
         [outer]
      );
   }
}
