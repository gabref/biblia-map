use super::{Context, cascade};
use crate::{
   checklist::{
      self,
      csv::{self, Row},
   },
   compiled::{
      ChecklistCounts, ChecklistEntryKind, ChecklistItem, ChecklistList, ChecklistStatus,
      ChecklistsFile, LangText, Review,
   },
   index::{EntryKind, Resolved},
   raw::{ScalarList, Scope},
};
use std::collections::{BTreeMap, BTreeSet};

type ReviewState = (Review, Option<String>);

struct Candidate {
   review: ReviewState,
   list: &'static str,
   first_ref: Vec<crate::compiled::VerseRange>,
}

fn first_ref(ctx: &Context, refs: &ScalarList) -> Vec<crate::compiled::VerseRange> {
   ctx.refs(&ScalarList(refs.0.iter().take(1).cloned().collect()))
}

/// Keep article keys prefixed because an article and a timeline entry can share an id.
fn candidates(ctx: &Context) -> BTreeMap<String, Candidate> {
   let mut candidates = BTreeMap::new();
   macro_rules! collect_entries {
      ($ctx:ident, $field:ident, $list:literal $(, $refs:ident)?) => {
         for file in &ctx.parsed.$field {
            let defaults = (&file.data.defaults).into();
            for entry in &file.data.$field {
               candidates.insert(
                  entry.id.get_ref().clone(),
                  Candidate {
                     review: ctx.effective_review(&[entry.into(), defaults]),
                     list: $list,
                     first_ref: collect_entries!(@refs $ctx, entry $(, $refs)?),
                  },
               );
            }
         }
      };
      (@refs $ctx:ident, $entry:ident, $refs:ident) => { first_ref($ctx, &$entry.$refs) };
      (@refs $ctx:ident, $entry:ident) => { Vec::new() };
   }
   collect_entries!(ctx, regions, "regions");
   collect_entries!(ctx, places, "places", refs);
   collect_entries!(ctx, groups, "groups", refs);
   collect_entries!(ctx, territories, "territories");
   collect_entries!(ctx, people, "people", refs);
   collect_entries!(ctx, lineages, "lineages", refs);
   collect_entries!(ctx, events, "events", refs);
   collect_entries!(ctx, journeys, "journeys", refs);
   // What the Bible does not tell has a list of its own, not to stand among the Bible's entries.
   let mut elsewhere = |id: &str, scope: Option<Scope>, refs: &ScalarList| {
      if scope == Some(Scope::World) && refs.0.is_empty() {
         candidates.get_mut(id).unwrap().list = "world-history";
      }
   };
   for file in &ctx.parsed.events {
      for event in &file.data.events {
         let scope = event.scope.or(file.data.defaults.scope);
         elsewhere(event.id.get_ref(), scope, &event.refs);
      }
   }
   for file in &ctx.parsed.groups {
      for group in &file.data.groups {
         let scope = group.scope.or(file.data.defaults.scope);
         elsewhere(group.id.get_ref(), scope, &group.refs);
      }
   }
   for file in &ctx.parsed.places {
      for place in &file.data.places {
         elsewhere(place.id.get_ref(), file.data.defaults.scope, &place.refs);
      }
   }
   // The history of the Bible's text and of other ancient writings too.
   for event in ctx.parsed.events.iter().flat_map(|file| &file.data.events) {
      if event.text_kind.is_some() {
         candidates.get_mut(event.id.get_ref()).unwrap().list = "texts";
      }
   }
   for file in &ctx.parsed.prophecies {
      let defaults = (&file.data.defaults).into();
      for prophecy in &file.data.prophecies {
         let parent = prophecy.into();
         candidates.insert(
            prophecy.id.get_ref().clone(),
            Candidate {
               review: ctx.effective_review(&[parent, defaults]),
               list: "prophecies",
               first_ref: first_ref(ctx, &prophecy.refs),
            },
         );
         for f in &prophecy.fulfilments {
            candidates.insert(
               f.id.get_ref().clone(),
               Candidate {
                  review: ctx.effective_review(&[f.into(), parent, defaults]),
                  list: "fulfilments",
                  first_ref: first_ref(ctx, &f.refs),
               },
            );
         }
      }
   }
   for file in &ctx.parsed.articles {
      let article = &file.data;
      candidates.insert(
         format!("article:{}", article.id.get_ref()),
         Candidate {
            review: (
               article.review.unwrap_or_default(),
               article.reviewed_by.clone(),
            ),
            list: "articles",
            first_ref: first_ref(ctx, &article.refs),
         },
      );
   }
   candidates
}

fn optional(cell: String) -> Option<String> {
   (!cell.is_empty()).then_some(cell)
}

fn status(review: Option<&ReviewState>) -> (ChecklistStatus, Option<String>) {
   match review {
      Some((Review::Checked, by)) => (ChecklistStatus::Checked, by.clone()),
      Some((Review::Pending, _)) => (ChecklistStatus::Pending, None),
      None => (ChecklistStatus::Todo, None),
   }
}

fn item(
   ctx: &Context,
   candidates: &BTreeMap<String, Candidate>,
   chapters: &BTreeMap<String, ReviewState>,
   list: &str,
   row: Row,
) -> ChecklistItem {
   // The entry's own Italian name stands in where the list has none yet.
   let mut name_it = optional(row.name_it.clone());
   let (entry, entry_kind, review) = match checklist::covered(list, &row, ctx.index) {
      Resolved::Entry { id, kind, name, .. } => {
         name_it = name_it.or(name.it);
         let review = if kind == EntryKind::Chapter {
            &chapters[&id]
         } else {
            &candidates[&id].review
         };
         (
            Some(id),
            Some(ChecklistEntryKind::Entry(kind)),
            Some(review),
         )
      }
      Resolved::Article { .. } => (
         Some(row.entry.clone()),
         Some(ChecklistEntryKind::Article),
         Some(&candidates[&row.entry].review),
      ),
      _ => (None, None, None),
   };
   let (status, reviewed_by) = status(review);
   let first_ref = optional(row.first_ref).into_iter().collect();
   ChecklistItem {
      id: row.id,
      name: LangText {
         en: row.name_en,
         it: name_it,
         pt: optional(row.name_pt),
      },
      kind: optional(row.kind),
      first_ref: ctx.refs(&ScalarList(first_ref)),
      other_refs: ctx.refs(&ScalarList(row.other_refs)),
      what: optional(row.what),
      needs_check: row.needs_check == "yes",
      entry,
      entry_kind,
      status,
      reviewed_by,
   }
}

fn counts<'a>(items: impl IntoIterator<Item = &'a ChecklistItem>) -> ChecklistCounts {
   let mut counts = ChecklistCounts::default();
   let mut entries = BTreeSet::new();
   let mut checked = BTreeSet::new();
   for item in items {
      counts.total += 1;
      match item.status {
         ChecklistStatus::Todo => counts.todo += 1,
         ChecklistStatus::Pending => counts.pending += 1,
         ChecklistStatus::Checked => counts.checked += 1,
      }
      if let Some(id) = &item.entry {
         entries.insert(id);
         if item.status == ChecklistStatus::Checked {
            checked.insert(id);
         }
      }
   }
   counts.entries = entries.len();
   counts.entries_checked = checked.len();
   counts
}

pub(super) fn checklists(ctx: &Context) -> ChecklistsFile {
   let candidates = candidates(ctx);
   // Chapters can be linked by a CSV row, but are derived rather than authored entries.
   let chapters = cascade::chapters(ctx)
      .into_iter()
      .map(|chapter| (chapter.id, ctx.effective_review(&chapter.meta)))
      .collect();
   let mut lists = BTreeMap::<_, Vec<_>>::new();
   let mut linked = BTreeSet::new();
   for (path, text) in &ctx.parsed.checklists {
      let (rows, errors) = csv::rows(text);
      debug_assert!(errors.is_empty(), "validated checklist");
      let list = csv::list_name(path);
      let items = lists.entry(list.to_owned()).or_default();
      for row in rows {
         let item = item(ctx, &candidates, &chapters, list, row);
         linked.extend(item.entry.iter().cloned());
         items.push(item);
      }
   }
   for (id, candidate) in candidates {
      if linked.contains(&id) {
         continue;
      }
      let (name, entry_kind) = if let Some(slug) = id.strip_prefix("article:") {
         (
            ctx.index.article(slug).unwrap().title.clone(),
            ChecklistEntryKind::Article,
         )
      } else {
         let info = ctx.index.entry(&id).unwrap();
         (info.name.clone(), ChecklistEntryKind::Entry(info.kind))
      };
      let (status, reviewed_by) = status(Some(&candidate.review));
      lists
         .entry(candidate.list.to_owned())
         .or_default()
         .push(ChecklistItem {
            id: id.clone(),
            name,
            kind: None,
            first_ref: candidate.first_ref,
            other_refs: Vec::new(),
            what: None,
            needs_check: false,
            entry: Some(id),
            entry_kind: Some(entry_kind),
            status,
            reviewed_by,
         });
   }
   ChecklistsFile {
      counts: counts(lists.values().flatten()),
      lists: lists
         .into_iter()
         .map(|(list, items)| ChecklistList {
            list,
            counts: counts(&items),
            items,
         })
         .collect(),
   }
}
