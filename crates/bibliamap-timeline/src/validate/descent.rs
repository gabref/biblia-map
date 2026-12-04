use std::collections::HashSet;

use super::{At, Checker, Meta, Src, raw};

impl Checker {
   fn descends_from(&self, person: &str, ancestor: &str, with_ancestors: bool) -> bool {
      let mut pending = vec![person];
      let mut visited = HashSet::new();
      while let Some(current) = pending.pop() {
         if !visited.insert(current) {
            continue;
         }
         let parents = self.parents_of.get(current);
         let ancestors = if with_ancestors {
            self.ancestors_of.get(current)
         } else {
            None
         };
         for next in parents.into_iter().chain(ancestors).flatten() {
            if next == ancestor {
               return true;
            }
            pending.push(next);
         }
      }
      false
   }
}

pub(super) fn check_descent(checker: &mut Checker, at: At, person: &raw::Person, meta: Meta) {
   let id = person.id.get_ref();
   let ancestors = person
      .ancestors
      .iter()
      .map(|ancestor| ancestor.person.as_str());
   let mut others = Vec::new();
   for relative in person.parents.ids().chain(ancestors) {
      if relative == id {
         checker.error(at, format!("`{id}` cannot be related to itself"));
      } else {
         checker.check_id(relative, "person", at);
         others.push(relative);
      }
   }

   // A direct self-link is reported above; a cycle is a way back through someone else.
   if others
      .iter()
      .any(|relative| checker.descends_from(relative, id, true))
   {
      checker.error(at, format!("`{id}` is its own ancestor"));
   }
   for parent in &person.parents.0 {
      if let raw::Parent::Obj(parent) = parent {
         checker.check_optional_text(&parent.label, "parent label", at);
         checker.check_meta(
            meta,
            parent.confidence,
            &parent.sources,
            false,
            "parent",
            at,
         );
      }
   }
   for ancestor in &person.ancestors {
      checker.check_optional_text(&ancestor.label, "ancestor label", at);
      checker.check_meta(
         meta,
         ancestor.confidence,
         &ancestor.sources,
         false,
         "ancestor",
         at,
      );
      checker.check_refs(&ancestor.refs, at);
      let ancestor = &ancestor.person;
      if checker.descends_from(id, ancestor, false) {
         checker.warn(
            at,
            format!(
               "`{id}`: `{ancestor}` is already reached through `parents`; drop it from `ancestors`"
            ),
         );
      }
   }
}

pub(super) fn check_lineage(
   checker: &mut Checker,
   src: Src,
   lineage: &raw::Lineage,
   defaults: Meta,
) {
   let at = src.at(&lineage.id);
   let what = format!("lineage `{}`", lineage.id.get_ref());
   checker.check_text(&lineage.title, &format!("{what} title"), at);
   checker.check_meta(
      defaults,
      lineage.confidence,
      &lineage.sources,
      true,
      &what,
      at,
   );
   checker.check_refs(&lineage.refs, at);

   let chain: Vec<_> = std::iter::once(lineage.from.as_str())
      .chain(lineage.through.iter())
      .chain(std::iter::once(lineage.to.as_str()))
      .collect();
   let mut valid = true;
   for person in &chain {
      valid &= checker.check_id(person, "person", at);
   }
   if !valid {
      return;
   }
   for &[from, to] in chain.array_windows() {
      if !checker.descends_from(to, from, true) {
         checker.error(
            at,
            format!("{what}: no way from `{from}` to `{to}` over `parents` and `ancestors`"),
         );
         return;
      }
   }
}

#[cfg(test)]
mod tests {
   use super::super::tests::{check, has};
   use crate::FileKind;

   pub(in crate::validate) const FAMILY: &str = r#"
[[people]]
id = "david"
name = { en = "David", it = "Davide" }

[[people]]
id = "solomon"
name = { en = "Solomon", it = "Salomone" }
parents = "david"

[[people]]
id = "mary"
name = { en = "Mary", it = "Maria" }

[[people]]
id = "joseph"
name = { en = "Joseph", it = "Giuseppe" }
ancestors = [{ person = "solomon", kind = "blood", refs = "Matt 1:6-16" }]

[[people]]
id = "jesus"
name = { en = "Jesus", it = "Gesù" }
parents = ["mary", { person = "joseph", kind = "legal" }]
"#;

   fn people(text: &str) -> (Vec<String>, Vec<String>) {
      check(&[("people/family.toml", FileKind::People, text)])
   }

   #[test]
   fn accepts_parents_with_a_kind_and_the_single_string_form() {
      let (errors, warnings) = people(FAMILY);
      assert!(errors.is_empty(), "{errors:?}");
      assert!(!has(&warnings, "ancestors"), "{warnings:?}");
   }

   #[test]
   fn rejects_unknown_self_and_misspelt_descent() {
      let (errors, _) = people(
         r#"
[[people]]
id = "a"
name = { en = "A", it = "A" }
parents = [{ person = "nobody", kind = "legal" }]
ancestors = [{ person = "a" }, { person = "jerusalem" }]
"#,
      );
      assert!(has(&errors, "unknown person `nobody`"), "{errors:?}");
      assert!(
         has(&errors, "`a` cannot be related to itself"),
         "{errors:?}"
      );
      assert!(
         has(&errors, "`jerusalem` is a place, not a person"),
         "{errors:?}"
      );

      let (errors, _) = people(
         "[[people]]\nid = \"a\"\nname = { en = \"A\", it = \"A\" }\nparents = [{ person = \"jeremiah\", kind = \"step\" }]\n",
      );
      assert!(has(&errors, "unknown variant `step`"), "{errors:?}");
   }

   #[test]
   fn reports_a_self_parent_once() {
      for relation in ["parents = [\"a\"]", "ancestors = [{ person = \"a\" }]"] {
         let (errors, _) = people(&format!(
            "[[people]]\nid = \"a\"\nname = {{ en = \"A\", it = \"A\" }}\n{relation}\n"
         ));
         assert_eq!(
            errors,
            ["people/family.toml:2: `a` cannot be related to itself"],
            "{relation}"
         );
      }

      // A self-link does not hide a cycle through someone else.
      let (errors, _) = people(
         r#"
[[people]]
id = "a"
name = { en = "A", it = "A" }
parents = ["a", "b"]

[[people]]
id = "b"
name = { en = "B", it = "B" }
parents = ["b", "a"]
"#,
      );
      for id in ["a", "b"] {
         assert!(
            has(&errors, &format!("`{id}` cannot be related to itself")),
            "{errors:?}"
         );
         assert!(
            has(&errors, &format!("`{id}` is its own ancestor")),
            "{errors:?}"
         );
      }
   }

   #[test]
   fn reports_a_parent_cycle_without_hanging() {
      let (errors, _) = people(
         r#"
[[people]]
id = "a"
name = { en = "A", it = "A" }
parents = ["b"]

[[people]]
id = "b"
name = { en = "B", it = "B" }
parents = ["a"]
"#,
      );
      assert!(has(&errors, "`a` is its own ancestor"), "{errors:?}");
   }

   #[test]
   fn warns_when_an_ancestor_is_already_reached_through_parents() {
      let (_, warnings) = people(
         r#"
[[people]]
id = "david"
name = { en = "David", it = "Davide" }

[[people]]
id = "solomon"
name = { en = "Solomon", it = "Salomone" }
parents = ["david"]

[[people]]
id = "rehoboam"
name = { en = "Rehoboam", it = "Roboamo" }
parents = ["solomon"]
ancestors = [{ person = "david" }]
"#,
      );
      assert!(
         has(
            &warnings,
            "`rehoboam`: `david` is already reached through `parents`"
         ),
         "{warnings:?}"
      );
   }

   fn lineage(body: &str) -> (Vec<String>, Vec<String>) {
      let text = format!(
         "[[lineages]]\nid = \"messiah-matthew\"\ntitle = {{ en = \"Line of the Messiah\", it = \"Linea del Messia\" }}\nrefs = [\"Matt 1:1-17\"]\n{body}"
      );
      check(&[
         ("people/family.toml", FileKind::People, FAMILY),
         ("lineages/lineages.toml", FileKind::Lineages, &text),
      ])
   }

   #[test]
   fn accepts_a_lineage_over_parents_and_ancestors() {
      let (errors, _) =
         lineage("from = \"david\"\nto = \"jesus\"\nthrough = [\"solomon\", \"joseph\"]\n");
      assert!(errors.is_empty(), "{errors:?}");
   }

   #[test]
   fn rejects_a_lineage_with_no_way() {
      let (errors, _) = lineage("from = \"david\"\nto = \"jesus\"\nthrough = [\"mary\"]\n");
      assert!(
         has(
            &errors,
            "lineage `messiah-matthew`: no way from `david` to `mary`"
         ),
         "{errors:?}"
      );

      // `through` is written from the ancestor down.
      let (errors, _) =
         lineage("from = \"david\"\nto = \"jesus\"\nthrough = [\"joseph\", \"solomon\"]\n");
      assert!(
         has(&errors, "no way from `joseph` to `solomon`"),
         "{errors:?}"
      );
   }

   #[test]
   fn rejects_unknown_people_in_a_lineage() {
      let (errors, _) = lineage("from = \"nobody\"\nto = \"jesus\"\n");
      assert!(has(&errors, "unknown person `nobody`"), "{errors:?}");
   }
}
