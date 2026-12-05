//! Prophecy curves and their fulfilments, in source order for the selected set.
use std::collections::{BTreeMap, BTreeSet};

use super::{
   Context, MetaLayer, cascade,
   chapters::{bounds, prophecy_chapters},
   context::{Links, zone},
};
use crate::{compiled::*, raw};

struct FulfilmentIndex<'a> {
   events: BTreeMap<&'a str, &'a raw::Event>,
   extended_by: BTreeMap<&'a str, Vec<String>>,
}

impl<'a> FulfilmentIndex<'a> {
   fn new(ctx: &Context<'a>) -> Self {
      let events = ctx
         .parsed
         .events
         .iter()
         .flat_map(|f| &f.data.events)
         .map(|e| (e.id.get_ref().as_str(), e))
         .collect();
      let mut extended_by = BTreeMap::<_, Vec<_>>::new();
      for f in ctx
         .parsed
         .prophecies
         .iter()
         .flat_map(|file| &file.data.prophecies)
         .flat_map(|p| &p.fulfilments)
         .filter(|f| ctx.has(f.id.get_ref()))
      {
         if let Some(earlier) = f.extends.as_deref() {
            extended_by
               .entry(earlier)
               .or_default()
               .push(f.id.get_ref().clone());
         }
      }
      Self {
         events,
         extended_by,
      }
   }
}

fn zones(when: Option<&When>) -> (ZoneId, Option<ZoneId>) {
   let Some(when) = when else {
      return (ZoneId::Future, None);
   };
   let (start, end) = bounds(when);
   // Both outer bounds can be open, e.g. { from = "before 1870 CE" }.
   // In that case the qualifier's own year is the only anchor for the zone.
   let anchor = start
      .or(end)
      .or_else(|| match when {
         When::Span(s) => s
            .from
            .as_ref()
            .and_then(|i| i.hi)
            .or_else(|| s.to.as_ref().and_then(|i| i.lo)),
         When::Instant(_) => None,
      })
      .expect("validated date has a year");
   let first = zone(anchor);
   (first, end.map(zone).filter(|&last| last != first))
}

fn union(first: Vec<String>, second: Vec<String>) -> Vec<String> {
   let mut seen = BTreeSet::new();
   first
      .into_iter()
      .chain(second)
      .filter(|id| seen.insert(id.clone()))
      .collect()
}

// Only removals written on this fulfilment count. The linked event accounts for its own links.
fn participants(
   ctx: &Context,
   merged: Vec<&str>,
   given: &raw::ScalarList,
   links: &mut Links,
) -> Vec<String> {
   for id in given.iter() {
      if !ctx.has(id) {
         links.dropped += 1;
      }
   }
   merged
      .into_iter()
      .filter(|id| ctx.has(id))
      .map(str::to_owned)
      .collect()
}

fn fulfilment(
   ctx: &Context,
   index: &FulfilmentIndex,
   f: &raw::Fulfilment,
   parent: &[MetaLayer; 2],
   spoken: Option<&When>,
) -> Fulfilment {
   let mut links = Links::default();
   let event = f.event.as_deref().map(|id| index.events[id]);
   let when = event
      .map(|e| &e.when)
      .or(f.when.as_ref())
      .map(|w| ctx.when(w));
   let (zone, zone_end) = zones(when.as_ref());
   let before_writing = f.kind == FulfilmentKind::Type
      && when
         .as_ref()
         .and_then(|w| bounds(w).1)
         .zip(spoken.and_then(|w| bounds(w).0))
         .is_some_and(|(end, start)| end < start);

   let (own_regions, own_places) = ctx.where_(&f.region, &f.place, &mut links);
   let (event_regions, event_places) = event
      .map(|e| {
         ctx.where_(
            e.region.as_ref().unwrap_or(&raw::ScalarList::default()),
            &e.place,
            &mut Links::default(),
         )
      })
      .unwrap_or_default();
   let (people, groups) = ctx.fulfilment_people_groups(f);

   Fulfilment {
      id: f.id.get_ref().clone(),
      kind: f.kind,
      event: f.event.clone(),
      when,
      future: f.future.unwrap_or(false),
      order: f.order,
      zone,
      zone_end,
      before_writing,
      extends: ctx.optional(f.extends.as_deref(), &mut links),
      extended_by: index
         .extended_by
         .get(f.id.get_ref().as_str())
         .cloned()
         .unwrap_or_default(),
      label: f.label.as_ref().map(|l| ctx.text(l)),
      people: participants(ctx, people, &f.people, &mut links),
      groups: participants(ctx, groups, &f.groups, &mut links),
      regions: union(own_regions, event_regions),
      places: union(own_places, event_places),
      refs: ctx.refs(&f.refs),
      meta: ctx.meta(&[f.into(), parent[0], parent[1]], &links),
   }
}

pub(super) fn prophecies(ctx: &Context) -> Vec<Prophecy> {
   let chapter_dates: BTreeMap<_, _> = cascade::chapters(ctx)
      .into_iter()
      .map(|c| (c.id, c.written))
      .collect();
   let index = FulfilmentIndex::new(ctx);
   let mut rows = Vec::new();
   for file in &ctx.parsed.prophecies {
      for p in file
         .data
         .prophecies
         .iter()
         .filter(|p| ctx.has(p.id.get_ref()))
      {
         let chapters = prophecy_chapters(ctx, p);
         let date = if let Some(w) = &p.spoken {
            Some((ctx.when(w), SpokenFrom::Prophecy))
         } else {
            chapter_dates[&chapters[0]].as_ref().map(|(w, origin)| {
               let origin = match origin {
                  WrittenFrom::Chapter => SpokenFrom::Chapter,
                  WrittenFrom::Composed => SpokenFrom::Composed,
                  WrittenFrom::Book => SpokenFrom::Book,
               };
               (w.clone(), origin)
            })
         };
         let (spoken, spoken_from) = date.unzip();
         let chain = [p.into(), MetaLayer::defaults(&file.data.defaults)];
         let fulfilments = p
            .fulfilments
            .iter()
            .filter(|f| ctx.has(f.id.get_ref()))
            .map(|f| fulfilment(ctx, &index, f, &chain, spoken.as_ref()))
            .collect();
         let mut links = Links::default();
         let (regions, places) = ctx.where_(&p.region, &p.place, &mut links);
         rows.push(Prophecy {
            id: p.id.get_ref().clone(),
            title: ctx.text(&p.title),
            refs: ctx.refs(&p.refs),
            chapters,
            spoken,
            spoken_from,
            by: ctx.list(p.by.iter(), &mut links),
            regions,
            places,
            importance: p.importance.unwrap_or_default(),
            tags: p.tags.0.clone(),
            fulfilments,
            meta: ctx.meta(&chain, &links),
         });
      }
   }
   rows
}
