//! Resolve writings before the chapter, prophecy, people and passage writers consume them.
use super::{Context, MetaLayer, Set};
use crate::{
   bible_ref::parse_chapter_range,
   books::chapter_id,
   compiled::{Confidence, Instant, Qualifier, Review, When, WrittenFrom},
   raw,
};
use bibliamap_core::BOOKS;
use std::collections::BTreeSet;

pub struct ResolvedBook<'a> {
   pub book: u8,
   pub file: Option<&'a raw::WritingFile>,
   pub checked: bool,
   pub chain: Vec<MetaLayer<'a>>,
   pub blank: bool,
}

#[derive(Clone)]
pub struct RawItem<'a, T> {
   pub item: &'a T,
   pub chain: Vec<MetaLayer<'a>>,
}

#[derive(Clone)]
pub struct ResolvedSection<'a> {
   pub verses: (u16, u16),
   pub written: Option<(When, WrittenFrom)>,
   pub writers: Vec<RawItem<'a, raw::Writer>>,
   pub writers_label: Option<&'a raw::Text>,
   pub place: Option<&'a raw::WritingPlace>,
   pub refers_to: Option<Vec<RawItem<'a, raw::RefersTo>>>,
   pub has_own_refers_to: bool,
   pub meta: Vec<MetaLayer<'a>>,
   pub checked: bool,
}

#[derive(Clone)]
pub struct ResolvedChapter<'a> {
   pub book: u8,
   pub chapter: u16,
   pub id: String,
   pub written: Option<(When, WrittenFrom)>,
   pub writers: Vec<RawItem<'a, raw::Writer>>,
   pub writers_label: Option<&'a raw::Text>,
   pub place: Option<&'a raw::WritingPlace>,
   pub refers_to: Option<Vec<RawItem<'a, raw::RefersTo>>>,
   pub meta: Vec<MetaLayer<'a>>,
   pub checked: bool,
   pub blank: bool,
   pub sections: Vec<ResolvedSection<'a>>,
   /// Pending sections removed from a checked chapter, for its unverifiedLinks.
   pub dropped_sections: u32,
}

pub fn books<'a>(ctx: &Context<'a>) -> Vec<ResolvedBook<'a>> {
   BOOKS
      .iter()
      .map(|b| {
         let book = b.book_number;
         let file = ctx
            .parsed
            .writings
            .iter()
            .map(|w| &w.data)
            .find(|w| *w.book.get_ref() == book);
         let chain = file
            .map(|w| vec![w.into(), MetaLayer::defaults(&w.defaults)])
            .unwrap_or_default();
         let checked = ctx.effective_review(&chain).0 == Review::Checked;
         ResolvedBook {
            book,
            file,
            checked,
            blank: ctx.set == Set::Checked && !checked,
            chain,
         }
      })
      .collect()
}

fn assertions<'a, T>(
   list: &'a [raw::StrOr<T>],
   container: MetaLayer<'a>,
   defaults: &'a raw::Defaults,
   metadata: impl Fn(&'a T) -> (Option<Confidence>, &'a raw::Sources),
) -> Vec<RawItem<'a, raw::StrOr<T>>> {
   list
      .iter()
      .map(|item| {
         let mut chain = Vec::new();
         if let raw::StrOr::Obj(record) = item {
            let (confidence, sources) = metadata(record);
            chain.push(MetaLayer {
               confidence,
               sources,
               review: None,
               reviewed_by: None,
               contributed_by: &[],
            });
         }
         chain.extend([container, MetaLayer::defaults(defaults)]);
         RawItem { item, chain }
      })
      .collect()
}

fn book_date(ctx: &Context, file: &raw::WritingFile) -> Option<(When, WrittenFrom)> {
   if let Some(composed) = &file.composed {
      let (lo, hi) = match ctx.when(composed) {
         When::Instant(i) => (i.lo, i.hi),
         When::Span(s) => (s.from.and_then(|i| i.lo), s.to.and_then(|i| i.hi)),
      };
      let window = Instant {
         lo,
         hi,
         q: Qualifier::Between,
         ..Default::default()
      };
      Some((When::Instant(window), WrittenFrom::Composed))
   } else {
      file
         .written
         .as_ref()
         .map(|w| (ctx.when(w), WrittenFrom::Book))
   }
}

impl<'a> ResolvedChapter<'a> {
   fn from_book(ctx: &Context, book: &ResolvedBook<'a>, chapter: u16) -> Self {
      let file = book.file;
      Self {
         book: book.book,
         chapter,
         id: chapter_id(book.book, chapter),
         written: file.and_then(|w| book_date(ctx, w)),
         writers: file
            .map(|w| {
               assertions(&w.writers, w.into(), &w.defaults, |item| {
                  (item.confidence, &item.sources)
               })
            })
            .unwrap_or_default(),
         writers_label: file.and_then(|w| w.writers_label.as_ref()),
         place: file.and_then(|w| w.place.as_ref()),
         refers_to: file.and_then(|w| {
            w.refers_to.as_ref().map(|r| {
               assertions(r, w.into(), &w.defaults, |item| {
                  (item.confidence, &item.sources)
               })
            })
         }),
         meta: book.chain.clone(),
         checked: book.checked,
         blank: book.blank,
         sections: Vec::new(),
         dropped_sections: 0,
      }
   }

   fn apply(&mut self, ctx: &Context, change: &'a raw::Override, defaults: &'a raw::Defaults) {
      if let Some(written) = &change.written {
         self.written = Some((ctx.when(written), WrittenFrom::Chapter));
      }
      let layer = MetaLayer::from(change);
      if let Some(writers) = &change.writers {
         self.writers = assertions(writers, layer, defaults, |item| {
            (item.confidence, &item.sources)
         });
      }
      self.writers_label = change.writers_label.as_ref().or(self.writers_label);
      self.place = change.place.as_ref().or(self.place);
      if let Some(list) = &change.refers_to {
         self.refers_to = Some(assertions(list, layer, defaults, |item| {
            (item.confidence, &item.sources)
         }));
      }
      self.meta.insert(0, layer);
      self.checked = ctx.effective_review(&self.meta).0 == Review::Checked;
      self.blank = ctx.set == Set::Checked && !self.checked;
   }

   fn resolve(
      &mut self,
      ctx: &Context,
      changes: &[&'a raw::Override],
      defaults: &'a raw::Defaults,
   ) {
      for change in changes.iter().filter(|o| o.verses.is_none()) {
         self.apply(ctx, change, defaults);
      }
      if self.blank {
         self.written = None;
         self.writers.clear();
         self.writers_label = None;
         self.place = None;
         self.refers_to = None;
         return;
      }

      // Each section inherits the fully resolved chapter, independently of other sections.
      let mut sections = Vec::new();
      for (change, verses) in changes
         .iter()
         .filter_map(|&change| change.verses.as_ref().map(|verses| (change, verses)))
      {
         let mut row = self.clone();
         row.apply(ctx, change, defaults);
         if row.blank {
            self.dropped_sections += 1;
         } else {
            sections.push(ResolvedSection {
               verses: verse_range(&verses.0),
               written: row.written,
               writers: row.writers,
               writers_label: row.writers_label,
               place: row.place,
               refers_to: row.refers_to,
               has_own_refers_to: change.refers_to.is_some(),
               meta: row.meta,
               checked: row.checked,
            });
         }
      }
      sections.sort_by_key(|s| s.verses);
      self.sections = sections;
   }
}

fn verse_range(text: &str) -> (u16, u16) {
   let (first, last) = text.split_once(['-', '–']).unwrap_or((text, text));
   let verse = |s: &str| s.trim().parse().expect("validated section verse");
   (verse(first), verse(last))
}

pub fn chapters<'a>(ctx: &Context<'a>) -> Vec<ResolvedChapter<'a>> {
   let mut result = Vec::new();
   for (canonical, book) in BOOKS.iter().zip(books(ctx)) {
      let mut changes = vec![Vec::new(); usize::from(canonical.chapters)];
      if let Some(file) = book.file {
         for change in &file.overrides {
            // Overlapping selectors in one override still apply it just once.
            let mut selected = BTreeSet::new();
            for selector in change.chapters.get_ref().iter() {
               let (start, end) =
                  parse_chapter_range(book.book, selector).expect("validated chapter selector");
               selected.extend(start..=end);
            }
            for chapter in selected {
               changes[usize::from(chapter - 1)].push(change);
            }
         }
      }
      for (chapter, covering) in (1..=canonical.chapters).zip(changes) {
         let mut row = ResolvedChapter::from_book(ctx, &book, chapter);
         if let Some(file) = book.file {
            row.resolve(ctx, &covering, &file.defaults);
         }
         result.push(row);
      }
   }
   result
}
