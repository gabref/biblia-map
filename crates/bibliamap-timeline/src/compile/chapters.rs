//! Writings and the curves from each writing to the time it describes.
use super::{
   Context, MetaLayer, Set,
   cascade::{self, RawItem, ResolvedChapter, ResolvedSection},
   context::Links,
};
use crate::{
   Diagnostic,
   books::{book_name, chapter_id},
   compiled::*,
   raw::{self, StrOr},
};
use bibliamap_core::{BOOKS, book_by_number};
use std::collections::{BTreeMap, BTreeSet};

pub(super) fn prophecy_chapters(ctx: &Context, prophecy: &raw::Prophecy) -> Vec<String> {
   let mut seen = BTreeSet::new();
   let mut chapters = Vec::new();
   for [start, end] in ctx.refs(&prophecy.refs) {
      let book = (start / 1_000_000) as u8;
      for n in (start / 1000 % 1000) as u16..=(end / 1000 % 1000) as u16 {
         if seen.insert((book, n)) {
            chapters.push(chapter_id(book, n));
         }
      }
   }
   chapters
}

pub(super) fn bounds(when: &When) -> (Option<i32>, Option<i32>) {
   match when {
      When::Instant(i) => (i.lo, i.hi),
      When::Span(s) => (
         s.from.as_ref().and_then(|i| i.lo),
         s.to.as_ref().and_then(|i| i.hi),
      ),
   }
}

fn start_bounds(at: &When) -> (Option<i32>, Option<i32>) {
   match at {
      When::Span(s) if let Some(from) = &s.from => (from.lo, from.hi),
      _ => bounds(at),
   }
}

fn forward((lo, hi): (Option<i32>, Option<i32>), written: Option<&When>) -> Option<bool> {
   let (written_lo, written_hi) = bounds(written?);
   if lo.zip(written_hi).is_some_and(|(a, b)| a > b) {
      Some(true)
   } else if hi.zip(written_lo).is_some_and(|(a, b)| a <= b) {
      Some(false)
   } else {
      None
   }
}

struct Targets<'a> {
   events: BTreeMap<&'a str, &'a raw::Event>,
   people: BTreeMap<&'a str, &'a raw::Person>,
}

impl<'a> Targets<'a> {
   fn new(ctx: &Context<'a>) -> Self {
      Self {
         events: ctx
            .parsed
            .events
            .iter()
            .flat_map(|f| &f.data.events)
            .map(|e| (e.id.get_ref().as_str(), e))
            .collect(),
         people: ctx
            .parsed
            .people
            .iter()
            .flat_map(|f| &f.data.people)
            .map(|p| (p.id.get_ref().as_str(), p))
            .collect(),
      }
   }

   fn refers_to(
      &self,
      ctx: &Context,
      items: Option<&[RawItem<raw::RefersTo>]>,
      written: Option<&When>,
      prophecies: &[&raw::Prophecy],
      links: &mut Links,
   ) -> Option<Vec<RefersTo>> {
      let items = items?;
      let retained: Vec<_> = items
         .iter()
         .filter_map(|raw| {
            let (event, obj) = match raw.item {
               StrOr::Str(event) => (Some(event), None),
               StrOr::Obj(obj) => (obj.event.as_ref(), Some(obj)),
            };
            let mode = obj.and_then(|o| o.mode);
            let label = obj.and_then(|o| o.label.as_ref()).map(|l| ctx.text(l));
            let refs = obj.map(|o| ctx.refs(&o.refs)).unwrap_or_default();
            let (confidence, sources) = ctx.sub_meta(&raw.chain);
            if let Some(event) = event {
               return ctx.sub(event, links, || {
                  let at = ctx.when(&self.events[event.as_str()].when);
                  let prophecy = prophecies
                     .iter()
                     .find(|p| {
                        p.fulfilments
                           .iter()
                           .any(|f| ctx.has(f.id.get_ref()) && f.event.as_ref() == Some(event))
                     })
                     .map(|p| p.id.get_ref().clone());
                  RefersTo::Event {
                     event: event.clone(),
                     forward: forward(start_bounds(&at), written),
                     at: Some(at),
                     mode,
                     label,
                     refs,
                     prophecy,
                     confidence,
                     sources,
                  }
               });
            }
            let obj = obj.expect("validated non-event refersTo object");
            if let Some(person) = &obj.person {
               return ctx.sub(person, links, || {
                  let when = obj.when.as_ref().map(|w| ctx.when(w));
                  let (at, start) = if let Some(date) = &when {
                     (Some(date.clone()), start_bounds(date))
                  } else {
                     let p = self.people[person.as_str()];
                     let from = p.born.as_ref().and_then(|w| ctx.instant(w));
                     let to = p.died.as_ref().and_then(|w| ctx.instant(w));
                     let start = from.as_ref().map(|i| (i.lo, i.hi)).unwrap_or_default();
                     let life = (from.is_some() || to.is_some()).then_some(When::Span(Span {
                        from,
                        to,
                        ..Default::default()
                     }));
                     (life, start)
                  };
                  RefersTo::Person {
                     person: person.clone(),
                     when,
                     forward: forward(start, written),
                     at,
                     mode,
                     label,
                     refs,
                     prophecy: None,
                     confidence,
                     sources,
                  }
               });
            }
            if let Some(w) = &obj.when {
               let when = ctx.when(w);
               let (regions, places) = ctx.where_(&obj.region, &obj.place, links);
               Some(RefersTo::Period {
                  forward: forward(start_bounds(&when), written),
                  at: Some(when.clone()),
                  when,
                  regions,
                  places,
                  mode,
                  label,
                  refs,
                  prophecy: None,
                  confidence,
                  sources,
               })
            } else {
               Some(RefersTo::Future {
                  at: None,
                  mode,
                  forward: Some(true),
                  label,
                  refs,
                  prophecy: None,
                  confidence,
                  sources,
               })
            }
         })
         .collect();
      (items.is_empty() || !retained.is_empty()).then_some(retained)
   }
}

fn writer_id(writer: &raw::Writer) -> &str {
   match writer {
      StrOr::Str(id) => id,
      StrOr::Obj(obj) => &obj.person,
   }
}

#[derive(Default)]
struct Location {
   regions: Vec<String>,
   places: Vec<String>,
   name: Option<LangText>,
}

fn location(ctx: &Context, raw: Option<&raw::WritingPlace>, links: &mut Links) -> Location {
   let Some(raw) = raw else {
      return Location::default();
   };
   let (regions, places, name) = match raw {
      StrOr::Obj(obj) => {
         let (regions, places) = ctx.where_(&obj.region, &obj.place, links);
         (regions, places, obj.name.as_ref().map(|t| ctx.text(t)))
      }
      StrOr::Str(id) => {
         let single = raw::ScalarList(vec![id.clone()]);
         let empty = raw::ScalarList::default();
         let (regions, places) = if ctx
            .index
            .entry(id)
            .expect("validated writing location")
            .kind
            == EntryKind::Region
         {
            ctx.where_(&single, &empty, links)
         } else {
            ctx.where_(&empty, &single, links)
         };
         (regions, places, None)
      }
   };
   Location {
      regions,
      places,
      name,
   }
}

pub(super) fn books(ctx: &Context) -> Vec<Book> {
   let targets = Targets::new(ctx);
   cascade::books(ctx)
      .into_iter()
      .zip(&BOOKS)
      .map(|(row, canonical)| {
         let file = row.file.filter(|_| !row.blank);
         let (en, it) = book_name(row.book);
         let mut links = Links::default();
         let place = location(ctx, file.and_then(|f| f.place.as_ref()), &mut links);
         let written = file.and_then(|f| f.written.as_ref()).map(|w| ctx.when(w));
         let items = file.and_then(|f| f.refers_to.as_ref()).map(|items| {
            items
               .iter()
               .map(|item| {
                  let mut chain = Vec::new();
                  if let StrOr::Obj(obj) = item {
                     chain.push(MetaLayer {
                        confidence: obj.confidence,
                        sources: &obj.sources,
                        review: None,
                        reviewed_by: None,
                        contributed_by: &[],
                     });
                  }
                  chain.extend_from_slice(&row.chain);
                  RawItem { item, chain }
               })
               .collect::<Vec<_>>()
         });
         Book {
            book: row.book,
            slug: canonical.slug.to_owned(),
            name: LangText {
               en,
               it: Some(it),
               pt: None,
            },
            chapters: canonical.chapters,
            refers_to: targets.refers_to(ctx, items.as_deref(), written.as_ref(), &[], &mut links),
            written,
            composed: file.and_then(|f| f.composed.as_ref()).map(|w| ctx.when(w)),
            writers: ctx.list(
               file.into_iter().flat_map(|f| &f.writers).map(writer_id),
               &mut links,
            ),
            writers_label: file
               .and_then(|f| f.writers_label.as_ref())
               .map(|t| ctx.text(t)),
            regions: place.regions,
            places: place.places,
            place_name: place.name,
            meta: ctx.meta(&row.chain, &links),
         }
      })
      .collect()
}

// The cascade keeps references to the original assertions. A section which inherits a link
// must not charge its removal to the chapter a second time.
fn first_item<'a, T>(items: &[RawItem<'a, T>]) -> Option<*const T> {
   items.first().map(|i| std::ptr::from_ref(i.item))
}

fn changed<T: PartialEq>(value: T, parent: &T) -> Option<T> {
   (&value != parent).then_some(value)
}

fn section(
   ctx: &Context,
   targets: &Targets,
   s: &ResolvedSection,
   parent: &ResolvedChapter,
   c: &Chapter,
   prophecies: &[&raw::Prophecy],
   links: &mut Links,
) -> Section {
   let (written, written_from) = s.written.clone().unzip();
   let meta = ctx.meta(&s.meta, &Links::default());
   let mut out = Section {
      verses: [s.verses.0, s.verses.1],
      written: changed(written.clone(), &c.written).flatten(),
      written_from: changed(written_from, &c.written_from).flatten(),
      writers_label: changed(s.writers_label.map(|t| ctx.text(t)), &c.writers_label),
      confidence: changed(meta.confidence, &c.meta.confidence),
      sources: changed(meta.sources, &c.meta.sources),
      review: changed(meta.review, &c.meta.review),
      reviewed_by: changed(meta.reviewed_by, &c.meta.reviewed_by).flatten(),
      contributed_by: changed(meta.contributed_by, &c.meta.contributed_by).unwrap_or_default(),
      ..Default::default()
   };
   if first_item(&s.writers) != first_item(&parent.writers) {
      out.writers = changed(
         ctx.list(s.writers.iter().map(|w| writer_id(w.item)), links),
         &c.writers,
      );
   }
   if s.place.map(std::ptr::from_ref) != parent.place.map(std::ptr::from_ref) {
      let place = location(ctx, s.place, links);
      out.regions = changed(place.regions, &c.regions);
      out.places = changed(place.places, &c.places);
      out.place_name = changed(place.name, &c.place_name);
   }
   let items = s.refers_to.as_deref();
   let inherited = items.map(first_item) == parent.refers_to.as_deref().map(first_item);
   if !inherited || written != c.written {
      let mut inherited_links = Links::default();
      let links = if inherited {
         &mut inherited_links
      } else {
         links
      };
      out.refers_to = changed(
         targets.refers_to(ctx, items, written.as_ref(), prophecies, links),
         &c.refers_to,
      );
   }
   out
}

pub(super) fn chapters(ctx: &Context) -> Result<Vec<Chapter>, Vec<Diagnostic>> {
   let targets = Targets::new(ctx);
   let mut by_chapter = BTreeMap::<_, Vec<_>>::new();
   for p in ctx
      .parsed
      .prophecies
      .iter()
      .flat_map(|f| &f.data.prophecies)
      .filter(|p| ctx.has(p.id.get_ref()))
   {
      for id in prophecy_chapters(ctx, p) {
         by_chapter.entry(id).or_default().push(p);
      }
   }

   let mut chapters = Vec::new();
   let mut errors = Vec::new();
   for row in cascade::chapters(ctx) {
      if ctx.set == Set::All && row.written.is_none() {
         let source = ctx
            .parsed
            .writings
            .iter()
            .find(|f| *f.data.book.get_ref() == row.book)
            .map(|f| f.parts().0.at(&f.data.book));
         let name = book_by_number(row.book).unwrap().name;
         errors.push(Diagnostic {
            path: source.map_or("writings", |s| s.path).to_owned(),
            line: source.map_or(0, |s| s.line),
            message: format!(
               "{name} {} has no date: give the book `written`",
               row.chapter
            ),
         });
         continue;
      }
      let prophecies = by_chapter.remove(&row.id).unwrap_or_default();
      let mut links = Links {
         dropped: row.dropped_sections,
      };
      let (written, written_from) = row.written.clone().unzip();
      let place = location(ctx, row.place, &mut links);
      let mut c = Chapter {
         id: row.id.clone(),
         book: row.book,
         chapter: row.chapter,
         refers_to: targets.refers_to(
            ctx,
            row.refers_to.as_deref(),
            written.as_ref(),
            &prophecies,
            &mut links,
         ),
         written,
         written_from,
         writers: ctx.list(row.writers.iter().map(|w| writer_id(w.item)), &mut links),
         writers_label: row.writers_label.map(|t| ctx.text(t)),
         places: place.places,
         regions: place.regions,
         place_name: place.name,
         prophecies: prophecies.iter().map(|p| p.id.get_ref().clone()).collect(),
         sections: vec![],
         meta: ctx.meta(&row.meta, &links),
      };
      c.sections = row
         .sections
         .iter()
         .map(|s| section(ctx, &targets, s, &row, &c, &prophecies, &mut links))
         .collect();
      c.meta.unverified_links = links.dropped;
      chapters.push(c);
   }
   if errors.is_empty() {
      Ok(chapters)
   } else {
      Err(errors)
   }
}
