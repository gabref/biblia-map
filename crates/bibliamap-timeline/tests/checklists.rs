mod common;

use bibliamap_timeline::{load_all, validate};
use common::{compile_fixture, contract::assert_shape, json, load_all_from, strings};
use std::path::Path;

const HEADER: &str = "id,name_en,name_it,name_pt,kind,first_ref,other_refs,what,needs_check,entry";
const PEOPLE: &str = r#"
[defaults]
review = "checked"
reviewedBy = "Owner"

[[people]]
id = "david"
formerIds = ["old-david"]
name = { en = "David", it = "Davide" }
born = "1107 BCE"

[[people]]
id = "solomon"
name = { en = "Solomon", it = "Salomone" }
born = "1037 BCE"
review = "pending"
"#;

#[test]
fn check_reports_bad_rows_with_file_and_line() {
   let csv = format!(
      "{HEADER}\n\
adam,Adam,,,,,,,,david\n\
adam,Adam,,,,,,,,\n\
bad-ref,A,,,,Gen 99:1,,,,\n\
missing,A,,,,,,,,goliath\n\
short,A,,,,,,,\n\
flag,A,,,,,,,maybe,\n\
article,A,,,,,,,,article:nowhere\n\
Bad,,,,,,Ps 90; nowhere,,,\n\
adam,A,,,,,,,,\n"
   );
   let (_, report) = load_all_from(&[("checklists/people.csv", &csv)]);
   let errors = strings(&report.errors);
   for expected in [
      ":3: `adam` is already listed at line 2",
      ":4: bad Bible reference:",
      ":5: unknown entry `goliath`",
      ":6: row has 9 cells, expected 10",
      ":7: `needs_check` is `yes` or empty",
      ":8: unknown article `nowhere`",
      ":9: `Bad` is not kebab-case",
      ":9: `name_en` is empty",
      ":9: bad Bible reference:",
      ":10: `adam` is already listed at line 2",
   ] {
      let prefix = format!("checklists/people.csv{expected}");
      assert!(errors.iter().any(|e| e.starts_with(&prefix)), "{errors:?}");
   }
   assert_eq!(report.stats.checklist_items, 8);
}

#[test]
fn checks_list_names_headers_and_quotes() {
   let (_, report) = load_all_from(&[
      ("checklists/Bad.csv", "id,entry\n"),
      ("checklists/events.csv", &format!("{HEADER}\na,\"b\"c")),
   ]);
   assert!(
      report.errors.iter().any(|e| e.path == "checklists/Bad.csv"
         && e.line == 0
         && e.message.contains("kebab-case"))
   );
   let errors = strings(&report.errors);
   assert!(errors.contains(&format!("checklists/Bad.csv:1: header must be `{HEADER}`")));
   assert!(errors.contains(&"checklists/events.csv:2: malformed quotes".to_owned()));
}

#[test]
fn status_follows_the_entry_review() {
   let csv = format!(
      "{HEADER}\n\
king,King,Re,Rei,man,Gen 1:1,Ps 90; ; Jer 25:11-12;,King of Judah,yes,david\n\
solomon,Solomon,,,,,,,,\n\
missing,Missing,,,,,,,,\n\
book,Book,,,,,,,,genesis-1"
   );
   let extra =
      format!("{HEADER}\nking,Article,,,,,,,,article:david\nchapter,Chapter,,,,,,,,genesis-2");
   let output = compile_fixture(&[
      ("people/kings.toml", PEOPLE),
      (
         "writings/01-genesis.toml",
         "book = 1\nwritten = '1513 BCE'\n[[overrides]]\nchapters = 2\nreview = 'checked'\nreviewedBy = 'Editor'\n",
      ),
      (
         "research/david/meta.toml",
         "id = 'david'\ntitle = 'David'\nsummary = 'King'\nabout = ['david']\nupdated = '2026-12-01'\nreview = 'checked'\nreviewedBy = 'Author'\n",
      ),
      ("research/david/en.md", "David.\n"),
      ("checklists/people-extra.csv", &extra),
      ("checklists/people.csv", &csv),
   ]);
   let file = json(&output, "checklists.json");
   assert_shape(&file, "ChecklistsFile");
   for list in file["lists"].as_array().unwrap() {
      assert_shape(list, "ChecklistList");
      assert_shape(&list["counts"], "ChecklistCounts");
      for item in list["items"].as_array().unwrap() {
         assert_shape(item, "ChecklistItem");
      }
   }
   let list = &file["lists"][0];
   assert_eq!(list["list"], "people");
   assert_eq!(
      list["counts"],
      serde_json::json!({"total":4,"todo":1,"pending":2,"checked":1})
   );
   assert_eq!(
      file["counts"],
      serde_json::json!({"total":6,"todo":1,"pending":2,"checked":3})
   );
   let items = &list["items"];
   assert_eq!(
      items[0],
      serde_json::json!({
         "id":"king", "name":{"en":"King","it":"Re","pt":"Rei"}, "kind":"man",
         "firstRef":[[1001001,1001001]], "otherRefs":[[19090000,19090000],[24025011,24025012]],
         "what":"King of Judah", "needsCheck":true, "entry":"david", "entryKind":"person",
         "status":"checked", "reviewedBy":"Owner"
      })
   );
   assert_eq!(
      items[1],
      serde_json::json!({
         "id":"solomon", "name":{"en":"Solomon"}, "kind":null, "firstRef":[], "otherRefs":[],
         "what":null, "needsCheck":false, "entry":"solomon", "entryKind":"person", "status":"pending"
      })
   );
   assert_eq!(items[2]["status"], "todo");
   assert!(items[2]["entry"].is_null() && items[2]["entryKind"].is_null());
   assert!(items[2].get("reviewedBy").is_none());
   assert_eq!(items[3]["entryKind"], "chapter");
   assert_eq!(items[3]["status"], "pending");
   let second = &file["lists"][1];
   assert_eq!(second["list"], "people-extra");
   assert_eq!(second["items"][0]["entry"], "david");
   assert_eq!(second["items"][0]["entryKind"], "article");
   assert_eq!(second["items"][0]["reviewedBy"], "Author");
   assert_eq!(second["items"][1]["reviewedBy"], "Editor");
}

#[test]
fn former_entry_is_redirected() {
   let csv = format!("{HEADER}\nking,King,,,,,,,,old-david");
   let files = [
      ("people/kings.toml", PEOPLE),
      ("checklists/people.csv", &csv),
   ];
   let (_, report) = load_all_from(&files);
   assert!(strings(&report.warnings).contains(
      &"checklists/people.csv:2: `entry` uses the former id `old-david`: write `david`".into()
   ));
   let item = &json(&compile_fixture(&files), "checklists.json")["lists"][0]["items"][0];
   assert_eq!(item["entry"], "david");
   assert_eq!(item["status"], "checked");
}

#[test]
fn the_real_lists_check_clean() {
   let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data");
   let sources = load_all(
      &root.join("timeline"),
      &root.join("research"),
      &root.join("checklists"),
   )
   .unwrap();
   let report = validate(&sources);
   let diagnostics: Vec<_> = report
      .errors
      .iter()
      .chain(&report.warnings)
      .filter(|d| d.path.starts_with("checklists/"))
      .collect();
   assert!(
      diagnostics.is_empty(),
      "{} checklist diagnostics, first: {}",
      diagnostics.len(),
      diagnostics[0]
   );
   assert!(report.stats.checklist_items > 0);
}
