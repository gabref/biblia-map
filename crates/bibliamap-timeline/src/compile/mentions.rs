//! Count named verses once per person, using the full roster (including lineage
//! members) before review filtering. A pending namesake must still disambiguate
//! a checked person. Short refs and unresolved ties make this a conservative
//! estimate. To audit the scores, run the nwt_scores test with --nocapture.

use super::Context;
use crate::{Diagnostic, bible_ref::verse_id, compiled::VerseRange};
use anyhow::{Context as _, ensure};
use serde::Deserialize;
use std::{
   collections::{BTreeMap, HashMap, HashSet},
   fs,
   path::Path,
   sync::LazyLock,
};

fn clean(text: &str) -> String {
   text.replace(['ʹ', '·'], "")
}

#[derive(Deserialize)]
struct VerseText {
   label: String,
   text: String,
}

// The JSON keys are offsets, not verse ids. Read the chapter and verse from
// each label so missing verses never shift subsequent references.
fn load() -> anyhow::Result<Corpus> {
   let dir =
      Path::new(env!("CARGO_MANIFEST_DIR")).join("../../frontend/public/generated/nwt/verse-text");
   let mut corpus = Corpus::default();
   for book in &bibliamap_core::BOOKS {
      let path = dir.join(format!("{:02}.{}.json", book.book_number, book.slug));
      let rows: BTreeMap<u32, VerseText> =
         serde_json::from_slice(&fs::read(&path).with_context(|| path.display().to_string())?)
            .with_context(|| path.display().to_string())?;
      ensure!(!rows.is_empty(), "{} is empty", path.display());
      for row in rows.into_values() {
         let (chapter, verse) = row
            .label
            .rsplit_once(' ')
            .and_then(|(_, cv)| cv.split_once(':'))
            .with_context(|| format!("invalid verse label {}", row.label))?;
         let id = verse_id(book.book_number, chapter.parse()?, verse.parse()?)
            .map_err(anyhow::Error::msg)?;
         corpus.insert(id, &row.text);
      }
   }
   Ok(corpus)
}

// Reuse the text index across compilations, never the roster or its scores.
static NWT: LazyLock<anyhow::Result<Corpus>> = LazyLock::new(load);

#[derive(Default)]
struct Corpus {
   verses: Vec<(i32, String)>,
   // Verse index and byte position of each whole word. Retain the position to
   // distinguish "Mary Magdalene" from another Mary even in the same verse.
   hits: HashMap<String, Vec<(usize, usize)>>,
}

impl Corpus {
   fn insert(&mut self, id: i32, verse: &str) {
      let verse = clean(verse);
      let mut rest = verse.as_str();
      while !rest.is_empty() {
         rest = rest.trim_start_matches(separator);
         let word = rest.split(separator).next().unwrap();
         if word.is_empty() {
            break;
         }
         let hit = (self.verses.len(), verse.len() - rest.len());
         if let Some(hits) = self.hits.get_mut(word) {
            hits.push(hit);
         } else {
            self.hits.insert(word.to_owned(), vec![hit]);
         }
         rest = &rest[word.len()..];
      }
      self.verses.push((id, verse));
   }
}

// Tribal and geographical names without a dedicated group/place row, and
// words with common non-personal uses (especially sentence-initial So and On).
const TRIBES: &str = "Judah Reuben Simeon Levi Dan Naphtali Gad Asher Issachar Zebulun Joseph Benjamin Ephraim Manasseh";
const REFS_ONLY: &str = "Israel Jacob
   Edom Moab Ammon Canaan Gilead Elam Midian Seir Cush Aram Ham Amalek Tarshish Sheba Kedar Dedan Ophir Heth
   Eden Jabesh Anathoth Rimmon Rehob Debir Ziph Mamre Eglon Teman Mizraim
   So On Put Hen Mark Baal Caesar";

fn restricted_names(ctx: &Context) -> HashSet<String> {
   let mut names: HashSet<_> = REFS_ONLY
      .split_whitespace()
      .chain(TRIBES.split_whitespace())
      .map(str::to_ascii_lowercase)
      .collect();
   let mut add = |id: &str, name: &crate::raw::Text, aliases: &crate::raw::ScalarList| {
      names.insert(id.rsplit("-of-").next().unwrap().to_ascii_lowercase());
      let en = ctx.text(name).en;
      for n in std::iter::once(en.as_str()).chain(aliases.iter()) {
         names.insert(base(n).to_ascii_lowercase());
      }
   };
   for p in ctx.parsed.places.iter().flat_map(|f| &f.data.places) {
      add(p.id.get_ref(), &p.name, &p.aliases);
   }
   for g in ctx.parsed.groups.iter().flat_map(|f| &f.data.groups) {
      add(g.id.get_ref(), &g.name, &g.aliases);
   }
   for r in ctx.parsed.regions.iter().flat_map(|f| &f.data.regions) {
      add(r.id.get_ref(), &r.name, &r.aliases);
   }
   names
}

// Parentheses are editorial disambiguators, never part of the spoken name.
fn base(name: &str) -> &str {
   name.split(" (").next().unwrap().trim()
}

#[derive(Default)]
struct Names {
   bearers: Vec<usize>,
   phrases: Vec<String>,
   refs_only: bool,
}

// Prefer a direct reference (narrowest wins), then the chapter span bounded
// by refs in this book. A lone verse gives no wider span. Do not extrapolate
// group/place names beyond their personal ranges.
fn claim(refs: &[VerseRange], id: i32, refs_only: bool) -> Option<i32> {
   let mut first = i32::MAX;
   let mut last = 0;
   let mut span = false;
   let mut width = None;
   for &[start, end] in refs {
      if start / 1_000_000 != id / 1_000_000 {
         continue;
      }
      let end = if end % 1000 == 0 { end + 999 } else { end };
      if (start..=end).contains(&id) {
         width = Some(width.unwrap_or(i32::MAX).min(end - start));
      }
      span |= start != end || first != i32::MAX;
      first = first.min(start / 1000);
      last = last.max(end / 1000);
   }
   width
      .or_else(|| (span && !refs_only && (first..=last).contains(&(id / 1000))).then_some(i32::MAX))
}

impl Names {
   fn resolve(
      &self,
      refs: &[Vec<VerseRange>],
      id: i32,
      word: &str,
      verse: &str,
      seen: &mut [HashSet<i32>],
   ) {
      if !self.refs_only
         && let &[only] = self.bearers.as_slice()
      {
         seen[only].insert(id);
         return;
      }
      let mut best = None;
      let mut winners = Vec::new();
      for &i in &self.bearers {
         let Some(rank) = claim(&refs[i], id, self.refs_only) else {
            continue;
         };
         if best.is_none_or(|b| rank < b) {
            best = Some(rank);
            winners.clear();
            winners.push(i);
         } else if best == Some(rank) {
            winners.push(i);
         }
      }
      // Ties abstain unless the verse actually names as many people as
      // have a direct claim, e.g. both Marys at Matt 27:56.
      if winners.len() == 1
         || (best.is_some_and(|rank| rank != i32::MAX)
            && verse.split(separator).filter(|w| *w == word).count() >= winners.len())
      {
         for i in winners {
            seen[i].insert(id);
         }
      }
   }
}

fn separator(c: char) -> bool {
   // Keep compound names intact (Ben vs Ben-hadad), but allow possessives.
   !c.is_alphanumeric() && c != '-' && c != '_'
}

pub(super) fn scores<'a>(ctx: &'a Context) -> Result<BTreeMap<&'a str, usize>, Vec<Diagnostic>> {
   let corpus = NWT.as_ref().map_err(|error| {
      vec![Diagnostic {
         path: "nwt/verse-text".into(),
         line: 0,
         message: format!("{error:#}"),
      }]
   })?;
   Ok(count(ctx, corpus))
}

fn count<'a>(ctx: &'a Context, corpus: &Corpus) -> BTreeMap<&'a str, usize> {
   let restricted = restricted_names(ctx);
   let mut names = HashMap::<String, Names>::new();
   let mut refs = Vec::new();
   let mut people = Vec::new();
   for p in ctx.parsed.people.iter().flat_map(|f| &f.data.people) {
      let i = people.len();
      people.push(p.id.get_ref().as_str());
      let en = ctx.text(&p.name).en;
      let mut ranges = ctx.refs(&p.refs);
      // The sons' entries often cite only the list in Gen 35. Include the
      // family narrative from the births to Joseph's sons' blessing, stopping
      // before the tribal pronouncements (Gen 49). Dan in Gen 14 is a place.
      let family = 1_029_001..=1_048_999;
      if TRIBES.split_whitespace().any(|n| n == base(&en))
         && ranges.iter().any(|r| family.contains(&r[0]))
      {
         ranges.push([*family.start(), *family.end()]);
      }
      refs.push(ranges);
      for n in std::iter::once(en.as_str()).chain(p.aliases.iter()) {
         let name = clean(base(n));
         if name.is_empty() {
            continue;
         }
         let mut add = |key: &str| {
            let entry = names.entry(key.to_owned()).or_default();
            entry.refs_only = restricted.contains(&key.to_ascii_lowercase());
            if entry.bearers.last() != Some(&i) {
               entry.bearers.push(i);
            }
         };
         add(&name);
         // Also index the personal name in qualified forms (Mary Magdalene,
         // Saul of Tarsus). Prefer the full phrase at its own occurrence.
         if let Some((head, _)) = name.split_once(' ') {
            if !matches!(head, "King" | "Queen" | "Pharaoh") {
               add(head);
            }
            names.entry(head.to_owned()).or_default().phrases.push(name);
         }
      }
   }
   let mut seen = vec![HashSet::new(); people.len()];
   for (word, entry) in &names {
      let Some(hits) = corpus.hits.get(word) else {
         continue;
      };
      for &(index, offset) in hits {
         let (id, verse) = &corpus.verses[index];
         if collective(word, *id) {
            continue;
         }
         let text = &verse[offset..];
         let candidate = entry
            .phrases
            .iter()
            .filter(|phrase| {
               text
                  .strip_prefix(phrase.as_str())
                  .is_some_and(|rest| rest.chars().next().is_none_or(separator))
            })
            .max_by_key(|phrase| phrase.len())
            .map_or(entry, |name| &names[name]);
         candidate.resolve(&refs, *id, word, verse, &mut seen);
      }
   }
   people
      .into_iter()
      .zip(seen.iter().map(HashSet::len))
      .collect()
}

// Collective or ambiguous uses inside Jacob's otherwise personal Genesis span.
fn collective(word: &str, id: i32) -> bool {
   matches!(
      (word, id),
      (
         "Israel",
         1_032_032
            | 1_033_020
            | 1_034_007
            | 1_047_027
            | 1_048_020
            | 1_049_007
            | 1_049_016
            | 1_049_024
            | 1_049_028
      ) | ("Jacob", 1_049_007 | 1_049_024)
   )
}

#[cfg(test)]
mod tests {
   use super::*;
   use crate::{
      compile::{Set, density::importance, with_context},
      compiled::Importance,
   };

   fn sample(people: &str, verses: &[(i32, &str)]) -> BTreeMap<String, usize> {
      let mut corpus = Corpus::default();
      for &(id, text) in verses {
         corpus.insert(id, text);
      }
      let sources = [
         crate::Source {
            path: "people/fixture.toml".into(),
            kind: crate::FileKind::People,
            text: people.into(),
         },
         crate::Source {
            path: "groups/fixture.toml".into(),
            kind: crate::FileKind::Groups,
            text: "groups=[{id='kingdom-of-example', name='A kingdom'}]".into(),
         },
         crate::Source {
            path: "places/fixture.toml".into(),
            kind: crate::FileKind::Places,
            text: "places=[{id='town', name='A town', aliases=['Other'], region='south'}]".into(),
         },
      ];
      with_context(&sources, Set::All, |ctx| {
         count(&ctx, &corpus)
            .into_iter()
            .map(|(id, n)| (id.to_owned(), n))
            .collect()
      })
   }

   #[test]
   fn whole_names_and_aliases_count_once_per_verse() {
      let scores = sample(
         "people = [{id='p', name={en='Peter (apostle)', it='Pietro'}, aliases=['Cephas', 'Cephas']}]",
         &[
            (1_001_001, "Peʹ·ter, Peter and Ceʹphas."),
            (1_001_002, "Ce·phas’s"),
            (1_001_003, "Pietro Peters XPeter Bar-Peter Peter2"),
         ],
      );
      assert_eq!(scores["p"], 2);
   }

   #[test]
   fn specific_ref_beats_whole_chapter_and_unclaimed_names_are_skipped() {
      let scores = sample(
         r#"people = [
            {id="king", name="Saul (king)", refs="1 Sam 9-10"},
            {id="other", name="Saul", refs="1 Sam 10:2"},
            {id="paul", name="Paul", aliases="Saul of Tarsus", refs=["Acts 9", "Acts 13-28"]}
         ]"#,
         &[
            (9_009_001, "Saul"),
            (9_010_002, "Saul"),
            (9_010_025, "Saul"),
            (9_011_001, "Saul"),
            (44_011_001, "Saul"),
            (44_013_009, "Saul, Paul"),
         ],
      );
      assert_eq!((scores["king"], scores["other"], scores["paul"]), (2, 1, 2));
   }

   #[test]
   fn a_qualified_name_and_a_second_bearer_can_share_a_verse() {
      let scores = sample(
         r#"people = [
            {id="first", name="Mary Magdalene", refs="Matt 27:56"},
            {id="second", name="Mary", refs="Matt 27:56"}
         ]"#,
         &[
            (40_027_056, "Mary Magdalene and Mary"),
            (40_027_061, "Mary Magdalene"),
            (40_028_002, "Mary"),
         ],
      );
      assert_eq!((scores["first"], scores["second"]), (2, 1));
   }

   #[test]
   fn group_names_and_place_aliases_do_not_expand_to_the_whole_chapter() {
      let scores = sample(
         r#"people = [
            {id="judah", name="Judah", refs="Ezra 10:23-24"},
            {id="jacob", name="Jacob", aliases="Israel", refs="Gen 25-50"},
            {id="son", name="Ephraim", refs="Gen 48:5"},
            {id="example", name="Example", refs="Ezra 10:23"},
            {id="other", name="Other", refs="Ezra 10:25"}
         ]"#,
         &[
            (15_010_023, "Judah, Example and Other"),
            (15_010_025, "Judah, Example and Other"),
            (1_035_010, "Israel"),
            (1_047_027, "Israel"),
            (1_048_005, "Ephraim"),
            (2_001_001, "Israel and Ephraim"),
         ],
      );
      assert_eq!((scores["judah"], scores["jacob"], scores["son"]), (1, 1, 1));
      assert_eq!((scores["example"], scores["other"]), (1, 1));
   }

   #[test]
   fn nwt_distinct_verses_before_attribution() {
      let corpus = NWT.as_ref().unwrap();
      for (word, expected) in [
         ("David", 899),
         ("Peter", 151),
         ("Daniel", 72),
         ("Isaiah", 55),
         ("Mary", 45),
         ("Absalom", 90),
         ("Zechariah", 54),
         ("Boaz", 26),  // Boʹaz in Ruth 2:1
         ("Naomi", 22), // Na·oʹmi in the same verse
      ] {
         let ids: HashSet<_> = corpus.hits[word]
            .iter()
            .map(|&(i, _)| corpus.verses[i].0)
            .collect();
         assert_eq!(ids.len(), expected, "{word}");
      }
   }

   #[test]
   fn nwt_scores() {
      let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/timeline");
      let sources = crate::load_dir(&root).unwrap();
      with_context(&sources, Set::All, |ctx| {
         let scores = scores(&ctx).unwrap();
         for (id, score) in &scores {
            println!("{id}\t{score}");
         }
         for (id, expected) in [
            ("david", 899),
            ("jesus-called-justus", 1),
            ("jesus-son-of-eliezer", 1),
            ("isaiah", 55),
            ("boaz", 26),
            ("naomi", 22),
            ("absalom", 92),
            ("peter", 173),
            ("simon-father-of-judas-iscariot", 3),
            ("simon-brother-of-jesus", 2),
            ("simon-of-cyrene", 3),
            ("simon-pharisee-hosted-jesus", 3),
            ("simon-sorcerer", 4),
            ("simon-the-leper", 2),
            ("james-father-of-judas", 2),
            ("james-son-of-zebedee", 19),
            ("daniel", 65),
            ("mary-mother-of-jesus", 19),
            ("mary-magdalene", 13),
            ("mary-of-bethany", 11),
            ("mary-of-rome", 1),
            ("saul", 324),
            ("zechariah-father-of-john", 9),
            ("eliakim-son-of-hilkiah", 4),
            ("judah-son-of-jacob", 23),
            ("benjamin", 15),
            ("ephraim", 8),
            ("so-king-of-egypt", 1),
         ] {
            assert_eq!(scores[id], expected, "{id}");
         }
         for (id, minimum) in [
            ("jesus", 850),
            ("apostle-john", 25),
            ("james-son-of-zebedee", 15),
            ("john-the-baptist", 50),
            ("herod-antipas", 24),
            ("james-brother-of-jesus", 10),
            ("james-son-of-alphaeus", 7),
            ("jonah-father-of-peter", 5),
            ("joseph", 155),
            ("joseph-husband-of-mary", 14),
            ("joseph-of-arimathea", 6),
            ("judas-iscariot", 23),
            ("jude-brother-of-jesus", 3),
            ("mark", 7),
            ("mary-mother-of-james-and-joses", 8),
            ("paul", 176),
            ("philip-apostle", 15),
            ("philip-brother-of-herod", 2),
            ("simon-tanner", 4),
            ("simon-the-cananaean", 4),
            ("thaddaeus", 5),
            ("zechariah", 6),
         ] {
            assert!(scores[id] >= minimum, "{id}: {}", scores[id]);
         }
         for id in ["david", "peter", "daniel", "isaiah", "mary-mother-of-jesus"] {
            assert_eq!(importance(scores[id]), Importance::Major, "{id}");
         }
      });
   }
}
