//! Entry review, translated text and source citations in hand-edited TOML.
mod common;

use std::{fs, process::Command};

use bibliamap_timeline::Report;
use bibliamap_timeline::raw::{PeopleFile, Role, Sex};
use common::load;

fn person(metadata: &str) -> Report {
   let text = format!(
      "[[people]]\nid = 'seth'\nname = {{ en = 'Seth', it = 'Set' }}\nborn = '3896 BCE'\n{metadata}"
   );
   load(&[("people/seth.toml", &text)]).1
}

#[test]
fn sex_and_roles_preserve_defaults_shorthand_and_order() {
   let file: PeopleFile = toml::from_str(
      r#"
[[people]]
id = "a"
name = "A"
sex = "male"
roles = ["king", "prophet", "patriarch", "judge", "priest", "apostle", "disciple", "ruler"]
[[people]]
id = "b"
name = "B"
sex = "female"
roles = "queen"
[[people]]
id = "c"
name = "C"
"#,
   )
   .unwrap();
   let people = file.people;
   assert_eq!(people[0].sex, Some(Sex::Male));
   assert_eq!(
      people[0].roles,
      [
         Role::King,
         Role::Prophet,
         Role::Patriarch,
         Role::Judge,
         Role::Priest,
         Role::Apostle,
         Role::Disciple,
         Role::Ruler
      ]
   );
   assert_eq!(people[1].sex, Some(Sex::Female));
   assert_eq!(people[1].roles, [Role::Queen]);
   assert_eq!(people[2].sex, None);
   assert!(people[2].roles.is_empty());
}

#[test]
fn unknown_sex_and_roles_point_to_the_offending_line() {
   for (field, line) in [
      ("sex = 'other'", 5),
      ("roles = 'other'", 5),
      ("roles = [\n'king',\n'other',\n]", 7),
   ] {
      let errors = person(field).errors;
      assert_eq!(errors.len(), 1, "{errors:?}");
      assert_eq!(errors[0].line, line);
      assert!(
         errors[0].message.contains("unknown variant `other`"),
         "{errors:?}"
      );
   }
}

#[test]
fn repeated_person_role_warns_with_its_source_spelling() {
   let report = person("roles = ['king', 'prophet', 'king']");
   assert!(report.errors.is_empty(), "{:?}", report.errors);
   let warnings: Vec<_> = report.warnings.iter().map(|w| w.message.as_str()).collect();
   assert_eq!(warnings, ["role `king` is listed twice"]);
}

#[test]
fn summary_counts_entries_after_review_inheritance() {
   let root = tempfile::tempdir().unwrap();
   for (dir, filename, data) in [
      (
         "prophecies",
         "vision.toml",
         r#"
[defaults]
review = "pending"
[[prophecies]]
id = "vision"
title = { en = "Vision", it = "Visione" }
refs = "Dan 2"
review = "checked"
reviewedBy = "Owner"
[[prophecies.fulfilments]]
id = "fulfilment"
future = true
"#,
      ),
      (
         "writings",
         "01-genesis.toml",
         r#"
book = 1
written = "1513 BCE"
review = "checked"
reviewedBy = "Owner"
[defaults]
review = "pending"
[[overrides]]
chapters = 1
written = "1513 BCE"
[[overrides]]
chapters = 2
review = "checked"
reviewedBy = "Reviewer"
"#,
      ),
   ] {
      let dir = root.path().join(dir);
      fs::create_dir(&dir).unwrap();
      fs::write(dir.join(filename), data).unwrap();
   }
   let output = Command::new(env!("CARGO_BIN_EXE_bibliamap-timeline"))
      .arg("check")
      .arg(root.path())
      .output()
      .unwrap();
   let diagnostics = String::from_utf8_lossy(&output.stderr);
   assert!(output.status.success(), "{diagnostics}");
   // The only warning is for the 65 books without a writing file.
   let summary = String::from_utf8(output.stdout).unwrap();
   assert!(
      summary
         .trim_end()
         .ends_with("; review: 4 checked, 1 pending; 0 errors, 1 warnings, 0 unplaced people"),
      "{summary}\n{diagnostics}"
   );
}

#[test]
fn review_diagnostics_use_the_effective_values() {
   let missing = "`checked` needs `reviewedBy`: say who checked it";
   let pending = "`reviewedBy` without `review = \"checked\"`";
   for (defaults, entry, warning) in [
      ("review = 'checked'", "", Some(missing)),
      ("review = 'checked'", "reviewedBy = 'Owner'", None),
      ("reviewedBy = 'Owner'", "review = 'checked'", None),
      ("review = 'checked'\nreviewedBy = 'Owner'", "", None),
      ("", "reviewedBy = 'Owner'", Some(pending)),
      ("", "", None),
   ] {
      let data = format!(
         "[defaults]\n{defaults}\n[[regions]]\nid = 'egypt'\nname = {{ en = 'Egypt', it = 'Egitto' }}\n{entry}"
      );
      let (_, report) = load(&[("regions/extra.toml", &data)]);
      assert!(report.errors.is_empty(), "{:?}", report.errors);
      assert_eq!(
         report
            .warnings
            .iter()
            .map(|d| d.message.as_str())
            .collect::<Vec<_>>(),
         warning.into_iter().collect::<Vec<_>>()
      );
   }
   for (path, data) in [
      (
         "regions/empty.toml",
         "regions = []\n[defaults]\nreviewedBy = '  '",
      ),
      (
         "regions/entry.toml",
         "[[regions]]\nid = 'egypt'\nname = 'Egypt'\nreviewedBy = ''",
      ),
   ] {
      let (_, report) = load(&[(path, data)]);
      assert!(
         report
            .errors
            .iter()
            .any(|d| d.message == "`reviewedBy` must not be blank"),
         "{:?}",
         report.errors
      );
   }
}

#[test]
fn review_fields_belong_to_entries_only() {
   for field in ["review = 'pending'", "reviewedBy = 'Owner'"] {
      let report = person(&format!("periods = [{{ when = '3000 BCE', {field} }}]"));
      assert!(
         report
            .errors
            .iter()
            .any(|d| d.message.contains("unknown field")),
         "{:?}",
         report.errors
      );
   }
}

#[test]
fn portuguese_is_optional_and_checked_when_present() {
   for (extra, warnings) in [("", 0), (", pt = 'Egito'", 0), (", pt = '  '", 1)] {
      let data =
         format!("[[regions]]\nid = 'egypt'\nname = {{ en = 'Egypt', it = 'Egitto'{extra} }}");
      let (_, report) = load(&[("regions/extra.toml", &data)]);
      assert!(report.errors.is_empty(), "{:?}", report.errors);
      assert_eq!(report.warnings.len(), warnings, "{:?}", report.warnings);
      assert!(
         report
            .warnings
            .iter()
            .all(|d| d.message.contains("has no Portuguese text"))
      );
   }
}

#[test]
fn linked_sources_work_alone_in_mixed_lists_and_on_nested_assertions() {
   for sources in [
      "'Gen 5:3'",
      "['Gen 5:3', 'Gen 5:6']",
      "{ cite = 'Gen 5:3' }",
      "{ cite = 'Gen 5:3', url = 'https://example.org/genesis' }",
      "['Gen 5:3', { cite = 'Gen 5:6', url = 'https://example.org/genesis' }]",
   ] {
      let report = person(&format!(
         "confidence = 'high'\nsources = {sources}\nperiods = [{{ when = '3800 BCE', region = 'judah', sources = {sources} }}]"
      ));
      assert!(report.is_ok(true), "{report:?}");
   }
}

#[test]
fn source_errors_are_reported_where_the_citation_is_written() {
   for (source, message) in [
      ("' '", "a source needs `cite`"),
      ("{ cite = '' }", "a source needs `cite`"),
      (
         "{ cite = 'Gen 5', url = 'http://example.org' }",
         "source link must be an `https://` address",
      ),
      (
         "{ cite = 'Gen 5', url = 'https://example.org/a b' }",
         "source link must be an `https://` address",
      ),
   ] {
      for (path, data) in [
         (
            "regions/empty.toml",
            format!("regions = []\n[defaults]\nsources = {source}"),
         ),
         (
            "regions/egypt.toml",
            format!("[[regions]]\nid = 'egypt'\nname = 'Egypt'\nsources = {source}"),
         ),
         (
            "people/dates.toml",
            format!(
               "[[people]]\nid = 'seth'\nname = 'Seth'\nborn = {{ year = '3896 BCE', sources = {source} }}"
            ),
         ),
      ] {
         let (_, report) = load(&[(path, &data)]);
         assert_eq!(report.errors.len(), 1, "{report:?}");
         assert_eq!(report.errors[0].message, message);
      }
   }
   for source in [
      "{ cite = 'Gen 5', link = 'x' }",
      "{ url = 'https://example.org' }",
      "123",
      "[123]",
      "[['Gen 5']]",
   ] {
      assert!(
         !person(&format!("sources = {source}")).errors.is_empty(),
         "{source}"
      );
   }
}
