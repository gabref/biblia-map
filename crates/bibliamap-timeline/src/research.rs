//! Load metadata and language bodies from the flat directory for each article.
use crate::{
   FileKind, Source,
   index::Lang,
   validate::{directory_entries, read_source},
};
use anyhow::Result;
use std::path::Path;

pub fn load_research(root: &Path) -> Result<Vec<Source>> {
   let mut sources = Vec::new();
   for path in directory_entries(root)? {
      if path.file_name().unwrap().to_string_lossy().starts_with('.') {
         continue;
      }
      if !path.is_dir() {
         sources.push(read_source(root, &path, "research", FileKind::Stray)?);
         continue;
      }

      let start = sources.len();
      for child in directory_entries(&path)? {
         let name = child.file_name().unwrap().to_string_lossy();
         if name.starts_with('.') {
            continue;
         }
         let kind = match (child.is_file(), name.as_ref()) {
            (true, "meta.toml") => FileKind::ArticleMeta,
            (true, "en.md") => FileKind::ArticleBody(Lang::En),
            (true, "it.md") => FileKind::ArticleBody(Lang::It),
            (true, "pt.md") => FileKind::ArticleBody(Lang::Pt),
            _ => FileKind::Stray,
         };
         sources.push(read_source(root, &child, "research", kind)?);
      }
      if sources.len() == start {
         // With no visible children, retain the directory itself for the folder checks.
         let mut folder = read_source(root, &path, "research", FileKind::Stray)?;
         folder.path.push('/');
         sources.push(folder);
      }
   }
   Ok(sources)
}
