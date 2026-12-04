# Timeline Data Model Additions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `cargo timeline-check` accepts and checks the data kinds approved in the spec (descent with kinds, lineages, passages, places in time, colours, era short names, journeys, territories with shapes), and the schema reference and the ingest skill describe them.

**Architecture:** `src/raw.rs` stays the schema (serde structs, `deny_unknown_fields`). Checks for each new kind are `impl Checker` blocks and free `check_*` functions in new child modules under `src/validate/`, called from the two passes in `src/validate.rs`. GeoJSON shape parsing is a pure module `src/geo.rs`; shape files enter as `Source`s so `validate()` stays a pure function of its sources.

**Tech Stack:** Rust (workspace edition), `serde`, `toml` (`Spanned` ids), `serde_json` (moves from dev-dependency to dependency in Task 8), `tempfile` in tests.

**Spec:** [`docs/timeline/data-model-additions.md`](../../timeline/data-model-additions.md) (approved 2026-12-04). It extends [`docs/timeline/data-model.md`](../../timeline/data-model.md). Read both before a task.

**Not in this plan** (each needs its own plan):

- The `compile` subcommand. It does not exist yet (`data-model.md` §7 says "Not implemented yet"), so everything the spec says the compile step derives is out: the passages index, article → entry index, distances, periods derived from legs, simplified shapes.
- Research articles (spec §3): there is no research content or body format yet (spec §12 step 7).
- `category` on events (spec §8): "not required by the current design".
- Real data. No task adds entries under `data/timeline/`. Fake demo data is never copied there.

## Global Constraints

- Enum values, verbatim from the spec: descent `kind` = `blood` (default) | `legal`; passage `mode` = `narrates` (default) | `recalls` | `foretells` | `speaks`; `today.state` = `inhabited` | `ruins` | `unknown`; leg `by` = `land` | `sea` | `river` | `unknown`; `importance` = `major` | `normal` | `minor` (existing `raw::Importance`).
- `color` is a palette key, exactly `c1` … `c12`. Never a hex value.
- Coordinates are `[lon, lat]`, WGS 84, in `points` and in GeoJSON. `lat` −90..90, `lon` −180..180.
- New ids are kebab-case and globally unique like every other id: declare them with the existing `declare_entry`. Kind names in messages: `"lineage"`, `"journey"`, `"territory"`.
- New folders under `data/timeline/`: `lineages/`, `journeys/`, `territories/` (with `territories/shapes/*.geojson`).
- Every new struct: `#[serde(deny_unknown_fields)]`, and `rename_all = "camelCase"` where the neighbouring structs have it. Follow the patterns already in `raw.rs`: `Spanned<String>` ids, `former_ids`, `StrOr<T>` for string-or-table, `ScalarList` for one-or-many strings, `confidence` / `sources` / `notes` on every record and sub-record.
- Which finding is an error and which a warning is fixed by spec §10. Do not promote or demote.
- The committed seed must stay clean: after every task `cargo test -p bibliamap-timeline` passes (it includes "no errors, no warnings, 66 books") and `cargo timeline-check --strict` exits 0.
- Before each commit: `cargo fmt --all` and `cargo clippy --workspace --all-targets -- -D warnings`.
- Tests for a new module live in that module's own `#[cfg(test)] mod tests`, using the shared helpers `check` and `has` from `validate::tests` (Task 1 makes them reachable). `check` returns `(errors, warnings)` for the base dataset plus the given files.
- Test people have no dates, so the base validator warns that they "cannot be placed on the time axis". Assert on the specific message, or on `errors.is_empty()`, never on `warnings.is_empty()`, unless the test says otherwise.
- Repo docs are written in English.
- Work on branch `feat/timeline-data-additions`. Commit locally at the end of each task; never push. Commit messages end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. **A cycle in `parents`** (A is parent of B, B of A; typing mistake). Expected: one error naming the person, and the lineage search still returns. Pinned in Task 1 (`reports_a_parent_cycle_without_hanging`).
2. **`parents = "terah"`**, the single-string form that `ScalarList` accepts today. Expected: still accepted after `parents` learns the table form. Pinned in Task 1 (`accepts_parents_with_a_kind_and_the_single_string_form`).
3. **A whole-chapter reference against verses of the same chapter** (`passages` says `Jer 36`, a `refersTo` covers `Jer 36:4-8`, or the reverse). Expected: the "same verses in both" warning fires; a whole chapter is stored with verse `000`. Pinned in Task 3 (`warns_when_passages_repeat_a_refers_to`).
4. **Two territories of one group that meet in the same year** (`997-800 BCE`, `800-607 BCE`). Expected: not an overlap. Pinned in Task 7 (`accepts_spans_that_only_touch`).
5. **A shape saved by a map editor**: geojson.io writes a `FeatureCollection` with one `Feature`, not a bare geometry. Expected: accepted. Pinned in Task 8 (`parses_geometry_feature_and_single_feature_collection`).

---

## File map

| File | Responsibility |
| --- | --- |
| `crates/bibliamap-timeline/src/raw.rs` | All new serde structs and enums. |
| `crates/bibliamap-timeline/src/validate.rs` | `FileKind`, `Stats`, `load_dir`, `Parsed`, the two passes, new `Checker` fields; `mod descent; mod passages; mod journeys; mod territories;` |
| `crates/bibliamap-timeline/src/validate/descent.rs` | Parents, ancestors, lineages. |
| `crates/bibliamap-timeline/src/validate/passages.rs` | `passages` items and their overlap with `refersTo`. |
| `crates/bibliamap-timeline/src/validate/journeys.rs` | Journeys and legs. |
| `crates/bibliamap-timeline/src/validate/territories.rs` | Territories, `within`, spans, shapes lookup. |
| `crates/bibliamap-timeline/src/geo.rs` | `parse_shape`: GeoJSON text → rings. No `Checker`. |
| `crates/bibliamap-timeline/src/main.rs` | Summary line. |
| `crates/bibliamap-timeline/tests/additions.rs` | `load_dir` + `validate` over a temp folder, for the new folders. |
| `docs/timeline/data-model.md` | Schema reference: one section or table rows per task. |
| `.claude/skills/timeline-ingest/SKILL.md`, `README.md` | Task 9. |

A child module of `validate` sees `Checker`'s private fields and the private helpers (`At`, `Src`, `Meta`, `Bounds`, `bounds`, `is_outside`, `raw_bounds`), so nothing in `validate.rs` needs to become `pub`.

---

### Task 1: Parents with a kind, and `ancestors`

**Files:**
- Modify: `crates/bibliamap-timeline/src/raw.rs` (`Person`, near line 420)
- Modify: `crates/bibliamap-timeline/src/validate.rs` (`Checker` fields, pass 1 people loop, relatives check in `check_person` near line 1460, `mod tests` helpers near line 2128)
- Create: `crates/bibliamap-timeline/src/validate/descent.rs`
- Modify: `docs/timeline/data-model.md` (People table and example; validation table)

**Interfaces:**
- Consumes: `StrOr<T>`, `ScalarList`, `Confidence`, `Checker::{check_id, check_meta, check_refs, error, warn}`.
- Produces:
  - `raw::DescentKind { Blood, Legal }` (`Default` = `Blood`, lowercase in files)
  - `raw::ParentObj { person: String, kind: Option<DescentKind>, confidence: Option<Confidence>, sources: ScalarList, notes: Option<String> }`, `raw::Parent = StrOr<ParentObj>`
  - `raw::Parents(pub Vec<Parent>)` with `Default`, a `Deserialize` that accepts a string, a table, or a list of either, and `pub fn ids(&self) -> impl Iterator<Item = &str>`. Write it with a visitor like `StrOr`'s, not `#[serde(untagged)]`, so a wrong value keeps serde's precise message (`unknown variant …`, `unknown field …`)
  - `raw::Ancestor { person: String, kind: Option<DescentKind>, refs: ScalarList, confidence, sources, notes }`
  - `raw::Person.parents: Parents`, `raw::Person.ancestors: Vec<Ancestor>` (`#[serde(default)]`)
  - `Checker.parents_of: HashMap<String, Vec<String>>`, `Checker.ancestors_of: HashMap<String, Vec<String>>`, both filled in pass 1 for every person
  - `impl Checker { fn descends_from(&self, person: &str, ancestor: &str, with_ancestors: bool) -> bool }`: walks up from `person` over `parents_of` (and `ancestors_of` when `with_ancestors`), with a visited set; true only when `ancestor` is reached in one step or more
  - `fn check_descent(checker: &mut Checker, at: At, person: &raw::Person, meta: Meta)` in `descent.rs`
  - `validate::tests::{check, has}` become `pub(super)`

- [ ] **Step 1: Create the branch and commit the spec and this plan**

```bash
git checkout -b feat/timeline-data-additions
git add docs/timeline/data-model-additions.md docs/superpowers/plans/2026-12-04-timeline-data-model-additions.md
git commit -m "docs(timeline): spec and plan for the data model additions"
```

- [ ] **Step 2: Write the failing tests** in `src/validate/descent.rs` (add `mod descent;` to `validate.rs` and make `check` / `has` `pub(super)`)

```rust
#[cfg(test)]
mod tests {
   use super::super::tests::{check, has};
   use crate::FileKind;

   pub(in crate::validate) const FAMILY: &str = r#"
[[people]]
id = "david"
name = { en = "David", it = "Davide" }

[[people]]
id = "solomon"
name = { en = "Solomon", it = "Salomone" }
parents = "david"

[[people]]
id = "mary"
name = { en = "Mary", it = "Maria" }

[[people]]
id = "joseph"
name = { en = "Joseph", it = "Giuseppe" }
ancestors = [{ person = "solomon", kind = "blood", refs = "Matt 1:6-16" }]

[[people]]
id = "jesus"
name = { en = "Jesus", it = "Gesù" }
parents = ["mary", { person = "joseph", kind = "legal" }]
"#;

   fn people(text: &str) -> (Vec<String>, Vec<String>) {
      check(&[("people/family.toml", FileKind::People, text)])
   }

   #[test]
   fn accepts_parents_with_a_kind_and_the_single_string_form() {
      let (errors, warnings) = people(FAMILY);
      assert!(errors.is_empty(), "{errors:?}");
      assert!(!has(&warnings, "ancestors"), "{warnings:?}");
   }

   #[test]
   fn rejects_unknown_self_and_misspelt_descent() {
      let (errors, _) = people(
         r#"
[[people]]
id = "a"
name = { en = "A", it = "A" }
parents = [{ person = "nobody", kind = "legal" }]
ancestors = [{ person = "a" }, { person = "jerusalem" }]
"#,
      );
      assert!(has(&errors, "unknown person `nobody`"), "{errors:?}");
      assert!(has(&errors, "`a` cannot be related to itself"), "{errors:?}");
      assert!(has(&errors, "`jerusalem` is a place, not a person"), "{errors:?}");

      let (errors, _) = people(
         "[[people]]\nid = \"a\"\nname = { en = \"A\", it = \"A\" }\nparents = [{ person = \"jeremiah\", kind = \"step\" }]\n",
      );
      assert!(has(&errors, "unknown variant `step`"), "{errors:?}");
   }

   #[test]
   fn reports_a_parent_cycle_without_hanging() {
      let (errors, _) = people(
         r#"
[[people]]
id = "a"
name = { en = "A", it = "A" }
parents = ["b"]

[[people]]
id = "b"
name = { en = "B", it = "B" }
parents = ["a"]
"#,
      );
      assert!(has(&errors, "`a` is its own ancestor"), "{errors:?}");
   }

   #[test]
   fn warns_when_an_ancestor_is_already_reached_through_parents() {
      let (_, warnings) = people(
         r#"
[[people]]
id = "david"
name = { en = "David", it = "Davide" }

[[people]]
id = "solomon"
name = { en = "Solomon", it = "Salomone" }
parents = ["david"]

[[people]]
id = "rehoboam"
name = { en = "Rehoboam", it = "Roboamo" }
parents = ["solomon"]
ancestors = [{ person = "david" }]
"#,
      );
      assert!(
         has(&warnings, "`rehoboam`: `david` is already reached through `parents`"),
         "{warnings:?}"
      );
   }
}
```

- [ ] **Step 3: Run them and see them fail**

Run: `cargo test -p bibliamap-timeline descent`
Expected: FAIL (the table form of `parents` and the field `ancestors` do not parse).

- [ ] **Step 4: Add the schema** in `raw.rs` as listed under Produces. Every other use of `person.parents` in the crate switches to `person.parents.ids()`.

- [ ] **Step 5: Implement `descends_from` and `check_descent`** in `descent.rs`; fill `parents_of` and `ancestors_of` in the pass-1 people loop; in `check_person`, the existing relatives loop keeps `spouses` and `relations`, and calls `check_descent` for the rest.

`check_descent` reports, at the person's line:
- parent or ancestor equal to the person: the existing `` `{id}` cannot be related to itself ``
- unknown or wrong-kind id: through `check_id(…, "person", at)`
- `descends_from(id, id, true)`: error `` `{id}` is its own ancestor ``
- an `ancestors` item whose person satisfies `descends_from(id, ancestor, false)`: warning `` `{id}`: `{ancestor}` is already reached through `parents`; drop it from `ancestors` ``
- `check_meta(meta, …, false, "parent" | "ancestor", at)` for table items, `check_refs` for `ancestors[].refs`

- [ ] **Step 6: Run the tests**

Run: `cargo test -p bibliamap-timeline`
Expected: PASS, including the seed test.

- [ ] **Step 7: Document.** In `data-model.md` → People: replace the `parents` row with the two forms, add an `ancestors` row, add the `jesus` and `zerubbabel` examples from spec §4; in §5 Validation add the two findings above to the error and warning columns.

- [ ] **Step 8: Commit**

```bash
cargo fmt --all && cargo clippy --workspace --all-targets -- -D warnings && cargo timeline-check --strict
git add crates/bibliamap-timeline docs/timeline/data-model.md
git commit -m "feat(timeline): parents with a kind, and ancestors across skipped generations"
```

---

### Task 2: Named lineages (`lineages/`)

**Files:**
- Modify: `crates/bibliamap-timeline/src/raw.rs`
- Modify: `crates/bibliamap-timeline/src/validate.rs` (`FileKind`, `DIRECTORIES`, `Stats`, `Parsed`, `parse_sources`, both passes, stray message)
- Modify: `crates/bibliamap-timeline/src/validate/descent.rs`
- Modify: `crates/bibliamap-timeline/src/main.rs` (summary line)
- Create: `crates/bibliamap-timeline/tests/additions.rs`
- Modify: `docs/timeline/data-model.md` (new `## Lineages` section after People; file layout list in §1; validation table)

**Interfaces:**
- Consumes: `Checker::descends_from`, `tests::FAMILY` from Task 1.
- Produces:
  - `FileKind::Lineages`; `FileKind::DIRECTORIES` becomes `pub const DIRECTORIES: &'static [(&'static str, FileKind)]` so later tasks only add a row
  - the `Stray` message is built from `DIRECTORIES` (folder names joined with `, `), so later tasks do not edit it
  - `raw::LineagesFile { defaults: Defaults, notes: Option<String>, lineages: Vec<Lineage> }`
  - `raw::Lineage { id: Spanned<String>, former_ids: ScalarList, title: Text, from: String, to: String, through: ScalarList, refs: ScalarList, confidence, sources, notes }`
  - `Stats.lineages: usize`; the summary line gains `, {} lineages` after `{} people`
  - `fn check_lineage(checker: &mut Checker, src: Src, lineage: &raw::Lineage, defaults: Meta)` in `descent.rs`
  - `tests/additions.rs`: `const BASE: &[(&str, &str)]` = region `judah`, place `jerusalem` with coordinates, group `kingdom-of-judah` (`997-607 BCE`), and people `david` and `solomon` (both with `born`, `solomon` with `parents = ["david"]`); `fn load(extra: &[(&str, &str)]) -> (Vec<Source>, Report)` writes `BASE` and then `extra` (path, text) into a `tempfile::tempdir()`, then runs `load_dir` + `validate`. Later tasks reuse both.

- [ ] **Step 1: Write the failing tests** in `descent.rs` `mod tests`

```rust
   fn lineage(body: &str) -> (Vec<String>, Vec<String>) {
      let text = format!(
         "[[lineages]]\nid = \"messiah-matthew\"\ntitle = {{ en = \"Line of the Messiah\", it = \"Linea del Messia\" }}\nrefs = [\"Matt 1:1-17\"]\n{body}"
      );
      check(&[
         ("people/family.toml", FileKind::People, FAMILY),
         ("lineages/lineages.toml", FileKind::Lineages, &text),
      ])
   }

   #[test]
   fn accepts_a_lineage_over_parents_and_ancestors() {
      let (errors, _) =
         lineage("from = \"david\"\nto = \"jesus\"\nthrough = [\"solomon\", \"joseph\"]\n");
      assert!(errors.is_empty(), "{errors:?}");
   }

   #[test]
   fn rejects_a_lineage_with_no_way() {
      let (errors, _) = lineage("from = \"david\"\nto = \"jesus\"\nthrough = [\"mary\"]\n");
      assert!(
         has(&errors, "lineage `messiah-matthew`: no way from `david` to `mary`"),
         "{errors:?}"
      );

      // `through` is written from the ancestor down.
      let (errors, _) =
         lineage("from = \"david\"\nto = \"jesus\"\nthrough = [\"joseph\", \"solomon\"]\n");
      assert!(has(&errors, "no way from `joseph` to `solomon`"), "{errors:?}");
   }

   #[test]
   fn rejects_unknown_people_in_a_lineage() {
      let (errors, _) = lineage("from = \"nobody\"\nto = \"jesus\"\n");
      assert!(has(&errors, "unknown person `nobody`"), "{errors:?}");
   }
```

and in `tests/additions.rs`:

```rust
#[test]
fn loads_the_lineages_folder() {
   let (sources, report) = load(&[(
      "lineages/lineages.toml",
      "[[lineages]]\nid = \"royal-line\"\ntitle = { en = \"Royal line\", it = \"Linea reale\" }\nfrom = \"david\"\nto = \"solomon\"\n",
   )]);
   assert!(sources.iter().any(|source| source.kind == FileKind::Lineages));
   assert!(report.errors.is_empty(), "{:?}", report.errors);
   assert_eq!(report.stats.lineages, 1);
}
```

- [ ] **Step 2: Run them and see them fail**

Run: `cargo test -p bibliamap-timeline lineage`
Expected: FAIL (`FileKind::Lineages` does not exist).

- [ ] **Step 3: Add `FileKind::Lineages`, the raw structs, `Parsed.lineages`, the pass-1 declaration (`"lineage"`), `Stats.lineages` and the summary line.**

- [ ] **Step 4: Implement `check_lineage`.** Title, meta and refs like any entry. `from`, `to` and every `through` id go through `check_id(…, "person", at)`. Then walk the chain `from, through…, to` pair by pair: for the first pair `(a, b)` where `descends_from(b, a, true)` is false, error `` lineage `{id}`: no way from `{a}` to `{b}` over `parents` and `ancestors` `` and stop. Skip the walk when any id was unknown.

- [ ] **Step 5: Run the tests**

Run: `cargo test -p bibliamap-timeline`
Expected: PASS. `reports_stray_files` may need its expected message updated to the generated folder list.

- [ ] **Step 6: Document.** `data-model.md`: add `lineages/lineages.toml` to the file layout in §1; new `## Lineages` section with the field table (`id`, `title`, `from`, `to`, `through`, `refs`, meta), the example from spec §4, and the sentence "`through` lists people from the ancestor down, only where the way forks"; validation table row.

- [ ] **Step 7: Commit**

```bash
cargo fmt --all && cargo clippy --workspace --all-targets -- -D warnings && cargo timeline-check --strict
git add crates/bibliamap-timeline docs/timeline/data-model.md
git commit -m "feat(timeline): named lineages checked against parents and ancestors"
```

---

### Task 3: `passages` on people and events

**Files:**
- Modify: `crates/bibliamap-timeline/src/raw.rs` (`Person`, `Event`)
- Modify: `crates/bibliamap-timeline/src/validate.rs` (`Checker` fields; `check_refers_to` and its two call sites near lines 1874 and 1967; `check_person`, `check_event`; end of `validate`)
- Create: `crates/bibliamap-timeline/src/validate/passages.rs`
- Modify: `docs/timeline/data-model.md` (People, Events, Writings → Semantics, validation table)

**Interfaces:**
- Consumes: `bible_ref::{parse_ref, verse_id, BibleRef}`; verse ids are `book * 1_000_000 + chapter * 1_000 + verse`, and a whole chapter has verse `000`.
- Produces:
  - `raw::PassageMode { Narrates, Recalls, Foretells, Speaks }` (`Default` = `Narrates`, lowercase)
  - `raw::Passage { refs: ScalarList, mode: Option<PassageMode>, label: Option<Text>, confidence, sources, notes }`
  - `raw::Person.passages: Vec<Passage>`, `raw::Event.passages: Vec<Passage>` (`#[serde(default)]`)
  - in `passages.rs`: `struct Cited { target: String, mode: raw::PassageMode, start: i32, end: i32, text: String, path: String, line: u64 }`; `fn verse_span(reference: BibleRef) -> (i32, i32)` returning `(start, end)` with `end + 999` when `end % 1_000 == 0`
  - `Checker.referred: Vec<Cited>` (from `refersTo` items that name an `event` or a `person`) and `Checker.listed: Vec<Cited>` (from `passages`)
  - `Checker::check_refers_to(&mut self, items: &[raw::RefersTo], book: u8, span: (i32, i32), at: At, meta: Meta)`: `span` is what the item covers when it has no `refs` — the whole book at the book-level call site, the override's chapters (narrowed to its `verses` when it has them) at the override call site
  - `fn check_passages(checker: &mut Checker, at: At, id: &str, passages: &[raw::Passage], is_person: bool, meta: Meta)`
  - `fn check_passage_overlaps(checker: &mut Checker)`, called once at the end of `validate`

- [ ] **Step 1: Write the failing tests** in `passages.rs`

```rust
#[cfg(test)]
mod tests {
   use super::super::tests::{check, has};
   use super::verse_span;
   use crate::{FileKind, bible_ref::parse_ref};

   const BARUCH: &str = r#"
[[people]]
id = "baruch"
name = { en = "Baruch", it = "Baruc" }
{passages}
"#;

   fn baruch(passages: &str, overrides: &str) -> (Vec<String>, Vec<String>) {
      let people = BARUCH.replace("{passages}", passages);
      let writing = format!("book = 24\nwriters = []\nwritten = \"580 BCE\"\n{overrides}");
      check(&[
         ("people/scribes.toml", FileKind::People, &people),
         ("writings/24-jeremiah.toml", FileKind::Writing, &writing),
      ])
   }

   #[test]
   fn a_whole_chapter_spans_all_its_verses() {
      assert_eq!(verse_span(parse_ref("Jer 36").unwrap()), (24_036_000, 24_036_999));
      assert_eq!(verse_span(parse_ref("Jer 36:4-8").unwrap()), (24_036_004, 24_036_008));
   }

   #[test]
   fn accepts_passages_on_people_and_events() {
      let (errors, warnings) = check(&[
         (
            "people/scribes.toml",
            FileKind::People,
            r#"
[[people]]
id = "baruch"
name = { en = "Baruch", it = "Baruc" }

[[people.passages]]
refs = ["Jer 45:1-5"]
mode = "recalls"

[[people.passages]]
refs = "Jer 36:15"
mode = "speaks"
label = { en = "Reads the roll aloud", it = "Legge il rotolo" }
"#,
         ),
         (
            "events/more.toml",
            FileKind::Events,
            r#"
[[events]]
id = "roll-burned"
title = { en = "The roll is burned", it = "Il rotolo viene bruciato" }
when = "624 BCE"
region = "judah"

[[events.passages]]
refs = "Jer 36:27-32"
"#,
         ),
      ]);
      assert!(errors.is_empty(), "{errors:?}");
      assert!(!has(&warnings, "passages"), "{warnings:?}");
   }

   #[test]
   fn rejects_bad_passages() {
      let (errors, _) = baruch("[[people.passages]]\nrefs = []\n", "");
      assert!(has(&errors, "`baruch`: a `passages` item needs `refs`"), "{errors:?}");

      let (errors, _) = baruch("[[people.passages]]\nrefs = \"Jer 99:1\"\n", "");
      assert!(has(&errors, "bad Bible reference"), "{errors:?}");

      let (errors, _) = baruch("[[people.passages]]\nrefs = \"Jer 36:4\"\nmode = \"quotes\"\n", "");
      assert!(has(&errors, "unknown variant `quotes`"), "{errors:?}");

      let (errors, _) = check(&[(
         "events/more.toml",
         FileKind::Events,
         "[[events]]\nid = \"roll-burned\"\ntitle = { en = \"Roll\", it = \"Rotolo\" }\nwhen = \"624 BCE\"\nregion = \"judah\"\n\n[[events.passages]]\nrefs = \"Jer 36:27\"\nmode = \"speaks\"\n",
      )]);
      assert!(has(&errors, "`mode = \"speaks\"` is only for people"), "{errors:?}");
   }

   #[test]
   fn warns_when_passages_repeat_a_refers_to() {
      let chapter = "[[overrides]]\nchapters = 36\nrefersTo = [{ person = \"baruch\" }]\n";
      let verses =
         "[[overrides]]\nchapters = 36\nrefersTo = [{ person = \"baruch\", refs = \"Jer 36:4-8\" }]\n";

      // Verses inside a chapter that a refersTo covers as a whole.
      let (_, warnings) = baruch("[[people.passages]]\nrefs = \"Jer 36:4-8\"\n", chapter);
      assert!(
         has(&warnings, "`baruch` passages `Jer 36:4-8` are also covered by a `refersTo`"),
         "{warnings:?}"
      );

      // A whole chapter against verses of it.
      let (_, warnings) = baruch("[[people.passages]]\nrefs = \"Jer 36\"\n", verses);
      assert!(has(&warnings, "are also covered by a `refersTo`"), "{warnings:?}");

      // Other verses, another mode, or `speaks`: nothing to say.
      for passages in [
         "[[people.passages]]\nrefs = \"Jer 36:10\"\n",
         "[[people.passages]]\nrefs = \"Jer 36:4-8\"\nmode = \"recalls\"\n",
         "[[people.passages]]\nrefs = \"Jer 36:4-8\"\nmode = \"speaks\"\n",
      ] {
         let (_, warnings) = baruch(passages, verses);
         assert!(!has(&warnings, "also covered"), "{passages}: {warnings:?}");
      }
   }
}
```

- [ ] **Step 2: Run them and see them fail**

Run: `cargo test -p bibliamap-timeline passages`
Expected: FAIL (`passages` is an unknown field).

- [ ] **Step 3: Add the schema and `verse_span`.**

- [ ] **Step 4: Implement `check_passages`**, called from `check_person` (`is_person = true`) and `check_event` (`false`). Per item: empty `refs` → error `` `{id}`: a `passages` item needs `refs` ``; `Speaks` on an event → error `` `{id}`: `mode = "speaks"` is only for people ``; `check_optional_text(label, "passages label")`; `check_meta(meta, …, false, "passages", at)`; each reference parsed with `parse_ref` (error text as in `check_refs`) and pushed to `checker.listed`.

- [ ] **Step 5: Record `refersTo` targets.** Add the `span` parameter to `check_refers_to` and pass it from both call sites. For an item that names an `event` or a `person` (string shorthand included): push one `Cited` per `refs` entry, or one for `span` when it has none; mode = the item's mode, `Narrates` when absent.

- [ ] **Step 6: Implement `check_passage_overlaps`.** For each `listed` item whose mode is not `Speaks`, find the first `referred` item with the same `target`, the same mode and an intersecting range (`a.start <= b.end && b.start <= a.end`); warn at the `listed` location: `` `{target}` passages `{text}` are also covered by a `refersTo` at {path}:{line}; keep one ``.

- [ ] **Step 7: Run the tests**

Run: `cargo test -p bibliamap-timeline`
Expected: PASS, seed included (the seed has no `passages` yet).

- [ ] **Step 8: Document.** `data-model.md`: `passages` sub-table and the `abraham` example (spec §2) under People, one line under Events pointing to it; under Writings → Semantics the rule "whole chapter → `refersTo`, some verses → `passages`"; validation table (two errors, one warning; the warning compares items of the same mode and ignores `speaks`).

- [ ] **Step 9: Commit**

```bash
cargo fmt --all && cargo clippy --workspace --all-targets -- -D warnings && cargo timeline-check --strict
git add crates/bibliamap-timeline docs/timeline/data-model.md
git commit -m "feat(timeline): passages on people and events, checked against refersTo"
```

---

### Task 4: Places in time

**Files:**
- Modify: `crates/bibliamap-timeline/src/raw.rs` (`Place`)
- Modify: `crates/bibliamap-timeline/src/validate.rs` (`check_place`, line 1316; tests beside `checks_places_against_regions_and_kinds_of_id`)
- Modify: `docs/timeline/data-model.md` (Places table and example, validation table)

**Interfaces:**
- Consumes: `raw::When`, `raw::Text`, `raw::TextObj`, `raw::Importance`, `Checker::{check_when, check_id, check_text}`.
- Produces:
  - `raw::TodayState { Inhabited, Ruins, Unknown }` (lowercase)
  - `raw::Today { name: Option<Text>, state: Option<TodayState> }`
  - `raw::Place.when: Option<When>`, `.ended: Option<StrOr<TextObj>>` (a string is an event id, a table is bilingual text), `.today: Option<Today>`, `.importance: Option<Importance>`

- [ ] **Step 1: Write the failing tests** in `validate.rs` `mod tests`

```rust
   const NINEVEH: &str = r#"
[[places]]
id = "nineveh"
name = { en = "Nineveh", it = "Ninive" }
region = "canaan"
lat = 36.36
lon = 43.15
"#;

   fn nineveh(extra: &str) -> (Vec<String>, Vec<String>) {
      let text = format!("{NINEVEH}{extra}");
      check(&[("places/more.toml", FileKind::Places, &text)])
   }

   #[test]
   fn accepts_places_in_time() {
      let (errors, warnings) = nineveh(
         r#"when = { to = "632 BCE" }
ended = "fall-of-jerusalem"
today = { name = { en = "Ruins near Mosul", it = "Rovine presso Mosul" }, state = "ruins" }
importance = "major"
"#,
      );
      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");

      let (errors, _) = nineveh("ended = { en = \"Abandoned\", it = \"Abbandonata\" }\ntoday = { state = \"inhabited\" }\n");
      assert!(errors.is_empty(), "{errors:?}");
   }

   #[test]
   fn rejects_bad_places_in_time() {
      let (errors, _) = nineveh("ended = \"nobody-knows\"\n");
      assert!(has(&errors, "unknown event `nobody-knows`"), "{errors:?}");

      let (errors, _) = nineveh("today = {}\n");
      assert!(has(&errors, "place `nineveh`: `today` needs `name` or `state`"), "{errors:?}");

      let (errors, _) = nineveh("today = { state = \"gone\" }\n");
      assert!(has(&errors, "unknown variant `gone`"), "{errors:?}");

      let (errors, _) = nineveh("when = \"632-700 BCE\"\n");
      assert!(!errors.is_empty(), "a period that ends before it starts");
   }

   #[test]
   fn warns_about_a_zoom_level_without_coordinates() {
      let (_, warnings) = check(&[(
         "places/more.toml",
         FileKind::Places,
         "[[places]]\nid = \"ophir\"\nname = { en = \"Ophir\", it = \"Ofir\" }\nregion = \"canaan\"\nimportance = \"minor\"\n",
      )]);
      assert!(
         has(&warnings, "place `ophir` has `importance` but no coordinates"),
         "{warnings:?}"
      );
   }
```

- [ ] **Step 2: Run them and see them fail**

Run: `cargo test -p bibliamap-timeline places_in_time`
Expected: FAIL (`when` is an unknown field of a place).

- [ ] **Step 3: Add the fields and the checks in `check_place`.** `when` through `check_when(when, "when", at, meta)`; a string `ended` through `check_id(…, "event", at)`, a table through `check_text`; `today.name` through `check_optional_text`; `today` with neither field → error `` place `{id}`: `today` needs `name` or `state` ``; `importance` without `lat`/`lon` → warning `` place `{id}` has `importance` but no coordinates, so the map cannot place it ``.

- [ ] **Step 4: Run the tests**

Run: `cargo test -p bibliamap-timeline`
Expected: PASS.

- [ ] **Step 5: Document.** `data-model.md` → Places: the four rows and the `nineveh` example from spec §6, and the note on places that came back (one `when`, the rest in `notes`); validation table.

- [ ] **Step 6: Commit**

```bash
cargo fmt --all && cargo clippy --workspace --all-targets -- -D warnings && cargo timeline-check --strict
git add crates/bibliamap-timeline docs/timeline/data-model.md
git commit -m "feat(timeline): places in time (when, ended, today, importance)"
```

---

### Task 5: `color`, era `short`, and history after 100 CE

**Files:**
- Modify: `crates/bibliamap-timeline/src/raw.rs` (`Region`, `Group`, `Event`)
- Modify: `crates/bibliamap-timeline/src/validate.rs` (`check_region`, `check_group`, `check_event`, a `Checker` method, tests)
- Modify: `docs/timeline/data-model.md` (§2 new sub-section "Colour"; Regions, Groups, Events tables; "The extended axis" note; validation table)

**Interfaces:**
- Produces:
  - `pub const PALETTE: [&str; 12] = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "c10", "c11", "c12"];` in `validate.rs`
  - `Checker::check_color(&mut self, color: &Option<String>, at: At)`: error `` unknown colour `{value}`: use `c1` to `c12` ``
  - `raw::Region.color: Option<String>`, `raw::Group.color: Option<String>`, `raw::Event.short: Option<Text>`

- [ ] **Step 1: Write the failing tests** in `validate.rs` `mod tests`

```rust
   #[test]
   fn accepts_palette_keys_and_rejects_anything_else() {
      let region = |color: &str| {
         let text = format!(
            "[[regions]]\nid = \"egypt\"\nname = {{ en = \"Egypt\", it = \"Egitto\" }}\ncolor = \"{color}\"\n"
         );
         check(&[("regions/more.toml", FileKind::Regions, &text)]).0
      };
      assert!(region("c1").is_empty());
      assert!(region("c12").is_empty());

      for bad in ["c13", "c0", "#aa3311", "red", "C1", ""] {
         assert!(has(&region(bad), "unknown colour"), "{bad}");
      }

      let (errors, _) = check(&[(
         "groups/more.toml",
         FileKind::Groups,
         "[[groups]]\nid = \"tribe-of-judah\"\nname = { en = \"Tribe of Judah\", it = \"Tribù di Giuda\" }\nkind = \"tribe\"\nregion = \"judah\"\ncolor = \"purple\"\n",
      )]);
      assert!(has(&errors, "unknown colour `purple`: use `c1` to `c12`"), "{errors:?}");
   }

   #[test]
   fn only_eras_take_a_short_name() {
      let event = |kind: &str| {
         let text = format!(
            "[[events]]\nid = \"divided-kingdom\"\ntitle = {{ en = \"The divided kingdom\", it = \"Il regno diviso\" }}\nshort = {{ en = \"Two kingdoms\", it = \"Due regni\" }}\nwhen = \"997-607 BCE\"\nregion = \"judah\"\n{kind}"
         );
         check(&[("events/more.toml", FileKind::Events, &text)]).0
      };
      assert!(event("kind = \"era\"\n").is_empty());
      assert!(has(&event(""), "event `divided-kingdom`: `short` is only for eras"));
   }

   /// Spec §9: nothing in the validator may tie world history to the main axis (to 100 CE).
   #[test]
   fn world_history_after_100_ce_is_clean() {
      let (errors, warnings) = check(&[
         (
            "regions/more.toml",
            FileKind::Regions,
            "[[regions]]\nid = \"anatolia\"\nname = { en = \"Anatolia\", it = \"Anatolia\" }\n",
         ),
         (
            "groups/world.toml",
            FileKind::Groups,
            "[[groups]]\nid = \"ottoman-empire\"\nname = { en = \"Ottoman Empire\", it = \"Impero ottomano\" }\nkind = \"empire\"\nscope = \"world\"\nwhen = \"1299-1922 CE\"\nregion = \"anatolia\"\n",
         ),
         (
            "events/world.toml",
            FileKind::Events,
            "[[events]]\nid = \"fall-of-constantinople\"\ntitle = { en = \"Fall of Constantinople\", it = \"Caduta di Costantinopoli\" }\nscope = \"world\"\nwhen = \"1453 CE\"\nregion = \"anatolia\"\ngroups = [\"ottoman-empire\"]\n",
         ),
      ]);
      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");
   }
```

- [ ] **Step 2: Run them and see them fail**

Run: `cargo test -p bibliamap-timeline -- palette short_name world_history`
Expected: the first two FAIL (unknown fields `color`, `short`). The third is a pin: it should pass already; if it fails, the check that fails is the rule spec §9 says to relax for `scope = "world"` — relax it there.

- [ ] **Step 3: Add the fields, `PALETTE`, `check_color`** (called from `check_region` and `check_group`), and in `check_event`: `short` through `check_optional_text`, and on a non-era error `` event `{id}`: `short` is only for eras ``.

- [ ] **Step 4: Run the tests**

Run: `cargo test -p bibliamap-timeline`
Expected: PASS.

- [ ] **Step 5: Document.** `data-model.md` §2: sub-section "Colour" (palette key, never hex, red stays for danger, no `color` = assigned in a stable order, a territory takes its group's colour, events are coloured by land through `region` and world events by their first group — spec §8); `color` rows in Regions and Groups, `short` row in Events; under "The extended axis": "the main-axis limit is a drawing rule, not a data rule: world entries may be dated after 100 CE"; validation table.

- [ ] **Step 6: Commit**

```bash
cargo fmt --all && cargo clippy --workspace --all-targets -- -D warnings && cargo timeline-check --strict
git add crates/bibliamap-timeline docs/timeline/data-model.md
git commit -m "feat(timeline): palette colours on regions and groups, short names for eras"
```

---

### Task 6: Journeys (`journeys/`)

**Files:**
- Modify: `crates/bibliamap-timeline/src/raw.rs`
- Modify: `crates/bibliamap-timeline/src/validate.rs` (`FileKind`, `DIRECTORIES`, `Stats`, `Parsed`, passes, `Checker` field)
- Create: `crates/bibliamap-timeline/src/validate/journeys.rs`
- Modify: `crates/bibliamap-timeline/src/main.rs`, `crates/bibliamap-timeline/tests/additions.rs`
- Modify: `docs/timeline/data-model.md` (new `## Journeys` section after Events; file layout; People → `travelled` note; validation table)

**Interfaces:**
- Consumes: `Checker::check_color` (Task 5), `is_outside(inner: Bounds, outer: Bounds) -> bool`, `bounds(&When) -> Bounds`.
- Produces:
  - `FileKind::Journeys`, folder `journeys`
  - `raw::JourneysFile { defaults, notes, journeys: Vec<Journey> }`
  - `raw::Journey { id: Spanned<String>, former_ids, title: Text, people: ScalarList, when: When, refs: ScalarList, color: Option<String>, importance: Option<Importance>, legs: Vec<Leg>, confidence, sources, notes }` (`legs` with `#[serde(default)]`)
  - `raw::Travel { Land, Sea, River, Unknown }` (lowercase)
  - `raw::Route { points: Vec<[f64; 2]>, confidence: Option<Confidence>, sources: ScalarList, notes: Option<String> }`: the supposed way of a leg, free `[lon, lat]` points in travel order
  - `raw::Leg { from: String, to: String, by: Travel, when: Option<When>, days: Option<u32>, refs: ScalarList, label: Option<Text>, people: ScalarList, via: ScalarList, route: Option<Route>, confidence, sources, notes }`
  - `Checker.located: HashSet<String>`: ids of places that have both `lat` and `lon`, filled in pass 1
  - `Stats.journeys`, `Stats.legs`; summary line gains `, {} journeys ({} legs)` after events
  - `fn check_journey(checker: &mut Checker, src: Src, journey: &raw::Journey, defaults: Meta)` in `journeys.rs`

- [ ] **Step 1: Write the failing tests** in `journeys.rs`

```rust
#[cfg(test)]
mod tests {
   use super::super::tests::{check, has};
   use crate::FileKind;

   /// Two more places: one with coordinates, one without.
   const PLACES: &str = r#"
[[places]]
id = "bethlehem"
name = { en = "Bethlehem", it = "Betlemme" }
region = "judah"
lat = 31.70
lon = 35.20

[[places]]
id = "mizpah"
name = { en = "Mizpah", it = "Mizpa" }
region = "judah"
"#;

   fn journey(body: &str) -> (Vec<String>, Vec<String>) {
      let text = format!(
         "[[journeys]]\nid = \"to-bethlehem\"\ntitle = {{ en = \"To Bethlehem\", it = \"Verso Betlemme\" }}\n{body}"
      );
      check(&[
         ("places/more.toml", FileKind::Places, PLACES),
         ("journeys/judah.toml", FileKind::Journeys, &text),
      ])
   }

   const HEAD: &str = "people = [\"jeremiah\"]\nwhen = \"620-618 BCE\"\ncolor = \"c3\"\nrefs = [\"Jer 37:12\"]\n";

   #[test]
   fn accepts_a_journey_with_legs() {
      let (errors, warnings) = journey(&format!(
         "{HEAD}\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"bethlehem\"\nby = \"land\"\ndays = 1\nwhen = \"620 BCE\"\n\n[[journeys.legs]]\nfrom = \"bethlehem\"\nto = \"jerusalem\"\nby = \"unknown\"\nvia = [\"bethlehem\"]\npeople = [\"jeremiah\"]\nroute = {{ points = [[35.21, 31.72], [35.24, 31.75]], confidence = \"low\", notes = \"Along the ridge road.\" }}\n"
      ));
      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");
   }

   #[test]
   fn rejects_broken_journeys() {
      let leg = "\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"bethlehem\"\nby = \"land\"\n";

      let (errors, _) = journey(&format!("people = []\nwhen = \"620 BCE\"\n{leg}"));
      assert!(has(&errors, "journey `to-bethlehem` needs at least one person"), "{errors:?}");

      let (errors, _) = journey(HEAD);
      assert!(has(&errors, "journey `to-bethlehem` needs at least one leg"), "{errors:?}");

      let (errors, _) = journey(&format!(
         "{HEAD}\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"atlantis\"\nby = \"sea\"\nvia = [\"judah\"]\npeople = [\"nobody\"]\n"
      ));
      assert!(has(&errors, "unknown place `atlantis`"), "{errors:?}");
      assert!(has(&errors, "`judah` is a region, not a place"), "{errors:?}");
      assert!(has(&errors, "unknown person `nobody`"), "{errors:?}");

      let (errors, _) = journey(&format!(
         "{HEAD}\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"jerusalem\"\nby = \"land\"\n"
      ));
      assert!(has(&errors, "leg 1 goes from `jerusalem` to itself"), "{errors:?}");

      let (errors, _) = journey(&format!("{HEAD}{leg}days = 0\n"));
      assert!(has(&errors, "leg 1: `days` must be at least 1"), "{errors:?}");

      let (errors, _) = journey(&format!("{HEAD}{leg}route = {{ points = [] }}\n"));
      assert!(has(&errors, "leg 1: `route` needs at least one `[lon, lat]` point"), "{errors:?}");

      let (errors, _) = journey(&format!("{HEAD}{leg}route = {{ points = [[35.2, 131.7]] }}\n"));
      assert!(has(&errors, "lat 131.7 is out of range"), "{errors:?}");

      // A route is a list of points, not of places.
      let (errors, _) = journey(&format!("{HEAD}{leg}route = {{ points = [\"bethlehem\"] }}\n"));
      assert!(!errors.is_empty());

      let (errors, _) = journey(&format!(
         "{HEAD}\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"bethlehem\"\nby = \"camel\"\n"
      ));
      assert!(has(&errors, "unknown variant `camel`"), "{errors:?}");

      let (errors, _) = journey(&format!(
         "people = [\"jeremiah\"]\nwhen = \"620 BCE\"\ncolor = \"blue\"\n{leg}"
      ));
      assert!(has(&errors, "unknown colour `blue`"), "{errors:?}");
   }

   #[test]
   fn warns_about_gaps_missing_coordinates_and_stray_dates() {
      let (_, warnings) = journey(&format!(
         "{HEAD}\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"bethlehem\"\nby = \"land\"\n\n[[journeys.legs]]\nfrom = \"jerusalem\"\nto = \"mizpah\"\nby = \"land\"\nwhen = \"600 BCE\"\n"
      ));
      assert!(
         has(&warnings, "journey `to-bethlehem` leg 2 starts at `jerusalem` but leg 1 ended at `bethlehem`"),
         "{warnings:?}"
      );
      assert!(
         has(&warnings, "journey `to-bethlehem` leg 2: place `mizpah` has no coordinates"),
         "{warnings:?}"
      );
      assert!(
         has(&warnings, "journey `to-bethlehem` leg 2 is dated outside the journey"),
         "{warnings:?}"
      );
   }
}
```

and in `tests/additions.rs`:

```rust
/// Place `bethlehem` (region `judah`, lat 31.70, lon 35.20).
const BETHLEHEM: &str = "…";
/// Journey `to-bethlehem`: people `["david"]`, one land leg from `jerusalem` to `bethlehem`.
const JOURNEY: &str = "…";

#[test]
fn loads_the_journeys_folder() {
   let (sources, report) =
      load(&[("places/more.toml", BETHLEHEM), ("journeys/judah.toml", JOURNEY)]);
   assert!(sources.iter().any(|source| source.kind == FileKind::Journeys));
   assert!(report.errors.is_empty(), "{:?}", report.errors);
   assert_eq!((report.stats.journeys, report.stats.legs), (1, 1));
}
```

- [ ] **Step 2: Run them and see them fail**

Run: `cargo test -p bibliamap-timeline journey`
Expected: FAIL (`FileKind::Journeys` does not exist).

- [ ] **Step 3: Add the kind, the schema, `Checker.located`, the pass-1 declaration (`"journey"`), the stats and the summary line.**

- [ ] **Step 4: Implement `check_journey`.** Journey level: title, meta, `check_when(when, "when", …)`, `check_refs`, `check_color`, `people` through `check_ids(…, "person", at)`, and the two "needs at least one" errors. Per leg, numbered from 1, all messages at the journey's line: `from`, `to` and `via` through `check_id(…, "place", at)`; leg `people` through `check_ids`; `from == to` → error; `days == Some(0)` → error; `check_refs`, `check_optional_text(label, "leg label")`, `check_meta(meta, …, false, "leg", at)`; leg `when` through `check_when` and, when `is_outside(bounds(leg), bounds(journey))`, the "dated outside" warning; `from` different from the previous leg's `to` → the "starts at" warning; each of `from`, `to`, `via` that is a known place not in `located` → the "has no coordinates" warning, once per place and leg; `route`: `check_meta(meta, …, false, "route", at)`, no points → error `` leg {n}: `route` needs at least one `[lon, lat]` point ``, each point through `check_coordinates(Some(lat), Some(lon), at)` (points are `[lon, lat]`).

- [ ] **Step 5: Run the tests**

Run: `cargo test -p bibliamap-timeline`
Expected: PASS.

- [ ] **Step 6: Document.** `data-model.md`: `journeys/*.toml` in the file layout; new `## Journeys` section with both tables and the example from spec §7, "distance is computed from the coordinates, never typed", "`days` only when a source says so", and the paragraph "A route is a reconstruction" (`route` = supposed way, free points, drawn as supposed; `via` = places the text names); under People → periods: "`role = "travelled"` stays valid; once the compile step exists, journeys make it unnecessary"; validation table.

- [ ] **Step 7: Commit**

```bash
cargo fmt --all && cargo clippy --workspace --all-targets -- -D warnings && cargo timeline-check --strict
git add crates/bibliamap-timeline docs/timeline/data-model.md
git commit -m "feat(timeline): journeys with legs between places"
```

---

### Task 7: Territories with hand-written outlines (`territories/`)

**Files:**
- Modify: `crates/bibliamap-timeline/src/raw.rs`
- Modify: `crates/bibliamap-timeline/src/validate.rs` (`FileKind`, `DIRECTORIES`, `Stats`, `Parsed`, passes, `Checker` field)
- Create: `crates/bibliamap-timeline/src/validate/territories.rs`
- Modify: `crates/bibliamap-timeline/src/main.rs`, `crates/bibliamap-timeline/tests/additions.rs`
- Modify: `docs/timeline/data-model.md` (new `## Territories` section after Groups; file layout; validation table)

**Interfaces:**
- Consumes: `Checker::{check_coordinates, check_when}`, `Checker.group_bounds`, `is_outside`, `bounds`.
- Produces:
  - `FileKind::Territories`, folder `territories`
  - `raw::TerritoriesFile { defaults, notes, territories: Vec<Territory> }`
  - `raw::Territory { id: Spanned<String>, former_ids, group: String, when: When, shape: Option<String>, points: Option<Vec<[f64; 2]>>, within: ScalarList, importance: Option<Importance>, label: Option<Text>, confidence, sources, notes }`
  - `Checker.within: HashMap<String, Vec<String>>` (territory → its `within`), filled in pass 1
  - `Stats.territories`; summary line gains `, {} territories` after groups
  - in `territories.rs`: `fn check_territory(checker: &mut Checker, src: Src, territory: &raw::Territory, defaults: Meta) -> Option<Held>`, `struct Held { id: String, group: String, span: Bounds, path: String, line: u64 }`, `fn check_territory_overlaps(checker: &mut Checker, held: &[Held])`
  - in this task a territory with `shape` gets no check beyond "exactly one of `shape` / `points`"; Task 8 adds the file checks

- [ ] **Step 1: Write the failing tests** in `territories.rs`

```rust
#[cfg(test)]
mod tests {
   use super::super::tests::{check, has};
   use crate::FileKind;

   pub(in crate::validate) const BOX: &str =
      "points = [[34.6, 31.0], [35.5, 31.0], [35.5, 31.8], [34.7, 31.8]]\n";

   /// One territory of the base group `kingdom-of-judah` (997-607 BCE).
   pub(in crate::validate) fn entry(id: &str, when: &str, rest: &str) -> String {
      format!("[[territories]]\nid = \"{id}\"\ngroup = \"kingdom-of-judah\"\nwhen = \"{when}\"\n{rest}\n")
   }

   pub(in crate::validate) fn territories(text: &str) -> (Vec<String>, Vec<String>) {
      check(&[("territories/judah.toml", FileKind::Territories, text)])
   }

   #[test]
   fn accepts_spans_that_only_touch() {
      let text = entry("judah-early", "997-800 BCE", BOX)
         + &entry("judah-late", "800-607 BCE", &format!("{BOX}importance = \"major\"\nlabel = {{ en = \"Judah\", it = \"Giuda\" }}\n"))
         + &entry("judah-hills", "997-800 BCE", &format!("{BOX}within = \"judah-early\"\n")).replace("kingdom-of-judah", "hill-tribe");
      let (errors, warnings) = check(&[
         (
            "groups/more.toml",
            FileKind::Groups,
            "[[groups]]\nid = \"hill-tribe\"\nname = { en = \"Hill tribe\", it = \"Tribù dei colli\" }\nkind = \"tribe\"\nregion = \"judah\"\n",
         ),
         ("territories/judah.toml", FileKind::Territories, &text),
      ]);
      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");
   }

   #[test]
   fn rejects_overlapping_spans_of_one_group() {
      let (errors, _) =
         territories(&(entry("judah-a", "997-700 BCE", BOX) + &entry("judah-b", "800-607 BCE", BOX)));
      assert!(
         has(&errors, "territories `judah-a` and `judah-b` of group `kingdom-of-judah` overlap in time"),
         "{errors:?}"
      );
   }

   #[test]
   fn needs_exactly_one_outline() {
      let (errors, _) = territories(&entry("judah-a", "997-607 BCE", ""));
      assert!(has(&errors, "territory `judah-a` needs `shape` or `points`"), "{errors:?}");

      let (errors, _) = territories(&entry(
         "judah-a",
         "997-607 BCE",
         &format!("{BOX}shape = \"shapes/judah.geojson\"\n"),
      ));
      assert!(has(&errors, "territory `judah-a` has both `shape` and `points`"), "{errors:?}");
   }

   #[test]
   fn rejects_bad_points_groups_and_within() {
      let (errors, _) =
         territories(&entry("judah-a", "997-607 BCE", "points = [[34.6, 31.0], [35.5, 31.0]]\n"));
      assert!(has(&errors, "territory `judah-a`: `points` needs at least 3 `[lon, lat]` pairs"), "{errors:?}");

      let (errors, _) = territories(&entry(
         "judah-a",
         "997-607 BCE",
         "points = [[34.6, 31.0], [35.5, 131.0], [35.5, 31.8]]\n",
      ));
      assert!(has(&errors, "lat 131 is out of range"), "{errors:?}");

      let (errors, _) = territories(
         &entry("judah-a", "997-607 BCE", &format!("{BOX}within = [\"nowhere\", \"judah-a\"]\n"))
            .replace("kingdom-of-judah", "jeremiah"),
      );
      assert!(has(&errors, "`jeremiah` is a person, not a group"), "{errors:?}");
      assert!(has(&errors, "unknown territory `nowhere`"), "{errors:?}");
      assert!(has(&errors, "territory `judah-a` cannot be within itself"), "{errors:?}");

      let (errors, _) = territories(
         &(entry("judah-a", "997-800 BCE", &format!("{BOX}within = \"judah-b\"\n"))
            + &entry("judah-b", "800-607 BCE", &format!("{BOX}within = \"judah-a\"\n"))),
      );
      assert!(has(&errors, "territory `judah-a` is within itself"), "{errors:?}");
   }

   #[test]
   fn warns_when_a_territory_is_outside_its_groups_dates() {
      let (_, warnings) = territories(&entry("judah-a", "1100-900 BCE", BOX));
      assert!(
         has(&warnings, "territory `judah-a` is outside the dates of group `kingdom-of-judah`"),
         "{warnings:?}"
      );
   }
}
```

and in `tests/additions.rs`: `loads_the_territories_folder` (BASE plus one territory with `points`; a source of kind `FileKind::Territories`, no errors, `stats.territories == 1`).

- [ ] **Step 2: Run them and see them fail**

Run: `cargo test -p bibliamap-timeline territor`
Expected: FAIL (`FileKind::Territories` does not exist).

- [ ] **Step 3: Add the kind, the schema, `Checker.within`, the pass-1 declaration (`"territory"`), the stats and the summary line.**

- [ ] **Step 4: Implement `check_territory`.** Meta, `check_optional_text(label, "territory label")`, `group` through `check_id(…, "group", at)`, `when` through `check_when`; the two outline errors; for `points`: fewer than 3 pairs → error, each pair through `check_coordinates(Some(lat), Some(lon), at)` (pairs are `[lon, lat]`); each `within` id: equal to the territory → `cannot be within itself`, else `check_id(…, "territory", at)`; a walk up `checker.within` with a visited set that comes back to the territory → error `` territory `{id}` is within itself ``; `is_outside(span, group_bounds[group])` → the warning. Returns `Held` when group and `when` are valid.

- [ ] **Step 5: Implement `check_territory_overlaps`**, called after the territory loop. For each pair of the same group, in file order, with spans `(a0, a1)` and `(b0, b1)` (`None` = open): overlap when `a0 < b1 && b0 < a1`, an open end counting as beyond any year. Meeting in one year is not an overlap. Error at the second territory's line: `` territories `{a}` and `{b}` of group `{group}` overlap in time ``.

- [ ] **Step 6: Run the tests**

Run: `cargo test -p bibliamap-timeline`
Expected: PASS.

- [ ] **Step 7: Document.** `data-model.md`: `territories/*.toml` in the file layout; new `## Territories` section with the field table and both examples from spec §5, "one territory per group and span; spans of one group may meet but not overlap", "`points` are `[lon, lat]`, closed automatically", the divisions rule for `within`, the copyright paragraph; validation table.

- [ ] **Step 8: Commit**

```bash
cargo fmt --all && cargo clippy --workspace --all-targets -- -D warnings && cargo timeline-check --strict
git add crates/bibliamap-timeline docs/timeline/data-model.md
git commit -m "feat(timeline): territories per group and period, with divisions"
```

---

### Task 8: Shape files (`territories/shapes/*.geojson`)

**Files:**
- Create: `crates/bibliamap-timeline/src/geo.rs`
- Modify: `crates/bibliamap-timeline/src/lib.rs` (`pub mod geo;`)
- Modify: `crates/bibliamap-timeline/Cargo.toml` (`serde_json.workspace = true` moves to `[dependencies]`)
- Modify: `crates/bibliamap-timeline/src/validate.rs` (`FileKind::Shape`, `load_dir`, `collect_files`, `Stats`, `validate`)
- Modify: `crates/bibliamap-timeline/src/validate/territories.rs`
- Modify: `crates/bibliamap-timeline/src/main.rs`, `crates/bibliamap-timeline/tests/additions.rs`
- Modify: `docs/timeline/data-model.md` (Territories → "Shape files"; validation table)

**Interfaces:**
- Produces:
  - `geo::Ring = Vec<[f64; 2]>`; `geo::Shape { pub polygons: Vec<Vec<Ring>> }` (polygon → rings, the first is the outer one)
  - `pub fn geo::parse_shape(text: &str) -> Result<Shape, String>`: accepts a `Polygon` or `MultiPolygon` geometry, a `Feature` holding one, or a `FeatureCollection` with exactly one such feature; extra members and a third coordinate are ignored
  - `FileKind::Shape`: a `Source` whose `path` is `territories/shapes/<name>.geojson` and whose `text` is the file. `load_dir` produces it only for `.geojson` files directly under `territories/shapes/`; any other `.geojson` stays `Stray`
  - `Checker.shapes: HashMap<String, bool>`: path → parsed without error, filled before pass 2
  - `Stats.shapes`; summary line: `{} territories ({} shape files)`
  - `fn check_shape_path(checker: &mut Checker, at: At, id: &str, shape: &str)` in `territories.rs`, called from `check_territory`

- [ ] **Step 1: Write the failing tests** in `geo.rs`

```rust
#[cfg(test)]
mod tests {
   use super::parse_shape;

   const RING: &str = "[[34.6,31.0],[35.5,31.0],[35.5,31.8],[34.6,31.0]]";

   fn polygon() -> String {
      format!(r#"{{"type":"Polygon","coordinates":[{RING}]}}"#)
   }

   #[test]
   fn parses_geometry_feature_and_single_feature_collection() {
      let feature = format!(r#"{{"type":"Feature","properties":{{"name":"x"}},"geometry":{}}}"#, polygon());
      let collection = format!(r#"{{"type":"FeatureCollection","features":[{feature}]}}"#);

      for text in [polygon(), feature, collection] {
         let shape = parse_shape(&text).unwrap_or_else(|error| panic!("{text}: {error}"));
         assert_eq!(shape.polygons.len(), 1);
         assert_eq!(shape.polygons[0][0].len(), 4);
         assert_eq!(shape.polygons[0][0][0], [34.6, 31.0]);
      }

      let multi = format!(r#"{{"type":"MultiPolygon","coordinates":[[{RING}],[{RING}]]}}"#);
      assert_eq!(parse_shape(&multi).unwrap().polygons.len(), 2);

      // An open ring and a third coordinate (height) are fine.
      let open = r#"{"type":"Polygon","coordinates":[[[34.6,31.0,0],[35.5,31.0,0],[35.5,31.8,0]]]}"#;
      assert_eq!(parse_shape(open).unwrap().polygons[0][0].len(), 3);
   }

   #[test]
   fn rejects_what_is_not_a_polygon() {
      let cases = [
         ("not json", "not valid JSON"),
         (r#"{"type":"LineString","coordinates":[[34.6,31.0],[35.5,31.0]]}"#, "expected a Polygon or MultiPolygon, found `LineString`"),
         (r#"{"type":"FeatureCollection","features":[]}"#, "must hold exactly one feature, found 0"),
         (r#"{"type":"Polygon","coordinates":[]}"#, "has no rings"),
         (r#"{"type":"Polygon","coordinates":[[[34.6,31.0],[35.5,31.0]]]}"#, "needs at least 3 positions"),
         (r#"{"type":"Polygon","coordinates":[[[234.6,31.0],[35.5,31.0],[35.5,31.8]]]}"#, "lon 234.6 is out of range"),
         (r#"{"type":"Polygon","coordinates":[[[34.6,"x"],[35.5,31.0],[35.5,31.8]]]}"#, "is not a `[lon, lat]` pair"),
      ];

      for (text, needle) in cases {
         let error = parse_shape(text).expect_err(text);
         assert!(error.contains(needle), "{text}: {error}");
      }
   }
}
```

in `territories.rs` `mod tests`:

```rust
   const SQUARE: &str =
      r#"{"type":"Polygon","coordinates":[[[34.6,31.0],[35.5,31.0],[35.5,31.8],[34.6,31.0]]]}"#;

   fn with_shape(shape: &str, files: &[(&str, &str)]) -> (Vec<String>, Vec<String>) {
      let text = entry("judah-a", "997-607 BCE", &format!("shape = \"{shape}\"\n"));
      let mut sources = vec![("territories/judah.toml", FileKind::Territories, text.as_str())];
      sources.extend(files.iter().map(|(path, text)| (*path, FileKind::Shape, *text)));
      check(&sources)
   }

   #[test]
   fn accepts_a_shape_file() {
      let (errors, warnings) =
         with_shape("shapes/judah-997.geojson", &[("territories/shapes/judah-997.geojson", SQUARE)]);
      assert!(errors.is_empty(), "{errors:?}");
      assert!(warnings.is_empty(), "{warnings:?}");
   }

   #[test]
   fn rejects_missing_misplaced_and_broken_shapes() {
      let (errors, _) = with_shape("shapes/missing.geojson", &[]);
      assert!(
         has(&errors, "territory `judah-a`: shape file `shapes/missing.geojson` not found"),
         "{errors:?}"
      );

      for path in ["../judah.geojson", "/tmp/judah.geojson", "shapes/a/b.geojson", "shapes/judah.json", "judah.geojson"] {
         let (errors, _) = with_shape(path, &[]);
         assert!(has(&errors, "write it as `shapes/<name>.geojson`"), "{path}: {errors:?}");
      }

      let (errors, _) = with_shape(
         "shapes/broken.geojson",
         &[("territories/shapes/broken.geojson", "{\"type\":\"Point\",\"coordinates\":[35,31]}")],
      );
      assert!(
         has(&errors, "territories/shapes/broken.geojson") && has(&errors, "expected a Polygon or MultiPolygon"),
         "{errors:?}"
      );
      assert!(!has(&errors, "not found"), "a broken file is reported once: {errors:?}");
   }
```

in `tests/additions.rs`:

```rust
/// Territory `judah-997` of `kingdom-of-judah`, `997-607 BCE`, `shape = "shapes/judah-997.geojson"`.
const TERRITORY_WITH_SHAPE: &str = "…";
/// The same polygon as `SQUARE` in `territories.rs`.
const SQUARE: &str = "…";

#[test]
fn loads_shape_files_only_from_the_shapes_folder() {
   let (sources, report) = load(&[
      ("territories/judah.toml", TERRITORY_WITH_SHAPE),
      ("territories/shapes/judah-997.geojson", SQUARE),
      ("places/stray.geojson", SQUARE),
   ]);
   let kind_of = |path: &str| sources.iter().find(|source| source.path == path).map(|source| source.kind);

   assert_eq!(kind_of("territories/shapes/judah-997.geojson"), Some(FileKind::Shape));
   assert_eq!(kind_of("places/stray.geojson"), Some(FileKind::Stray));
   assert_eq!(report.errors.len(), 1, "{:?}", report.errors); // the stray file only
   assert_eq!(report.stats.shapes, 1);
}
```

- [ ] **Step 2: Run them and see them fail**

Run: `cargo test -p bibliamap-timeline -- shape polygon`
Expected: FAIL (`geo` and `FileKind::Shape` do not exist).

- [ ] **Step 3: Implement `geo::parse_shape`** on `serde_json::Value`. A ring needs at least 3 positions (a closing position equal to the first is allowed, not required); each position's first two members must be numbers within the `lon` / `lat` ranges. Error texts as asserted above.

- [ ] **Step 4: Load shape files.** `collect_files` learns which top-level folder it is in: under `territories`, a `.geojson` file whose parent folder is `territories/shapes` is collected; `load_dir` gives it `FileKind::Shape`. Everything else behaves as before.

- [ ] **Step 5: Check them.** In `validate`, before pass 2: for every `Shape` source call `parse_shape`, record the result in `checker.shapes`, and on failure push an error with the source's path, line 0 and the message. `check_shape_path`: the value must be `shapes/` + a file name of lowercase letters, digits and `-` + `.geojson`, otherwise error `` territory `{id}`: `shape` must be a file under territories/shapes/; write it as `shapes/<name>.geojson` ``; a well-formed path that is not a key of `checker.shapes` (looked up as `territories/{shape}`) → error `` territory `{id}`: shape file `{shape}` not found ``. A file that is present but failed to parse is not reported again.

- [ ] **Step 6: Run the tests**

Run: `cargo test -p bibliamap-timeline`
Expected: PASS.

- [ ] **Step 7: Document.** `data-model.md` → Territories → "Shape files": where they live, `Polygon` or `MultiPolygon`, the three accepted wrappers, `[lon, lat]` in WGS 84, file names in kebab-case, "Why GeoJSON files" from spec §5; validation table.

- [ ] **Step 8: Commit**

```bash
cargo fmt --all && cargo clippy --workspace --all-targets -- -D warnings && cargo timeline-check --strict
git add crates/bibliamap-timeline Cargo.lock docs/timeline/data-model.md
git commit -m "feat(timeline): GeoJSON shape files for territories"
```

---

### Task 9: One of everything, ingest skill, README, spec status

**Files:**
- Modify: `crates/bibliamap-timeline/tests/additions.rs`
- Modify: `.claude/skills/timeline-ingest/SKILL.md`
- Modify: `README.md` ("Timeline Data", line 81)
- Modify: `docs/timeline/data-model.md` (§7 and §8)
- Modify: `docs/timeline/data-model-additions.md` (status line)

**Interfaces:**
- Consumes: everything above; `load` and `BASE` from `tests/additions.rs`.

- [ ] **Step 1: Write the test** in `tests/additions.rs`

```rust
/// Every new kind together, written the way the docs show it: no error and no warning.
#[test]
fn a_dataset_with_every_new_kind_is_clean() {
   let (_, report) = load(EVERYTHING);
   let messages = |list: &[Diagnostic]| list.iter().map(ToString::to_string).collect::<Vec<_>>();
   let warnings: Vec<String> = messages(&report.warnings)
      .into_iter()
      .filter(|warning| !warning.starts_with("writings: no writing file"))
      .collect();

   assert!(report.errors.is_empty(), "{:?}", messages(&report.errors));
   assert!(warnings.is_empty(), "{warnings:?}");

   let stats = &report.stats;
   assert_eq!(
      (stats.lineages, stats.journeys, stats.legs, stats.territories, stats.shapes),
      (1, 1, 2, 2, 1)
   );
}
```

`const EVERYTHING: &[(&str, &str)]` is added on top of `BASE` (no id of `BASE` is declared again) and holds, with made-up but well-formed content: a region with `color`; two more places with coordinates, one of them with `when`, `ended` (an event id), `today`, `importance`; one more group with `color`; two more dated people, one with a `{ person, kind = "legal" }` parent, the other with an `ancestors` item and `passages` (`recalls` and `speaks`); one era with `short`; one event with `passages`; one lineage with `through`; one journey with `color` and two connected legs, one of them with a `route`; two territories of different groups, one with `shape`, the other with `points` and `within`; the shape file. `Diagnostic` is imported from `bibliamap_timeline`.

- [ ] **Step 2: Run it**

Run: `cargo test -p bibliamap-timeline a_dataset_with_every_new_kind_is_clean`
Expected: PASS. A failure here is a disagreement between two earlier tasks: fix it in the code, not in the fixture.

- [ ] **Step 3: Update the ingest skill.** In `.claude/skills/timeline-ingest/SKILL.md`:
- "Which file": rows for `lineages/lineages.toml`, `journeys/<person-or-theme>.toml`, `territories/<power>.toml`, `territories/shapes/<name>.geojson`.
- New section "Descent": plain id = blood parent; `{ person, kind = "legal" }` for adoption, levirate, legal heir; `ancestors` only when the generations between are not people in the data; a named line goes in `lineages`.
- New section "Passages": the rule "whole chapter → `refersTo` in the writing; some verses, or the person speaks → `passages` on the entry"; never both for the same verses.
- "Where": `when`, `ended`, `today`, `importance` on places; **ask the owner for coordinates when a new place is used in a journey or a territory**, never guess them.
- New section "Journeys": one leg per stretch between stops, `by`, `days` only with a source, `via` for places the text names as passed; `route` only when the owner gives the points or asks for a supposed way, always with `sources` or `notes` saying what it rests on, never presented as what the text says.
- New section "Territories": one entry per group and span, `points` for a rough outline, a shape file for a real border, `within` for divisions, `confidence = "low"` and named `sources` for traced borders, the copyright rule from spec §5; never invent a border from memory.
- "Colour": `color = "c1"`…`"c12"` only when the owner names one.
- One more worked example: a journey with two legs.

- [ ] **Step 4: Update `README.md`, `data-model.md` and the spec status.** README: add lineages, journeys and territories (with shape files) to the list of what lives in `data/timeline/`. `data-model.md` §7: under the planned compiled form, a list "Also to compile" copied from spec §10 "Compiled output gains" plus "periods derived from journey legs"; §8: a line that descent kinds, lineages, passages, journeys and territories are decided (2026-12-04), with a link to the additions document. `data-model-additions.md` status line: "schema and validation implemented (plan `docs/superpowers/plans/2026-12-04-timeline-data-model-additions.md`); compile step, research contract and real data still to do".

- [ ] **Step 5: Final check**

Run: `cargo fmt --all -- --check && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace && cargo timeline-check --strict`
Expected: all pass; the summary line of `timeline-check` shows `0 lineages`, `0 journeys (0 legs)`, `0 territories (0 shape files)`, `0 errors, 0 warnings`.

- [ ] **Step 6: Commit**

```bash
git add crates/bibliamap-timeline .claude/skills/timeline-ingest/SKILL.md README.md docs/timeline
git commit -m "docs(timeline): ingest skill and references for the new data kinds"
```

---

## Decisions made in this plan (not in the spec)

The owner can overrule any of these before or during the work:

1. `through` in a lineage is written from the ancestor down, and the check is pairwise along that order.
2. The "same verses in `passages` and `refersTo`" warning compares items of the same mode and never fires for `speaks`.
3. "Place used on the map without coordinates" (spec §10) is read as: a place with `importance` but no `lat` / `lon`.
4. `today` needs at least one of `name` and `state`; neither is required alone.
5. A journey with no person or no leg is an error; a leg from a place to itself is an error; `days = 0` is an error; a leg dated outside its journey is a warning.
6. Territory spans of one group may meet in a year; an open end counts as unbounded.
7. A shape file may be a bare geometry, a `Feature`, or a `FeatureCollection` with exactly one feature; rings need at least 3 positions and need not repeat the first one.
8. `color` on a journey, region or group is checked against the literal keys `c1` … `c12`; renaming the palette later is one constant plus a data edit.
9. A leg's `route` is always a table (`{ points = […] }`), so it can carry its own `sources` and `notes`; `from` and `to` are not repeated in it; when a leg has both `route` and `via`, the line follows the route.
