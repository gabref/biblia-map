mod common;

use common::{compile_fixture, contract::assert_shape, json};
use serde::de::{Deserialize, Deserializer, IgnoredAny, MapAccess, Visitor};
use serde_json::{Value, json};
use std::sync::LazyLock;

const REGIONS: &str = r#"
regions = [
   { id = "judah", name = { en = "Judah", it = "Giuda" }, parent = "highlands", aliases = "Judaea" },
   { id = "highlands", name = "Highlands", parent = "land", color = "c3" },
   { id = "land", name = "Land", color = "c8", lat = 31.0, lon = 35.0 }
]
"#;

const GROUPS: &str = r#"
[defaults]
review = "checked"
reviewedBy = "Owner"
scope = "world"
[[groups]]
id = "royal-house"
name = "Royal house"
short = { en = "House", it = "Casa" }
kind = "dynasty"
aliases = "House"
parent = "kingdom-of-judah"
place = ["jerusalem", "ruin"]
when = "10-90 CE"
refs = "Jer 25:1"
tags = "royal"
importance = "major"
[[groups]]
id = "kingdom-of-judah"
name = "Kingdom of Judah"
color = "c5"
review = "pending"
"#;

const PLACES: &str = r#"
places = [
   { id = "jerusalem", name = "Jerusalem", region = "judah", ended = "conquest", when = { to = "70 CE" }, today = { state = "inhabited" }, review = "checked" },
   { id = "ruin", name = "Ruin", region = "land", ended = { en = "Abandoned", it = "Abbandonata" }, today = { name = "Old site" } },
   { id = "hill", name = "Hill", region = "highlands", kind = "mountain" }
]
"#;

const TERRITORIES: &str = r#"
territories = [
   { id = "late", group = "royal-house", when = "50-90 CE", points = [[0,0],[0,1],[1,1]], review = "checked" },
   { id = "early", group = "royal-house", when = "10-40 CE", points = [[0,0],[0,1],[1,1]] }
]
"#;

static CORES: LazyLock<[Value; 2]> = LazyLock::new(|| {
   let output = compile_fixture(&[
      ("regions/regions.toml", REGIONS),
      ("places/places.toml", PLACES),
      ("groups/groups.toml", GROUPS),
      ("territories/royal.toml", TERRITORIES),
      (
         "events/conquest.toml",
         "events = [{id='conquest', title='Conquest', when='70 CE', region='judah', formerIds='old-conquest'}]",
      ),
      (
         "people/royal.toml",
         "people = [{id='solomon-2', name='Solomon II', formerIds=['shelomoh','shelomo'], review='checked'}]",
      ),
      (
         "prophecies/conquest.toml",
         r#"
[[prophecies]]
id = "prediction"
title = "A conquest"
spoken = "60 CE"
refs = "Jer 25:1"
review = "checked"
fulfilments = [{id="capture", formerIds="old-capture", event="conquest"}]
"#,
      ),
   ]);
   ["all/core.json", "checked/core.json"].map(|path| {
      let core = json(&output, path);
      for (key, interface) in [
         ("regions", "Region"),
         ("groups", "Group"),
         ("places", "Place"),
      ] {
         for row in core[key].as_array().unwrap() {
            assert_shape(row, interface);
         }
      }
      core
   })
});

fn ids(rows: &Value) -> Vec<&str> {
   rows
      .as_array()
      .unwrap()
      .iter()
      .map(|r| r["id"].as_str().unwrap())
      .collect()
}

#[test]
fn regions_have_top_and_colour() {
   let regions = &CORES[0]["regions"];
   assert_eq!(ids(regions), ["judah", "highlands", "land"]);
   assert_eq!(regions[0]["top"], "land");
   assert_eq!(regions[0]["color"], "c3");
   assert_eq!(regions[0]["parent"], "highlands");
   assert_eq!(regions[0]["name"]["it"], "Giuda");
   assert_eq!(regions[0]["aliases"], json!(["Judaea"]));
   assert_eq!(regions[0]["lat"], Value::Null);
   assert_eq!(regions[0]["lon"], Value::Null);
   assert_eq!(regions[2]["top"], "land");
   assert_eq!(regions[2]["color"], "c8");
   assert_eq!(regions[2]["lat"], 31.0);
   assert_eq!(regions[2]["lon"], 35.0);
}

#[test]
fn group_lists_its_territories_by_start_year() {
   let group = &CORES[0]["groups"][0];
   assert_eq!(group["territories"], json!(["early", "late"]));
   assert_eq!(group["regions"], json!(["judah", "land"]));
   assert_eq!(group["places"], json!(["jerusalem", "ruin"]));
   assert_eq!(group["parent"], "kingdom-of-judah");
   assert_eq!(group["color"], "c5");
   assert_eq!(group["kind"], "dynasty");
   assert_eq!(group["scope"], "world");
   assert_eq!(group["importance"], "major");
   assert_eq!(group["when"]["from"]["lo"], 10);
   assert_eq!(group["aliases"], json!(["House"]));
   assert_eq!(group["refs"], json!([[24025001, 24025001]]));
   assert_eq!(group["tags"], json!(["royal"]));
   assert_eq!(group["unverifiedLinks"], 0);
}

#[test]
fn group_short_name_is_emitted_or_null() {
   let groups = &CORES[0]["groups"];
   assert_eq!(groups[0]["short"], json!({"en": "House", "it": "Casa"}));
   assert_eq!(groups[1]["id"], "kingdom-of-judah");
   assert_eq!(groups[1]["short"], Value::Null);
}

#[test]
fn place_ended_is_an_event_or_a_text() {
   let places = &CORES[0]["places"];
   assert_eq!(ids(places), ["jerusalem", "ruin", "hill"]);
   assert_eq!(places[0]["ended"], json!({"event": "conquest"}));
   assert_eq!(
      places[0]["today"],
      json!({"name": null, "state": "inhabited"})
   );
   assert_eq!(places[0]["when"]["to"]["hi"], 70);
   assert_eq!(places[0]["importance"], "normal");
   assert_eq!(
      places[1]["ended"],
      json!({"text": {"en":"Abandoned", "it":"Abbandonata"}})
   );
   assert_eq!(
      places[1]["today"],
      json!({"name": {"en": "Old site"}, "state": null})
   );
   assert_eq!(places[2]["ended"], Value::Null);
   assert_eq!(places[2]["today"], Value::Null);
   assert_eq!(places[2]["kind"], "mountain");
}

#[test]
fn redirects_map_former_ids() {
   assert_eq!(
      CORES[0]["redirects"],
      json!({"shelomoh":"solomon-2", "shelomo":"solomon-2", "old-conquest":"conquest", "old-capture":"capture"})
   );
   assert_eq!(
      CORES[1]["redirects"],
      json!({"shelomoh":"solomon-2", "shelomo":"solomon-2"})
   );
}

#[test]
fn checked_core_keeps_every_region_and_only_checked_groups() {
   let [all, checked] = &*CORES;
   assert_eq!(ids(&checked["regions"]), ["judah", "highlands", "land"]);
   assert_eq!(checked["regions"], all["regions"]);
   assert_eq!(checked["regions"][0]["review"], "pending");
   assert_eq!(ids(&checked["groups"]), ["royal-house"]);
   let group = &checked["groups"][0];
   assert_eq!(group["reviewedBy"], "Owner");
   assert_eq!(group["parent"], Value::Null);
   assert_eq!(group["territories"], json!(["late"]));
   assert_eq!(group["places"], json!(["jerusalem"]));
   assert_eq!(group["regions"], json!(["judah"]));
   assert_eq!(group["unverifiedLinks"], 2);
}

#[test]
fn checked_place_loses_a_pending_ended_event() {
   let places = &CORES[1]["places"];
   assert_eq!(ids(places), ["jerusalem"]);
   assert_eq!(places[0]["ended"], Value::Null);
   assert_eq!(places[0]["unverifiedLinks"], 1);
}

const LOCAL_EVENTS: &str = r#"
[defaults]
review = "checked"
[[events]]
id = "era"
title = "First century"
kind = "era"
short = { en = "Century", it = "Secolo" }
when = "1-100 CE"
region = []
[[events]]
id = "z-step"
title = "First step"
importance = "minor"
when = "70 CE"
partOf = "era"
region = []
review = "pending"
[[events]]
id = "local"
title = "Assembly"
when = "70 CE"
place = "jerusalem"
partOf = "era"
groups = "empire"
"#;

const WORLD_EVENTS: &str = r#"
[defaults]
scope = "world"
review = "checked"
reviewedBy = "Owner"
sources = "Jer 25:1"
[[events]]
id = "a-step"
title = "Next step"
importance = "minor"
when = "70 CE"
partOf = "era"
region = []
[[events]]
id = "meeting"
title = { en = "Meeting", pt = "Encontro" }
when = "70 CE"
partOf = "z-step"
groups = ["empire", "league"]
people = ["david", "envoy", "solomon"]
place = ["jerusalem", "ruin"]
refs = "Jer 25:1"
tags = "anchor"
[[events]]
id = "conquest"
title = "Conquest"
when = "70 CE"
place = "jerusalem"
groups = "empire"
"#;

struct EventFiles {
   main: Value,
   minor: Value,
   minor_ids: Value,
}

static EVENT_SETS: LazyLock<[EventFiles; 2]> = LazyLock::new(|| {
   let output = compile_fixture(&[
      ("regions/regions.toml", REGIONS),
      ("places/places.toml", PLACES),
      (
         "groups/empires.toml",
         "groups = [{id='empire', name='Empire', color='c5'}, {id='league', name='League', color='c9', review='checked'}]",
      ),
      (
         "people/envoys.toml",
         "people = [{id='envoy', name='Envoy', review='checked'}]",
      ),
      ("events/world/a.toml", WORLD_EVENTS),
      ("events/world.toml", LOCAL_EVENTS),
   ]);
   ["all", "checked"].map(|set| {
      let read_events = |file| {
         let rows = json(&output, &format!("{set}/{file}.json"))["events"].take();
         for row in rows.as_array().unwrap() {
            assert_shape(row, "TimelineEvent");
         }
         rows
      };
      EventFiles {
         main: read_events("events"),
         minor: read_events("events-minor"),
         minor_ids: json(&output, &format!("{set}/core.json"))["minor"]["events"].clone(),
      }
   })
});

fn event<'a>(rows: &'a Value, id: &str) -> &'a Value {
   rows
      .as_array()
      .unwrap()
      .iter()
      .find(|row| row["id"] == id)
      .unwrap_or_else(|| panic!("missing event {id}"))
}

#[test]
fn event_colour_comes_from_the_land() {
   let [all, checked] = &*EVENT_SETS;
   let local = event(&all.main, "local");
   assert_eq!(local["scope"], "bible");
   assert_eq!(local["regions"], json!(["judah"]));
   assert_eq!(local["color"], "c8");
   assert_eq!(event(&all.main, "era")["color"], Value::Null);
   let conquest = event(&checked.main, "conquest");
   assert_eq!(conquest["groups"], json!([]));
   assert_eq!(conquest["color"], "c8");
}

#[test]
fn world_event_takes_its_first_groups_colour() {
   let [all, checked] = &*EVENT_SETS;
   let meeting = event(&all.main, "meeting");
   assert_eq!(meeting["scope"], "world");
   assert_eq!(meeting["color"], "c5");
   assert_eq!(event(&checked.main, "meeting")["color"], "c9");
}

#[test]
fn era_has_short_and_event_has_null() {
   let main = &EVENT_SETS[0].main;
   let era = event(main, "era");
   assert_eq!(era["kind"], "era");
   assert_eq!(era["short"], json!({"en":"Century", "it":"Secolo"}));
   assert_eq!(era["when"]["from"]["lo"], 1);
   let local = event(main, "local");
   assert_eq!(local["kind"], "event");
   assert_eq!(local["short"], Value::Null);
}

#[test]
fn parts_in_file_order() {
   let [all, checked] = &*EVENT_SETS;
   assert_eq!(
      event(&all.main, "era")["parts"],
      json!(["z-step", "local", "a-step"])
   );
   assert_eq!(event(&all.minor, "z-step")["parts"], json!(["meeting"]));
   assert_eq!(event(&all.main, "meeting")["partOf"], "z-step");
   let checked_era = event(&checked.main, "era");
   assert_eq!(checked_era["parts"], json!(["local", "a-step"]));
   assert_eq!(checked_era["unverifiedLinks"], 0);
}

#[test]
fn minor_events_go_to_the_minor_file() {
   let [all, checked] = &*EVENT_SETS;
   assert_eq!(ids(&all.minor), ["z-step", "a-step"]);
   assert_eq!(all.minor_ids, json!(["a-step", "z-step"]));
   assert_eq!(ids(&all.main), ["era", "local", "meeting", "conquest"]);
   assert_eq!(ids(&checked.main), ids(&all.main));
   assert_eq!(ids(&checked.minor), ["a-step"]);
   assert_eq!(checked.minor_ids, json!(["a-step"]));
}

#[test]
fn checked_event_drops_pending_people_and_counts_them() {
   let [all, checked] = &*EVENT_SETS;
   let all = event(&all.main, "meeting");
   assert_eq!(all["people"], json!(["david", "envoy", "solomon"]));
   assert_eq!(all["unverifiedLinks"], 0);
   let meeting = event(&checked.main, "meeting");
   assert_eq!(meeting["people"], json!(["envoy"]));
   assert_eq!(meeting["groups"], json!(["league"]));
   assert_eq!(meeting["places"], json!(["jerusalem"]));
   assert_eq!(meeting["regions"], json!(["judah"]));
   assert_eq!(meeting["partOf"], Value::Null);
   assert_eq!(meeting["unverifiedLinks"], 5);
   assert_eq!(meeting["title"]["pt"], "Encontro");
   assert_eq!(meeting["when"]["lo"], 70);
   assert_eq!(meeting["reviewedBy"], "Owner");
   assert_eq!(meeting["importance"], "normal");
   assert_eq!(meeting["refs"], json!([[24025001, 24025001]]));
   assert_eq!(meeting["sources"][0]["cite"], "Jer 25:1");
   assert_eq!(meeting["tags"], json!(["anchor"]));
}

/// An entry of `events.json` with its keys in file order: a `serde_json::Value` built without
/// `preserve_order` has them sorted.
struct Entry(String, Vec<String>);

impl<'de> Deserialize<'de> for Entry {
   fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
      struct Keys;
      impl<'de> Visitor<'de> for Keys {
         type Value = Entry;
         fn expecting(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
            f.write_str("an entry")
         }
         fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Entry, A::Error> {
            let (mut id, mut keys) = (String::new(), Vec::new());
            while let Some(key) = map.next_key::<String>()? {
               if key == "id" {
                  id = map.next_value()?;
               } else {
                  map.next_value::<IgnoredAny>()?;
               }
               keys.push(key);
            }
            Ok(Entry(id, keys))
         }
      }
      deserializer.deserialize_map(Keys)
   }
}

/// The keys from `confidence` on of the entry `id`, in the order of the raw `events.json` bytes.
fn tail_keys(raw: &[u8], id: &str) -> Vec<String> {
   #[derive(serde::Deserialize)]
   struct File {
      events: Vec<Entry>,
   }
   let file: File = serde_json::from_slice(raw).unwrap();
   let keys = file
      .events
      .into_iter()
      .find(|e| e.0 == id)
      .unwrap_or_else(|| panic!("missing {id}"))
      .1;
   let start = keys.iter().position(|k| k == "confidence").unwrap();
   keys[start..].to_vec()
}

#[test]
fn contributed_by_reaches_both_sets_after_reviewed_by() {
   let output = compile_fixture(&[(
      "events/credited.toml",
      "events = [{id='credited-event-id', title='Credited', when='70 CE', region='judah', review='checked', reviewedBy='Owner', contributedBy=['c_a1b2c3d4e5']}, {id='plain-event-id', title='Plain', when='71 CE', region='judah', review='checked', reviewedBy='Owner'}]",
   )]);
   for set in ["all", "checked"] {
      let path = format!("{set}/events.json");
      let events = json(&output, &path);
      let find = |id: &str| {
         events["events"]
            .as_array()
            .unwrap()
            .iter()
            .find(|e| e["id"] == id)
            .unwrap_or_else(|| panic!("missing {id} in {set}"))
            .clone()
      };
      assert_eq!(
         find("credited-event-id")["contributedBy"],
         json!(["c_a1b2c3d4e5"])
      );
      assert!(find("plain-event-id").get("contributedBy").is_none());
      assert_eq!(
         tail_keys(&output[&path], "credited-event-id"),
         [
            "confidence",
            "review",
            "reviewedBy",
            "contributedBy",
            "sources",
            "unverifiedLinks"
         ]
      );
   }
}
