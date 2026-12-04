use std::collections::HashSet;

use super::{Checker, Meta, Src, bounds, is_outside, raw};

pub(super) fn check_journey(
   checker: &mut Checker,
   src: Src,
   journey: &raw::Journey,
   defaults: Meta,
) {
   let at = src.at(&journey.id);
   let what = format!("journey `{}`", journey.id.get_ref());
   checker.check_text(&journey.title, &format!("{what} title"), at);
   let meta = checker.check_meta(
      defaults,
      journey.confidence,
      &journey.sources,
      true,
      &what,
      at,
   );
   let when = checker.check_when(&journey.when, "when", at, meta);
   checker.check_refs(&journey.refs, at);
   checker.check_color(&journey.color, at);
   checker.check_ids(&journey.people, "person", at);
   if journey.people.is_empty() {
      checker.error(at, format!("{what} needs at least one person"));
   }
   if journey.legs.is_empty() {
      checker.error(at, format!("{what} needs at least one leg"));
   }

   let mut previous_end = None;
   for (index, leg) in journey.legs.iter().enumerate() {
      let n = index + 1;
      let leg_what = format!("{what} leg {n}");
      if let Some(end) = previous_end
         && end != leg.from
      {
         checker.warn(
            at,
            format!(
               "{leg_what} starts at `{}` but leg {index} ended at `{end}`",
               leg.from
            ),
         );
      }
      previous_end = Some(leg.to.as_str());

      let mut warned = HashSet::new();
      for place in [leg.from.as_str(), leg.to.as_str()]
         .into_iter()
         .chain(leg.via.iter())
      {
         if checker.check_id(place, "place", at)
            && !checker.located.contains(place)
            && warned.insert(place)
         {
            checker.warn(
               at,
               format!("{leg_what}: place `{place}` has no coordinates"),
            );
         }
      }
      if leg.from == leg.to {
         checker.error(at, format!("{leg_what} goes from `{}` to itself", leg.from));
      }
      if leg.days == Some(0) {
         checker.error(at, format!("{leg_what}: `days` must be at least 1"));
      }

      if let Some(people) = &leg.people {
         checker.check_ids(people, "person", at);
      }
      checker.check_refs(&leg.refs, at);
      checker.check_optional_text(&leg.label, "leg label", at);
      let leg_meta = checker.check_meta(meta, leg.confidence, &leg.sources, false, "leg", at);
      if let Some(date) = &leg.when
         && let Some(leg_when) = checker.check_when(date, "leg when", at, leg_meta)
         && let Some(journey_when) = &when
         && is_outside(bounds(&leg_when), bounds(journey_when))
      {
         checker.warn(at, format!("{leg_what} is dated outside the journey"));
      }
      if let Some(route) = &leg.route {
         checker.check_meta(
            leg_meta,
            route.confidence,
            &route.sources,
            false,
            "route",
            at,
         );
         if route.points.is_empty() {
            checker.error(
               at,
               format!("{leg_what}: `route` needs at least one `[lon, lat]` point"),
            );
         }
         for &[lon, lat] in &route.points {
            checker.check_coordinates(Some(lat), Some(lon), at);
         }
      }
   }
}

#[cfg(test)]
mod tests {
   use super::super::tests::{check, has};
   use crate::FileKind;

   /// Two more places: one with coordinates, one without.
   const PLACES: &str = r#"
[[places]]
id = "bethlehem"
name = { en = "Bethlehem", it = "Betlemme" }
region = "judah"
lat = 31.70
lon = 35.20

[[places]]
id = "mizpah"
name = { en = "Mizpah", it = "Mizpa" }
region = "judah"
"#;

   fn journey(body: &str) -> (Vec<String>, Vec<String>) {
      let text = format!(
         "[[journeys]]\nid = \"to-bethlehem\"\ntitle = {{ en = \"To Bethlehem\", it = \"Verso Betlemme\" }}\n{body}"
      );
      check(&[
         ("places/more.toml", FileKind::Places, PLACES),
         ("journeys/judah.toml", FileKind::Journeys, &text),
      ])
   }

   const HEAD: &str =
      "people = [\"jeremiah\"]\nwhen = \"620-618 BCE\"\ncolor = \"c3\"\nrefs = [\"Jer 37:12\"]\n";

   #[test]
   fn accepts_a_journey_with_legs() {
      let (errors, warnings) = journey(&format!(
         "{HEAD}\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"bethlehem\"\nby = \"land\"\ndays = 1\nwhen = \"620 BCE\"\n\n[[journeys.legs]]\nfrom = \"bethlehem\"\nto = \"jerusalem\"\nby = \"unknown\"\nvia = [\"bethlehem\"]\npeople = [\"jeremiah\"]\nroute = {{ points = [[35.21, 31.72], [35.24, 31.75]], confidence = \"low\", notes = \"Along the ridge road.\" }}\n"
      ));
      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");
   }

   #[test]
   fn rejects_broken_journeys() {
      let leg = "\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"bethlehem\"\nby = \"land\"\n";

      let (errors, _) = journey(&format!("people = []\nwhen = \"620 BCE\"\n{leg}"));
      assert!(
         has(&errors, "journey `to-bethlehem` needs at least one person"),
         "{errors:?}"
      );

      let (errors, _) = journey(HEAD);
      assert!(
         has(&errors, "journey `to-bethlehem` needs at least one leg"),
         "{errors:?}"
      );

      let (errors, _) = journey(&format!(
         "{HEAD}\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"atlantis\"\nby = \"sea\"\nvia = [\"judah\"]\npeople = [\"nobody\"]\n"
      ));
      assert!(has(&errors, "unknown place `atlantis`"), "{errors:?}");
      assert!(
         has(&errors, "`judah` is a region, not a place"),
         "{errors:?}"
      );
      assert!(has(&errors, "unknown person `nobody`"), "{errors:?}");

      let (errors, _) = journey(&format!(
         "{HEAD}\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"jerusalem\"\nby = \"land\"\n"
      ));
      assert!(
         has(&errors, "leg 1 goes from `jerusalem` to itself"),
         "{errors:?}"
      );

      let (errors, _) = journey(&format!("{HEAD}{leg}days = 0\n"));
      assert!(
         has(&errors, "leg 1: `days` must be at least 1"),
         "{errors:?}"
      );

      let (errors, _) = journey(&format!("{HEAD}{leg}route = {{ points = [] }}\n"));
      assert!(
         has(
            &errors,
            "leg 1: `route` needs at least one `[lon, lat]` point"
         ),
         "{errors:?}"
      );

      let (errors, _) = journey(&format!(
         "{HEAD}{leg}route = {{ points = [[35.2, 131.7]] }}\n"
      ));
      assert!(has(&errors, "lat 131.7 is out of range"), "{errors:?}");

      // A route is a list of points, not of places.
      let (errors, _) = journey(&format!(
         "{HEAD}{leg}route = {{ points = [\"bethlehem\"] }}\n"
      ));
      assert!(!errors.is_empty());

      let (errors, _) = journey(&format!(
         "{HEAD}\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"bethlehem\"\nby = \"camel\"\n"
      ));
      assert!(has(&errors, "unknown variant `camel`"), "{errors:?}");

      let (errors, _) = journey(&format!(
         "people = [\"jeremiah\"]\nwhen = \"620 BCE\"\ncolor = \"blue\"\n{leg}"
      ));
      assert!(has(&errors, "unknown colour `blue`"), "{errors:?}");
   }

   #[test]
   fn warns_about_gaps_missing_coordinates_and_stray_dates() {
      let (_, warnings) = journey(&format!(
         "{HEAD}\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"bethlehem\"\nby = \"land\"\n\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"mizpah\"\nby = \"land\"\nwhen = \"600 BCE\"\n"
      ));
      assert!(
         has(
            &warnings,
            "journey `to-bethlehem` leg 2 starts at `jerusalem` but leg 1 ended at `bethlehem`"
         ),
         "{warnings:?}"
      );
      assert!(
         has(
            &warnings,
            "journey `to-bethlehem` leg 2: place `mizpah` has no coordinates"
         ),
         "{warnings:?}"
      );
      assert!(
         has(
            &warnings,
            "journey `to-bethlehem` leg 2 is dated outside the journey"
         ),
         "{warnings:?}"
      );
   }

   #[test]
   fn warns_once_per_unlocated_place_on_each_leg() {
      let (errors, warnings) = journey(&format!(
         r#"{HEAD}
[[journeys.legs]]
from = "jerusalem"
to = "mizpah"
via = ["mizpah", "mizpah"]
by = "land"

[[journeys.legs]]
from = "mizpah"
to = "bethlehem"
by = "land"
"#
      ));
      assert!(errors.is_empty(), "{errors:?}");
      assert_eq!(warnings.len(), 2, "{warnings:?}");
      for n in 1..=2 {
         assert!(
            has(
               &warnings,
               &format!("leg {n}: place `mizpah` has no coordinates")
            ),
            "{warnings:?}"
         );
      }
   }
}
