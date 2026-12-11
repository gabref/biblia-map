use super::{At, Checker, Parsed, is_kebab_case};
use crate::{
   bible_ref::parse_ref,
   checklist::csv,
   index::{Index, Resolved},
};
use std::collections::{BTreeMap, BTreeSet};

pub(super) fn check_checklists(checker: &mut Checker, parsed: &Parsed, index: &Index) {
   let mut linked = BTreeSet::new();
   let mut mismatches = Vec::new();
   for (path, text) in &parsed.checklists {
      let name = csv::list_name(path);
      if !is_kebab_case(name) {
         checker.error(
            At { path, line: 0 },
            format!("list name `{name}` is not kebab-case"),
         );
      }
      let (rows, errors) = csv::rows(text);
      for (line, message) in errors {
         checker.error(At { path, line }, message);
      }
      checker.report.stats.checklist_items += rows.len();
      let mut seen = BTreeMap::new();
      for row in &rows {
         let at = At {
            path,
            line: row.line,
         };
         let id = row.id.as_str();
         if !is_kebab_case(id) {
            checker.error(at, format!("`{id}` is not kebab-case"));
         }
         let first = seen.entry(id).or_insert(at.line);
         if *first != at.line {
            checker.error(at, format!("`{id}` is already listed at line {first}"));
         }
         if row.name_en.trim().is_empty() {
            checker.error(at, "`name_en` is empty");
         }
         for reference in std::iter::once(&row.first_ref)
            .filter(|r| !r.is_empty())
            .chain(&row.other_refs)
         {
            if let Err(message) = parse_ref(reference) {
               checker.error(at, format!("bad Bible reference: {message}"));
            }
         }
         if !matches!(row.needs_check.as_str(), "" | "yes") {
            checker.error(at, "`needs_check` is `yes` or empty");
         }
         let entry = &row.entry;
         let target = if entry.is_empty() { id } else { entry };
         let resolved = index.resolve_ref(target);
         let linked_id = match &resolved {
            Resolved::Entry { id, .. } => Some(id.as_str()),
            Resolved::Article { .. } => Some(target),
            _ => None,
         };
         if let Some(linked_id) = linked_id {
            linked.insert(linked_id.to_owned());
            if linked_id != id && index.entry(id).is_some() {
               mismatches.push((at, row.id.clone(), linked_id.to_owned()));
            }
         }
         if !entry.is_empty() {
            match resolved {
               Resolved::Entry {
                  id,
                  former: Some(old),
                  ..
               } => checker.warn(
                  at,
                  format!("`entry` uses the former id `{old}`: write `{id}`"),
               ),
               Resolved::Unknown => {
                  if let Some(id) = entry.strip_prefix("article:") {
                     checker.error(at, format!("unknown article `{id}`"));
                  } else {
                     checker.error(at, format!("unknown entry `{entry}`"));
                  }
               }
               _ => {}
            }
         }
      }
   }
   for (at, id, target) in mismatches {
      if !linked.contains(&id) {
         checker.warn(
            at,
            format!("row `{id}` links to `{target}` but no checklist row links to entry `{id}`"),
         );
      }
   }
}
