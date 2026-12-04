use super::Context;
use crate::compiled::{ArticleBody, ArticleSummary, ResearchIndex};
use std::collections::BTreeMap;

pub(super) fn research(_ctx: &Context) -> (Vec<ArticleSummary>, BTreeMap<String, ArticleBody>) {
   // Track R, Task 15.
   (Vec::new(), BTreeMap::new())
}

pub(super) fn index(_ctx: &Context, articles: &[ArticleSummary]) -> ResearchIndex {
   // Track R, Task 15.
   ResearchIndex {
      articles: articles.to_vec(),
      ..Default::default()
   }
}
