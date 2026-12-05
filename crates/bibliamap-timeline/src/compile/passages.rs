use super::{
   Context, MetaLayer,
   cascade::{self, RawItem, ResolvedChapter},
   people::{item_meta, writer_id},
};
use crate::{bible_ref::verse_id, compiled::*, raw};
use std::collections::{BTreeMap, BTreeSet};

type ByEntry = BTreeMap<String, Vec<Passage>>;

fn passage(
   from: PassageFrom,
   mode: PassageMode,
   refs: Vec<VerseRange>,
   (confidence, sources): (Confidence, Vec<Source>),
) -> Passage {
   Passage {
      mode,
      refs,
      from,
      chapter: None,
      prophecy: None,
      fulfilment: None,
      label: None,
      confidence,
      sources,
   }
}

fn passage_mode(mode: raw::PassageMode) -> PassageMode {
   match mode {
      raw::PassageMode::Narrates => PassageMode::Narrates,
      raw::PassageMode::Speaks => PassageMode::Speaks,
      raw::PassageMode::Recalls => PassageMode::Recalls,
      raw::PassageMode::Foretells => PassageMode::Foretells,
   }
}

fn entry_passages(
   ctx: &Context,
   out: &mut ByEntry,
   id: &str,
   refs: &raw::ScalarList,
   items: &[raw::Passage],
   chain: [MetaLayer; 2],
) {
   if !ctx.has(id) || (refs.is_empty() && items.is_empty()) {
      return;
   }
   let rows = out.entry(id.to_owned()).or_default();
   if !refs.is_empty() {
      rows.push(passage(
         PassageFrom::Refs,
         PassageMode::Narrates,
         ctx.refs(refs),
         ctx.sub_meta(&chain),
      ));
   }
   for item in items {
      rows.push(Passage {
         label: item.label.as_ref().map(|t| ctx.text(t)),
         ..passage(
            PassageFrom::Passage,
            passage_mode(item.mode.unwrap_or_default()),
            ctx.refs(&item.refs),
            item_meta(ctx, chain, item.confidence, &item.sources),
         )
      });
   }
}

fn refers_to(
   ctx: &Context,
   out: &mut ByEntry,
   items: Option<&[RawItem<raw::RefersTo>]>,
   chapter: &str,
   range: VerseRange,
) {
   for item in items.unwrap_or_default() {
      let (id, object) = match item.item {
         raw::RefersTo::Str(event) => (event, None),
         raw::RefersTo::Obj(r) => {
            let Some(id) = r.event.as_ref().or(r.person.as_ref()) else {
               continue;
            };
            (id, Some(r))
         }
      };
      if !ctx.has(id) {
         continue;
      }
      let mode = object.and_then(|r| r.mode).unwrap_or(raw::Mode::Narrates);
      let refs = match object {
         Some(r) if !r.refs.is_empty() => ctx.refs(&r.refs),
         _ => vec![range],
      };
      out.entry(id.clone()).or_default().push(Passage {
         chapter: Some(chapter.to_owned()),
         label: object.and_then(|r| r.label.as_ref()).map(|t| ctx.text(t)),
         ..passage(
            PassageFrom::RefersTo,
            passage_mode(mode.into()),
            refs,
            ctx.sub_meta(&item.chain),
         )
      });
   }
}

fn chapter_writers<'a>(
   ctx: &Context,
   out: &mut ByEntry,
   open_runs: &mut BTreeMap<&'a str, Vec<usize>>,
   ch: &ResolvedChapter<'a>,
   base: i32,
) {
   let mut whole_chapter = BTreeSet::new();
   for writer in &ch.writers {
      let id = writer_id(writer.item);
      if !ctx.has(id) {
         continue;
      }
      whole_chapter.insert(id);
      let rows = out.entry(id.to_owned()).or_default();
      let runs = open_runs.entry(id).or_default();
      // Keep an index per assertion: a writer can occur with different provenance.
      // Chapter ids advance by 1000 within a book, and adjacent books have a larger gap.
      runs.retain(|&i| rows[i].refs[0][1] >= base - 1000);
      let (confidence, sources) = ctx.sub_meta(&writer.chain);
      if let Some(&i) = runs
         .iter()
         .find(|&&i| rows[i].confidence == confidence && rows[i].sources == sources)
      {
         rows[i].refs[0][1] = base;
      } else {
         runs.push(rows.len());
         rows.push(passage(
            PassageFrom::Writer,
            PassageMode::Wrote,
            vec![[base, base]],
            (confidence, sources),
         ));
      }
   }

   for section in &ch.sections {
      let range = [
         base + i32::from(section.verses.0),
         base + i32::from(section.verses.1),
      ];
      for writer in &section.writers {
         let id = writer_id(writer.item);
         if ctx.has(id) && !whole_chapter.contains(id) {
            out.entry(id.to_owned()).or_default().push(passage(
               PassageFrom::Writer,
               PassageMode::Wrote,
               vec![range],
               ctx.sub_meta(&writer.chain),
            ));
         }
      }
   }
}

fn writings(ctx: &Context, out: &mut ByEntry) {
   let mut open_runs = BTreeMap::new();
   for ch in cascade::chapters(ctx) {
      if ch.blank {
         continue;
      }
      let base = verse_id(ch.book, ch.chapter, 0).expect("canonical chapter");
      refers_to(ctx, out, ch.refers_to.as_deref(), &ch.id, [base, base]);
      for section in ch.sections.iter().filter(|s| s.has_own_refers_to) {
         let range = [
            base + i32::from(section.verses.0),
            base + i32::from(section.verses.1),
         ];
         refers_to(ctx, out, section.refers_to.as_deref(), &ch.id, range);
      }
      chapter_writers(ctx, out, &mut open_runs, &ch, base);
   }
}

fn prophecies(ctx: &Context, out: &mut ByEntry) {
   for file in &ctx.parsed.prophecies {
      for prophecy in &file.data.prophecies {
         if !ctx.has(prophecy.id.get_ref()) {
            continue;
         }
         for f in &prophecy.fulfilments {
            if !ctx.has(f.id.get_ref()) {
               continue;
            }
            let p = Passage {
               label: f.label.as_ref().map(|t| ctx.text(t)),
               prophecy: Some(prophecy.id.get_ref().clone()),
               fulfilment: Some(f.id.get_ref().clone()),
               ..passage(
                  PassageFrom::Prophecy,
                  PassageMode::Foretells,
                  ctx.refs(&prophecy.refs),
                  ctx.sub_meta(&[f.into(), prophecy.into(), (&file.data.defaults).into()]),
               )
            };
            let (people, groups) = ctx.fulfilment_people_groups(f);
            for id in f.event.as_deref().into_iter().chain(people).chain(groups) {
               if ctx.has(id) {
                  out.entry(id.to_owned()).or_default().push(p.clone());
               }
            }
         }
      }
   }
}

// Both compiled enums are declared in contract order.
fn sort_key(p: &Passage) -> (u8, i32, u8) {
   (p.mode as u8, p.refs[0][0], p.from as u8)
}

fn order_and_deduplicate(rows: &mut Vec<Passage>) {
   rows.sort_by_key(sort_key);
   // Equal rows have the same sort key but another label or source may sit between them.
   let mut unique = Vec::with_capacity(rows.len());
   let mut start = 0;
   let mut previous_key = None;
   for row in rows.drain(..) {
      let key = sort_key(&row);
      if previous_key != Some(key) {
         start = unique.len();
         previous_key = Some(key);
      }
      if !unique[start..].contains(&row) {
         unique.push(row);
      }
   }
   *rows = unique;
}

pub(super) fn passages(ctx: &Context) -> ByEntry {
   let mut out = BTreeMap::new();
   for file in &ctx.parsed.people {
      for p in &file.data.people {
         entry_passages(
            ctx,
            &mut out,
            p.id.get_ref(),
            &p.refs,
            &p.passages,
            [p.into(), (&file.data.defaults).into()],
         );
      }
   }
   for file in &ctx.parsed.events {
      for e in &file.data.events {
         entry_passages(
            ctx,
            &mut out,
            e.id.get_ref(),
            &e.refs,
            &e.passages,
            [e.into(), (&file.data.defaults).into()],
         );
      }
   }
   for file in &ctx.parsed.groups {
      for g in &file.data.groups {
         entry_passages(
            ctx,
            &mut out,
            g.id.get_ref(),
            &g.refs,
            &[],
            [g.into(), (&file.data.defaults).into()],
         );
      }
   }
   writings(ctx, &mut out);
   prophecies(ctx, &mut out);
   for rows in out.values_mut() {
      order_and_deduplicate(rows);
   }
   out
}
