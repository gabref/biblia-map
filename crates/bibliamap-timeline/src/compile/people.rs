use super::{
   Context, MetaLayer, cascade,
   context::{Links, person_color},
};
use crate::{compiled::*, raw};
use std::collections::{BTreeMap, BTreeSet};

pub(super) fn writer_id(writer: &raw::Writer) -> &str {
   match writer {
      raw::Writer::Str(id) => id,
      raw::Writer::Obj(item) => &item.person,
   }
}

pub(super) fn item_meta(
   ctx: &Context,
   parent: [MetaLayer; 2],
   confidence: Option<Confidence>,
   sources: &raw::Sources,
) -> (Confidence, Vec<Source>) {
   let item = MetaLayer {
      confidence,
      sources,
      ..parent[0]
   };
   ctx.sub_meta(&[item, parent[0], parent[1]])
}

fn written_period(
   ctx: &Context,
   period: &raw::Period,
   parent: [MetaLayer; 2],
   links: &mut Links,
) -> Option<Period> {
   let mut place_links = Links::default();
   let (regions, places) = ctx.where_(&period.region, &period.place, &mut place_links);
   if regions.is_empty() {
      links.dropped += 1;
      return None;
   }
   links.dropped += place_links.dropped;
   let (confidence, sources) = item_meta(ctx, parent, period.confidence, &period.sources);
   Some(Period {
      regions,
      places,
      when: ctx.when(&period.when),
      role: period.role.unwrap_or(Role::Lived),
      of: ctx.optional(period.of.as_deref(), links),
      label: period.label.as_ref().map(|t| ctx.text(t)),
      journey: None,
      confidence,
      sources,
   })
}

fn person(ctx: &Context, p: &raw::Person, defaults: &raw::Defaults, score: f64) -> Person {
   let chain = [p.into(), defaults.into()];
   let mut links = Links::default();
   let parents = p
      .parents
      .0
      .iter()
      .filter_map(|parent| {
         let (id, kind, label, (confidence, sources)) = match parent {
            raw::Parent::Str(id) => (id, DescentKind::Blood, None, ctx.sub_meta(&chain)),
            raw::Parent::Obj(r) => (
               &r.person,
               r.kind.unwrap_or_default(),
               r.label.as_ref(),
               item_meta(ctx, chain, r.confidence, &r.sources),
            ),
         };
         ctx.sub(id, &mut links, || ParentLink {
            person: id.clone(),
            kind,
            label: label.map(|t| ctx.text(t)),
            confidence,
            sources,
         })
      })
      .collect();
   let ancestors = p
      .ancestors
      .iter()
      .filter_map(|a| {
         ctx.sub(&a.person, &mut links, || {
            let (confidence, sources) = item_meta(ctx, chain, a.confidence, &a.sources);
            AncestorLink {
               person: a.person.clone(),
               kind: a.kind.unwrap_or_default(),
               label: a.label.as_ref().map(|t| ctx.text(t)),
               refs: ctx.refs(&a.refs),
               confidence,
               sources,
            }
         })
      })
      .collect();
   let relations = p
      .relations
      .iter()
      .filter_map(|r| {
         ctx.sub(&r.person, &mut links, || {
            let (confidence, sources) = item_meta(ctx, chain, r.confidence, &r.sources);
            Relation {
               person: r.person.clone(),
               kind: r.kind,
               label: r.label.as_ref().map(|t| ctx.text(t)),
               confidence,
               sources,
            }
         })
      })
      .collect();
   let (importance, importance_score) = super::density::published_importance(score);
   Person {
      id: p.id.get_ref().clone(),
      name: ctx.text(&p.name),
      short: p.short.as_ref().map(|text| ctx.text(text)),
      aliases: p.aliases.0.clone(),
      sex: p.sex,
      scope: p.scope.or(defaults.scope).unwrap_or_default(),
      importance,
      importance_score,
      roles: p.roles.clone(),
      color: person_color(&p.roles),
      born: p.born.as_ref().and_then(|d| ctx.instant(d)),
      died: p.died.as_ref().and_then(|d| ctx.instant(d)),
      region: p.region.0.first().cloned(),
      periods: p
         .periods
         .iter()
         .filter_map(|period| written_period(ctx, period, chain, &mut links))
         .collect(),
      parents,
      ancestors,
      children: Vec::new(),
      descendants: Vec::new(),
      spouses: ctx.list(p.spouses.iter(), &mut links),
      relations,
      related_from: Vec::new(),
      groups: ctx.list(p.groups.iter(), &mut links),
      tags: p.tags.0.clone(),
      refs: ctx.refs(&p.refs),
      writings: Vec::new(),
      lineages: Vec::new(),
      meta: ctx.meta(&chain, &links),
   }
}

// Indices let derivations append directly to rows without changing their source order.
type PersonIndex<'a> = BTreeMap<&'a str, usize>;

fn reverse_links(rows: &mut [Person], index: &PersonIndex, ctx: &Context) {
   #[derive(Default)]
   struct Reverse {
      children: Vec<KinLink>,
      descendants: Vec<KinLink>,
      related_from: Vec<RelatedFrom>,
      spouses: Vec<String>,
   }
   let mut reverse: Vec<_> = (0..rows.len()).map(|_| Reverse::default()).collect();
   for (i, row) in rows.iter().enumerate() {
      let kin = |kind, label: &Option<LangText>| KinLink {
         person: row.id.clone(),
         kind,
         label: label.clone(),
      };
      for link in &row.parents {
         reverse[index[link.person.as_str()]]
            .children
            .push(kin(link.kind, &link.label));
      }
      for link in &row.ancestors {
         reverse[index[link.person.as_str()]]
            .descendants
            .push(kin(link.kind, &link.label));
      }
      for link in &row.relations {
         reverse[index[link.person.as_str()]]
            .related_from
            .push(RelatedFrom {
               person: row.id.clone(),
               kind: link.kind,
               label: link.label.clone(),
            });
      }
      for spouse in &row.spouses {
         reverse[index[spouse.as_str()]].spouses.push(row.id.clone());
         reverse[i].spouses.push(spouse.clone());
      }
   }
   for (row, ties) in rows.iter_mut().zip(reverse) {
      row.children = ties.children;
      row.descendants = ties.descendants;
      row.related_from = ties.related_from;
      row.spouses = ties.spouses;
      row.spouses.sort_by_key(|s| ctx.person_order(s));
      row.spouses.dedup();
   }
}

fn endpoint(when: When, start: bool) -> Option<Instant> {
   let instant = match when {
      When::Instant(i) => i,
      When::Span(span) => if start { span.from } else { span.to }?,
   };
   Some(Instant {
      lo: instant.lo,
      hi: instant.hi,
      q: instant.q,
      p: instant.p,
      ..Default::default()
   })
}

fn travel_when(ctx: &Context, journey: &raw::Journey, legs: &[&raw::Leg]) -> When {
   if legs.iter().any(|leg| leg.when.is_none()) {
      return ctx.when(&journey.when);
   }
   let date = |leg: &raw::Leg| ctx.when(leg.when.as_ref().expect("all legs dated"));
   if let [leg] = legs {
      return date(leg);
   }
   When::Span(Span {
      from: endpoint(date(legs[0]), true),
      to: endpoint(date(legs.last().expect("traveller has legs")), false),
      ..Default::default()
   })
}

fn add_journeys(ctx: &Context, rows: &mut [Person], index: &PersonIndex) {
   for file in &ctx.parsed.journeys {
      for journey in &file.data.journeys {
         if !ctx.has(journey.id.get_ref()) {
            continue;
         }
         let mut trips: BTreeMap<&str, Vec<&raw::Leg>> = BTreeMap::new();
         for leg in &journey.legs {
            let mut seen = BTreeSet::new();
            for id in ctx.leg_travellers(journey, leg).iter() {
               if ctx.has(id) && seen.insert(id) {
                  trips.entry(id).or_default().push(leg);
               }
            }
         }
         let (confidence, sources) = ctx.sub_meta(&[journey.into(), (&file.data.defaults).into()]);
         for (id, legs) in trips {
            let mut seen = BTreeSet::new();
            let stops = legs
               .iter()
               .flat_map(|leg| [&leg.from, &leg.to])
               .filter(|place| seen.insert(*place))
               .cloned()
               .collect();
            let (regions, places) = ctx.where_(
               &Default::default(),
               &raw::ScalarList(stops),
               &mut Links::default(),
            );
            rows[index[id]].periods.push(Period {
               regions,
               places,
               when: travel_when(ctx, journey, &legs),
               role: Role::Travelled,
               of: None,
               label: Some(ctx.text(&journey.title)),
               journey: Some(journey.id.get_ref().clone()),
               confidence,
               sources: sources.clone(),
            });
         }
      }
   }
}

fn duration(period: &Period) -> i64 {
   if let When::Span(span) = &period.when
      && let Some(lo) = span.from.as_ref().and_then(|i| i.lo)
      && let Some(hi) = span.to.as_ref().and_then(|i| i.hi)
   {
      return i64::from(hi) - i64::from(lo);
   }
   0
}

fn writing_region(ctx: &Context, place: Option<&raw::WritingPlace>) -> Option<String> {
   let (regions, _) = match place? {
      raw::WritingPlace::Str(id) if ctx.index.entry(id)?.kind == EntryKind::Region => {
         return Some(id.clone());
      }
      raw::WritingPlace::Str(id) => ctx.where_(
         &Default::default(),
         &raw::ScalarList(vec![id.clone()]),
         &mut Links::default(),
      ),
      raw::WritingPlace::Obj(p) => ctx.where_(&p.region, &p.place, &mut Links::default()),
   };
   regions.into_iter().next()
}

fn add_writings(ctx: &Context, rows: &mut [Person], index: &PersonIndex) {
   for book in cascade::books(ctx) {
      if !book.blank
         && let Some(file) = book.file
      {
         for id in file.writers.iter().map(writer_id) {
            if let Some(&i) = index.get(id) {
               rows[i].writings.push(book.book);
            }
         }
      }
   }
   let mut first_chapter_seen = BTreeSet::new();
   for ch in cascade::chapters(ctx) {
      for w in ch
         .writers
         .iter()
         .chain(ch.sections.iter().flat_map(|s| &s.writers))
      {
         if let Some(&i) = index.get(writer_id(w.item)) {
            let row = &mut rows[i];
            row.writings.push(ch.book);
            if row.region.is_none() && first_chapter_seen.insert(i) {
               row.region = writing_region(ctx, ch.place);
            }
         }
      }
   }
   for row in rows {
      row.writings.sort_unstable();
      row.writings.dedup();
   }
}

pub(super) fn people(ctx: &Context, scores: &BTreeMap<&str, f64>) -> Vec<Person> {
   let mut rows = Vec::new();
   let mut index = BTreeMap::new();
   for file in &ctx.parsed.people {
      for p in &file.data.people {
         if ctx.has(p.id.get_ref()) {
            index.insert(p.id.get_ref().as_str(), rows.len());
            rows.push(person(
               ctx,
               p,
               &file.data.defaults,
               scores[p.id.get_ref().as_str()],
            ));
         }
      }
   }
   reverse_links(&mut rows, &index, ctx);
   add_journeys(ctx, &mut rows, &index);
   for row in &mut rows {
      // max_by_key takes the last equal maximum. Reverse to prefer the earliest period.
      if row.region.is_none() {
         row.region = row
            .periods
            .iter()
            .rev()
            .max_by_key(|p| duration(p))
            .and_then(|p| p.regions.first())
            .cloned();
      }
   }
   add_writings(ctx, &mut rows, &index);
   for file in &ctx.parsed.lineages {
      for lineage in &file.data.lineages {
         if let Some(path) = ctx.lineage_path(lineage.id.get_ref()) {
            for id in path {
               rows[index[id.as_str()]]
                  .lineages
                  .push(lineage.id.get_ref().clone());
            }
         }
      }
   }
   rows
}
