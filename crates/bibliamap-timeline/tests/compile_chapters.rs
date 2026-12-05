mod common;

use common::{compile_fixture, contract::assert_shape, dataset, json};
use serde_json::{Value, json};
use std::sync::LazyLock;

const WRITING: &str = r#"
book = 24
written = "625 BCE"
writers = [{ person = "david" }]
writersLabel = "A writer"
place = { place = "jerusalem", name = "The city" }
refersTo = ["later"]

[[overrides]]
chapters = 25
review = "checked"
reviewedBy = "Owner"
sources = "Jer 25:1"
refersTo = ["later", "earlier", { when = "between 630 and 600 BCE", region = "judah" }, { person = "david" }, { future = true }]

[[overrides]]
chapters = 25
verses = "2-4"
place = "judah"
written = "606 BCE"

[[overrides]]
chapters = 25
verses = 5
review = "pending"

[[overrides]]
chapters = 27
review = "checked"
reviewedBy = "Owner"
refersTo = []

[[overrides]]
chapters = 28
review = "checked"
reviewedBy = "Owner"
refersTo = ["earlier"]

[[overrides]]
chapters = 27
verses = 1
refersTo = ["earlier"]
"#;

const EVENTS: &str = r#"
[[events]]
id = "later"
title = "Later"
when = "607 BCE"
review = "checked"
reviewedBy = "Owner"
place = "jerusalem"
people = ["david", "solomon"]
groups = ["kingdom-of-judah"]

[[events]]
id = "earlier"
title = "Earlier"
when = "1513 BCE"
"#;

const PROPHECIES: &str = r#"
[[prophecies]]
id = "first-word"
title = "First word"
refs = ["Jer 25:1-26:3", "Jer 25"]
review = "checked"
reviewedBy = "Owner"

[[prophecies.fulfilments]]
id = "first-event"
event = "later"
people = ["solomon"]
place = "jerusalem"

[[prophecies.fulfilments]]
id = "repeated-participants"
event = "later"
people = ["david", "david"]
groups = ["kingdom-of-judah", "kingdom-of-judah"]

[[prophecies.fulfilments]]
id = "event-participants-only"
event = "later"

[[prophecies]]
id = "second-word"
title = "Second word"
refs = "Jer 25"
[[prophecies.fulfilments]]
id = "second-event"
event = "later"
extends = "first-event"

[[prophecies]]
id = "tree"
title = "Tree"
refs = ["Dan 4:10-17", "Dan 4:20-26"]
spoken = "625 BCE"
by = ["david"]
review = "checked"
reviewedBy = "Reader"
confidence = "high"
sources = "Dan 4:10"
place = "jerusalem"
importance = "major"
tags = ["dream"]

[[prophecies.fulfilments]]
id = "gentile-times"
kind = "major"
when = "607 BCE - 1914 CE"
extends = "first-event"
label = "Seven times"
refs = "Luke 21:24"

[[prophecies.fulfilments]]
id = "type-before"
kind = "type"
when = "900-700 BCE"
review = "pending"

[[prophecies.fulfilments]]
id = "future-antitype"
kind = "antitype"
future = true
order = 2
extends = "type-before"

[[prophecies.fulfilments]]
id = "before-boundary"
when = { to = "100 CE" }

[[prophecies.fulfilments]]
id = "after-boundary"
when = { from = "after 2100 CE" }

[[prophecies.fulfilments]]
id = "uncertain-start"
when = { from = "before 1870 CE" }

[[prophecies]]
id = "undated-word"
title = "Undated in checked"
refs = ["Jer 29", "Jer 27"]
review = "checked"
reviewedBy = "Owner"

[[prophecies.fulfilments]]
id = "early-type"
kind = "type"
when = "1513 BCE"

[[prophecies.fulfilments]]
id = "unchecked-event"
event = "earlier"

"#;

static OUTPUT: LazyLock<bibliamap_timeline::compile::Output> = LazyLock::new(|| {
   compile_fixture(&[
      ("writings/24-jeremiah.toml", WRITING),
      ("events/test.toml", EVENTS),
      ("prophecies/test.toml", PROPHECIES),
      (
         "writings/27-daniel.toml",
         "book = 27\nwritten = \"600 BCE\"\nrefersTo = [\"earlier\"]\nreview = \"checked\"\nreviewedBy = \"Owner\"",
      ),
   ])
});

fn chapter(set: &str, id: &str) -> Value {
   json(&OUTPUT, &format!("{set}/chapters.json"))["chapters"]
      .as_array()
      .unwrap()
      .iter()
      .find(|c| c["id"] == id)
      .unwrap_or_else(|| panic!("missing {id}"))
      .clone()
}

#[test]
fn all_1189_chapters_in_canonical_order() {
   for set in ["all", "checked"] {
      let file = json(&OUTPUT, &format!("{set}/chapters.json"));
      let chapters = file["chapters"].as_array().unwrap();
      assert_eq!(chapters.len(), 1189);
      let expected = bibliamap_core::BOOKS
         .iter()
         .flat_map(|b| (1..=b.chapters).map(move |n| format!("{}-{n}", b.slug)));
      assert!(
         chapters
            .iter()
            .map(|c| c["id"].as_str().unwrap())
            .eq(expected)
      );
   }
}

#[test]
fn chapter_shape_matches_the_contract() {
   let c = chapter("all", "jeremiah-25");
   assert_shape(&c, "Chapter");
   let items = c["refersTo"].as_array().unwrap();
   for (item, shape) in items.iter().zip([
      "RefersToEvent",
      "RefersToEvent",
      "RefersToPeriod",
      "RefersToPerson",
      "RefersToFuture",
   ]) {
      assert_shape(item, shape);
   }
   assert_eq!(
      items[0]["sources"][0]["verses"],
      json!([[24025001, 24025001]])
   );
   assert_eq!(items[2]["regions"], json!(["judah"]));
}

#[test]
fn forward_compares_bounds() {
   let c = chapter("all", "jeremiah-25");
   let flags: Vec<_> = c["refersTo"]
      .as_array()
      .unwrap()
      .iter()
      .map(|r| r["forward"].clone())
      .collect();
   assert_eq!(json!(flags), json!([true, false, null, false, true]));
   assert_eq!(c["sections"][0]["refersTo"][0]["forward"], false);
}

#[test]
fn person_item_without_when_lands_on_the_life() {
   let c = chapter("all", "jeremiah-25");
   let item = &c["refersTo"][3];
   assert_eq!(item["when"], Value::Null);
   assert_eq!(item["at"]["from"]["lo"], -1106);
   assert_eq!(item["at"]["to"], Value::Null);
}

#[test]
fn refers_to_absent_empty_and_list_stay_distinct() {
   assert_eq!(chapter("all", "genesis-1")["refersTo"], Value::Null);
   assert_eq!(chapter("checked", "jeremiah-27")["refersTo"], json!([]));
   assert_eq!(
      chapter("all", "jeremiah-28")["refersTo"][0]["event"],
      "earlier"
   );
   let checked = chapter("checked", "jeremiah-28");
   assert_eq!(checked["refersTo"], Value::Null);
   assert_eq!(checked["unverifiedLinks"], 3); // event, writer and place
   let book = &json(&OUTPUT, "checked/core.json")["books"][26];
   assert_eq!(book["refersTo"], Value::Null);
   assert_eq!(book["unverifiedLinks"], 1);
}

#[test]
fn item_gets_the_prophecy_tag() {
   let c = chapter("all", "jeremiah-25");
   assert_eq!(c["prophecies"], json!(["first-word", "second-word"]));
   assert_eq!(c["refersTo"][0]["prophecy"], "first-word");
   assert!(c["refersTo"][1].get("prophecy").is_none());
   assert!(
      json(&OUTPUT, "all/core.json")["books"][23]["refersTo"][0]
         .get("prophecy")
         .is_none()
   );
}

#[test]
fn section_carries_only_what_differs() {
   let c = chapter("all", "jeremiah-25");
   let mut section = c["sections"][0].clone();
   assert_shape(&section, "Section");
   let refs = section.as_object_mut().unwrap().remove("refersTo").unwrap();
   assert_eq!(refs[0]["prophecy"], "first-word");
   assert_eq!(
      section,
      json!({"verses":[2,4], "written":{"lo":-605,"hi":-605,"q":"exact","p":"year"}, "writtenFrom":"chapter", "places":[], "placeName":null})
   );
   let checked = chapter("checked", "jeremiah-25");
   assert_eq!(checked["sections"].as_array().unwrap().len(), 1);
   assert_eq!(checked["unverifiedLinks"], 5); // writer, place, event, person, pending section
   let c = chapter("checked", "jeremiah-27");
   assert_eq!(c["sections"], json!([{"verses":[1,1],"refersTo":null}]));
   assert_eq!(c["unverifiedLinks"], 3); // writer, place, section's event
}

#[test]
fn pending_sections_clear_the_inherited_reviewer() {
   let c = chapter("all", "jeremiah-25");
   assert_eq!(c["review"], "checked");
   assert_eq!(c["reviewedBy"], "Owner");
   for (index, verses, review, reviewer) in [
      (0, [2, 4], "checked", Some("Owner")),
      (1, [5, 5], "pending", None),
   ] {
      let section = &c["sections"][index];
      assert_eq!(section["verses"], json!(verses));
      assert!(section.get("reviewedBy").is_none());
      let effective_review = section.get("review").unwrap_or(&c["review"]);
      let effective_reviewer = if effective_review == "checked" {
         section
            .get("reviewedBy")
            .unwrap_or(&c["reviewedBy"])
            .as_str()
      } else {
         None
      };
      assert_eq!(effective_review, review);
      assert_eq!(effective_reviewer, reviewer);
   }
   let pending_chapter = chapter("all", "jeremiah-26");
   let pending_entry = &prophecy("all", "tree")["fulfilments"][1];
   for row in [&pending_chapter, pending_entry] {
      assert_eq!(row["review"], "pending");
      assert!(row.get("reviewedBy").is_none());
   }
}

#[test]
fn a_book_with_no_date_stops_the_compile() {
   let root = dataset(&[("writings/24-jeremiah.toml", "\nbook = 24")]);
   std::fs::remove_file(root.path().join("timeline/writings/65-jude.toml")).unwrap();
   let sources = bibliamap_timeline::load_all(
      &root.path().join("timeline"),
      &root.path().join("research"),
      &root.path().join("checklists"),
   )
   .unwrap();
   let errors = bibliamap_timeline::compile::compile(&sources).unwrap_err();
   for (path, line, msg) in [
      (
         "writings/24-jeremiah.toml",
         2,
         "Jeremiah 1 has no date: give the book `written`",
      ),
      ("writings", 0, "Jude 1 has no date: give the book `written`"),
   ] {
      assert!(
         errors
            .iter()
            .any(|e| e.path == path && e.line == line && e.message == msg),
         "{errors:?}"
      );
   }
}

#[test]
fn pending_book_and_chapter_are_blank_in_checked() {
   let c = chapter("checked", "jeremiah-26");
   assert_eq!(c["prophecies"], json!(["first-word"]));
   assert_eq!(c["sections"], json!([]));
   assert_eq!(c["writtenFrom"], Value::Null);
   let b = &json(&OUTPUT, "checked/core.json")["books"][23];
   assert_eq!(b["composed"], Value::Null);
   for row in [&c, b] {
      for key in ["written", "refersTo", "writersLabel", "placeName"] {
         assert_eq!(row[key], Value::Null);
      }
      for key in ["writers", "regions", "places"] {
         assert_eq!(row[key], json!([]));
      }
      assert_eq!(row["unverifiedLinks"], 0);
   }
}

#[test]
fn book_names_have_italian() {
   let file = json(&OUTPUT, "all/core.json");
   let books = file["books"].as_array().unwrap();
   assert_eq!(books.len(), 66);
   let b = &books[23];
   assert_shape(b, "Book");
   assert_eq!(b["name"], json!({"en":"Jeremiah","it":"Geremia"}));
   assert_eq!(b["slug"], "jeremiah");
   assert_eq!(b["chapters"], 52);
   assert_eq!(b["writers"], json!(["david"]));
   assert_eq!(b["regions"], json!(["judah"]));
   assert_eq!(b["places"], json!(["jerusalem"]));
}

fn prophecy(set: &str, id: &str) -> Value {
   json(&OUTPUT, &format!("{set}/prophecies.json"))["prophecies"]
      .as_array()
      .unwrap()
      .iter()
      .find(|p| p["id"] == id)
      .unwrap_or_else(|| panic!("missing {id}"))
      .clone()
}

#[test]
fn chapters_come_from_refs() {
   assert_eq!(prophecy("all", "tree")["chapters"], json!(["daniel-4"]));
   assert_eq!(
      prophecy("all", "first-word")["chapters"],
      json!(["jeremiah-25", "jeremiah-26"])
   );
   assert_eq!(
      prophecy("all", "undated-word")["chapters"],
      json!(["jeremiah-29", "jeremiah-27"])
   );
}

#[test]
fn spoken_falls_back_to_the_first_chapter() {
   let p = prophecy("all", "first-word");
   assert_eq!(p["spoken"], chapter("all", "jeremiah-25")["written"]);
   assert_eq!(p["spokenFrom"], "book");
   assert_eq!(p["by"], json!([]));
   let p = prophecy("all", "tree");
   assert_shape(&p, "Prophecy");
   assert_eq!(p["spokenFrom"], "prophecy");
   assert_eq!(p["spoken"]["lo"], -624);
   assert_eq!(p["tags"], json!(["dream"]));
   assert_eq!(p["importance"], "major");
   assert_eq!(p["regions"], json!(["judah"]));
   assert_eq!(p["by"], json!(["david"]));
   let checked = prophecy("checked", "tree");
   assert_eq!(checked["by"], json!([]));
   assert_eq!(checked["unverifiedLinks"], 2);
}

#[test]
fn gentile_times_run_from_main_to_modern() {
   let p = prophecy("all", "tree");
   let f = &p["fulfilments"][0];
   assert_shape(f, "Fulfilment");
   assert_eq!(f["zone"], "main");
   assert_eq!(f["zoneEnd"], "modern");
   assert_eq!(f["future"], false);
   assert_eq!(f["label"]["en"], "Seven times");
   assert_eq!(f["refs"], json!([[42021024, 42021024]]));
   assert_eq!(f["confidence"], "high");
   assert_eq!(f["reviewedBy"], "Reader");
   assert_eq!(f["sources"], p["sources"]);
   for (index, zone) in [(3, "gap"), (4, "modern"), (5, "modern")] {
      assert_eq!(p["fulfilments"][index]["zone"], zone);
      assert_eq!(p["fulfilments"][index]["zoneEnd"], Value::Null);
   }
}

#[test]
fn future_fulfilment_is_in_the_future_zone() {
   let f = &prophecy("all", "tree")["fulfilments"][2];
   assert_eq!(f["zone"], "future");
   assert_eq!(f["future"], true);
   assert_eq!(f["order"], 2);
   assert_eq!(f["when"], Value::Null);
   assert_eq!(f["zoneEnd"], Value::Null);
   let checked = prophecy("checked", "tree");
   let f = &checked["fulfilments"][1];
   assert_eq!(f["id"], "future-antitype");
   assert_eq!(f["extends"], Value::Null);
   assert_eq!(f["unverifiedLinks"], 1);
}

#[test]
fn event_fulfilment_copies_the_date_and_people() {
   let f = &prophecy("all", "first-word")["fulfilments"][0];
   assert_eq!(
      f["when"],
      chapter("all", "jeremiah-25")["refersTo"][0]["at"]
   );
   assert_eq!(f["people"], json!(["solomon", "david"]));
   assert_eq!(f["groups"], json!(["kingdom-of-judah"]));
   assert_eq!(f["regions"], json!(["judah"]));
   assert_eq!(f["places"], json!(["jerusalem"]));
   let f = &prophecy("checked", "first-word")["fulfilments"][0];
   assert_eq!(f["people"], json!([]));
   assert_eq!(f["places"], json!([]));
   assert_eq!(f["unverifiedLinks"], 2); // Only Solomon and Jerusalem are written on the fulfilment.
}

#[test]
fn fulfilment_counts_each_written_removal_and_skips_event_only_removals() {
   let all = prophecy("all", "first-word");
   let repeated = &all["fulfilments"][1];
   assert_eq!(repeated["people"], json!(["david", "solomon"]));
   assert_eq!(repeated["groups"], json!(["kingdom-of-judah"]));

   let checked = prophecy("checked", "first-word");
   let event_only = &checked["fulfilments"][2];
   assert_eq!(event_only["people"], json!([]));
   assert_eq!(event_only["groups"], json!([]));
   assert_eq!(event_only["unverifiedLinks"], 0);
   let repeated = &checked["fulfilments"][1];
   assert_eq!(repeated["people"], json!([]));
   assert_eq!(repeated["groups"], json!([]));
   assert_eq!(repeated["unverifiedLinks"], 4);
}

#[test]
fn extended_by_reverses_extends() {
   let f = &prophecy("all", "first-word")["fulfilments"][0];
   assert_eq!(f["extendedBy"], json!(["second-event", "gentile-times"]));
   let f = &prophecy("checked", "first-word")["fulfilments"][0];
   assert_eq!(f["extendedBy"], json!(["gentile-times"]));
}

#[test]
fn a_type_before_the_prophecy_is_marked() {
   let p = prophecy("all", "tree");
   assert_eq!(p["fulfilments"][1]["beforeWriting"], true);
   assert_eq!(p["fulfilments"][0]["beforeWriting"], false);
   assert_eq!(p["fulfilments"][2]["beforeWriting"], false);
}

#[test]
fn spoken_is_null_in_checked_when_its_chapter_is_blank() {
   let p = prophecy("checked", "undated-word");
   assert_eq!(p["spoken"], Value::Null);
   assert_eq!(p["spokenFrom"], Value::Null);
   assert_eq!(p["fulfilments"].as_array().unwrap().len(), 1);
   assert_eq!(p["fulfilments"][0]["beforeWriting"], false);
   assert_eq!(
      prophecy("all", "undated-word")["fulfilments"][0]["beforeWriting"],
      true
   );
}

#[test]
fn forward_uses_the_start_of_a_target_and_both_limits_of_the_writing() {
   let output = compile_fixture(&[
      (
         "people/test.toml",
         "[[people]]\nid = \"scribe\"\nname = \"Scribe\"\ndied = \"900 BCE\"",
      ),
      (
         "writings/24-jeremiah.toml",
         r#"
book = 24
written = "630-600 BCE"
refersTo = [
   { when = "640 BCE - 590 BCE" },
   { when = { to = "630 BCE" } },
   { when = { from = "after 599 BCE" } },
   { when = "610 BCE" },
   { person = "scribe" },
   { person = "scribe", when = "900 BCE" },
]
"#,
      ),
   ]);
   let c = &json(&output, "all/core.json")["books"][23];
   let items = c["refersTo"].as_array().unwrap();
   let flags: Vec<_> = items.iter().map(|item| item["forward"].clone()).collect();
   assert_eq!(json!(flags), json!([false, false, true, null, null, false]));
   assert_eq!(items[4]["at"]["to"]["hi"], -899);
   assert_eq!(items[5]["at"], items[5]["when"]);
}

#[test]
fn chapters_take_contributed_by_from_override_then_book() {
   let output = compile_fixture(&[(
      "writings/24-jeremiah.toml",
      r#"
book = 24
written = "625 BCE"
review = "checked"
reviewedBy = "Owner"
contributedBy = ["c_book000001"]

[[overrides]]
chapters = 25
contributedBy = ["c_over000001"]
"#,
   )]);
   for set in ["all", "checked"] {
      let chapter = |id: &str| {
         json(&output, &format!("{set}/chapters.json"))["chapters"]
            .as_array()
            .unwrap()
            .iter()
            .find(|c| c["id"] == id)
            .unwrap()
            .clone()
      };
      assert_eq!(
         chapter("jeremiah-25")["contributedBy"],
         json!(["c_over000001"])
      );
      assert_eq!(
         chapter("jeremiah-1")["contributedBy"],
         json!(["c_book000001"])
      );
   }
}
