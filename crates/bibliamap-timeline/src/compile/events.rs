use std::collections::BTreeMap;

use super::{Context, context::Links};
use crate::{
   compiled::{Event, Scope},
   raw::ScalarList,
};

pub(super) fn events(ctx: &Context) -> Vec<Event> {
   let mut events = Vec::new();
   let mut parts = BTreeMap::<String, Vec<String>>::new();
   let mut found_by = BTreeMap::<String, Vec<String>>::new();
   let no_regions = ScalarList::default();
   for file in &ctx.parsed.events {
      let defaults = &file.data.defaults;
      for event in &file.data.events {
         let id = event.id.get_ref();
         if !ctx.has(id) {
            continue;
         }
         let mut links = Links::default();
         let (regions, places) = ctx.where_(
            event.region.as_ref().unwrap_or(&no_regions),
            &event.place,
            &mut links,
         );
         let people = ctx.list(event.people.iter(), &mut links);
         let groups = ctx.list(event.groups.iter(), &mut links);
         let part_of = ctx.optional(event.part_of.as_deref(), &mut links);
         if let Some(parent) = &part_of {
            parts.entry(parent.clone()).or_default().push(id.clone());
         }
         let finds = ctx.list(event.finds.iter(), &mut links);
         for text in &finds {
            found_by.entry(text.clone()).or_default().push(id.clone());
         }
         let scope = event.scope.or(defaults.scope).unwrap_or_default();
         let color = match (scope, groups.first()) {
            (Scope::World, Some(group)) => Some(ctx.group_color(group)),
            _ => regions
               .first()
               .map(|region| ctx.region_color(ctx.top_region(region))),
         };
         events.push(Event {
            id: id.clone(),
            title: ctx.text(&event.title),
            kind: event.kind,
            short: event.short.as_ref().map(|text| ctx.text(text)),
            scope,
            importance: event.importance.unwrap_or_default(),
            when: ctx.when(&event.when),
            regions,
            places,
            people,
            groups,
            part_of,
            parts: Vec::new(),
            color,
            refs: ctx.refs(&event.refs),
            tags: event.tags.0.clone(),
            summary: event.summary.as_ref().map(|text| ctx.text(text)),
            text_kind: event.text_kind,
            finds,
            found_by: Vec::new(),
            meta: ctx.meta(&[event.into(), defaults.into()], &links),
         });
      }
   }
   for event in &mut events {
      event.parts = parts.remove(&event.id).unwrap_or_default();
      event.found_by = found_by.remove(&event.id).unwrap_or_default();
   }
   events
}
