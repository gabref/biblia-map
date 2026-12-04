mod common;

use bibliamap_timeline::FileKind;
use common::load;

#[test]
fn parent_and_ancestor_labels_follow_the_text_rules() {
   for link in ["parents", "ancestors"] {
      for (label, error, warning) in [
         (
            "{ en = 'son of David', it = 'figlio di Davide' }",
            None,
            None,
         ),
         ("{ en = 'son of David' }", None, Some("has no Italian text")),
         (
            "{ it = 'figlio di Davide' }",
            Some("has no English text"),
            None,
         ),
         (
            "{ en = '  ', it = 'figlio di Davide' }",
            Some("has no English text"),
            None,
         ),
         ("'  '", Some("label is empty"), None),
      ] {
         let data = format!(
            "[[people]]\nid = 'child'\nname = {{ en = 'Child', it = 'Figlio' }}\nborn = '1040 BCE'\n{link} = [{{ person = 'david', label = {label} }}]"
         );
         let (_, report) = load(&[("people/child.toml", &data)]);
         for (diagnostics, expected) in [(&report.errors, error), (&report.warnings, warning)] {
            assert_eq!(
               diagnostics.len(),
               usize::from(expected.is_some()),
               "{link}: {diagnostics:?}"
            );
            if let Some(message) = expected {
               assert!(
                  diagnostics[0].message.contains(message),
                  "{link}: {diagnostics:?}"
               );
            }
         }
      }
   }
}

#[test]
fn loads_the_lineages_folder() {
   let (sources, report) = load(&[(
      "lineages/lineages.toml",
      "[[lineages]]\nid = \"royal-line\"\ntitle = { en = \"Royal line\", it = \"Linea reale\" }\nfrom = \"david\"\nto = \"solomon\"\n",
   )]);
   assert!(
      sources
         .iter()
         .any(|source| source.kind == FileKind::Lineages)
   );
   assert!(report.errors.is_empty(), "{:?}", report.errors);
   assert_eq!(report.stats.lineages, 1);
}
