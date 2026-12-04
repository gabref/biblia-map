//! Names and locations for links across timeline entries, chapters and articles.
use crate::{
   bible_ref, books, raw,
   validate::{Loaded, Parsed, line_of},
};
use serde::Serialize;
use std::collections::BTreeMap;
use toml::Spanned;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Lang {
   En,
   It,
   Pt,
}

impl Lang {
   pub fn as_str(self) -> &'static str {
      match self {
         Self::En => "en",
         Self::It => "it",
         Self::Pt => "pt",
      }
   }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct LangText {
   pub en: String,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub it: Option<String>,
   #[serde(skip_serializing_if = "Option::is_none")]
   pub pt: Option<String>,
}

impl LangText {
   pub fn from_raw(text: &raw::Text) -> Self {
      match text {
         raw::Text::Str(en) => Self {
            en: en.clone(),
            it: None,
            pt: None,
         },
         raw::Text::Obj(t) => Self {
            en: t.en.clone().unwrap_or_default(),
            it: t.it.as_ref().filter(|s| !s.trim().is_empty()).cloned(),
            pt: t.pt.as_ref().filter(|s| !s.trim().is_empty()).cloned(),
         },
      }
   }
   pub fn get(&self, lang: Lang) -> &str {
      match lang {
         Lang::En => &self.en,
         Lang::It => self.it.as_deref().unwrap_or(&self.en),
         Lang::Pt => self.pt.as_deref().unwrap_or(&self.en),
      }
   }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum EntryKind {
   Region,
   Place,
   Group,
   Territory,
   Person,
   Lineage,
   Event,
   Journey,
   Prophecy,
   Fulfilment,
   Chapter,
}

#[derive(Debug)]
pub struct EntryInfo {
   pub kind: EntryKind,
   pub name: LangText,
   pub path: String,
   pub line: u64,
}
#[derive(Debug)]
pub struct ArticleInfo {
   pub path: String,
   pub line: u64,
   pub title: LangText,
}
#[derive(Debug, PartialEq, Eq)]
pub enum Resolved {
   Entry {
      id: String,
      kind: EntryKind,
      name: LangText,
      former: Option<String>,
   },
   Article {
      id: String,
   },
   Verse(Vec<[i32; 2]>),
   Unknown,
}

#[derive(Default)]
pub struct Index {
   entries: BTreeMap<String, EntryInfo>,
   // Every formerIds list belongs to a current declaration, even after successive renames.
   redirects: BTreeMap<String, String>,
   articles: BTreeMap<String, ArticleInfo>,
}

impl Index {
   fn insert<T>(
      &mut self,
      file: &Loaded<T>,
      id: &Spanned<String>,
      former: &raw::ScalarList,
      kind: EntryKind,
      name: LangText,
   ) {
      self.entries.insert(
         id.get_ref().clone(),
         EntryInfo {
            kind,
            name,
            path: file.path.clone(),
            line: line_of(&file.line_starts, id.span().start),
         },
      );
      for old in former.iter() {
         self.redirects.insert(old.into(), id.get_ref().clone());
      }
   }

   pub(crate) fn build(parsed: &Parsed) -> Self {
      let mut index = Self::default();
      macro_rules! named_entries {
         ($files:ident, $kind:ident, $name:ident) => {
            for file in &parsed.$files {
               for entry in &file.data.$files {
                  index.insert(
                     file,
                     &entry.id,
                     &entry.former_ids,
                     EntryKind::$kind,
                     LangText::from_raw(&entry.$name),
                  );
               }
            }
         };
      }
      named_entries!(regions, Region, name);
      named_entries!(places, Place, name);
      named_entries!(groups, Group, name);
      named_entries!(people, Person, name);
      named_entries!(events, Event, title);
      named_entries!(lineages, Lineage, title);
      named_entries!(journeys, Journey, title);
      named_entries!(prophecies, Prophecy, title);

      for file in &parsed.territories {
         for t in &file.data.territories {
            let name = t
               .label
               .as_ref()
               .map(LangText::from_raw)
               .or_else(|| index.entry(&t.group).map(|g| g.name.clone()))
               .unwrap_or_else(|| LangText {
                  en: t.group.clone(),
                  it: None,
                  pt: None,
               });
            index.insert(file, &t.id, &t.former_ids, EntryKind::Territory, name);
         }
      }
      for file in &parsed.prophecies {
         for prophecy in &file.data.prophecies {
            for f in &prophecy.fulfilments {
               let name = f
                  .label
                  .as_ref()
                  .map(LangText::from_raw)
                  .or_else(|| {
                     f.event
                        .as_ref()
                        .and_then(|id| index.entry(id))
                        .map(|e| e.name.clone())
                  })
                  .unwrap_or_else(|| LangText::from_raw(&prophecy.title));
               index.insert(file, &f.id, &f.former_ids, EntryKind::Fulfilment, name);
            }
         }
      }
      for file in &parsed.articles {
         let meta = &file.data;
         index.articles.insert(
            meta.id.get_ref().clone(),
            ArticleInfo {
               path: file.path.clone(),
               line: line_of(&file.line_starts, meta.id.span().start),
               title: LangText::from_raw(meta.title.get_ref()),
            },
         );
      }
      index
   }
   pub fn entry(&self, id: &str) -> Option<&EntryInfo> {
      self.entries.get(id)
   }
   pub fn redirect(&self, id: &str) -> Option<&str> {
      self.redirects.get(id).map(String::as_str)
   }
   pub fn chapter(&self, id: &str) -> Option<(u8, u16)> {
      books::parse_chapter_id(id)
   }
   pub fn article(&self, id: &str) -> Option<&ArticleInfo> {
      self.articles.get(id)
   }

   fn resolve_entry(&self, target: &str) -> Resolved {
      let id = if self.entry(target).is_some() {
         target
      } else {
         self.redirect(target).unwrap_or(target)
      };
      if let Some(e) = self.entry(id) {
         Resolved::Entry {
            id: id.into(),
            kind: e.kind,
            name: e.name.clone(),
            former: (target != id).then(|| target.into()),
         }
      } else if let Some((book, chapter)) = self.chapter(target) {
         let (en, it) = books::chapter_name(book, chapter);
         Resolved::Entry {
            id: target.into(),
            kind: EntryKind::Chapter,
            name: LangText {
               en,
               it: Some(it),
               pt: None,
            },
            former: None,
         }
      } else {
         Resolved::Unknown
      }
   }
   pub fn resolve_ref(&self, target: &str) -> Resolved {
      if let Some(id) = target.strip_prefix("article:") {
         return if self.article(id).is_some() {
            Resolved::Article { id: id.into() }
         } else {
            Resolved::Unknown
         };
      }
      self.resolve_entry(target)
   }
   pub fn resolve(&self, target: &str) -> Resolved {
      match self.resolve_entry(target) {
         Resolved::Unknown => {
            let refs = target
               .split(';')
               .map(|part| bible_ref::parse_ref(part.trim()).map(|r| [r.start, r.end]))
               .collect::<Result<Vec<_>, _>>();
            refs.map_or(Resolved::Unknown, Resolved::Verse)
         }
         entry => entry,
      }
   }
}

#[cfg(test)]
mod tests {
   use super::*;
   use crate::{FileKind, Report, Source, validate::parse_sources};

   #[test]
   fn blank_translations_fall_back_to_english_and_are_omitted_from_json() {
      let raw = toml::from_str("en = 'David'\nit = '  '\npt = \"\\t\\n\"").unwrap();
      let text = LangText::from_raw(&raw);
      assert_eq!(text.get(Lang::It), "David");
      assert_eq!(text.get(Lang::Pt), "David");
      assert_eq!(
         serde_json::to_value(text).unwrap(),
         serde_json::json!({"en": "David"})
      );
   }

   #[test]
   fn resolves_links_in_their_own_namespace() {
      let sources = [
         Source {
            path: "people/p.toml".into(),
            kind: FileKind::People,
            text: r#"[[people]]
id = "david"
name = { en = "David", it = "Davide" }
formerIds = ["old-david"]
"#
            .into(),
         },
         Source {
            path: "research/david/meta.toml".into(),
            kind: FileKind::ArticleMeta,
            text: r#"id = "david"
title = "Article"
summary = "About David"
about = ["david"]
updated = "2024-12-01"
"#
            .into(),
         },
      ];
      let mut report = Report::default();
      let index = Index::build(&parse_sources(&sources, &mut report));
      assert!(report.errors.is_empty());
      let info = index.entry("david").unwrap();
      assert_eq!((info.path.as_str(), info.line), ("people/p.toml", 2));
      assert_eq!(info.name.get(Lang::It), "Davide");
      assert_eq!(info.name.get(Lang::Pt), "David");
      assert_eq!(
         index.resolve("old-david"),
         Resolved::Entry {
            id: "david".into(),
            kind: EntryKind::Person,
            name: info.name.clone(),
            former: Some("old-david".into())
         }
      );
      assert!(index.entry("genesis-1").is_none());
      assert!(matches!(
         index.resolve("genesis-1"),
         Resolved::Entry {
            kind: EntryKind::Chapter,
            ..
         }
      ));
      assert_eq!(
         index.resolve_ref("article:david"),
         Resolved::Article { id: "david".into() }
      );
      assert_eq!(index.resolve("article:david"), Resolved::Unknown);
      let refs = "Jer 25:11-12; Ps 90";
      assert_eq!(
         index.resolve(refs),
         Resolved::Verse(vec![[24025011, 24025012], [19090000, 19090000]])
      );
      assert_eq!(index.resolve_ref(refs), Resolved::Unknown);
      assert_eq!(index.resolve("Ps 90; nowhere"), Resolved::Unknown);
   }
}
