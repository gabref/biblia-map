use super::{Context, MetaLayer, Set, context::Links};
use crate::{
   compiled::{
      ArticleBody, ArticleMeta, ArticleSummary, Block, Inline, InlineNode, ResearchEntryRef,
      ResearchIndex,
   },
   index::Resolved,
   markdown,
};
use std::collections::BTreeMap;

fn filter_inlines(ctx: &Context, nodes: &mut Vec<Inline>, links: &mut Links) {
   let mut kept = Vec::new();
   for mut node in std::mem::take(nodes) {
      match &mut node {
         Inline::Node(InlineNode::Entry { id, children, .. }) if !ctx.has(id) => {
            links.dropped += 1;
            kept.append(children);
            continue;
         }
         Inline::Node(
            InlineNode::Strong { children }
            | InlineNode::Emphasis { children }
            | InlineNode::Link { children, .. },
         ) => filter_inlines(ctx, children, links),
         // Entry and verse labels are plain text.
         _ => {}
      }
      kept.push(node);
   }
   *nodes = markdown::merge_text(kept);
}

fn filter_blocks(ctx: &Context, blocks: &mut [Block], links: &mut Links) {
   for block in blocks {
      match block {
         Block::Heading { children, .. } | Block::Paragraph { children } => {
            filter_inlines(ctx, children, links)
         }
         Block::Quote { children } => filter_blocks(ctx, children, links),
         Block::List { items, .. } => {
            for item in items {
               filter_blocks(ctx, item, links);
            }
         }
         Block::Table { head, rows, .. } => {
            for cell in head.iter_mut().chain(rows.iter_mut().flatten()) {
               filter_inlines(ctx, cell, links);
            }
         }
         Block::Rule => {}
      }
   }
}

pub(super) type Research = (Vec<ArticleSummary>, BTreeMap<String, ArticleBody>);

pub(super) fn research(ctx: &Context) -> Research {
   let mut bodies = BTreeMap::new();
   let mut most_removed = BTreeMap::<&str, u32>::new();
   for body in &ctx.parsed.bodies {
      let id = &body.article;
      if !ctx.has(&format!("article:{id}")) {
         continue;
      }
      let mut blocks = markdown::parse(&body.text, body.lang, ctx.index).blocks;
      if ctx.set == Set::Checked {
         let mut links = Links::default();
         filter_blocks(ctx, &mut blocks, &mut links);
         let count = most_removed.entry(id).or_default();
         *count = (*count).max(links.dropped);
      }
      bodies.insert(
         format!("research/{id}.{}.json", body.lang.as_str()),
         ArticleBody {
            id: id.clone(),
            lang: body.lang,
            blocks,
         },
      );
   }

   let mut articles = Vec::new();
   for file in &ctx.parsed.articles {
      let article = &file.data;
      let id = article.id.get_ref();
      if !ctx.has(&format!("article:{id}")) {
         continue;
      }
      let mut links = Links {
         dropped: most_removed.get(id.as_str()).copied().unwrap_or_default(),
      };
      let about = ctx.list(
         article
            .about
            .get_ref()
            .iter()
            .map(|id| ctx.index.redirect(id).unwrap_or(id)),
         &mut links,
      );
      let (review, reviewed_by) = ctx.effective_review(&[MetaLayer {
         confidence: None,
         sources: &article.sources,
         review: article.review,
         reviewed_by: article.reviewed_by.as_deref(),
         contributed_by: &[],
      }]);
      articles.push(ArticleSummary {
         id: id.clone(),
         title: ctx.text(article.title.get_ref()),
         summary: ctx.text(article.summary.get_ref()),
         about,
         refs: ctx.refs(&article.refs),
         updated: article.updated.get_ref().clone(),
         bodies: BTreeMap::new(),
         meta: ArticleMeta {
            review,
            reviewed_by,
            contributed_by: article.contributed_by.clone().unwrap_or_default(),
            sources: ctx.sources(&article.sources),
            unverified_links: links.dropped,
         },
      });
   }
   articles.sort_by(|a, b| b.updated.cmp(&a.updated).then_with(|| a.id.cmp(&b.id)));
   (articles, bodies)
}

pub(super) fn index(ctx: &Context, articles: &[ArticleSummary]) -> ResearchIndex {
   let mut index = ResearchIndex {
      articles: articles.to_vec(),
      ..Default::default()
   };
   for article in articles {
      for id in &article.about {
         index
            .by_entry
            .entry(id.clone())
            .or_default()
            .push(article.id.clone());
         index.entries.entry(id.clone()).or_insert_with(|| {
            let Resolved::Entry { kind, name, .. } = ctx.index.resolve_ref(id) else {
               unreachable!("validated article target `{id}`")
            };
            ResearchEntryRef { kind, name }
         });
      }
   }
   index
}
