//! Article credit for the full roster. See docs/timeline/importance.md.
use super::{Context, mentions, research::Research};
use crate::{
   Diagnostic,
   compiled::{Block, Importance, Inline, InlineNode},
   index::Lang,
};
use serde::Deserialize;
use std::collections::{BTreeMap, BTreeSet};

// A long biography (900 words) can move an otherwise unnamed person to
// normal. Even 16,000 words add about 107 points alongside David's 899 verses.
const WORDS_PER_VERSE: usize = 150;

// Inclusive minima for normal and major. The frequency drops by more than
// half from five to six verses. Fifteen isolates the top 4.4% by verses alone.
const THRESHOLDS: (usize, usize) = (6, 15);

pub(super) fn importance(score: usize) -> Importance {
   let (normal, major) = THRESHOLDS;
   if score >= major {
      Importance::Major
   } else if score >= normal {
      Importance::Normal
   } else {
      Importance::Minor
   }
}

// Only the published tie-breaker is rounded. Tier thresholds use the raw score.
pub(super) fn published_importance(score: f64) -> (Importance, f64) {
   (importance(score as usize), (score * 100.0).round() / 100.0)
}

#[derive(Deserialize)]
struct Insight {
   id: String,
   words: usize,
}

fn insight() -> Result<BTreeMap<String, usize>, Vec<Diagnostic>> {
   let rows: Vec<Insight> = serde_json::from_str(include_str!(
      "../../../../data/insight-people.json"
   ))
   .map_err(|error| {
      vec![Diagnostic {
         path: "data/insight-people.json".into(),
         line: error.line() as u64,
         message: error.to_string(),
      }]
   })?;
   Ok(rows.into_iter().map(|row| (row.id, row.words)).collect())
}

// Visit rendered Markdown so that URLs, table syntax and formatting do not
// inflate the length. A literal [[id]] inside code is not an entry link.
fn inlines<'a>(nodes: &'a [Inline], ids: &mut BTreeSet<&'a str>, text: &mut String) {
   for node in nodes {
      match node {
         Inline::Text(s) | Inline::Node(InlineNode::Code { text: s }) => text.push_str(s),
         Inline::Node(InlineNode::Break) => text.push(' '),
         Inline::Node(InlineNode::Entry { id, children, .. }) => {
            ids.insert(id);
            inlines(children, ids, text);
         }
         Inline::Node(
            InlineNode::Strong { children }
            | InlineNode::Emphasis { children }
            | InlineNode::Link { children, .. }
            | InlineNode::Verse { children, .. },
         ) => inlines(children, ids, text),
      }
   }
}

fn length<'a>(blocks: &'a [Block], ids: &mut BTreeSet<&'a str>) -> usize {
   let mut count = 0;
   for block in blocks {
      let mut cell = |nodes| {
         let mut text = String::new();
         inlines(nodes, ids, &mut text);
         text
            .split_whitespace()
            .filter(|w| w.contains(char::is_alphanumeric))
            .count()
      };
      count += match block {
         Block::Heading { children, .. } | Block::Paragraph { children } => cell(children),
         Block::Quote { children } => length(children, ids),
         Block::List { items, .. } => items.iter().map(|item| length(item, ids)).sum(),
         Block::Table { head, rows, .. } => head
            .iter()
            .chain(rows.iter().flatten())
            .map(|c| cell(c))
            .sum(),
         Block::Rule => 0,
      };
   }
   count
}

fn local_words<'a>(
   research: &'a Research,
   people: &BTreeMap<&str, usize>,
) -> BTreeMap<&'a str, f64> {
   let (articles, bodies) = research;
   let mut coverage = BTreeMap::new();
   for article in articles {
      let ids: BTreeSet<_> = article.about.iter().map(String::as_str).collect();
      coverage.insert(article.id.as_str(), (ids, 0));
   }
   for body in bodies.values() {
      let (ids, words) = coverage.get_mut(body.id.as_str()).expect("validated body");
      let n = length(&body.blocks, ids);
      if body.lang == Lang::En {
         *words = n;
      }
   }
   let mut totals = BTreeMap::new();
   for (mut ids, words) in coverage.into_values() {
      ids.retain(|id| people.contains_key(id));
      if !ids.is_empty() && words > 0 {
         let share = words as f64 / ids.len() as f64;
         for id in ids {
            *totals.entry(id).or_default() += share;
         }
      }
   }
   totals
}

fn score(verses: usize, local: f64, insight: usize) -> f64 {
   verses as f64 + (local + insight as f64) / WORDS_PER_VERSE as f64
}

pub(super) fn scores<'a>(
   ctx: &'a Context,
   research: &Research,
) -> Result<BTreeMap<&'a str, f64>, Vec<Diagnostic>> {
   let mentions = mentions::scores(ctx)?;
   let local = local_words(research, &mentions);
   let insight = insight()?;
   Ok(mentions
      .into_iter()
      .map(|(id, verses)| {
         let words = local.get(id).copied().unwrap_or_default();
         let article = insight.get(id).copied().unwrap_or_default();
         (id, score(verses, words, article))
      })
      .collect())
}

#[cfg(test)]
mod tests {
   use super::*;
   use crate::compile::{Set, research, with_context};
   use std::path::Path;

   #[test]
   fn rounding_up_to_a_threshold_does_not_promote_the_person() {
      assert_eq!(published_importance(14.996), (Importance::Normal, 15.0));
   }

   #[test]
   fn thresholds_are_inclusive() {
      assert_eq!(importance(0), Importance::Minor);
      assert_eq!(importance(5), Importance::Minor);
      assert_eq!(importance(6), Importance::Normal);
      assert_eq!(importance(14), Importance::Normal);
      assert_eq!(importance(15), Importance::Major);
   }

   #[test]
   fn add_both_sources_before_comparing_with_thresholds() {
      assert_eq!(score(5, 0.5, 149) as usize, 5);
      assert_eq!(score(5, 1., 149), 6.);
      assert_eq!(score(2, 0., 1950), 15.);
   }

   #[test]
   fn density_scores() {
      let data = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data");
      let sources = crate::load_all(
         &data.join("timeline"),
         &data.join("research"),
         &data.join("checklists"),
      )
      .unwrap();
      with_context(&sources, Set::All, |ctx| {
         let research = research::research(&ctx);
         let counts = mentions::scores(&ctx).unwrap();
         let local = local_words(&research, &counts);
         let insight = insight().unwrap();
         assert_eq!(local["sennacherib"], 221.75);
         assert_eq!(insight["apostle-john"], 2160);
         let results = scores(&ctx, &research).unwrap();
         assert_eq!(
            importance(results["simon-father-of-judas-iscariot"] as usize),
            Importance::Minor
         );
         for (id, verses) in counts {
            let research = local.get(id).copied().unwrap_or_default();
            let wol = insight.get(id).copied().unwrap_or_default();
            let total = score(verses, research, wol);
            assert_eq!(results[id], total);
            println!(
               "{id}\t{verses}\t{research}\t{wol}\t{total}\t{:?}",
               importance(results[id] as usize)
            );
         }
      });
   }
}
