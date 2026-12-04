mod common;

use bibliamap_timeline::FileKind;
use common::load;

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
