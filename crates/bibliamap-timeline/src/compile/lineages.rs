use super::{Context, context::Links};
use crate::compiled::Lineage;

pub(super) fn lineages(ctx: &Context) -> Vec<Lineage> {
   let mut rows = Vec::new();
   for file in &ctx.parsed.lineages {
      for entry in &file.data.lineages {
         let id = entry.id.get_ref();
         if ctx.has(id) {
            rows.push(Lineage {
               id: id.clone(),
               title: ctx.text(&entry.title),
               from: entry.from.clone(),
               to: entry.to.clone(),
               through: entry.through.0.clone(),
               path: ctx
                  .lineage_path(id)
                  .expect("member lineage has a validated path")
                  .to_vec(),
               refs: ctx.refs(&entry.refs),
               meta: ctx.meta(
                  &[entry.into(), (&file.data.defaults).into()],
                  &Links::default(),
               ),
            });
         }
      }
   }
   rows
}
