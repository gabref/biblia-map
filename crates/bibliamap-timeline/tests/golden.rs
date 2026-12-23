mod common;

use bibliamap_timeline::compile::Output;
use common::{
   compile_fixture,
   contract::{assert_file_shape, assert_output_matches},
   json,
};
use serde_json::Value;
use std::{collections::BTreeSet, path::Path, sync::LazyLock};

// A connected synthetic dataset kept entirely under tests.
const GOLDEN: &[(&str, &str)] = &[
   (
      "regions/valley.toml",
      r#"
[[regions]]
id = "cedar-valley"
name = { en = "Cedar Valley", it = "Valle dei cedri" }
short = { en = "Cedars", it = "Cedri" }
color = "c1"
"#,
   ),
   (
      "places/valley.toml",
      r#"
[[places]]
id = "upper-ford"
review = "checked"
reviewedBy = "Owner"
name = { en = "Upper Ford", it = "Guado alto" }
region = "cedar-valley"
lat = 31.80
lon = 35.25

[[places]]
id = "lower-ford"
review = "checked"
reviewedBy = "Owner"
name = { en = "Lower Ford", it = "Guado basso" }
region = "cedar-valley"
lat = 31.82
lon = 35.28
when = { to = "800 BCE" }
ended = "valley-flood"
today = { name = { en = "Old Ford", it = "Vecchio guado" }, state = "ruins" }
importance = "minor"
"#,
   ),
   (
      "groups/valley.toml",
      r#"
[[groups]]
id = "valley-tribe"
review = "checked"
reviewedBy = "Owner"
name = { en = "Valley Tribe", it = "Tribù della valle" }
short = { en = "Valley", it = "Valle" }
kind = "tribe"
when = "990-800 BCE"
color = "c2"
"#,
   ),
   (
      "people/valley.toml",
      r#"
[[people]]
id = "valley-heir"
review = "checked"
reviewedBy = "Owner"
name = { en = "Valley Heir", it = "Erede della valle" }
short = { en = "Heir", it = "Erede" }
born = "990 BCE"
sex = "male"
roles = ["king", "ruler"]
parents = [{ person = "solomon", kind = "legal", label = { en = "Legal heir", it = "Erede legale" } }]

[[people]]
id = "valley-scribe"
review = "checked"
reviewedBy = "Owner"
name = { en = "Valley Scribe", it = "Scriba della valle" }
born = "850 BCE"
formerIds = ["ford-writer"]
spouses = ["reed-keeper"]
relations = [{ person = "valley-heir", kind = "successor" }]
ancestors = [{ person = "valley-heir", refs = "Matt 1:6" }]

[[people.passages]]
refs = "Heb 11:8"
mode = "recalls"

[[people.passages]]
refs = "Gen 18:23"
mode = "speaks"
"#,
   ),
   (
      "events/valley.toml",
      r#"
[[events]]
id = "valley-era"
kind = "era"
title = { en = "Years of the fords", it = "Anni dei guadi" }
short = { en = "Fords", it = "Guadi" }
region = "cedar-valley"
when = "990-800 BCE"

[[events]]
id = "valley-flood"
title = { en = "Valley flood", it = "Inondazione della valle" }
when = "800 BCE"
place = "lower-ford"

[[events.passages]]
refs = "Gen 7:10"

[[events]]
id = "valley-roll"
title = { en = "The roll of the fords", it = "Il rotolo dei guadi" }
short = { en = "Roll", it = "Rotolo" }
summary = { en = "A copy of the treaty.", it = "Una copia del trattato." }
textKind = "inscription"
when = "700 BCE"
place = "lower-ford"

[[events]]
id = "valley-roll-found"
title = { en = "The roll is found", it = "Si trova il rotolo" }
summary = { en = "A shepherd finds it.", it = "La trova un pastore." }
textKind = "find"
finds = ["valley-roll"]
when = "1850 CE"
place = "lower-ford"
"#,
   ),
   (
      "lineages/valley.toml",
      r#"
[[lineages]]
id = "valley-line"
review = "checked"
reviewedBy = "Owner"
title = { en = "Valley line", it = "Linea della valle" }
from = "david"
through = ["solomon", "valley-heir"]
to = "valley-scribe"
"#,
   ),
   (
      "journeys/valley.toml",
      r#"
[[journeys]]
id = "visit-to-the-fords"
review = "checked"
reviewedBy = "Owner"
title = { en = "Visit to the fords", it = "Visita ai guadi" }
people = ["valley-scribe", "reed-keeper"]
when = "820 BCE"
color = "c3"

[[journeys.legs]]
from = "jerusalem"
to = "upper-ford"
by = "land"
route = { points = [[35.24, 31.79]], notes = "Supposed approach along the ridge." }

[[journeys.legs]]
from = "upper-ford"
to = "lower-ford"
by = "river"
"#,
   ),
   (
      "territories/valley.toml",
      r#"
[[territories]]
id = "judah-border"
group = "kingdom-of-judah"
when = "990-800 BCE"
shape = "shapes/judah-border.geojson"

[[territories]]
id = "valley-allotment"
review = "checked"
reviewedBy = "Owner"
group = "valley-tribe"
when = "990-800 BCE"
within = ["judah-border"]
points = [[35.23, 31.78], [35.29, 31.78], [35.29, 31.84]]
"#,
   ),
   (
      "territories/shapes/judah-border.geojson",
      r#"{
  "type": "Polygon",
  "coordinates": [[[35.0,31.5],[35.5,31.5],[35.5,32.0],[35.0,32.0],[35.0,31.5]]]
}"#,
   ),
   (
      "places/places.toml",
      r#"
[[places]]
id = "jerusalem"
name = { en = "Jerusalem", it = "Gerusalemme" }
region = "judah"
lat = 31.78
lon = 35.23
review = "checked"
reviewedBy = "Owner"
"#,
   ),
   (
      "people/ford.toml",
      r#"
[[people]]
id = "reed-keeper"
name = { en = "Reed Keeper", it = "Custode delle canne" }
sex = "female"
born = "855 BCE"
"#,
   ),
   (
      "events/world/treaty.toml",
      r#"
[[events]]
id = "ford-treaty"
title = { en = "Treaty at the ford", it = "Trattato al guado" }
scope = "world"
importance = "minor"
groups = ["valley-tribe", "kingdom-of-judah"]
people = ["valley-scribe"]
review = "checked"
reviewedBy = "Owner"

[events.when]
year = "810 BCE"
label = "Treaty year"
sources = "Gen 1:1"

[[events.when.alternatives]]
year = "808 BCE"
chronology = "secular"

[[events.when.alternatives]]
from = { year = "813 BCE", chronology = "secular" }
to = { year = "811 BCE", chronology = "secular" }
chronology = "secular"
"#,
   ),
   (
      "writings/24-jeremiah.toml",
      r#"
book = 24
written = "805 BCE"
writers = ["valley-scribe"]
place = "upper-ford"
review = "checked"
reviewedBy = "Owner"
refersTo = [
   "ford-treaty",
   { person = "valley-heir" },
   { when = "811-810 BCE", place = "lower-ford" },
   { future = true },
]

[[overrides]]
chapters = "24-26"
written = "812 BCE"

[[overrides]]
chapters = 25
written = "811 BCE"

[[overrides]]
chapters = 25
verses = "2-4"
refersTo = ["valley-flood"]
"#,
   ),
   (
      "writings/27-daniel.toml",
      "book = 27\nwritten = '800 BCE'\ncomposed = '818-800 BCE'\n",
   ),
   (
      "writings/65-jude.toml",
      "book = 65\nwritten = '65 CE'\nrefersTo = []\n",
   ),
   (
      "prophecies/ford.toml",
      r#"
[[prophecies]]
id = "ford-oracle"
title = "The ford oracle"
refs = "Jer 25:1-4"
by = ["valley-scribe"]
review = "checked"
reviewedBy = "Owner"

[[prophecies.fulfilments]]
id = "ford-agreement"
event = "ford-treaty"

[[prophecies.fulfilments]]
id = "flood-fulfilment"
event = "valley-flood"

[[prophecies]]
id = "valley-vision"
title = "The valley vision"
refs = "Dan 4:10-17"
spoken = "807 BCE"

[[prophecies.fulfilments]]
id = "valley-type"
kind = "type"
when = "820 BCE"

[[prophecies.fulfilments]]
id = "valley-antitype"
kind = "antitype"
extends = "valley-type"
when = "607 BCE - 1914 CE"

[[prophecies.fulfilments]]
id = "valley-future"
future = true
order = 1
"#,
   ),
   (
      "research/valley-flood/meta.toml",
      r#"
id = "valley-flood"
title = { en = "The ford record", it = "Il guado" }
summary = { en = "Dating the treaty", it = "La data del trattato" }
about = ["ford-treaty", "valley-flood"]
updated = "2026-12-01"
refs = ["Jer 25:1"]
sources = [{cite = "Jer 25:1", url = "https://example.org/record"}]
review = "checked"
reviewedBy = "Owner"
"#,
   ),
   (
      "research/valley-flood/en.md",
      r#"## The ford

*Before* the **treaty**, see `ford` and [[valley-flood]].\
Afterwards, see [the record](https://example.org/record).

### Witnesses

- [[valley-scribe]]
- [[Jer 25:1|Verse one]]

> [[reed-keeper|The keeper]] recalled the crossing.

1. First account
2. Second account

---

#### Dates

Account | Date
:--- | ---:
Treaty | [[ford-treaty]]
"#,
   ),
   (
      "research/valley-flood/it.md",
      "## Il guado\n\nPrima di [[valley-flood]].",
   ),
   (
      "checklists/fords.csv",
      r#"id,name_en,name_it,name_pt,kind,first_ref,other_refs,what,needs_check,entry
ford-treaty,Ford treaty,Trattato,,event,Jer 25:1,,,,
valley-flood,Flood,,,,,,,,
record,Record,,,,,,,,article:valley-flood
missing,Missing,,,,,,"Date, witness",yes,
"#,
   ),
];

static OUTPUT: LazyLock<Output> = LazyLock::new(|| compile_fixture(GOLDEN));

#[test]
fn golden_output_matches() {
   let output = &*OUTPUT;
   let expected = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/golden/expected");
   if std::env::var_os("BLESS").is_some() {
      if expected.exists() {
         std::fs::remove_dir_all(&expected).unwrap();
      }
      for (path, bytes) in output {
         let file = expected.join(path);
         std::fs::create_dir_all(file.parent().unwrap()).unwrap();
         std::fs::write(file, bytes).unwrap();
      }
   }
   assert_output_matches(&expected, output);
}

#[test]
fn every_file_matches_the_contract() {
   for (path, bytes) in OUTPUT.iter() {
      // The admin checklist contract is exercised in tests/checklists.rs.
      if path == "checklists.json" {
         continue;
      }
      assert_file_shape(path, &serde_json::from_slice(bytes).unwrap());
   }
}

#[test]
fn compile_is_deterministic() {
   let second = compile_fixture(GOLDEN);
   assert!(OUTPUT.keys().eq(second.keys()));
   for (path, bytes) in OUTPUT.iter() {
      // The admin checklist contract is exercised in tests/checklists.rs.
      if path == "checklists.json" {
         continue;
      }
      assert!(
         bytes == &second[path],
         "different bytes on second compile: {path}"
      );
   }
}

fn ids(rows: &Value) -> BTreeSet<&str> {
   rows
      .as_array()
      .unwrap()
      .iter()
      .map(|row| row["id"].as_str().unwrap())
      .collect()
}

#[test]
fn checked_has_every_region_book_and_chapter() {
   let all = json(&OUTPUT, "all/core.json");
   let checked = json(&OUTPUT, "checked/core.json");
   assert_eq!(ids(&checked["regions"]), ids(&all["regions"]));
   let books = &bibliamap_core::BOOKS;
   let canonical_chapters: Vec<_> = books
      .iter()
      .flat_map(|book| (1..=book.chapters).map(move |n| format!("{}-{n}", book.slug)))
      .collect();
   assert_eq!(books.len(), 66);
   assert_eq!(canonical_chapters.len(), 1189);
   for (set, core) in [("all", all), ("checked", checked)] {
      let rows = core["books"].as_array().unwrap();
      assert_eq!(rows.len(), books.len());
      for (row, book) in rows.iter().zip(books) {
         assert_eq!(row["book"], book.book_number);
         assert_eq!(row["slug"], book.slug);
         assert_eq!(row["chapters"], book.chapters);
      }
      let book_numbers: BTreeSet<_> = rows
         .iter()
         .map(|row| row["book"].as_u64().unwrap())
         .collect();
      for file in ["people", "people-minor"] {
         let people = json(&OUTPUT, &format!("{set}/{file}.json"));
         for person in people["people"].as_array().unwrap() {
            for book in person["writings"].as_array().unwrap() {
               assert!(
                  book_numbers.contains(&book.as_u64().unwrap()),
                  "unknown book {book} in {set}/{file}.json"
               );
            }
         }
      }
      let file = json(&OUTPUT, &format!("{set}/chapters.json"));
      let chapters = file["chapters"].as_array().unwrap();
      assert!(
         chapters
            .iter()
            .map(|row| row["id"].as_str().unwrap())
            .eq(canonical_chapters.iter().map(String::as_str))
      );
   }
}

#[test]
fn every_minor_id_is_in_a_minor_file() {
   for set in ["all", "checked"] {
      let core = json(&OUTPUT, &format!("{set}/core.json"));
      for kind in ["events", "people"] {
         let minor = json(&OUTPUT, &format!("{set}/{kind}-minor.json"));
         let normal = json(&OUTPUT, &format!("{set}/{kind}.json"));
         let lookup: Vec<_> = core["minor"][kind]
            .as_array()
            .unwrap()
            .iter()
            .map(|id| id.as_str().unwrap())
            .collect();
         let minor_ids = ids(&minor[kind]);
         assert!(!minor_ids.is_empty());
         assert_eq!(lookup, minor_ids.iter().copied().collect::<Vec<_>>());
         assert!(minor_ids.is_disjoint(&ids(&normal[kind])));
         assert!(
            minor[kind]
               .as_array()
               .unwrap()
               .iter()
               .all(|row| row["importance"] == "minor")
         );
         assert!(
            normal[kind]
               .as_array()
               .unwrap()
               .iter()
               .all(|row| row["importance"] != "minor")
         );
      }
   }
}

// Only actual rows define ids. Links (in particular, article inline nodes) cannot
// accidentally count as definitions and thereby hide a dangling reference.
fn checked_entry_ids() -> BTreeSet<String> {
   let mut defined = BTreeSet::new();
   for (file, tables) in [
      ("core", &["regions", "places", "groups", "lineages"][..]),
      ("people", &["people"]),
      ("people-minor", &["people"]),
      ("events", &["events"]),
      ("events-minor", &["events"]),
      ("chapters", &["chapters"]),
      ("territories", &["territories"]),
      ("journeys", &["journeys"]),
      ("prophecies", &["prophecies"]),
   ] {
      let value = json(&OUTPUT, &format!("checked/{file}.json"));
      for &table in tables {
         defined.extend(ids(&value[table]).into_iter().map(str::to_owned));
      }
      if let Some(prophecies) = value["prophecies"].as_array() {
         for prophecy in prophecies {
            defined.extend(ids(&prophecy["fulfilments"]).into_iter().map(str::to_owned));
         }
      }
   }
   defined
}

fn walk_links(
   value: &Value,
   field: &str,
   check_entry: &impl Fn(&str),
   check_article: &impl Fn(&str),
   check_count: &mut impl FnMut(u64),
) {
   if let Some(values) = value.as_array() {
      for item in values {
         walk_links(item, field, check_entry, check_article, check_count);
      }
      return;
   }
   let Some(object) = value.as_object() else {
      return;
   };
   if let Some(count) = value.get("unverifiedLinks") {
      check_count(count.as_u64().unwrap());
   }
   for (key, child) in object {
      match key.as_str() {
         "byEntry" | "entries" | "redirects" => {
            for (id, mapped) in child.as_object().unwrap() {
               if key == "redirects" {
                  check_entry(mapped.as_str().unwrap());
               } else {
                  check_entry(id);
                  // The research index maps to article ids; passage buckets map to rows.
                  walk_links(mapped, key, check_entry, check_article, check_count);
                  if key == "byEntry" {
                     for article in mapped.as_array().unwrap().iter().filter_map(Value::as_str) {
                        check_article(article);
                     }
                  }
               }
            }
            continue;
         }
         "id" if value["type"] == "entry" => check_entry(child.as_str().unwrap()),
         "id" if object.contains_key("blocks") => check_article(child.as_str().unwrap()),
         "from" | "to" if matches!(field, "lineages" | "legs") => {
            check_entry(child.as_str().unwrap())
         }
         "path" if field == "lineages" => {
            for person in child.as_array().unwrap() {
               check_entry(person.as_str().unwrap());
            }
         }
         "by" if field == "legs" => {} // Travel mode.
         "parent" | "top" | "region" | "regions" | "place" | "places" | "group" | "groups"
         | "people" | "person" | "spouses" | "partOf" | "parts" | "territories" | "within"
         | "divisions" | "of" | "journey" | "event" | "events" | "extends" | "extendedBy"
         | "by" | "writers" | "prophecy" | "prophecies" | "fulfilment" | "chapter" | "chapters"
         | "about" | "lineages" | "through" | "via" | "stops" | "finds" | "foundBy" => {
            // Some names also occur on row arrays or numeric book/chapter fields.
            if let Some(id) = child.as_str() {
               check_entry(id);
            }
            if let Some(items) = child.as_array() {
               for id in items.iter().filter_map(Value::as_str) {
                  check_entry(id);
               }
            }
         }
         _ => {}
      }
      walk_links(child, key, check_entry, check_article, check_count);
   }
}

#[test]
fn checked_set_is_closed() {
   let entries = checked_entry_ids();
   let index = json(&OUTPUT, "checked/research/index.json");
   let articles = ids(&index["articles"]);
   let mut removed = 0;
   for (path, bytes) in OUTPUT.iter() {
      // The admin checklist contract is exercised in tests/checklists.rs.
      if path == "checklists.json" {
         continue;
      }
      let Some((set, _)) = path.split_once('/') else {
         continue;
      };
      walk_links(
         &serde_json::from_slice(bytes).unwrap(),
         "",
         &|id| {
            if set == "checked" {
               assert!(entries.contains(id), "{path} references missing entry {id}");
            }
         },
         &|id| {
            if set == "checked" {
               assert!(
                  articles.contains(id),
                  "{path} references missing article {id}"
               );
            }
         },
         &mut |count| {
            if set == "checked" {
               removed += count;
            } else {
               assert_eq!(count, 0, "{path}");
            }
         },
      );
   }
   assert!(removed > 0);
   // One witness to each removal rule in §15.1.
   let event = json(&OUTPUT, "checked/events-minor.json");
   assert_eq!(
      event["events"][0]["groups"],
      serde_json::json!(["valley-tribe"])
   );
   let core = json(&OUTPUT, "checked/core.json");
   let ford = core["places"]
      .as_array()
      .unwrap()
      .iter()
      .find(|p| p["id"] == "lower-ford")
      .unwrap();
   assert!(ford["ended"].is_null());
   let minor = json(&OUTPUT, "checked/people-minor.json");
   assert_eq!(minor["people"][0]["parents"], serde_json::json!([]));
   assert_eq!(minor["people"][0]["unverifiedLinks"], 1);
   assert!(
      !entries.contains("valley-flood"),
      "pending event counted as checked"
   );
   assert!(!entries.contains("flood-fulfilment"));
   assert!(entries.contains("ford-agreement"));
   let article = &index["articles"][0];
   assert_eq!(article["id"], "valley-flood");
   assert_eq!(article["about"], serde_json::json!(["ford-treaty"]));
   assert_eq!(article["unverifiedLinks"], 3); // one about item + max(2, 1)
   let body = json(&OUTPUT, "checked/research/valley-flood.it.json");
   assert_eq!(
      body["blocks"][1]["children"],
      serde_json::json!(["Prima di Inondazione della valle."])
   );
}
