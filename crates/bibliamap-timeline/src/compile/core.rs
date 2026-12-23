use std::collections::BTreeMap;

use super::{Context, chapters::bounds, context::Links};
use crate::{
   compiled::{Group, Place, PlaceEnded, PlaceToday, Region, Scope},
   raw::{ScalarList, StrOr},
};

pub(super) fn regions(ctx: &Context) -> Vec<Region> {
   let mut regions = Vec::new();
   for file in &ctx.parsed.regions {
      for region in &file.data.regions {
         let id = region.id.get_ref();
         regions.push(Region {
            id: id.clone(),
            name: ctx.text(&region.name),
            short: region.short.as_ref().map(|text| ctx.text(text)),
            aliases: region.aliases.0.clone(),
            parent: region.parent.clone(),
            top: ctx.top_region(id).to_owned(),
            color: ctx.region_color(id),
            lat: region.lat,
            lon: region.lon,
            meta: ctx.meta(
               &[region.into(), (&file.data.defaults).into()],
               &Links::default(),
            ),
         });
      }
   }
   regions
}

pub(super) fn groups(ctx: &Context) -> Vec<Group> {
   let mut groups = Vec::new();
   for file in &ctx.parsed.groups {
      let defaults = &file.data.defaults;
      for group in &file.data.groups {
         let id = group.id.get_ref();
         if !ctx.has(id) {
            continue;
         }
         let mut links = Links::default();
         let (regions, places) = ctx.where_(&group.region, &group.place, &mut links);
         groups.push(Group {
            id: id.clone(),
            name: ctx.text(&group.name),
            short: group.short.as_ref().map(|text| ctx.text(text)),
            aliases: group.aliases.0.clone(),
            kind: group.kind,
            scope: group.scope.or(defaults.scope).unwrap_or_default(),
            importance: group.importance.unwrap_or_default(),
            parent: ctx.optional(group.parent.as_deref(), &mut links),
            when: group.when.as_ref().map(|when| ctx.when(when)),
            regions,
            places,
            color: ctx.group_color(id),
            territories: ctx
               .territories_of(id)
               .into_iter()
               .map(|t| t.id.get_ref().clone())
               .collect(),
            refs: ctx.refs(&group.refs),
            tags: group.tags.0.clone(),
            meta: ctx.meta(&[group.into(), defaults.into()], &links),
         });
      }
   }
   groups
}

/// First and last year of the events and groups at each place, `None` = open. Checked or not: it only tells the map when
/// to draw a place of world history.
fn years_told(ctx: &Context) -> BTreeMap<String, [Option<i32>; 2]> {
   let events = ctx.parsed.events.iter().flat_map(|file| &file.data.events);
   let groups = ctx.parsed.groups.iter().flat_map(|file| &file.data.groups);
   let mut years = BTreeMap::<String, [Option<i32>; 2]>::new();
   for (places, when) in events
      .map(|event| (&event.place, Some(&event.when)))
      .chain(groups.map(|group| (&group.place, group.when.as_ref())))
   {
      let Some(when) = when else { continue };
      let (from, to) = bounds(&ctx.when(when));
      for place in places.iter() {
         let [first, last] = years.entry(place.to_owned()).or_insert([from, to]);
         *first = (*first).min(from);
         *last = last.zip(to).map(|(a, b)| a.max(b));
      }
   }
   years
}

pub(super) fn places(ctx: &Context) -> Vec<Place> {
   let mut places = Vec::new();
   let told = years_told(ctx);
   for file in &ctx.parsed.places {
      let world = file.data.defaults.scope == Some(Scope::World);
      for place in &file.data.places {
         let id = place.id.get_ref();
         if !ctx.has(id) {
            continue;
         }
         let mut links = Links::default();
         let ended = place.ended.as_ref().and_then(|ended| match ended {
            StrOr::Str(id) => ctx
               .optional(Some(id), &mut links)
               .map(|event| PlaceEnded::Event { event }),
            StrOr::Obj(_) => Some(PlaceEnded::Text {
               text: ctx.text(ended),
            }),
         });
         places.push(Place {
            id: id.clone(),
            name: ctx.text(&place.name),
            aliases: place.aliases.0.clone(),
            kind: place.kind,
            region: place.region.clone(),
            lat: place.lat,
            lon: place.lon,
            when: place.when.as_ref().map(|when| ctx.when(when)),
            known: (world && place.when.is_none())
               .then(|| told.get(id).copied())
               .flatten(),
            ended,
            today: place.today.as_ref().map(|today| PlaceToday {
               name: today.name.as_ref().map(|name| ctx.text(name)),
               state: today.state,
            }),
            importance: place.importance.unwrap_or_default(),
            refs: ctx.refs(&place.refs),
            meta: ctx.meta(&[place.into(), (&file.data.defaults).into()], &links),
         });
      }
   }
   places
}

pub(super) fn redirects(ctx: &Context) -> BTreeMap<String, String> {
   let mut redirects = BTreeMap::new();
   let mut record = |id: &str, former: &ScalarList| {
      if ctx.has(id) {
         redirects.extend(former.iter().map(|old| (old.to_owned(), id.to_owned())));
      }
   };
   macro_rules! record_entries {
      ($($kind:ident),+) => {$(
         for file in &ctx.parsed.$kind {
            for entry in &file.data.$kind {
               record(entry.id.get_ref(), &entry.former_ids);
            }
         }
      )+};
   }
   record_entries!(
      regions,
      groups,
      places,
      territories,
      people,
      lineages,
      events,
      journeys
   );
   for file in &ctx.parsed.prophecies {
      for prophecy in &file.data.prophecies {
         record(prophecy.id.get_ref(), &prophecy.former_ids);
         for fulfilment in &prophecy.fulfilments {
            record(fulfilment.id.get_ref(), &fulfilment.former_ids);
         }
      }
   }
   redirects
}
