mod common;

use common::dataset;
use std::process::Command;

const META: &str =
   "id='why-607'\ntitle='Why 607'\nsummary='Dating'\nabout=['jeremiah-25']\nupdated='2026-11-20'\n";

#[test]
fn a_broken_body_is_reported_by_check_with_file_and_line() {
   let root = dataset(&[
      ("research/why-607/meta.toml", META),
      ("research/why-607/it.md", "Intro\n\n<div>\n"),
   ]);
   let out = Command::new(env!("CARGO_BIN_EXE_bibliamap-timeline"))
      .arg("check")
      .arg(root.path().join("timeline"))
      .output()
      .unwrap();
   assert_eq!(out.status.code(), Some(1));
   assert!(
      String::from_utf8_lossy(&out.stderr)
         .contains("error: research/why-607/it.md:3: raw HTML is not allowed")
   );
}

use bibliamap_timeline::compile::Output;
use common::{compile_fixture, contract::assert_shape, json};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::sync::LazyLock;

static OUTPUT: LazyLock<Output> = LazyLock::new(|| {
   let checked = META.to_owned() + "review='checked'\nreviewedBy='Ada'\n";
   let translated = checked
      .replace("why-607", "translated")
      .replace("jeremiah-25", "former-name','judah")
      .replace("2026-11-20", "2026-11-21")
      + "refs=['Jer 25:11-12']\nsources=[{cite='Ps 90'}]\n";
   let pending = META.replace("why-607", "another");
   compile_fixture(&[
      (
         "people/extra.toml",
         "[[people]]\nid='current-name'\nformerIds=['former-name']\nname='A name'",
      ),
      ("research/another/meta.toml", &pending),
      ("research/another/pt.md", "Um artigo."),
      ("research/why-607/meta.toml", &checked),
      ("research/why-607/it.md", "Vedi [[david]]."),
      ("research/translated/meta.toml", &translated),
      ("research/translated/en.md", "[[former-name]]"),
      ("research/translated/pt.md", "**[[david]]**"),
      (
         "research/translated/it.md",
         "## [[david]]\n> - *[[david]]*\n\n[[david]] | X\n--- | ---\n[[david]] | [[jeremiah-25]]",
      ),
   ])
});

fn index(set: &str) -> Value {
   json(&OUTPUT, &format!("{set}/research/index.json"))
}

#[test]
fn index_lists_articles_newest_first() {
   let index = index("all");
   assert_shape(&index, "ResearchIndex");
   let articles = index["articles"].as_array().unwrap();
   let ids: Vec<_> = articles.iter().map(|a| a["id"].as_str().unwrap()).collect();
   assert_eq!(ids, ["translated", "another", "why-607"]);
   for article in articles {
      assert_shape(article, "ArticleSummary");
   }
   assert_eq!(articles[0]["refs"], json!([[24025011, 24025012]]));
   assert_eq!(
      articles[0]["sources"][0]["verses"],
      json!([[19090000, 19090000]])
   );
   assert_eq!(articles[0]["reviewedBy"], "Ada");
   assert_eq!(articles[1]["review"], "pending");
   assert!(articles[1].get("reviewedBy").is_none());
}

#[test]
fn by_entry_and_entries() {
   let index = index("all");
   assert_eq!(
      index["articles"][0]["about"],
      json!(["current-name", "judah"])
   );
   assert_eq!(index["byEntry"]["current-name"], json!(["translated"]));
   assert_eq!(
      index["byEntry"]["jeremiah-25"],
      json!(["another", "why-607"])
   );
   assert_eq!(
      index["entries"]["jeremiah-25"],
      json!({"kind":"chapter","name":{"en":"Jeremiah 25","it":"Geremia 25"}})
   );
   for entry in index["entries"].as_object().unwrap().values() {
      assert_shape(entry, "ResearchEntryRef");
   }
   assert_eq!(index["entries"].as_object().unwrap().len(), 3);
}

#[test]
fn bodies_are_listed_with_hash_and_bytes() {
   let manifest = json(&OUTPUT, "manifest.json");
   for set in ["all", "checked"] {
      let index = index(set);
      let article = &index["articles"][0];
      assert_eq!(article["bodies"].as_object().unwrap().len(), 3);
      for lang in ["en", "it", "pt"] {
         let path = format!("research/translated.{lang}.json");
         let bytes = &OUTPUT[&format!("{set}/{path}")];
         let hash: String = Sha256::digest(bytes)[..8]
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
         assert_eq!(
            article["bodies"][lang],
            json!({"hash":hash,"bytes":bytes.len()})
         );
         assert!(manifest["sets"][set]["files"].get(&path).is_none());
         let body: Value = serde_json::from_slice(bytes).unwrap();
         assert_shape(&body, "ArticleBody");
         assert_eq!(body["id"], "translated");
         assert_eq!(body["lang"], lang);
      }
   }
}

#[test]
fn checked_index_holds_only_checked_articles() {
   let checked = index("checked");
   assert_eq!(checked["articles"].as_array().unwrap().len(), 2);
   assert_eq!(
      checked["byEntry"],
      json!({"judah":["translated"],"jeremiah-25":["why-607"]})
   );
   assert!(checked["entries"].get("current-name").is_none());
   assert!(!OUTPUT.contains_key("checked/research/another.pt.json"));
}

#[test]
fn pending_entry_link_becomes_text_in_checked() {
   let body = json(&OUTPUT, "checked/research/why-607.it.json");
   assert_eq!(body["blocks"][0]["children"], json!(["Vedi Davide."]));
   assert_eq!(index("checked")["articles"][1]["unverifiedLinks"], 1);
   assert_eq!(index("all")["articles"][2]["unverifiedLinks"], 0);
   let body = json(&OUTPUT, "all/research/why-607.it.json");
   assert_eq!(body["blocks"][0]["children"][1]["id"], "david");
}

#[test]
fn article_counts_removed_about_items_plus_the_most_affected_translation() {
   let article = &index("checked")["articles"][0];
   assert_eq!(article["about"], json!(["judah"]));
   assert_eq!(article["unverifiedLinks"], 5);
   let blocks = &json(&OUTPUT, "checked/research/translated.it.json")["blocks"];
   assert_eq!(blocks[0]["children"], json!(["Davide"]));
   assert_eq!(
      blocks[1]["children"][0]["items"][0][0]["children"],
      json!([{"type":"emphasis","children":["Davide"]}])
   );
   assert_eq!(blocks[2]["head"][0], json!(["Davide"]));
   assert_eq!(blocks[2]["rows"][0][0], json!(["Davide"]));
   assert_eq!(blocks[2]["rows"][0][1][0]["id"], "jeremiah-25");
}

#[test]
fn reserved_article_ids_are_refused() {
   for id in ["submit", "status", "privacy"] {
      let meta = META.replace("why-607", id);
      let (_, report) = common::load_all_from(&[
         (&format!("research/{id}/meta.toml"), &meta),
         (&format!("research/{id}/it.md"), "Testo."),
      ]);
      let errors = common::strings(&report.errors);
      assert!(
         common::has(
            &errors,
            &format!("article id `{id}` is reserved for the research pages; choose another")
         ),
         "{errors:?}"
      );
   }
}
