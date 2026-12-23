//! Shared derivations on a validated dataset. Each set has its own paths and palette.
#![allow(dead_code)] // The output tracks consume these interfaces after Sprint 0.
use std::collections::{BTreeMap, BTreeSet, VecDeque};

use crate::{
   bible_ref::parse_ref,
   compiled::{self, *},
   date,
   index::Index,
   raw::{self, ScalarList},
   validate::{PALETTE, Parsed, convert_when},
};
pub(crate) use compiled::SetId as Set;

#[derive(Clone, Copy, Debug)]
pub struct MetaLayer<'a> {
   pub confidence: Option<Confidence>,
   pub sources: &'a raw::Sources,
   pub review: Option<Review>,
   pub reviewed_by: Option<&'a str>,
   pub contributed_by: &'a [String],
}

// These raw records all have the same entry-level metadata fields.
macro_rules! meta_layers {
   ($($record:ty),+ $(,)?) => {$(
      impl<'a> From<&'a $record> for MetaLayer<'a> {
         fn from(value: &'a $record) -> Self {
            Self { confidence: value.confidence, sources: &value.sources,
               review: value.review, reviewed_by: value.reviewed_by.as_deref(),
               contributed_by: value.contributed_by.as_deref().unwrap_or_default() }
         }
      }
   )+};
}
meta_layers!(
   raw::Region,
   raw::Place,
   raw::Group,
   raw::Territory,
   raw::Person,
   raw::Lineage,
   raw::Event,
   raw::Journey,
   raw::Prophecy,
   raw::Fulfilment,
   raw::WritingFile,
   raw::Override
);

// Defaults never credit anyone: `contributedBy` belongs to the entry.
impl<'a> From<&'a raw::Defaults> for MetaLayer<'a> {
   fn from(d: &'a raw::Defaults) -> Self {
      Self {
         confidence: d.confidence,
         sources: &d.sources,
         review: d.review,
         reviewed_by: d.reviewed_by.as_deref(),
         contributed_by: &[],
      }
   }
}

impl<'a> MetaLayer<'a> {
   pub fn defaults(d: &'a raw::Defaults) -> Self {
      d.into()
   }
}

#[derive(Default)]
pub struct Links {
   pub dropped: u32,
}

pub struct Context<'a> {
   pub parsed: &'a Parsed,
   pub index: &'a Index,
   pub set: Set,
   pub(super) members: BTreeSet<String>,
   colors: BTreeMap<&'a str, PaletteKey>,
   region_parents: BTreeMap<&'a str, Option<&'a str>>,
   place_regions: BTreeMap<&'a str, &'a str>,
   paths: BTreeMap<&'a str, Vec<String>>,
   people_order: BTreeMap<&'a str, usize>,
   events: BTreeMap<&'a str, &'a raw::Event>,
   territories: BTreeMap<&'a str, Vec<&'a raw::Territory>>,
}

// Walk entries in source order while retaining their file's defaults.
macro_rules! entries {
   ($parsed:expr, $kind:ident) => {
      $parsed.$kind.iter().flat_map(|file| {
         file
            .data
            .$kind
            .iter()
            .map(|entry| (entry, &file.data.defaults))
      })
   };
}

impl<'a> Context<'a> {
   pub fn new(parsed: &'a Parsed, index: &'a Index, set: Set) -> Self {
      let mut ctx = Self {
         parsed,
         index,
         set,
         members: BTreeSet::new(),
         colors: BTreeMap::new(),
         paths: BTreeMap::new(),
         territories: BTreeMap::new(),
         region_parents: entries!(parsed, regions)
            .map(|(r, _)| (r.id.get_ref().as_str(), r.parent.as_deref()))
            .collect(),
         place_regions: entries!(parsed, places)
            .map(|(p, _)| (p.id.get_ref().as_str(), p.region.as_str()))
            .collect(),
         people_order: entries!(parsed, people)
            .enumerate()
            .map(|(i, (p, _))| (p.id.get_ref().as_str(), i))
            .collect(),
         events: entries!(parsed, events)
            .map(|(e, _)| (e.id.get_ref().as_str(), e))
            .collect(),
      };
      ctx.select_members();
      ctx.assign_colors();
      for (t, _) in
         entries!(parsed, territories).filter(|(t, _)| ctx.members.contains(t.id.get_ref()))
      {
         ctx.territories.entry(&t.group).or_default().push(t);
      }
      for items in ctx.territories.values_mut() {
         items.sort_by_cached_key(|t| {
            match convert_when(&t.when).expect("validated territory date") {
               date::When::Span { from, .. } => from.and_then(|i| i.lo),
               date::When::Instant(i) => i.lo,
            }
         });
      }
      ctx
   }

   fn select_members(&mut self) {
      let parsed = self.parsed;
      let all = self.set == Set::All;
      self
         .members
         .extend(self.region_parents.keys().map(|&id| id.to_owned()));

      macro_rules! reviewed {
         ($kind:ident) => {
            for (entry, d) in entries!(parsed, $kind) {
               if all || entry.review.or(d.review) == Some(Review::Checked) {
                  self.members.insert(entry.id.get_ref().clone());
               }
            }
         };
      }
      reviewed!(places);
      reviewed!(groups);
      reviewed!(people);
      reviewed!(events);
      reviewed!(prophecies);
      for article in &parsed.articles {
         if all || article.data.review == Some(Review::Checked) {
            self
               .members
               .insert(format!("article:{}", article.data.id.get_ref()));
         }
      }

      // Required links point only to the base kinds above. Visiting dependants last
      // reaches the fixed point in one pass, including paths through member people.
      for (t, d) in entries!(parsed, territories) {
         if all || (t.review.or(d.review) == Some(Review::Checked) && self.has(&t.group)) {
            self.members.insert(t.id.get_ref().clone());
         }
      }
      for (j, d) in entries!(parsed, journeys) {
         if all
            || (j.review.or(d.review) == Some(Review::Checked)
               && j
                  .legs
                  .iter()
                  .all(|leg| self.has(&leg.from) && self.has(&leg.to)))
         {
            self.members.insert(j.id.get_ref().clone());
         }
      }
      for (p, d) in entries!(parsed, prophecies) {
         if self.has(p.id.get_ref()) {
            for f in &p.fulfilments {
               if all
                  || (f.review.or(p.review).or(d.review) == Some(Review::Checked)
                     && f.event.as_deref().is_none_or(|id| self.has(id)))
               {
                  self.members.insert(f.id.get_ref().clone());
               }
            }
         }
      }

      let people = entries!(parsed, people)
         .filter(|(p, _)| self.has(p.id.get_ref()))
         .map(|(p, _)| (p.id.get_ref().as_str(), p))
         .collect();
      for (l, d) in entries!(parsed, lineages) {
         if all || l.review.or(d.review) == Some(Review::Checked) {
            let path = lineage_path(&people, l);
            if all || path.is_some() {
               self.members.insert(l.id.get_ref().clone());
            }
            if let Some(path) = path {
               self.paths.insert(l.id.get_ref(), path);
            }
         }
      }
   }

   fn assign_colors(&mut self) {
      let regions = entries!(self.parsed, regions).map(|(r, _)| {
         (
            r.id.get_ref().as_str(),
            r.parent.as_deref(),
            r.color.as_deref(),
         )
      });
      self.colors = colors(regions.collect(), true);
      let groups = entries!(self.parsed, groups)
         .filter(|(g, _)| self.has(g.id.get_ref()))
         .map(|(g, _)| {
            let parent = g.parent.as_deref().filter(|id| self.has(id));
            // With no colour of its own and no parent, its land's: its bands match the land's lane.
            let land = (g.region.0.first().filter(|_| parent.is_none()))
               .map(|id| PALETTE[self.region_color(self.top_region(id)) as usize]);
            (g.id.get_ref().as_str(), parent, g.color.as_deref().or(land))
         });
      let group_colors = colors(groups.collect(), false);
      self.colors.extend(group_colors);
      let journeys = entries!(self.parsed, journeys)
         .filter(|(j, _)| self.has(j.id.get_ref()))
         .map(|(j, _)| (j.id.get_ref().as_str(), None, j.color.as_deref()));
      let journey_colors = colors(journeys.collect(), false);
      self.colors.extend(journey_colors);
   }

   pub fn has(&self, id: &str) -> bool {
      self.members.contains(id) || self.index.chapter(id).is_some()
   }

   pub fn list<'b>(
      &self,
      ids: impl IntoIterator<Item = &'b str>,
      links: &mut Links,
   ) -> Vec<String> {
      ids.into_iter()
         .filter_map(|id| self.sub(id, links, || id.to_owned()))
         .collect()
   }

   pub fn optional(&self, id: Option<&str>, links: &mut Links) -> Option<String> {
      id.and_then(|id| self.sub(id, links, || id.to_owned()))
   }

   pub fn sub<T>(&self, target: &str, links: &mut Links, keep: impl FnOnce() -> T) -> Option<T> {
      if self.has(target) {
         Some(keep())
      } else {
         links.dropped += 1;
         None
      }
   }

   pub fn effective_review(&self, chain: &[MetaLayer]) -> (Review, Option<String>) {
      let review = chain.iter().find_map(|m| m.review).unwrap_or_default();
      let by = if review == Review::Checked {
         chain.iter().find_map(|m| m.reviewed_by).map(str::to_owned)
      } else {
         None
      };
      (review, by)
   }

   pub fn sub_meta(&self, chain: &[MetaLayer]) -> (Confidence, Vec<compiled::Source>) {
      let confidence = chain
         .iter()
         .find_map(|m| m.confidence)
         .unwrap_or(Confidence::Unverified);
      let sources = chain
         .iter()
         .find(|m| !m.sources.is_empty())
         .map(|m| self.sources(m.sources))
         .unwrap_or_default();
      (confidence, sources)
   }

   pub fn contributed_by(&self, chain: &[MetaLayer]) -> Vec<String> {
      chain
         .iter()
         .find(|m| !m.contributed_by.is_empty())
         .map(|m| m.contributed_by.to_vec())
         .unwrap_or_default()
   }

   pub fn meta(&self, chain: &[MetaLayer], links: &Links) -> EntryMeta {
      let (confidence, sources) = self.sub_meta(chain);
      let (review, reviewed_by) = self.effective_review(chain);
      EntryMeta {
         confidence,
         review,
         reviewed_by,
         contributed_by: self.contributed_by(chain),
         sources,
         unverified_links: if self.set == Set::Checked {
            links.dropped
         } else {
            0
         },
      }
   }

   pub fn text(&self, text: &raw::Text) -> LangText {
      LangText::from_raw(text)
   }

   pub fn refs(&self, refs: &ScalarList) -> Vec<VerseRange> {
      refs
         .iter()
         .map(|s| {
            let r = parse_ref(s).expect("validated reference");
            [r.start, r.end]
         })
         .collect()
   }

   pub fn sources(&self, sources: &raw::Sources) -> Vec<compiled::Source> {
      sources
         .0
         .iter()
         .map(|s| compiled::Source {
            cite: s.cite.clone(),
            url: s.url.clone(),
            verses: parse_ref(&s.cite).ok().map(|r| vec![[r.start, r.end]]),
         })
         .collect()
   }

   pub fn when(&self, when: &raw::When) -> When {
      let alt = match when {
         raw::When::Obj(o) if !o.alternatives.is_empty() => {
            Some(o.alternatives.iter().map(|a| self.date_value(a)).collect())
         }
         _ => None,
      };
      match self.date_value(when) {
         AltDate::Instant(i) => When::Instant(Instant {
            lo: i.lo,
            hi: i.hi,
            q: i.q,
            p: i.p,
            label: i.label,
            chronology: i.chronology,
            confidence: i.confidence,
            sources: i.sources,
            alt,
         }),
         AltDate::Span(s) => When::Span(Span {
            from: s.from,
            to: s.to,
            label: s.label,
            chronology: s.chronology,
            confidence: s.confidence,
            sources: s.sources,
            alt,
         }),
      }
   }

   // The normalized date supplies the bounds. Read extras from precisely the
   // table that supplied this date or endpoint, independently of its container.
   fn date_value(&self, when: &raw::When) -> AltDate {
      let obj = match when {
         raw::When::Obj(o) => Some(o),
         _ => None,
      };
      let label = obj.and_then(|o| o.label.as_ref()).map(|t| self.text(t));
      let confidence = obj.and_then(|o| o.confidence);
      let chronology = obj
         .filter(|o| o.chronology == Some(raw::Chronology::Secular))
         .map(|_| Chronology::Secular);
      let sources = obj
         .and_then(|o| o.sources.as_ref())
         .map(|s| self.sources(s));
      match convert_when(when).expect("validated date") {
         date::When::Instant(i) => AltDate::Instant(AltInstant {
            lo: i.lo,
            hi: i.hi,
            q: i.qualifier,
            p: i.precision,
            label,
            confidence,
            chronology,
            sources,
         }),
         date::When::Span { from, to } => {
            let endpoint = |raw: Option<&raw::When>, normalized: Option<date::Instant>| {
               if let Some(raw) = raw {
                  self.instant(raw)
               } else {
                  normalized.map(|i| Instant {
                     lo: i.lo,
                     hi: i.hi,
                     q: i.qualifier,
                     p: i.precision,
                     ..Default::default()
                  })
               }
            };
            AltDate::Span(AltSpan {
               from: endpoint(obj.and_then(|o| o.from.as_deref()), from),
               to: endpoint(obj.and_then(|o| o.to.as_deref()), to),
               label,
               confidence,
               chronology,
               sources,
            })
         }
      }
   }

   pub fn instant(&self, when: &raw::When) -> Option<Instant> {
      match self.when(when) {
         When::Instant(i) => Some(i),
         When::Span(_) => None,
      }
   }

   pub fn where_(
      &self,
      regions: &ScalarList,
      places: &ScalarList,
      links: &mut Links,
   ) -> (Vec<String>, Vec<String>) {
      let places = self.list(places.iter(), links);
      let mut seen = BTreeSet::new();
      let regions = self
         .list(regions.iter(), links)
         .into_iter()
         .chain(
            places
               .iter()
               .map(|id| self.place_regions[id.as_str()].to_owned()),
         )
         .filter(|id| seen.insert(id.clone()))
         .collect();
      (regions, places)
   }

   pub fn top_region(&self, region: &str) -> &'a str {
      let mut id = *self
         .region_parents
         .get_key_value(region)
         .expect("validated region")
         .0;
      while let Some(parent) = self.region_parents[id] {
         id = parent;
      }
      id
   }

   pub fn region_color(&self, id: &str) -> PaletteKey {
      self.colors[id]
   }
   pub fn group_color(&self, id: &str) -> PaletteKey {
      self.colors[id]
   }
   pub fn journey_color(&self, id: &str) -> PaletteKey {
      self.colors[id]
   }
   pub fn lineage_path(&self, id: &str) -> Option<&[String]> {
      self.paths.get(id).map(Vec::as_slice)
   }
   pub fn territories_of(&self, group: &str) -> Vec<&'a raw::Territory> {
      self.territories.get(group).cloned().unwrap_or_default()
   }
   pub fn person_order(&self, id: &str) -> usize {
      self.people_order[id]
   }

   pub fn leg_travellers<'b>(
      &self,
      journey: &'b raw::Journey,
      leg: &'b raw::Leg,
   ) -> &'b ScalarList {
      leg.people.as_ref().unwrap_or(&journey.people)
   }

   pub fn fulfilment_people_groups<'b>(
      &self,
      f: &'b raw::Fulfilment,
   ) -> (Vec<&'b str>, Vec<&'b str>)
   where
      'a: 'b,
   {
      fn union<'a>(given: &'a ScalarList, other: Option<&'a ScalarList>) -> Vec<&'a str> {
         let mut seen = BTreeSet::new();
         given
            .iter()
            .chain(other.into_iter().flat_map(ScalarList::iter))
            .filter(|&id| seen.insert(id))
            .collect()
      }
      let event = f.event.as_deref().and_then(|id| self.events.get(id));
      (
         union(&f.people, event.map(|e| &e.people)),
         union(&f.groups, event.map(|e| &e.groups)),
      )
   }
}

fn lineage_path(
   people: &BTreeMap<&str, &raw::Person>,
   lineage: &raw::Lineage,
) -> Option<Vec<String>> {
   let mut current = lineage.to.as_str();
   let mut path = vec![current.to_owned()];
   for target in lineage
      .through
      .0
      .iter()
      .rev()
      .map(String::as_str)
      .chain([lineage.from.as_str()])
   {
      let mut queue = VecDeque::from([current]);
      let mut child_of = BTreeMap::from([(current, current)]);
      while let Some(id) = queue.pop_front() {
         if id == target {
            break;
         }
         let person = people.get(id)?;
         for parent in person
            .parents
            .ids()
            .chain(person.ancestors.iter().map(|a| a.person.as_str()))
         {
            if people.contains_key(parent)
               && let std::collections::btree_map::Entry::Vacant(slot) = child_of.entry(parent)
            {
               slot.insert(id);
               queue.push_back(parent);
            }
         }
      }
      let mut ancestor = target;
      let start = path.len();
      while ancestor != current {
         path.push(ancestor.to_owned());
         ancestor = *child_of.get(ancestor)?;
      }
      path[start..].reverse();
      current = target;
   }
   path.reverse();
   Some(path)
}

type ColorInput<'a> = (&'a str, Option<&'a str>, Option<&'a str>);

fn colors<'a>(
   rows: Vec<ColorInput<'a>>,
   reserve_only_roots: bool,
) -> BTreeMap<&'a str, PaletteKey> {
   use PaletteKey::*;
   let keys = [C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12];
   let chosen: BTreeSet<_> = rows
      .iter()
      .filter(|(_, parent, _)| !reserve_only_roots || parent.is_none())
      .filter_map(|(_, _, own)| *own)
      .collect();
   let mut free = PALETTE
      .into_iter()
      .zip(keys)
      .filter(|(name, _)| !chosen.contains(name))
      .map(|(_, key)| key)
      .chain(keys.into_iter().cycle());
   let mut result = BTreeMap::new();
   let mut inherits = BTreeMap::new();
   for &(id, parent, own) in &rows {
      if let Some(own) = own {
         result.insert(
            id,
            keys[PALETTE
               .iter()
               .position(|&s| s == own)
               .expect("validated palette key")],
         );
      } else if let Some(parent) = parent {
         inherits.insert(id, parent);
      } else {
         result.insert(id, free.next().expect("cycling palette"));
      }
   }
   for (id, _, _) in rows {
      let mut parent = id;
      let mut chain = Vec::new();
      while !result.contains_key(parent) {
         chain.push(parent);
         parent = inherits[parent];
      }
      let color = result[parent];
      result.extend(chain.into_iter().map(|child| (child, color)));
   }
   result
}

pub fn person_color(roles: &[raw::Role]) -> PersonColor {
   use PaletteKey::*;
   use raw::Role::*;
   PersonColor::Palette(match roles.first() {
      Some(Patriarch) => C1,
      Some(Judge) => C2,
      Some(King | Queen) => C3,
      Some(Prophet) => C4,
      Some(Priest) => C5,
      Some(Apostle) => C6,
      Some(Disciple) => C7,
      Some(Ruler) => C8,
      None => return PersonColor::Neutral,
   })
}

pub fn zone(year: i32) -> ZoneId {
   match year {
      ..100 => ZoneId::Main,
      100..1870 => ZoneId::Gap,
      _ => ZoneId::Modern,
   }
}

#[cfg(test)]
mod tests {
   use super::*;
   use crate::{FileKind, Report, Source, validate::parse_sources};
   use serde_json::{json, to_value};

   fn with_ctx(files: &[(&str, FileKind, &str)], set: Set, f: impl FnOnce(&Context)) {
      let sources: Vec<_> = files
         .iter()
         .map(|&(path, kind, text)| Source {
            path: path.into(),
            kind,
            text: text.into(),
         })
         .collect();
      let mut report = Report::default();
      let parsed = parse_sources(&sources, &mut report);
      assert!(report.errors.is_empty(), "{:?}", report.errors);
      f(&Context::new(&parsed, &Index::build(&parsed), set));
   }

   #[test]
   fn region_colours_follow_the_contract() {
      let regions = r#"
regions = [
 {id="a", name="A", color="c2"}, {id="b1", name="B1", parent="b"},
 {id="b", name="B"}, {id="c", name="C"}, {id="c1", name="C1", parent="c", color="c1"}
]
"#;
      with_ctx(
         &[("regions/r.toml", FileKind::Regions, regions)],
         Set::Checked,
         |ctx| {
            use PaletteKey::*;
            assert_eq!(
               ["a", "b", "c", "b1", "c1"].map(|id| ctx.region_color(id)),
               [C2, C1, C3, C1, C1]
            );
            assert_eq!(ctx.top_region("c1"), "c");
         },
      );
   }

   #[test]
   fn colours_cycle_after_the_palette() {
      let regions: String = (0..13)
         .map(|i| format!("[[regions]]\nid='r{i}'\nname='R'\n"))
         .collect();
      with_ctx(
         &[("regions/r.toml", FileKind::Regions, &regions)],
         Set::All,
         |ctx| {
            assert_eq!(ctx.region_color("r11"), PaletteKey::C12);
            assert_eq!(ctx.region_color("r12"), PaletteKey::C1);
         },
      );
   }

   #[test]
   fn group_takes_its_parents_colour() {
      let groups = r#"
groups = [
 {id="child", name="Child", parent="parent", review="checked"},
 {id="parent", name="Parent", color="c8"}, {id="other", name="Other", color="c1", review="checked"}
]
"#;
      let files = [("groups/g.toml", FileKind::Groups, groups)];
      with_ctx(&files, Set::All, |ctx| {
         assert_eq!(ctx.group_color("child"), PaletteKey::C8)
      });
      with_ctx(&files, Set::Checked, |ctx| {
         assert_eq!(ctx.group_color("child"), PaletteKey::C2)
      });
   }

   #[test]
   fn group_without_a_colour_takes_its_lands() {
      let regions = r#"
regions = [{id="asia", name="Asia", color="c11"}, {id="china", name="China", parent="asia"}]
"#;
      let groups = r#"
groups = [
 {id="han", name="Han", region="china"}, {id="own", name="Own", region="china", color="c2"},
 {id="child", name="Child", region="china", parent="own"}, {id="nowhere", name="Nowhere"}
]
"#;
      let files = [
         ("regions/r.toml", FileKind::Regions, regions),
         ("groups/g.toml", FileKind::Groups, groups),
      ];
      with_ctx(&files, Set::All, |ctx| {
         use PaletteKey::*;
         assert_eq!(
            ["han", "own", "child", "nowhere"].map(|id| ctx.group_color(id)),
            [C11, C2, C2, C1]
         );
      });
   }

   #[test]
   fn a_place_of_world_history_knows_the_years_told_of_it() {
      let place = |id: &str, more: &str| format!("{{id='{id}', name='{id}', region='asia'{more}}}");
      let world = format!(
         "defaults={{scope='world'}}\nplaces=[{}, {}, {}, {}]",
         place("capital", ""),
         place("seat", ""),
         place("dated", ", when='600-500 BCE'"),
         place("unused", "")
      );
      let bible = format!("places=[{}]", place("babel", ""));
      let files = [
         (
            "regions/r.toml",
            FileKind::Regions,
            "regions=[{id='asia', name='Asia'}]",
         ),
         ("places/world.toml", FileKind::Places, world.as_str()),
         ("places/bible.toml", FileKind::Places, bible.as_str()),
         (
            "groups/g.toml",
            FileKind::Groups,
            "groups=[{id='open', name='Open', place='seat', when={from='50 CE'}}]",
         ),
         (
            "events/e.toml",
            FileKind::Events,
            "events=[{id='built', title='Built', when='300 BCE', place=['capital', 'babel', 'dated']},\
             {id='war', title='War', when='221-210 BCE', place=['capital', 'seat']}]",
         ),
      ];
      with_ctx(&files, Set::All, |ctx| {
         let known: Vec<_> = super::super::core::places(ctx)
            .into_iter()
            .map(|place| (place.id, place.known))
            .collect();
         assert_eq!(
            known,
            [
               ("capital".to_owned(), Some([Some(-299), Some(-209)])),
               ("seat".to_owned(), Some([Some(-220), None])),
               ("dated".to_owned(), None),
               ("unused".to_owned(), None),
               ("babel".to_owned(), None),
            ]
         );
      });
   }

   #[test]
   fn meta_falls_back_to_defaults() {
      let defaults = toml::from_str(
         "confidence='medium'\nreview='checked'\nreviewedBy='owner'\nsources='file'",
      )
      .unwrap();
      let entry = toml::from_str("sources='entry'").unwrap();
      with_ctx(&[], Set::All, |ctx| {
         let chain = [MetaLayer::defaults(&entry), MetaLayer::defaults(&defaults)];
         assert_eq!(
            to_value(ctx.meta(&chain, &Links { dropped: 7 })).unwrap(),
            json!({"confidence":"medium","review":"checked","reviewedBy":"owner","sources":[{"cite":"entry"}],"unverifiedLinks":0})
         );
      });
   }

   #[test]
   fn reviewed_by_is_dropped_when_pending() {
      let defaults = toml::from_str("review='checked'\nreviewedBy='owner'").unwrap();
      let entry = toml::from_str("review='pending'").unwrap();
      with_ctx(&[], Set::Checked, |ctx| {
         let chain = [MetaLayer::defaults(&entry), MetaLayer::defaults(&defaults)];
         assert_eq!(ctx.effective_review(&chain), (Review::Pending, None));
         let mut links = Links::default();
         assert!(ctx.optional(None, &mut links).is_none());
         assert!(ctx.optional(Some("missing"), &mut links).is_none());
         assert!(ctx.sub("missing", &mut links, || unreachable!()).is_none());
         assert_eq!(ctx.meta(&chain, &links).unverified_links, 2);
      });
   }

   #[test]
   fn source_verses_only_for_a_whole_reference() {
      let inputs: raw::Defaults = toml::from_str("sources=[{cite='Jer 25:1',url='https://example.org'},'it-1 p. 460','Jer 25:1 (see note)']").unwrap();
      with_ctx(&[], Set::All, |ctx| {
         assert_eq!(
            to_value(ctx.sources(&inputs.sources)).unwrap(),
            json!([
               {"cite":"Jer 25:1","url":"https://example.org","verses":[[24025001,24025001]]},
               {"cite":"it-1 p. 460"}, {"cite":"Jer 25:1 (see note)"}
            ])
         );
      });
   }

   #[test]
   fn dates_keep_label_alternatives_and_own_sources() {
      let date = toml::from_str(r#"
from = { year="607 BCE", chronology="jw", label={en="Start",pt="Início"}, alternatives=[{year="587 BCE", chronology="secular", notes="x"}] }
confidence = "medium"
sources = "dating"
alternatives = [{from="590 BCE", to="580 BCE", notes="another span"}]
"#).unwrap();
      with_ctx(&[], Set::All, |ctx| {
         assert_eq!(
            to_value(ctx.when(&date)).unwrap(),
            json!({
               "from":{"lo":-606,"hi":-606,"q":"exact","p":"year","label":{"en":"Start","pt":"Início"},
                  "alt":[{"lo":-586,"hi":-586,"q":"exact","p":"year","chronology":"secular"}]},
               "to":null,"confidence":"medium","sources":[{"cite":"dating"}],
               "alt":[{"from":{"lo":-589,"hi":-589,"q":"exact","p":"year"},"to":{"lo":-579,"hi":-579,"q":"exact","p":"year"}}]
            })
         );
         assert!(ctx.instant(&date).is_none());
      });
   }

   #[test]
   fn dates_in_a_sourced_record_distinguish_omitted_and_empty_sources() {
      let people = r#"
[[people]]
id = "david"
name = "David"
sources = "record citation"
born = { year = "1107 BCE" }
died = { year = "1037 BCE", sources = [] }
"#;
      with_ctx(
         &[("people/p.toml", FileKind::People, people)],
         Set::All,
         |ctx| {
            let person = &ctx.parsed.people[0].data.people[0];
            assert_eq!(ctx.sources(&person.sources)[0].cite, "record citation");
            let born = to_value(ctx.when(person.born.as_ref().unwrap())).unwrap();
            let died = to_value(ctx.when(person.died.as_ref().unwrap())).unwrap();
            assert!(born.get("sources").is_none());
            assert_eq!(died.get("sources"), Some(&json!([])));
         },
      );
   }

   #[test]
   fn rehoboams_pending_parent_is_counted_in_checked() {
      let people = r#"
people = [
 {id="solomon",name="Solomon"},
 {id="rehoboam",name="Rehoboam",parents="solomon",review="checked"}
]
"#;
      for set in [Set::All, Set::Checked] {
         with_ctx(&[("people/p.toml", FileKind::People, people)], set, |ctx| {
            let file = &ctx.parsed.people[0].data;
            let rehoboam = file
               .people
               .iter()
               .find(|p| p.id.get_ref() == "rehoboam")
               .unwrap();
            assert!(ctx.has(rehoboam.id.get_ref()));
            let mut links = Links::default();
            let parents = ctx.list(rehoboam.parents.ids(), &mut links);
            let meta = ctx.meta(&[rehoboam.into(), (&file.defaults).into()], &links);
            if set == Set::Checked {
               assert!(parents.is_empty());
               assert_eq!(meta.unverified_links, 1);
            } else {
               assert_eq!(parents, ["solomon"]);
               assert_eq!(meta.unverified_links, 0);
            }
         });
      }
   }

   #[test]
   fn zones() {
      use ZoneId::*;
      assert_eq!(
         [-4025, 99, 100, 101, 1869, 1870, 2100].map(zone),
         [Main, Main, Gap, Gap, Gap, Modern, Modern]
      );
   }

   #[test]
   fn lineage_path_takes_the_first_shortest_chain() {
      let people = r#"
people = [
 {id="david",name="D",review="checked"}, {id="solomon",name="S",parents="david"},
 {id="other",name="O",parents="david",review="checked"},
 {id="valley-heir",name="H",parents=["solomon","other"],review="checked"},
 {id="valley-scribe",name="S",ancestors=[{person="valley-heir"},{person="david"}],review="checked"}
]
"#;
      let lineages = r#"
lineages = [
 {id="line",title="L",from="david",through="valley-heir",to="valley-scribe",review="checked"},
 {id="royal",title="R",from="david",through="solomon",to="valley-scribe",review="checked"}
]
"#;
      let files = [
         ("people/p.toml", FileKind::People, people),
         ("lineages/l.toml", FileKind::Lineages, lineages),
      ];
      for (set, middle) in [(Set::All, "solomon"), (Set::Checked, "other")] {
         with_ctx(&files, set, |ctx| {
            assert_eq!(
               ctx.lineage_path("line").unwrap(),
               ["david", middle, "valley-heir", "valley-scribe"]
            );
            assert_eq!(ctx.has("royal"), set == Set::All);
            assert_eq!(ctx.person_order("valley-scribe"), 4);
         });
      }
   }

   #[test]
   fn where_uses_only_remaining_places_and_counts_each_removed_link() {
      let files = [
         (
            "regions/r.toml",
            FileKind::Regions,
            "regions=[{id='a',name='A'},{id='b',name='B'},{id='c',name='C'}]",
         ),
         (
            "places/p.toml",
            FileKind::Places,
            "places=[{id='town', name='T',region='b', review='checked'},{id='ruin',name='R',region='c'}]",
         ),
      ];
      with_ctx(&files, Set::Checked, |ctx| {
         let mut links = Links::default();
         let (regions, places) = ctx.where_(
            &raw::ScalarList(vec!["a".into(), "a".into()]),
            &raw::ScalarList(vec!["ruin".into(), "town".into()]),
            &mut links,
         );
         assert_eq!(regions, ["a", "b"]);
         assert_eq!(places, ["town"]);
         assert_eq!(links.dropped, 1);
         assert!(ctx.has("psalms-1"));
      });
   }
   #[test]
   fn territories_and_journeys_follow_member_file_order() {
      let files = [
         (
            "groups/g.toml",
            FileKind::Groups,
            "groups=[{id='g',name='G',review='checked'}]",
         ),
         (
            "territories/t.toml",
            FileKind::Territories,
            r#"
[defaults]
review='checked'
[[territories]]
id='late'
group='g'
when='90-95 CE'
[[territories]]
id='open'
group='g'
when={to='100 CE'}
[[territories]]
id='early'
group='g'
when='5-60 CE'
[[territories]]
id='tie'
group='g'
when='5-20 CE'
review='pending'
"#,
         ),
         (
            "events/e.toml",
            FileKind::Events,
            "events=[{id='e',title='E',when='1 CE',people=['b','c'],groups=['h','i']}]",
         ),
         (
            "prophecies/p.toml",
            FileKind::Prophecies,
            "prophecies=[{id='p',title='P',fulfilments=[{id='f',event='e',people=['a','b'],groups=['g','h']}]}]",
         ),
         (
            "journeys/j.toml",
            FileKind::Journeys,
            "journeys=[{id='j',title='J',people='a',when='5 CE',legs=[{from='x',to='y',by='land'},{from='y',to='x',by='land',people='b'},{from='x',to='y',by='land',people=[]}]},{id='k',title='K',when='1 CE',color='c1'}]",
         ),
      ];
      with_ctx(&files, Set::All, |ctx| {
         let territories = ctx.territories_of("g");
         assert_eq!(
            territories
               .iter()
               .map(|t| t.id.get_ref().as_str())
               .collect::<Vec<_>>(),
            ["open", "early", "tie", "late"]
         );
         let f = &ctx.parsed.prophecies[0].data.prophecies[0].fulfilments[0];
         assert_eq!(
            ctx.fulfilment_people_groups(f),
            (vec!["a", "b", "c"], vec!["g", "h", "i"])
         );
         let j = &ctx.parsed.journeys[0].data.journeys[0];
         assert_eq!(ctx.journey_color("j"), PaletteKey::C2);
         assert_eq!(ctx.leg_travellers(j, &j.legs[0]).0, ["a"]);
         assert_eq!(ctx.leg_travellers(j, &j.legs[1]).0, ["b"]);
         assert!(ctx.leg_travellers(j, &j.legs[2]).is_empty());
      });
      with_ctx(&files, Set::Checked, |ctx| {
         assert_eq!(ctx.territories_of("g").len(), 3)
      });
   }

   #[test]
   fn person_colour_uses_the_first_role() {
      use PaletteKey::*;
      use raw::Role::*;
      for (role, key) in [
         (Patriarch, C1),
         (Judge, C2),
         (King, C3),
         (Queen, C3),
         (Prophet, C4),
         (Priest, C5),
         (Apostle, C6),
         (Disciple, C7),
         (Ruler, C8),
      ] {
         assert_eq!(person_color(&[role, King]), PersonColor::Palette(key));
      }
      assert_eq!(person_color(&[]), PersonColor::Neutral);
   }
}
