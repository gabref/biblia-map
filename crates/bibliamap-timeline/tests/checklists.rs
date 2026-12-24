mod common;

use bibliamap_timeline::{load_all, validate};
use common::{compile_fixture, json, load_all_from, strings};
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
fn check_warns_about_an_unlinked_entry_matching_a_misdirected_row_id() {
   let csv = format!("{HEADER}\ndavid,David,,,,,,,,solomon");
   let source = [
      ("people/kings.toml", PEOPLE),
      ("checklists/people.csv", &csv),
   ];
   let (_, report) = load_all_from(&source);
   let matches = |report: &bibliamap_timeline::Report| {
      strings(&report.warnings).iter().any(|w| {
         w == "checklists/people.csv:2: row `david` links to `solomon` but no checklist row links to entry `david`"
      })
   };
   assert!(matches(&report));
   for row in ["david,David,,,,,,,,", "other,David,,,,,,,,old-david"] {
      let linked = format!("{HEADER}\n{row}");
      let (_, report) = load_all_from(&[source[0], source[1], ("checklists/extra.csv", &linked)]);
      assert!(!matches(&report));
   }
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
   let find_list = |name| {
      file["lists"]
         .as_array()
         .unwrap()
         .iter()
         .find(|list| list["list"] == name)
         .unwrap()
   };
   let list = find_list("people");
   assert_eq!(
      list["counts"],
      serde_json::json!({"total":4,"todo":1,"pending":2,"checked":1,"entries":3,"entriesChecked":1})
   );
   assert_eq!(
      file["counts"],
      serde_json::json!({"total":9,"todo":1,"pending":5,"checked":3,"entries":8,"entriesChecked":3})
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
         "id":"solomon", "name":{"en":"Solomon","it":"Salomone"}, "kind":null, "firstRef":[], "otherRefs":[],
         "what":null, "needsCheck":false, "entry":"solomon", "entryKind":"person", "status":"pending"
      })
   );
   assert_eq!(items[2]["status"], "todo");
   assert!(items[2]["entry"].is_null() && items[2]["entryKind"].is_null());
   assert!(items[2].get("reviewedBy").is_none());
   assert_eq!(items[3]["entryKind"], "chapter");
   assert_eq!(items[3]["status"], "pending");
   let second = find_list("people-extra");
   assert_eq!(second["list"], "people-extra");
   assert_eq!(second["items"][0]["entry"], "article:david");
   assert_eq!(second["items"][0]["entryKind"], "article");
   assert_eq!(second["items"][0]["reviewedBy"], "Author");
   assert_eq!(second["items"][1]["reviewedBy"], "Editor");
}

#[test]
fn a_bare_id_links_only_to_an_entry_of_the_lists_kind() {
   // `david` is a person: a town of that name is still to research, unless its row names the entry itself.
   let csv = format!("{HEADER}\ndavid,David (town),,,,,,,,\ncity,City of David,,,,,,,,david");
   let output = compile_fixture(&[
      ("people/kings.toml", PEOPLE),
      ("checklists/places.csv", &csv),
      (
         "checklists/people.csv",
         &format!("{HEADER}\ndavid,David,,,,,,,,"),
      ),
      (
         "checklists/notes.csv",
         &format!("{HEADER}\ndavid,About David,,,,,,,,"),
      ),
   ]);
   let file = json(&output, "checklists.json");
   let entry = |list: &str, row: usize| {
      let lists = file["lists"].as_array().unwrap();
      let list = lists.iter().find(|l| l["list"] == list).unwrap();
      let item = &list["items"][row];
      (item["entry"].clone(), item["status"].clone())
   };
   assert_eq!(entry("places", 0), (serde_json::Value::Null, "todo".into()));
   assert_eq!(entry("places", 1), ("david".into(), "checked".into()));
   assert_eq!(entry("people", 0), ("david".into(), "checked".into()));
   assert_eq!(entry("notes", 0), ("david".into(), "checked".into()));
}

#[test]
fn world_history_and_the_history_of_texts_have_lists_of_their_own() {
   let output = compile_fixture(&[
      ("people/kings.toml", PEOPLE),
      (
         "events/world/01.toml",
         "[defaults]\nscope = 'world'\n\n[[events]]\nid = 'babylon-falls'\ntitle = 'Babylon falls'\nwhen = '539 BCE'\nrefs = ['Dan 5:30']\n\n[[events]]\nid = 'mesha-stone'\ntitle = 'Mesha writes on stone'\nwhen = '900 BCE'\ntextKind = 'inscription'\nrefs = ['2 Ki 3:4']\n\n[[events]]\nid = 'confucius-is-born'\ntitle = 'Confucius is born'\nwhen = '551 BCE'\nplace = 'qufu'\n",
      ),
      (
         "groups/world.toml",
         "[defaults]\nscope = 'world'\n\n[[groups]]\nid = 'zhou'\nname = 'Zhou'\nkind = 'dynasty'\nregion = 'judah'\n",
      ),
      (
         "places/world.toml",
         "[defaults]\nscope = 'world'\n\n[[places]]\nid = 'qufu'\nname = 'Qufu'\nregion = 'judah'\n",
      ),
   ]);
   let file = json(&output, "checklists.json");
   let ids = |name: &str| -> Vec<&str> {
      let list = (file["lists"].as_array().unwrap().iter()).find(|l| l["list"] == name);
      list.map_or(Vec::new(), |l| {
         let items = l["items"].as_array().unwrap().iter();
         items.map(|item| item["id"].as_str().unwrap()).collect()
      })
   };
   assert_eq!(ids("world-history"), ["confucius-is-born", "qufu", "zhou"]);
   assert_eq!(ids("texts"), ["mesha-stone"]);
   assert!(ids("events").contains(&"babylon-falls"));
   assert_eq!(ids("groups"), ["kingdom-of-judah"]);
   assert_eq!(ids("places"), ["jerusalem"]);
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
   let file = json(&compile_fixture(&files), "checklists.json");
   let people = file["lists"]
      .as_array()
      .unwrap()
      .iter()
      .find(|list| list["list"] == "people")
      .unwrap();
   let item = &people["items"][0];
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

#[test]
fn covers_the_all_set_and_is_deterministic() {
   let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data");
   let sources = load_all(
      &root.join("timeline"),
      &root.join("research"),
      &root.join("checklists"),
   )
   .unwrap();
   let compile = || bibliamap_timeline::compile::compile(&sources).unwrap();
   let output = compile();
   let second = compile();
   assert!(output == second, "compile output changed between runs");
   let file = json(&output, "checklists.json");
   let linked: std::collections::BTreeSet<_> = file["lists"]
      .as_array()
      .unwrap()
      .iter()
      .flat_map(|list| list["items"].as_array().unwrap())
      .filter_map(|item| item["entry"].as_str())
      .collect();
   for (path, fields) in [
      (
         "core.json",
         &["regions", "places", "groups", "lineages"][..],
      ),
      ("people.json", &["people"][..]),
      ("people-minor.json", &["people"][..]),
      ("events.json", &["events"][..]),
      ("events-minor.json", &["events"][..]),
      ("prophecies.json", &["prophecies"][..]),
      ("territories.json", &["territories"][..]),
      ("journeys.json", &["journeys"][..]),
      ("research/index.json", &["articles"][..]),
   ] {
      let compiled = json(&output, &format!("all/{path}"));
      for field in fields {
         for row in compiled[*field].as_array().unwrap() {
            let id = row["id"].as_str().unwrap();
            let id = if *field == "articles" {
               format!("article:{id}")
            } else {
               id.to_owned()
            };
            assert!(linked.contains(id.as_str()), "missing {id} ({field})");
            if *field == "prophecies" {
               for fulfilment in row["fulfilments"].as_array().unwrap() {
                  let id = fulfilment["id"].as_str().unwrap();
                  assert!(linked.contains(id), "missing fulfilment {id}");
               }
            }
         }
      }
   }
}

#[test]
fn deduplicates_entries_and_generates_unlinked_articles() {
   let csv = format!("{HEADER}\nfirst,First,,,,,,,,jerusalem\nsecond,Second,,,,,,,,jerusalem");
   let output = compile_fixture(&[
      ("checklists/places.csv", &csv),
      (
         "checklists/other.csv",
         &format!("{HEADER}\nthird,Third,,,,,,,,jerusalem"),
      ),
      (
         "research/david/meta.toml",
         "id = 'david'\ntitle = 'David'\nsummary = 'King'\nabout = ['david']\nupdated = '2026-12-01'\nrefs = ['Ps 90']\n",
      ),
      ("research/david/en.md", "David.\n"),
   ]);
   let file = json(&output, "checklists.json");
   let list = |name| {
      file["lists"]
         .as_array()
         .unwrap()
         .iter()
         .find(|list| list["list"] == name)
         .unwrap()
   };
   assert_eq!(list("places")["counts"]["entries"], 1);
   assert_eq!(list("places")["counts"]["pending"], 2);
   assert_eq!(file["counts"]["entries"], 6);
   let article = &list("articles")["items"][0];
   assert_eq!(article["id"], "article:david");
   assert_eq!(article["entry"], "article:david");
   assert_eq!(article["entryKind"], "article");
   assert_eq!(
      article["firstRef"][0],
      serde_json::json!([19090000, 19090000])
   );
}
