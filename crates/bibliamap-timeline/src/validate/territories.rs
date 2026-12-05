use std::collections::HashSet;

use super::{
   At, Bounds, Checker, Meta, Src, bounds, is_kebab_case, is_outside, raw, written_bounds,
};

/// The group and period of a territory, with its source location for overlap reports.
pub(super) struct Held {
   id: String,
   group: String,
   span: Bounds,
   path: String,
   line: u64,
}

pub(super) fn check_territory(
   checker: &mut Checker,
   src: Src,
   territory: &raw::Territory,
   defaults: Meta,
) -> Option<Held> {
   let id = territory.id.get_ref();
   let group = &territory.group;
   let at = src.at(&territory.id);
   let what = format!("territory `{id}`");
   let meta = checker.check_meta(
      defaults,
      territory.confidence,
      &territory.sources,
      true,
      &what,
      at,
   );
   checker.check_optional_text(&territory.label, "territory label", at);
   let valid_group = checker.check_id(group, "group", at);
   let when = checker.check_when(&territory.when, "when", at, meta);

   match (&territory.shape, &territory.points) {
      (None, None) => checker.error(at, format!("{what} needs `shape` or `points`")),
      (Some(_), Some(_)) => checker.error(at, format!("{what} has both `shape` and `points`")),
      _ => {}
   }
   let mut collapsed = territory
      .shape
      .as_ref()
      .is_some_and(|shape| check_shape_path(checker, at, id, shape));
   if let Some(points) = &territory.points {
      let prior_errors = checker.report.errors.len();
      if points.len() < 3 {
         checker.error(
            at,
            format!("{what}: `points` needs at least 3 `[lon, lat]` pairs"),
         );
      }
      for &[lon, lat] in points {
         checker.check_coordinates(Some(lat), Some(lon), at);
      }
      if checker.report.errors.len() == prior_errors {
         collapsed |= crate::compile::rounded_polygon(std::slice::from_ref(points)).is_none();
      }
   }
   if collapsed {
      checker.error(
         at,
         format!("{what}: outline too small to keep at 3 decimals"),
      );
   }

   let mut pending = Vec::new();
   for parent in territory.within.iter() {
      if parent == id {
         checker.error(at, format!("{what} cannot be within itself"));
      } else if checker.check_id(parent, "territory", at) {
         pending.push(parent);
      }
   }
   let mut visited = HashSet::new();
   while let Some(parent) = pending.pop() {
      if parent == id {
         checker.error(at, format!("{what} is within itself"));
         break;
      }
      if visited.insert(parent)
         && let Some(parents) = checker.within.get(parent)
      {
         pending.extend(parents.iter().map(String::as_str));
      }
   }

   let when = when?;
   if !valid_group {
      return None;
   }
   if checker
      .group_bounds
      .get(group)
      .is_some_and(|&outer| is_outside(bounds(&when), outer))
   {
      checker.warn(
         at,
         format!("{what} is outside the dates of group `{group}`"),
      );
   }
   Some(Held {
      id: id.clone(),
      group: group.clone(),
      // As written: the slack of `c.` years would make spans that only meet overlap.
      span: written_bounds(&when),
      path: at.path.to_owned(),
      line: at.line,
   })
}

pub(super) fn check_territory_overlaps(checker: &mut Checker, held: &[Held]) {
   // An open start precedes every end, and an open end follows every start.
   let starts_before = |start: Option<i32>, end| start.zip(end).is_none_or(|(a, b)| a < b);
   for (index, second) in held.iter().enumerate() {
      for first in &held[..index] {
         // Two equal single years are the same span, not two spans that meet.
         let same_year = first.span.0.is_some() && first.span == second.span;
         if first.group == second.group
            && (same_year
               || starts_before(first.span.0, second.span.1)
                  && starts_before(second.span.0, first.span.1))
         {
            checker.error(
               At {
                  path: &second.path,
                  line: second.line,
               },
               format!(
                  "territories `{}` and `{}` of group `{}` overlap in time",
                  first.id, second.id, second.group
               ),
            );
         }
      }
   }
}

/// Validate the reference and report whether its rounded outline collapses.
fn check_shape_path(checker: &mut Checker, at: At, id: &str, shape: &str) -> bool {
   let name = shape
      .strip_prefix("shapes/")
      .and_then(|file| file.strip_suffix(".geojson"));
   if !name.is_some_and(is_kebab_case) {
      checker.error(at, format!("territory `{id}`: `shape` must be a file under territories/shapes/; write it as `shapes/<name>.geojson`"));
   } else if let Some(&collapsed) = checker.shape_collapses.get(&format!("territories/{shape}")) {
      return collapsed;
   } else {
      checker.error(
         at,
         format!("territory `{id}`: shape file `{shape}` not found"),
      );
   }
   false
}

#[cfg(test)]
mod tests {
   use super::super::tests::{check, has};
   use crate::FileKind;

   pub(in crate::validate) const BOX: &str =
      "points = [[34.6, 31.0], [35.5, 31.0], [35.5, 31.8], [34.7, 31.8]]\n";

   /// One territory of the base group `kingdom-of-judah` (997-607 BCE).
   pub(in crate::validate) fn entry(id: &str, when: &str, rest: &str) -> String {
      format!(
         "[[territories]]\nid = \"{id}\"\ngroup = \"kingdom-of-judah\"\nwhen = \"{when}\"\n{rest}\n"
      )
   }

   pub(in crate::validate) fn territories(text: &str) -> (Vec<String>, Vec<String>) {
      check(&[("territories/judah.toml", FileKind::Territories, text)])
   }

   #[test]
   fn accepts_spans_that_only_touch() {
      let text = entry("judah-early", "997-800 BCE", BOX)
         + &entry(
            "judah-late",
            "800-607 BCE",
            &format!("{BOX}importance = \"major\"\nlabel = {{ en = \"Judah\", it = \"Giuda\" }}\n"),
         )
         + &entry(
            "judah-hills",
            "997-800 BCE",
            &format!("{BOX}within = \"judah-early\"\n"),
         )
         .replace("kingdom-of-judah", "hill-tribe");
      let (errors, warnings) = check(&[
         (
            "groups/more.toml",
            FileKind::Groups,
            "[[groups]]\nid = \"hill-tribe\"\nname = { en = \"Hill tribe\", it = \"Tribù dei colli\" }\nkind = \"tribe\"\nregion = \"judah\"\n",
         ),
         ("territories/judah.toml", FileKind::Territories, &text),
      ]);
      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");
   }

   #[test]
   fn accepts_approximate_spans_that_only_touch() {
      let (errors, _) = territories(
         &(entry("judah-early", "c. 1000 BCE - c. 800 BCE", BOX)
            + &entry("judah-late", "c. 800 BCE - c. 600 BCE", BOX)),
      );
      assert!(errors.is_empty(), "{errors:?}");
   }

   #[test]
   fn rejects_overlapping_spans_of_one_group() {
      let (errors, _) = territories(
         &(entry("judah-a", "997-700 BCE", BOX) + &entry("judah-b", "800-607 BCE", BOX)),
      );
      assert!(
         has(
            &errors,
            "territories `judah-a` and `judah-b` of group `kingdom-of-judah` overlap in time"
         ),
         "{errors:?}"
      );

      let (errors, _) =
         territories(&(entry("judah-a", "800 BCE", BOX) + &entry("judah-b", "800 BCE", BOX)));
      assert!(
         has(
            &errors,
            "`judah-a` and `judah-b` of group `kingdom-of-judah` overlap in time"
         ),
         "{errors:?}"
      );
      let (errors, _) =
         territories(&(entry("judah-a", "997-800 BCE", BOX) + &entry("judah-b", "800 BCE", BOX)));
      assert!(errors.is_empty(), "{errors:?}");
   }

   #[test]
   fn reports_open_ended_overlap_at_the_second_territory() {
      let first = entry("judah-early", "before 700 BCE", BOX);
      let second = entry("judah-late", "after 800 BCE", BOX);
      let (errors, _) = check(&[
         ("territories/early.toml", FileKind::Territories, &first),
         ("territories/late.toml", FileKind::Territories, &second),
      ]);
      assert_eq!(
         errors,
         [
            "territories/late.toml:2: territories `judah-early` and `judah-late` of group `kingdom-of-judah` overlap in time"
         ]
      );
   }

   #[test]
   fn needs_exactly_one_outline() {
      let (errors, _) = territories(&entry("judah-a", "997-607 BCE", ""));
      assert!(
         has(&errors, "territory `judah-a` needs `shape` or `points`"),
         "{errors:?}"
      );

      let (errors, _) = territories(&entry(
         "judah-a",
         "997-607 BCE",
         &format!("{BOX}shape = \"shapes/judah.geojson\"\n"),
      ));
      assert!(
         has(&errors, "territory `judah-a` has both `shape` and `points`"),
         "{errors:?}"
      );
   }

   #[test]
   fn rejects_bad_points_groups_and_within() {
      let (errors, _) = territories(&entry(
         "judah-a",
         "997-607 BCE",
         "points = [[34.6, 31.0], [35.5, 31.0]]\n",
      ));
      assert!(
         has(
            &errors,
            "territory `judah-a`: `points` needs at least 3 `[lon, lat]` pairs"
         ),
         "{errors:?}"
      );

      let (errors, _) = territories(&entry(
         "judah-a",
         "997-607 BCE",
         "points = [[34.6, 31.0], [35.5, 131.0], [35.5, 31.8]]\n",
      ));
      assert!(has(&errors, "lat 131 is out of range"), "{errors:?}");

      let (errors, _) = territories(
         &entry(
            "judah-a",
            "997-607 BCE",
            &format!("{BOX}within = [\"nowhere\", \"judah-a\"]\n"),
         )
         .replace("kingdom-of-judah", "jeremiah"),
      );
      assert!(
         has(&errors, "`jeremiah` is a person, not a group"),
         "{errors:?}"
      );
      assert!(has(&errors, "unknown territory `nowhere`"), "{errors:?}");
      assert!(
         has(&errors, "territory `judah-a` cannot be within itself"),
         "{errors:?}"
      );

      let (errors, _) = territories(
         &(entry(
            "judah-a",
            "997-800 BCE",
            &format!("{BOX}within = \"judah-b\"\n"),
         ) + &entry(
            "judah-b",
            "800-607 BCE",
            &format!("{BOX}within = \"judah-a\"\n"),
         )),
      );
      assert!(
         has(&errors, "territory `judah-a` is within itself"),
         "{errors:?}"
      );
   }

   #[test]
   fn warns_when_a_territory_is_outside_its_groups_dates() {
      let (_, warnings) = territories(&entry("judah-a", "1100-900 BCE", BOX));
      assert!(
         has(
            &warnings,
            "territory `judah-a` is outside the dates of group `kingdom-of-judah`"
         ),
         "{warnings:?}"
      );
   }

   const SQUARE: &str =
      r#"{"type":"Polygon","coordinates":[[[34.6,31.0],[35.5,31.0],[35.5,31.8],[34.6,31.0]]]}"#;

   fn with_shape(shape: &str, files: &[(&str, &str)]) -> (Vec<String>, Vec<String>) {
      let text = entry("judah-a", "997-607 BCE", &format!("shape = \"{shape}\"\n"));
      let mut sources = vec![(
         "territories/judah.toml",
         FileKind::Territories,
         text.as_str(),
      )];
      sources.extend(
         files
            .iter()
            .map(|(path, text)| (*path, FileKind::Shape, *text)),
      );
      check(&sources)
   }

   #[test]
   fn accepts_a_shape_file() {
      let (errors, warnings) = with_shape(
         "shapes/judah-997.geojson",
         &[("territories/shapes/judah-997.geojson", SQUARE)],
      );
      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");
   }

   #[test]
   fn rejects_missing_misplaced_and_broken_shapes() {
      let (errors, _) = with_shape("shapes/missing.geojson", &[]);
      assert!(
         has(
            &errors,
            "territory `judah-a`: shape file `shapes/missing.geojson` not found"
         ),
         "{errors:?}"
      );

      for path in [
         "../judah.geojson",
         "/tmp/judah.geojson",
         "shapes/a/b.geojson",
         "shapes/judah.json",
         "judah.geojson",
      ] {
         let (errors, _) = with_shape(path, &[]);
         assert!(
            has(&errors, "write it as `shapes/<name>.geojson`"),
            "{path}: {errors:?}"
         );
      }

      let (errors, _) = with_shape(
         "shapes/broken.geojson",
         &[(
            "territories/shapes/broken.geojson",
            "{\"type\":\"Point\",\"coordinates\":[35,31]}",
         )],
      );
      assert_eq!(errors.len(), 1, "{errors:?}");
      assert!(
         has(&errors, "territories/shapes/broken.geojson")
            && has(&errors, "expected a Polygon or MultiPolygon"),
         "{errors:?}"
      );
      assert!(
         !has(&errors, "not found"),
         "a broken file is reported once: {errors:?}"
      );
   }
}
