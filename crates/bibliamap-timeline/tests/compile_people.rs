mod common;

use bibliamap_timeline::compile::Output;
use common::{compile_fixture, contract::assert_shape, json};
use serde_json::{Value, json};

fn person(out: &Output, file: &str, id: &str) -> Value {
   json(out, file)["people"]
      .as_array()
      .unwrap()
      .iter()
      .find(|row| row["id"] == id)
      .unwrap_or_else(|| panic!("missing {id} in {file}"))
      .clone()
}

const PEOPLE: &str = "all/people.json";
const MINOR: &str = "all/people-minor.json";

#[test]
fn person_shape_and_colour() {
   let out = compile_fixture(&[(
      "people/kings.toml",
      r#"
[defaults]
scope = "world"
confidence = "medium"
sources = "Gen 1:1"
[[people]]
id = "david"
name = "David"
sex = "male"
aliases = ["King David"]
tags = ["writer"]
roles = ["king", "prophet"]
born = "1107 BCE"
died = "1037 BCE"
groups = ["kingdom-of-judah"]
refs = "Gen 1:1"
[[people]]
id = "solomon"
name = "Solomon"
"#,
   )]);
   let p = person(&out, PEOPLE, "david");
   assert_shape(&p, "Person");
   assert_eq!(p["roles"], json!(["king", "prophet"]));
   assert_eq!(p["color"], "c3");
   assert_eq!(p["sex"], "male");
   assert_eq!(p["scope"], "world");
   assert_eq!(p["importance"], "major");
   assert!(p["importanceScore"].as_f64().unwrap() >= 15.0);
   let score = p["importanceScore"].as_f64().unwrap();
   assert_eq!(score, (score * 100.0).round() / 100.0);
   assert_eq!(p["confidence"], "medium");
   assert_eq!(p["sources"][0]["cite"], "Gen 1:1");
   assert_eq!(p["born"]["lo"], -1106);
   assert_eq!(p["died"]["hi"], -1036);
   assert_eq!(p["aliases"], json!(["King David"]));
   assert_eq!(p["tags"], json!(["writer"]));
   assert_eq!(p["groups"], json!(["kingdom-of-judah"]));
   assert_eq!(p["refs"], json!([[1001001, 1001001]]));
   let other = person(&out, PEOPLE, "solomon");
   assert_eq!(other["color"], "neutral");
   assert!(other["sex"].is_null());
}

#[test]
fn children_reverse_parents_with_the_label() {
   let out = compile_fixture(&[(
      "people/family.toml",
      r#"
[defaults]
confidence = "low"
sources = "Gen 1:1"
[[people]]
id = "child"
name = "Child"
parents = { person = "solomon", kind = "legal", label = "Heir", confidence = "high" }
ancestors = [{ person = "david", label = "Descendant", refs = "Matt 1:1" }]
"#,
   )]);
   let child = person(&out, MINOR, "child");
   let parent = &child["parents"][0];
   assert_shape(parent, "ParentLink");
   assert_eq!(parent["confidence"], "high");
   assert_eq!(parent["sources"][0]["cite"], "Gen 1:1");
   let ancestor = &child["ancestors"][0];
   assert_shape(ancestor, "AncestorLink");
   assert_eq!(ancestor["confidence"], "low");
   assert_eq!(ancestor["refs"], json!([[40001001, 40001001]]));
   for (id, field, forward, kind, label) in [
      ("solomon", "children", parent, "legal", "Heir"),
      ("david", "descendants", ancestor, "blood", "Descendant"),
   ] {
      let row = &person(&out, PEOPLE, id)[field][0];
      assert_shape(row, "KinLink");
      assert_eq!(row["person"], "child");
      assert_eq!(row["kind"], kind);
      assert_eq!(row["label"], forward["label"]);
      assert_eq!(row["label"]["en"], label);
   }
}

#[test]
fn spouses_are_symmetric() {
   let out = compile_fixture(&[(
      "people/spouses.toml",
      r#"
people = [
 {id="zed", name="Zed", spouses="partner"},
 {id="partner", name="Partner", spouses=["alpha","zed"]},
 {id="alpha", name="Alpha"}
]
"#,
   )]);
   assert_eq!(
      person(&out, MINOR, "partner")["spouses"],
      json!(["zed", "alpha"])
   );
   assert_eq!(person(&out, MINOR, "alpha")["spouses"], json!(["partner"]));
}

#[test]
fn related_from_reverses_relations() {
   let out = compile_fixture(&[(
      "people/other.toml",
      r#"
[[people]]
id="student"
name="Student"
relations=[{person="david",kind="disciple",label="Pupil"}]
"#,
   )]);
   let relation = &person(&out, MINOR, "student")["relations"][0];
   assert_shape(relation, "Relation");
   let reverse = &person(&out, PEOPLE, "david")["relatedFrom"][0];
   assert_shape(reverse, "RelatedFrom");
   assert_eq!(reverse["person"], "student");
   assert_eq!(reverse["kind"], "disciple");
   assert_eq!(reverse["label"]["en"], "Pupil");
}

const NORTH: (&str, &str) = ("regions/north.toml", "regions=[{id='north',name='North'}]");

#[test]
fn home_region_is_the_longest_period() {
   let out = compile_fixture(&[
      NORTH,
      (
         "people/other.toml",
         r#"
[[people]]
id="traveller"
name="Traveller"
periods=[
 {region="judah",when={to="10 CE"}},
 {place="jerusalem",when="11 CE"},
 {region="north",when="12-20 CE"},
 {region="judah",when="21-29 CE"}
]
[[people]]
id="resident"
name="Resident"
region=["judah","north"]
periods=[{region="north",when="10-20 CE"}]
"#,
      ),
   ]);
   let p = person(&out, MINOR, "traveller");
   assert_eq!(p["region"], "north");
   let period = &p["periods"][1];
   assert_shape(period, "Period");
   assert_eq!(period["regions"], json!(["judah"]));
   assert_eq!(period["role"], "lived");
   assert!(period["journey"].is_null());
   assert_eq!(person(&out, MINOR, "resident")["region"], "judah");
}

#[test]
fn writer_gets_writings_and_a_region() {
   let out = compile_fixture(&[
      NORTH,
      (
         "writings/01-genesis.toml",
         r#"
book=1
written="1000 BCE"
writers=["solomon"]
place="jerusalem"
[[overrides]]
chapters="1-50"
writers=["david"]
"#,
      ),
      (
         "writings/02-exodus.toml",
         r#"
book=2
written="1000 BCE"
place="north"
[[overrides]]
chapters=1
verses="1-4"
writers=[{person="solomon"}]
"#,
      ),
   ]);
   assert_eq!(person(&out, PEOPLE, "david")["writings"], json!([1]));
   assert_eq!(person(&out, PEOPLE, "david")["region"], "judah");
   assert_eq!(person(&out, PEOPLE, "solomon")["writings"], json!([1, 2]));
}

#[test]
fn journey_adds_a_travelled_period() {
   let out = compile_fixture(&[
      NORTH,
      (
         "places/north.toml",
         "places=[{id='hill', name='Hill',region='north'}]",
      ),
      ("people/other.toml", "people=[{id='absent',name='Absent'}]"),
      (
         "journeys/route.toml",
         r#"
[[journeys]]
id="route"
title="Round trip"
people=["david","absent"]
when="5-10 CE"
confidence="medium"
sources="Gen 1:1"
legs=[
 {from="jerusalem",to="hill",by="land",when={year="6 CE",label="Departure"},people=["david","solomon"]},
 {from="hill",to="jerusalem",by="land",when="7-9 CE",people="david"}
]
[[journeys]]
id="return"
title="Return"
people=["david"]
when="11-12 CE"
legs=[{from="jerusalem",to="hill",by="land"}]
"#,
      ),
   ]);
   let p = person(&out, PEOPLE, "david");
   let period = &p["periods"][0];
   assert_shape(period, "Period");
   assert_eq!(period["places"], json!(["jerusalem", "hill"]));
   assert_eq!(period["regions"], json!(["judah", "north"]));
   assert_eq!(period["role"], "travelled");
   assert_eq!(period["journey"], "route");
   assert_eq!(period["label"]["en"], "Round trip");
   assert_eq!(period["confidence"], "medium");
   assert_eq!(period["sources"][0]["cite"], "Gen 1:1");
   assert_eq!(period["when"]["from"]["lo"], 6);
   assert!(period["when"]["from"].get("label").is_none());
   assert_eq!(period["when"]["to"]["hi"], 9);
   assert_eq!(p["periods"][1]["when"]["from"]["lo"], 11);
   assert_eq!(
      person(&out, PEOPLE, "solomon")["periods"][0]["when"]["label"]["en"],
      "Departure"
   );
   assert_eq!(person(&out, MINOR, "absent")["periods"], json!([]));
}

#[test]
fn lineage_lists_its_path_and_people_list_their_lineages() {
   let out = compile_fixture(&[
      (
         "people/other.toml",
         "people=[{id='heir',name='Heir',ancestors=[{person='solomon'}]}]",
      ),
      (
         "lineages/lines.toml",
         r#"
[[lineages]]
id="royal-line"
title="Royal line"
from="david"
through=["solomon"]
to="heir"
refs="Matt 1:1"
"#,
      ),
   ]);
   let lineage = &json(&out, "all/core.json")["lineages"][0];
   assert_shape(lineage, "Lineage");
   assert_eq!(lineage["through"], json!(["solomon"]));
   assert_eq!(lineage["path"], json!(["david", "solomon", "heir"]));
   for (file, id) in [(PEOPLE, "david"), (PEOPLE, "solomon"), (MINOR, "heir")] {
      assert_eq!(person(&out, file, id)["lineages"], json!(["royal-line"]));
   }
}

#[test]
fn person_importance_cannot_be_overridden() {
   let (_, report) = common::load(&[(
      "people/override.toml",
      "people=[{id='minor',name='Minor',importance='major'}]",
   )]);
   assert!(common::has(
      &common::strings(&report.errors),
      "person `minor` cannot set `importance`"
   ));
}

#[test]
fn unmentioned_people_go_to_the_minor_file_by_default() {
   let out = compile_fixture(&[("people/minor.toml", "people=[{id='minor',name='Minor'}]")]);
   assert_eq!(
      person(&out, "all/people-minor.json", "minor")["importance"],
      "minor"
   );
   assert_eq!(
      json(&out, "all/core.json")["minor"]["people"],
      json!(["minor"])
   );
   assert_eq!(json(&out, PEOPLE)["people"].as_array().unwrap().len(), 2);
}

#[test]
fn checked_person_loses_a_pending_parent_and_counts_it() {
   let out = compile_fixture(&[(
      "people/other.toml",
      r#"
people=[{id="child",name="Child",parents="david",review="checked",reviewedBy="Editor"}]
"#,
   )]);
   let child = person(&out, "checked/people-minor.json", "child");
   assert_eq!(child["parents"], json!([]));
   assert_eq!(child["unverifiedLinks"], 1);
   for path in ["checked/people.json", "checked/people-minor.json"] {
      assert!(!std::str::from_utf8(&out[path]).unwrap().contains("david"));
   }
}

#[test]
fn checked_period_removals_count_dropped_records_once() {
   let out = compile_fixture(&[
      (
         "places/more.toml",
         "places=[{id='hill',name='Hill',region='judah'}]",
      ),
      (
         "people/other.toml",
         r#"
[[people]]
id="resident"
name="Resident"
review="checked"
spouses="david"
groups="kingdom-of-judah"
periods=[
 {place=["jerusalem","hill"],when="10 CE",of="kingdom-of-judah"},
 {region="judah",place="jerusalem",when="11 CE",of="kingdom-of-judah"}
]
"#,
      ),
   ]);
   let p = person(&out, "checked/people-minor.json", "resident");
   assert_eq!(p["periods"].as_array().unwrap().len(), 1);
   assert_eq!(p["periods"][0]["places"], json!([]));
   assert!(p["periods"][0]["of"].is_null());
   assert_eq!(p["unverifiedLinks"], 5);
}

fn passages(out: &Output, set: &str, id: &str) -> Value {
   let bucket = bibliamap_timeline::compile::bucket(id);
   json(out, &format!("{set}/passages/{bucket}.json"))["byEntry"][id].clone()
}

#[test]
fn passages_land_in_the_right_bucket() {
   let out = compile_fixture(&[(
      "people/patriarchs.toml",
      r#"
[defaults]
confidence="medium"
sources="Gen 1:1"
[[people]]
id="abraham"
name="Abraham"
refs=["Gen 12:1-3","Gen 15:1"]
"#,
   )]);
   let p = &json(&out, "all/passages/1f.json")["byEntry"]["abraham"][0];
   assert_shape(p, "Passage");
   assert_eq!(p["mode"], "narrates");
   assert_eq!(p["from"], "refs");
   assert_eq!(p["refs"], json!([[1012001, 1012003], [1015001, 1015001]]));
   assert_eq!(p["confidence"], "medium");
   assert_eq!(p["sources"][0]["cite"], "Gen 1:1");
   assert!(p["label"].is_null());
   assert!(p["chapter"].is_null());
}

#[test]
fn passage_order_follows_the_contract() {
   let out = compile_fixture(&[
      (
         "people/patriarchs.toml",
         r#"
[[people]]
id="abraham"
name="Abraham"
refs="Gen 1:2"
passages=[
 {refs="Gen 1:2",mode="foretells"},
 {refs="Gen 1:2",mode="recalls"},
 {refs="Gen 1:2",mode="speaks"},
 {refs="Gen 1:2",label="Z"},
 {refs="Gen 1:1"},
 {refs="Gen 1:2",label="A"}
]
"#,
      ),
      (
         "writings/01-genesis.toml",
         r#"
book=1
written="1500 BCE"
[[overrides]]
chapters=1
writers=["abraham"]
refersTo=[{person="abraham", refs="Gen 1:2"}]
"#,
      ),
   ]);
   let list = passages(&out, "all", "abraham");
   let order: Vec<_> = list
      .as_array()
      .unwrap()
      .iter()
      .map(|p| {
         (
            p["mode"].as_str().unwrap(),
            p["refs"][0][0].as_i64().unwrap(),
            p["from"].as_str().unwrap(),
            p["label"]["en"].as_str(),
         )
      })
      .collect();
   assert_eq!(
      order,
      [
         ("narrates", 1001001, "passage", None),
         ("narrates", 1001002, "refs", None),
         ("narrates", 1001002, "passage", Some("Z")),
         ("narrates", 1001002, "passage", Some("A")),
         ("narrates", 1001002, "refersTo", None),
         ("speaks", 1001002, "passage", None),
         ("recalls", 1001002, "passage", None),
         ("foretells", 1001002, "passage", None),
         ("wrote", 1001000, "writer", None),
      ]
   );
}

#[test]
fn writer_only_section_keeps_one_chapter_refers_to_passage() {
   let out = compile_fixture(&[
      (
         "events/more.toml",
         "events=[{id='visit',title='Visit',when='10 CE',region='judah'}]",
      ),
      (
         "writings/01-genesis.toml",
         r#"
book=1
written="1500 BCE"
[[overrides]]
chapters=2
refersTo=["visit"]
[[overrides]]
chapters=2
verses="3-4"
writers=["david"]
"#,
      ),
   ]);
   let event = passages(&out, "all", "visit");
   assert_eq!(event.as_array().unwrap().len(), 1);
   assert_eq!(event[0]["from"], "refersTo");
   assert_eq!(event[0]["refs"], json!([[1002000, 1002000]]));
}

#[test]
fn a_whole_chapter_refers_to_gives_the_chapter() {
   let out = compile_fixture(&[
      (
         "events/more.toml",
         "events=[{id='visit',title='Visit',when='10 CE',region='judah'}]",
      ),
      (
         "writings/01-genesis.toml",
         r#"
book=1
written="1500 BCE"
[[overrides]]
chapters=2
refersTo=["visit"]
[[overrides]]
chapters=2
verses="3-4"
confidence="medium"
sources="Gen 2:3"
refersTo=["visit",{person="david",mode="recalls",label="Remembered",confidence="low"}]
"#,
      ),
   ]);
   let event = passages(&out, "all", "visit");
   assert_eq!(event.as_array().unwrap().len(), 2);
   assert_eq!(event[0]["chapter"], "genesis-2");
   assert_eq!(event[0]["refs"], json!([[1002000, 1002000]]));
   assert_eq!(event[1]["from"], "refersTo");
   assert_eq!(event[1]["refs"], json!([[1002003, 1002004]]));
   let section = &passages(&out, "all", "david")[0];
   assert_eq!(section["chapter"], "genesis-2");
   assert_eq!(section["refs"], json!([[1002003, 1002004]]));
   assert_eq!(section["mode"], "recalls");
   assert_eq!(section["label"]["en"], "Remembered");
   assert_eq!(section["confidence"], "low");
   assert_eq!(section["sources"][0]["cite"], "Gen 2:3");
}

#[test]
fn moses_wrote_runs_are_merged() {
   let files: Vec<_> = bibliamap_core::BOOKS[..5]
      .iter()
      .map(|b| {
         (
            format!("writings/{:02}-{}.toml", b.book_number, b.slug),
            format!(
               "book={}\nwritten='1513 BCE'\nwriters=['moses']",
               b.book_number
            ),
         )
      })
      .collect();
   let mut fixture: Vec<_> = files
      .iter()
      .map(|(p, s)| (p.as_str(), s.as_str()))
      .collect();
   fixture.push(("people/moses.toml", "people=[{id='moses',name='Moses'}]"));
   let out = compile_fixture(&fixture);
   let list = passages(&out, "all", "moses");
   let list = list.as_array().unwrap();
   assert_eq!(list.len(), 5);
   for (p, b) in list.iter().zip(&bibliamap_core::BOOKS[..5]) {
      let base = i32::from(b.book_number) * 1_000_000;
      assert_eq!(
         p["refs"],
         json!([[base + 1000, base + i32::from(b.chapters) * 1000]])
      );
      assert_eq!(p["from"], "writer");
      assert_eq!(p["mode"], "wrote");
      assert!(p["chapter"].is_null());
   }
}

#[test]
fn writer_runs_split_at_gaps_and_metadata_changes() {
   let out = compile_fixture(&[(
      "writings/01-genesis.toml",
      r#"
book=1
written="1000 BCE"
[defaults]
confidence="medium"
sources="Gen 1:1"
[[overrides]]
chapters=["1-2","4-6"]
writers=["david"]
[[overrides]]
chapters=2
verses="1-3"
writers=["david","solomon"]
[[overrides]]
chapters=3
verses="2-5"
writers=[{person="david",confidence="high",sources="Gen 3:2"}]
[[overrides]]
chapters=5
writers=[{person="david",confidence="low"}]
[[overrides]]
chapters=6
writers=[{person="david",confidence="low",sources="Gen 6:1"}]
"#,
   )]);
   let list = passages(&out, "all", "david");
   let list = list.as_array().unwrap();
   let ranges: Vec<_> = list.iter().map(|p| p["refs"].clone()).collect();
   assert_eq!(
      ranges,
      [
         json!([[1001000, 1002000]]),
         json!([[1003002, 1003005]]),
         json!([[1004000, 1004000]]),
         json!([[1005000, 1005000]]),
         json!([[1006000, 1006000]])
      ]
   );
   assert_eq!(list[1]["confidence"], "high");
   assert_eq!(list[1]["sources"][0]["cite"], "Gen 3:2");
   assert_eq!(list[3]["confidence"], "low");
   assert_eq!(list[3]["sources"][0]["cite"], "Gen 1:1");
   assert_eq!(list[4]["sources"][0]["cite"], "Gen 6:1");
   assert_eq!(
      passages(&out, "all", "solomon")[0]["refs"],
      json!([[1002001, 1002003]])
   );
}

#[test]
fn fulfilment_people_get_foretells() {
   let out = compile_fixture(&[
      (
         "events/more.toml",
         "events=[{id='visit',title='Visit',when='1 CE',region='judah',people='solomon',groups='kingdom-of-judah',refs='Gen 3:1',passages=[{refs='Gen 2:1',confidence='low'}]}]",
      ),
      (
         "groups/groups.toml",
         "groups=[{id='kingdom-of-judah',name='Judah',kind='kingdom',when='997-607 BCE',refs='Gen 3:2'}]",
      ),
      (
         "prophecies/more.toml",
         r#"
[[prophecies]]
id="promise"
title="Promise"
refs=["Gen 1:1","Gen 2:1"]
sources="Gen 1:1"
fulfilments=[{id="kept",event="visit",people=["david","solomon"],label="Arrival",confidence="low",refs="Gen 3:1"}]
"#,
      ),
   ]);
   for id in ["visit", "david", "solomon", "kingdom-of-judah"] {
      let list = passages(&out, "all", id);
      let mut foretells = list
         .as_array()
         .unwrap()
         .iter()
         .filter(|p| p["mode"] == "foretells");
      let p = foretells.next().unwrap();
      assert!(foretells.next().is_none());
      assert_eq!(p["refs"], json!([[1001001, 1001001], [1002001, 1002001]]));
      assert_eq!(p["prophecy"], "promise");
      assert_eq!(p["fulfilment"], "kept");
      assert_eq!(p["label"]["en"], "Arrival");
      assert_eq!(p["confidence"], "low");
      assert_eq!(p["sources"][0]["cite"], "Gen 1:1");
   }
   let event = passages(&out, "all", "visit");
   assert_eq!(event[0]["from"], "passage");
   assert_eq!(event[0]["confidence"], "low");
   assert_eq!(event[1]["from"], "refs");
   assert_eq!(passages(&out, "all", "kingdom-of-judah")[0]["from"], "refs");
}

#[test]
fn identical_passages_are_kept_once() {
   let out = compile_fixture(&[(
      "people/other.toml",
      r#"
[[people]]
id="abraham"
name="Abraham"
passages=[{refs="Gen 1:1",label="One"},{refs="Gen 1:1",label="Two"},{refs="Gen 1:1",label="One"}]
"#,
   )]);
   let list = passages(&out, "all", "abraham");
   assert_eq!(list.as_array().unwrap().len(), 2);
   assert_eq!(list[0]["label"]["en"], "One");
   assert_eq!(list[1]["label"]["en"], "Two");
}

#[test]
fn checked_passages_come_only_from_checked_data() {
   let out = compile_fixture(&[
      (
         "people/other.toml",
         r#"
people=[{id="abraham",name="Abraham",review="checked",refs="Gen 1:1"}]
"#,
      ),
      (
         "writings/01-genesis.toml",
         r#"
book=1
written="1513 BCE"
writers=["abraham","david"]
refersTo=[{person="abraham"}, {person="david"}]
[[overrides]]
chapters=2
review="checked"
[[overrides]]
chapters=2
verses="1-3"
review="pending"
refersTo=[{person="abraham",label="Unreviewed"}]
"#,
      ),
      (
         "prophecies/more.toml",
         r#"
[[prophecies]]
id="promise"
title="Promise"
refs="Gen 1:1"
review="checked"
fulfilments=[{id="later",future=true,people="abraham",review="pending"}]
"#,
      ),
   ]);
   let list = passages(&out, "checked", "abraham");
   let list = list.as_array().unwrap();
   assert_eq!(list.len(), 3);
   assert_eq!(list[0]["from"], "refs");
   assert_eq!(list[1]["chapter"], "genesis-2");
   assert_eq!(list[2]["refs"], json!([[1002000, 1002000]]));
   assert!(!passages(&out, "all", "david").is_null());
   assert!(passages(&out, "checked", "david").is_null());
}

#[test]
fn pending_namesakes_still_disambiguate_checked_people() {
   let out = compile_fixture(&[(
      "people/marys.toml",
      r#"
[[people]]
id = "mother"
name = "Mary"
refs = ["Matt 1:18-25", "Luke 1:26-56", "Luke 2:1-7", "Acts 1:14"]

[[people]]
id = "bethany"
name = "Mary (of Bethany)"
refs = ["Luke 10:39", "John 11:1-2", "John 12:3"]
review = "checked"

[[people]]
id = "rome"
name = "Mary"
refs = "Rom 16:6"
"#,
   )]);
   assert_eq!(person(&out, PEOPLE, "mother")["importance"], "major");
   assert_eq!(person(&out, MINOR, "rome")["importance"], "minor");
   assert_eq!(person(&out, PEOPLE, "bethany")["importance"], "normal");
   // Without the pending namesakes the remaining Mary would get all 45 verses.
   assert_eq!(
      person(&out, "checked/people.json", "bethany")["importance"],
      "normal"
   );
}

#[test]
fn research_credit_uses_english_words_and_unique_people_across_languages() {
   // Four people share 3,600 words. One only appears in a translation.
   // Another is referenced by both metadata and a link under an old id.
   let meta = "id='work'\ntitle='Article'\nsummary='Summary'\nabout=['a','b','jerusalem']\nupdated='2026-12-01'";
   let people = r#"
people = [
   {id='a',name='Aaa',formerIds=['old-a']},
   {id='b',name='Bbb'},
   {id='c',name='Ccc'},
   {id='d',name='Ddd'},
   {id='e',name='Eee'}
]"#;
   for (extra, file, grade) in [(0, MINOR, "minor"), (1, PEOPLE, "normal")] {
      let body = format!(
         "## **[[old-a]]**\n\n> - [[c]] [[c]] `[[e]]`\n\n{}",
         "word ".repeat(3595 + extra)
      );
      let out = compile_fixture(&[
         ("people/extra.toml", people),
         ("research/work/meta.toml", meta),
         ("research/work/en.md", &body),
         (
            "research/work/it.md",
            "[[d]] [[a]] additional translation words",
         ),
      ]);
      for id in ["a", "b", "c", "d"] {
         assert_eq!(person(&out, file, id)["importance"], grade);
      }
      assert_eq!(person(&out, MINOR, "e")["importance"], "minor");
   }
}
