use super::{Context, cascade};
use crate::{
   checklist::csv::{self, Row},
   compiled::{
      ChecklistCounts, ChecklistEntryKind, ChecklistItem, ChecklistList, ChecklistStatus,
      ChecklistsFile, LangText, Review,
   },
   index::Resolved,
   raw::ScalarList,
};
use std::collections::BTreeMap;

type Reviews = BTreeMap<String, (Review, Option<String>)>;

/// Keep article keys prefixed because an article and a timeline entry can share an id.
fn reviews(ctx: &Context) -> Reviews {
   let mut reviews = BTreeMap::new();
   macro_rules! collect_entries {
      ($field:ident) => {
         for file in &ctx.parsed.$field {
            let defaults = (&file.data.defaults).into();
            for entry in &file.data.$field {
               reviews.insert(
                  entry.id.get_ref().clone(),
                  ctx.effective_review(&[entry.into(), defaults]),
               );
            }
         }
      };
   }
   collect_entries!(regions);
   collect_entries!(places);
   collect_entries!(groups);
   collect_entries!(territories);
   collect_entries!(people);
   collect_entries!(lineages);
   collect_entries!(events);
   collect_entries!(journeys);
   for file in &ctx.parsed.prophecies {
      let defaults = (&file.data.defaults).into();
      for prophecy in &file.data.prophecies {
         let parent = prophecy.into();
         reviews.insert(
            prophecy.id.get_ref().clone(),
            ctx.effective_review(&[parent, defaults]),
         );
         for f in &prophecy.fulfilments {
            reviews.insert(
               f.id.get_ref().clone(),
               ctx.effective_review(&[f.into(), parent, defaults]),
            );
         }
      }
   }
   for chapter in cascade::chapters(ctx) {
      reviews.insert(chapter.id, ctx.effective_review(&chapter.meta));
   }
   for file in &ctx.parsed.articles {
      let article = &file.data;
      reviews.insert(
         format!("article:{}", article.id.get_ref()),
         (
            article.review.unwrap_or_default(),
            article.reviewed_by.clone(),
         ),
      );
   }
   reviews
}

fn optional(cell: String) -> Option<String> {
   (!cell.is_empty()).then_some(cell)
}

fn item(ctx: &Context, reviews: &Reviews, row: Row) -> ChecklistItem {
   let target = if row.entry.is_empty() {
      &row.id
   } else {
      &row.entry
   };
   let (entry, entry_kind, review) = match ctx.index.resolve_ref(target) {
      Resolved::Entry { id, kind, .. } => {
         let review = &reviews[&id];
         (
            Some(id),
            Some(ChecklistEntryKind::Entry(kind)),
            Some(review),
         )
      }
      Resolved::Article { id } => (
         Some(id),
         Some(ChecklistEntryKind::Article),
         Some(&reviews[target]),
      ),
      _ => (None, None, None),
   };
   let (status, reviewed_by) = match review {
      Some((Review::Checked, by)) => (ChecklistStatus::Checked, by.clone()),
      Some((Review::Pending, _)) => (ChecklistStatus::Pending, None),
      None => (ChecklistStatus::Todo, None),
   };
   let first_ref = optional(row.first_ref).into_iter().collect();
   ChecklistItem {
      id: row.id,
      name: LangText {
         en: row.name_en,
         it: optional(row.name_it),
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

impl ChecklistCounts {
   fn count(&mut self, status: ChecklistStatus) {
      self.total += 1;
      match status {
         ChecklistStatus::Todo => self.todo += 1,
         ChecklistStatus::Pending => self.pending += 1,
         ChecklistStatus::Checked => self.checked += 1,
      }
   }
}

pub(super) fn checklists(ctx: &Context) -> ChecklistsFile {
   let mut output = ChecklistsFile::default();
   if ctx.parsed.checklists.is_empty() {
      return output;
   }
   let reviews = reviews(ctx);
   for (path, text) in &ctx.parsed.checklists {
      let (rows, errors) = csv::rows(text);
      debug_assert!(errors.is_empty(), "validated checklist");
      let items: Vec<_> = rows
         .into_iter()
         .map(|row| item(ctx, &reviews, row))
         .collect();
      let mut counts = ChecklistCounts::default();
      for item in &items {
         counts.count(item.status);
         output.counts.count(item.status);
      }
      output.lists.push(ChecklistList {
         list: csv::list_name(path).to_owned(),
         counts,
         items,
      });
   }
   output.lists.sort_by(|a, b| a.list.cmp(&b.list));
   output
}
