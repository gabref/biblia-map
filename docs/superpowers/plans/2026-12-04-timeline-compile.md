# Timeline Compile Step Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `bibliamap-timeline compile` turns `data/timeline/*.toml`, `data/research/` and `data/checklists/*.csv` into the files of the compiled contract (version 3: `manifest.json`, `checklists.json`, and the two sets `all/` and `checked/`) under `frontend/public/generated/timeline/`, byte-identical on every run; `check` reports, with file and line, everything that would stop the compile; `mark-checked` writes the review page's marks back into the sources without touching anything else.

**Architecture:** The validator stays the single gate: `validate()` learns three more source kinds (article `meta.toml`, article bodies, checklist CSV) and the data checks of contract §11 and §15.2. The compile step re-parses the same `Source`s through `validate::parse_sources` (made `pub(crate)`), builds an `Index` (every id, its kind, its name, its file and line) once, then runs **one** derivation function `compile_set(&Context)` twice: over a `Context` for set `all` and over a `Context` for set `checked`. The `checked` context decides membership up front (effective review, then the required-link rule of §15.1 to a fixed point) and exposes link filtering that counts `unverifiedLinks`; no module post-filters the `all` output. Every output file is a serde struct in `src/compiled.rs`, serialised compact in field order; maps are `BTreeMap`. The output is built in memory as `BTreeMap<path, bytes>` and written only when the whole compile succeeded.

**Tech Stack:** Rust 2024, `serde`/`serde_json` (already dependencies), `toml` (`Spanned`), `sha2 = 0.11.2` (already a workspace dependency, locked and used by `jwpub-reader`: Task 3 adds `sha2.workspace = true` to this crate), `tempfile` in tests. `Cargo.lock` has no Markdown crate (`pulldown-cmark`, `comrak`, `markdown`), no CSV crate (`csv`) and `url` only through `reqwest` (checked 2026-12-04), so the strict Markdown subset, an RFC 4180 reader and URL host cutting are written in the crate.

**Spec:** [`docs/timeline/compiled-contract.md`](../../timeline/compiled-contract.md) (version 3, binding, including §15 "Sets, checklists and review marks") and its mirror [`frontend/src/timeline/contract.ts`](../../../frontend/src/timeline/contract.ts); [`data-model.md`](../../timeline/data-model.md), [`data-model-additions.md`](../../timeline/data-model-additions.md), [`research-rules.md`](../../timeline/research-rules.md).

**Already merged before Task 1** (do not plan or redo):
- C1, commit `39d008d` on `feat/timeline-build`: `raw::Review { Pending, Checked }`, `review: Option<Review>` and `reviewed_by: Option<String>` on every entry, on a writing's book level and overrides, and on `raw::Defaults`; `raw::TextObj.pt`; `raw::Source { cite, url }` and the list type `raw::Sources` on every `sources` field; `Stats.checked`/`Stats.pending`.
- C1b (`.superpowers/sdd/timeline-program/c1b-brief.md`): `raw::Sex { Male, Female }`, `Person.sex`; the person-role enum (`patriarch` … `ruler`) and `Person.roles: Vec<…>`; `label: Option<Text>` on `raw::ParentObj` and `raw::Ancestor`. Its brief names the role enum `Role`, which is already the name of the period-role enum in `raw.rs`; this plan writes **`raw::PersonRole`** for the person enum — use whatever name C1b actually landed.

**Not in this plan:** the Timeline pages and the internal review page; converting the owner's drafts in `docs/timeline/checklists/` (another header); any new real data under `data/`. `docs/timeline/demo-data.json` is fake and is never copied under `data/` or into a fixture.

## Global Constraints

- Every cargo command uses `--offline`. No new crate dependency except `sha2` (already locked). Never run `cargo update`.
- Agents do not run `git commit`, `git add` or any git command that writes; the project manager commits per track. Agents do not start other agents.
- Every task ends with these four commands, each exiting 0: `cargo fmt --all`; `cargo test -p bibliamap-timeline --offline`; `cargo clippy --workspace --all-targets --offline -- -D warnings`; `cargo run -q -p bibliamap-timeline --offline -- check --strict` (summary shows `66 books` and ends `0 errors, 0 warnings`). The real `data/checklists/*.csv` are part of that check from Task 16 on.
- Output layout under `frontend/public/generated/timeline/`: `manifest.json`, `checklists.json`, `all/…`, `checked/…`. Each set folder: `core.json`, `chapters.json`, `events.json`, `events-minor.json`, `people.json`, `people-minor.json`, `prophecies.json`, `territories.json`, `journeys.json`, `passages/00.json` … `passages/1f.json` (all 32, empty ones as `{"byEntry":{}}`), `research/index.json`, `research/<id>.<lang>.json`.
- JSON: compact, UTF-8, no BOM, no trailing newline. Key order = the order of the contract's tables; entry metadata last, in the order `confidence`, `review`, `reviewedBy?`, `sources`, `unverifiedLinks`. Maps are `BTreeMap<String, _>` (byte-wise). No `HashMap`/`HashSet` is ever iterated into output.
- Presence rule: `T | null` → `Option<T>` always serialised; `key?` → `Option<T>` with `skip_serializing_if = "Option::is_none"`; lists always present. Section keys that are optional and nullable are `Option<Option<T>>`.
- Hash: `hash` = first 16 lowercase hex characters of the SHA-256 of the file bytes; a set's `dataHash` = the same over the lines `"<path>:<hash>\n"` of that set's `files`, in key order.
- Passage bucket: FNV-1a 32 (offset `0x811c9dc5`, prime `0x01000193`, wrapping multiply) of the id's UTF-8, `mod 32`, two lowercase hex digits. Vectors: `abraham` `0xd21a12ff` → `1f`; `fall-of-jerusalem` `0x91befc35` → `15`; `jesus` `0x50c52b9d` → `1d`; `paul` `0x66895c93` → `13`; `babylonian-empire` `0x18eb66bd` → `1d`.
- Zones (`data-model.md` §7): `main` −4025…100 `linear`; `gap` 100…1870 `break`; `modern` 1870…2050 `linear`; `future` null…null `ordinal`. `axis.start = -4025`, `axis.end = 100`.
- Palette `c1`…`c12` (`validate::PALETTE`). Role colours: patriarch `c1`, judge `c2`, king `c3`, queen `c3`, prophet `c4`, priest `c5`, apostle `c6`, disciple `c7`, ruler `c8`, none `neutral`.
- Territories: Douglas–Peucker 0.005°, 3 decimals, open rings, outer counter-clockwise, holes clockwise. Distances: haversine, R = 6371.0088 km, whole km.
- Determinism: the same sources compile to the same bytes; `-0.0` is written as `0`.
- Review marks: `{ format: "bibliamap-review-marks", version: 1, by, date: "YYYY-MM-DD", checked: string[], unchecked: string[] }`; ids are entry ids, chapter ids, or `article:<id>`.
- Checklist header, exactly: `id,name_en,name_it,name_pt,kind,first_ref,other_refs,what,needs_check,entry`.
- Messages are English and quote ids in backticks, in the existing style (`` unknown person `x` ``).
- Shape tests use `common::contract::assert_shape` (Task 3), which reads `contract.ts`; no test keeps its own copy of the contract's key lists.

## Review Focus

1. **A checked entry that links to a pending one** (a checked person whose parent is pending; a checked fulfilment whose event is pending). Expected: the parent link is gone and counted in `unverifiedLinks`; the fulfilment is absent (required link); no id in `checked/` resolves outside it. Pinned in Task 4 (`checked_membership_follows_the_link_rule`) and Task 18 (`checked_set_is_closed`).
2. **A territory given as three inline points** (valid per data-model and `tests/everything.rs`) against the contract's "never below 4 distinct positions". Expected: compiled, the ring kept with its 3 positions. Pinned in Task 12 (`a_triangle_is_kept_as_written`).
3. **A former id inside an article** (`[[zechariah]]` after a rename), in `about`, in a checklist `entry`. Expected: a warning that names the new id; the output uses the new id. Pinned in Tasks 2, 14 and 16 (`about_takes_former_ids_with_a_warning`, `a_former_id_link_is_redirected_with_a_warning`, `former_entry_is_redirected`).
4. **`mark-checked` on a hand-formatted file** (comments, blank lines, aligned `=`, the entry already has `review = "pending"`). Expected: only that entry's `review`/`reviewedBy` lines change; a second run changes nothing. Pinned in Task 17 (`marks_only_the_entry_lines`, `is_idempotent`).
5. **A CSV cell holding a comma, a quote or a line break** (the owner's lists already quote `"Adam formed, Eden planted, Eve made"`). Expected: one cell; the line numbers of later rows stay right. Pinned in Task 16 (`reads_quoted_cells_and_keeps_line_numbers`).

---

## How the work is split

**Sprint 0** (Tasks 1–5) runs sequentially, one agent per task, one commit per task. It lands every shared type and every shared derivation (including the set membership), so the tracks only add code to files they own.

**Tracks** (after Sprint 0, in parallel, one Codex agent per track, each in its own worktree from the Sprint 0 commit). A track may read anything and edits only its own files. A track that needs a change in a shared file stops and reports `BLOCKED` with the change it needs.

| Track | Tasks | Owns (create or modify) |
| --- | --- | --- |
| A — core | 6, 7 | `src/compile/core.rs`, `src/compile/events.rs`, `tests/compile_core.rs` |
| B — writings | 8, 9 | `src/compile/chapters.rs`, `src/compile/prophecies.rs`, `tests/compile_chapters.rs` |
| C — people | 10, 11 | `src/compile/people.rs`, `src/compile/lineages.rs`, `src/compile/passages.rs`, `tests/compile_people.rs` |
| D — map | 12, 13 | `src/compile/territories.rs`, `src/compile/simplify.rs`, `src/compile/journeys.rs`, `tests/compile_map.rs` |
| R — research | 14, 15 | `src/markdown.rs`, `src/validate/research_body.rs`, `src/compile/research.rs`, `tests/research.rs` |
| K — checklists | 16 | `src/checklist/csv.rs`, `src/validate/checklists.rs`, `src/compile/checklists.rs`, `tests/checklists.rs`, `docs/timeline/data-model.md` section "Checklists" only |
| M — marks | 17 | `src/mark.rs`, `tests/mark_checked.rs` |

**Finish** (sequential, after every track is merged): Task 18 (golden fixture, contract walk, closed `checked` set, determinism), Task 19 (script, generated output, docs, skill).

Sprint 0 leaves every track function in place with its final signature and a body returning an empty value (`Vec::new()`, `BTreeMap::new()`, `Ok(vec![])`) plus a `// Track X, Task N` comment; the orchestrator already calls it. A track replaces only its own stubs.

## File map

| File | Responsibility | Task |
| --- | --- | --- |
| `src/books.rs` | Italian book names, chapter ids and names | 1 |
| `src/validate.rs` | `FileKind` rows, `Parsed`/`Loaded`/`Src`/`parse_sources`/`line_of` made `pub(crate)`, chapter-id clash, `Stats`, calls into research and checklist checks, `load_all` | 1, 2 |
| `src/raw.rs` | `ArticleMeta` | 2 |
| `src/research.rs` | `load_research(root)` | 2 |
| `src/checklist.rs`, `src/checklist/csv.rs` | `load_checklists(root)`; RFC 4180 reader and rows (track K) | 2, 16 |
| `src/index.rs` | `Index`: id → kind, name, location; redirects; chapters; articles; `resolve` | 2 |
| `src/validate/research.rs` | Article folders, `meta.toml`, `about`; calls `research_body::check` | 2 |
| `src/validate/research_body.rs` | Body checks through `markdown::parse` | 2 (stub), 14 |
| `src/validate/checklists.rs` | Checklist checks | 2 (stub), 16 |
| `src/markdown.rs` | Strict Markdown subset → `Vec<compiled::Block>` | 3 (stub), 14 |
| `src/compiled.rs` | Every output shape | 3 |
| `src/compile.rs` | `compile`, `compile_set`, manifest, hashing, buckets, `write_output` | 3 |
| `src/compile/context.rs` | `Set`, `Context`, membership, link filtering, converters, colours, lineage paths | 4 |
| `src/compile/cascade.rs` | Resolved books and chapters per set | 5 |
| `src/compile/{core,events,chapters,prophecies,people,lineages,passages,territories,simplify,journeys,research,checklists}.rs` | One output area each | 3 (stubs), tracks |
| `src/mark.rs` | `mark-checked` | 3 (stub), 17 |
| `src/main.rs` | `check`, `compile`, `mark-checked` | 2, 3 |
| `tests/common/mod.rs` | `load_all_from`, `dataset`, `compile_fixture`, `json`, `has`, `strings`, minimal writings | 2, 3 |
| `tests/common/contract.rs` | `contract.ts` reader, `assert_shape`, later `assert_file_shape` | 3, 18 |
| `tests/research_sources.rs`, `tests/compile_foundation.rs` | Sprint 0 tests | 2–5 |
| `tests/golden.rs`, `tests/golden/expected/**` | Golden output | 18 |
| `scripts/generate_all_datasets.sh`, `tests/seed.rs`, docs, ingest skill | Wiring and docs | 19 |

`src/compile/*` are children of `compile` and see its `pub(super)` items; `src/validate/*` see `Checker` as today.

---

## Sprint 0

### Task 1: Book names and chapter ids; an entry id may not be a chapter id

**Files:**
- Create: `crates/bibliamap-timeline/src/books.rs`
- Modify: `src/lib.rs` (`pub mod books;`), `src/validate.rs` (`Checker::declare`, `mod tests`)
- Modify: `docs/timeline/data-model.md` ("Ids" paragraph; §5 error table)

**Interfaces:**
- Consumes: `bibliamap_core::{BOOKS, book_by_number}`.
- Produces:
  - `pub const NAMES_IT: [&str; 66]` — the `name` of each book in `frontend/public/generated/nwtsty-i/books.json`, book 1 … 66.
  - `pub fn chapter_id(book: u8, chapter: u16) -> String` → `"{slug}-{chapter}"` with core's English `slug`.
  - `pub fn parse_chapter_id(id: &str) -> Option<(u8, u16)>` — the longest matching slug, chapter in `1..=chapters`.
  - `pub fn book_name(book: u8) -> (String /*en*/, String /*it*/)` and `pub fn chapter_name(book: u8, chapter: u16) -> (String, String)` (`"Jeremiah 25"`, `"Geremia 25"`). Text types come later (Task 2 wraps them in `LangText`).

- [ ] **Step 1: Write the failing tests** in `books.rs` `mod tests` and `validate.rs` `mod tests`

```rust
#[test]
fn chapter_ids_use_the_english_slug() {
   assert_eq!(chapter_id(24, 25), "jeremiah-25");
   assert_eq!(chapter_id(9, 3), "1-samuel-3");
   assert_eq!(parse_chapter_id("song-of-solomon-2"), Some((22, 2)));
   assert_eq!(parse_chapter_id("jeremiah-53"), None);
   assert_eq!(chapter_name(24, 25), ("Jeremiah 25".into(), "Geremia 25".into()));
}

#[test]
fn italian_names_match_the_generated_dataset() {
   // reads ../../frontend/public/generated/nwtsty-i/books.json from CARGO_MANIFEST_DIR;
   // asserts NAMES_IT[i] == books[i]["name"] for all 66
}

#[test]
fn an_entry_id_may_not_be_a_chapter_id() {
   let (errors, _) = check(&[("events/e.toml", FileKind::Events,
      "[[events]]\nid = \"jeremiah-25\"\ntitle = { en = \"X\", it = \"X\" }\nwhen = \"607 BCE\"\nregion = []\n")]);
   assert!(has(&errors, "`jeremiah-25` is a chapter id (Jeremiah 25); choose another id"), "{errors:?}");
}
```

- [ ] **Step 2: Run and see them fail.** `cargo test -p bibliamap-timeline --offline -- chapter_id italian_names`. Expected: FAIL to compile.
- [ ] **Step 3: Implement.** In `declare` (used for every id and former id): `parse_chapter_id(id)` is `Some` → error `` `{id}` is a chapter id ({en name}); choose another id ``.
- [ ] **Step 4: Run the tests.** Expected: PASS, seed included.
- [ ] **Step 5: Document** in `data-model.md` → Ids: "Chapter ids (`jeremiah-25`) share the namespace of URL pins, so no entry may take one"; §5 error row.
- [ ] **Step 6: Verify** (four commands).

---

### Task 2: Research articles and checklists as sources; the `Index`; `check` wiring

**Files:**
- Modify: `src/raw.rs` (`ArticleMeta`), `src/validate.rs`, `src/lib.rs`, `src/main.rs`
- Create: `src/research.rs`, `src/checklist.rs` (loader only, plus `pub mod csv;` declared with an empty `src/checklist/csv.rs` stub file), `src/index.rs`, `src/validate/research.rs`, `src/validate/research_body.rs` (stub), `src/validate/checklists.rs` (stub)
- Modify: `tests/common/mod.rs`; Create: `tests/research_sources.rs`
- Modify: `docs/timeline/data-model.md` (new section "Research articles"), `docs/timeline/data-model-additions.md` (§3 status line)

**Interfaces:**
- Consumes: Task 1; `Checker`; C1's `check_meta` review checks.
- Produces:
  - `FileKind::{ArticleMeta, ArticleBody(Lang), Checklist}` (`FileKind` loses `Copy`? No: `Lang` is `Copy`, keep `Copy`).
  - `src/index.rs`:
    ```rust
    #[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)] #[serde(rename_all = "lowercase")]
    pub enum Lang { En, It, Pt }
    #[derive(Clone, Debug, PartialEq, Eq, Serialize)]
    pub struct LangText { pub en: String, #[serde(skip_serializing_if = "Option::is_none")] pub it: Option<String>, #[serde(skip_serializing_if = "Option::is_none")] pub pt: Option<String> }
    impl LangText { pub fn from_raw(text: &raw::Text) -> LangText; pub fn get(&self, lang: Lang) -> &str; } // falls back to en
    #[derive(Clone, Copy, PartialEq, Eq, Serialize)] #[serde(rename_all = "lowercase")]
    pub enum EntryKind { Region, Place, Group, Territory, Person, Lineage, Event, Journey, Prophecy, Fulfilment, Chapter }
    pub struct EntryInfo { pub kind: EntryKind, pub name: LangText, pub path: String, pub line: u64 }
    pub struct ArticleInfo { pub path: String /* research/<id>/meta.toml */, pub line: u64, pub title: LangText }
    pub enum Resolved { Entry { id: String, kind: EntryKind, name: LangText, former: Option<String> }, Article { id: String }, Verse(Vec<[i32; 2]>), Unknown }
    pub struct Index { /* private BTreeMaps */ }
    impl Index {
       pub(crate) fn build(parsed: &Parsed) -> Index;
       pub fn entry(&self, id: &str) -> Option<&EntryInfo>;     // current entry ids only (not chapters)
       pub fn redirect(&self, id: &str) -> Option<&str>;       // former → current, chains resolved
       pub fn chapter(&self, id: &str) -> Option<(u8, u16)>;
       pub fn article(&self, id: &str) -> Option<&ArticleInfo>;
       pub fn resolve(&self, target: &str) -> Resolved;        // for [[…]] in bodies
       pub fn resolve_ref(&self, target: &str) -> Resolved;    // for checklist `entry` and review marks: `article:<id>` → Article, else entry → former → chapter, never Verse
    }
    ```
    `resolve` order: current entry id → former id (`former: Some(old)`, id = current) → chapter id (`kind: Chapter`, name from `books::chapter_name`) → `bible_ref::parse_ref` of the whole target, or of each `;`-separated part → `Unknown`. Names: region, place, group, person = `name`; event, lineage, journey, prophecy = `title`; territory = `label`, else its group's `name`; fulfilment = `label`, else its event's `title`, else its prophecy's `title`.
  - `pub fn research::load_research(root: &Path) -> Result<Vec<Source>>`: `<root>/<id>/meta.toml` → `ArticleMeta`; `<root>/<id>/{en,it,pt}.md` → `ArticleBody(lang)`; any other file or folder → `Stray`; hidden files ignored; paths `research/<id>/<file>`; a missing root → `Ok(vec![])`.
  - `pub fn checklist::load_checklists(root: &Path) -> Result<Vec<Source>>`: `<root>/*.csv` → `Checklist` with path `checklists/<name>.csv`; anything else (not `.csv`, a folder) → `Stray` (contract §15.2 "a file that is not `.csv`"); missing root → empty.
  - `pub fn load_all(timeline: &Path, research: &Path, checklists: &Path) -> Result<Vec<Source>>` (in `validate.rs`, exported from `lib.rs`) = `load_dir` + the two loaders, in that order.
  - `raw::ArticleMeta { id: Spanned<String>, title: Spanned<Text>, summary: Spanned<Text>, about: Spanned<Vec<String>>, refs: ScalarList, updated: Spanned<String>, sources: Sources, review: Option<Review>, reviewed_by: Option<String>, notes: Option<String> }`, `deny_unknown_fields`, camelCase. Required: `id`, `title`, `summary`, `about`, `updated`.
  - `pub(crate)`: `Parsed` (gains `articles: Vec<Loaded<raw::ArticleMeta>>`, `bodies: Vec<Body>` with `pub(crate) struct Body { pub path: String, pub article: String, pub lang: Lang, pub text: String }`, `checklists: Vec<(String /*path*/, String /*text*/)>`), `Loaded` (fields `pub(crate)`), `Src`, `parse_sources`, `line_of`, `line_starts`.
  - `validate/research.rs`: `pub(super) fn check_articles(checker: &mut Checker, parsed: &Parsed, index: &Index)`; at its end it calls `research_body::check(checker, parsed, index)` (stub: does nothing; Track R).
  - `validate/checklists.rs`: `pub(super) fn check_checklists(checker: &mut Checker, parsed: &Parsed, index: &Index)` (stub; Track K).
  - `validate()` builds `Index::build(&parsed)` after pass 1 and calls both checks at the end.
  - `Stats.articles: usize`, `Stats.checklist_items: usize` (0 until Task 16). Summary line: insert `, {articles} articles, {checklist_items} checklist items` right after `({} fulfilments)`.
  - `main.rs check`: options `--research <DIR>` and `--checklists <DIR>`, defaulting to `research` and `checklists` beside the data folder (`<DIR>/..`); it loads with `load_all`.
  - `tests/common/mod.rs`: `pub fn load_all_from(extra: &[(&str, &str)]) -> (Vec<Source>, Report)` (paths starting `research/` go to `<tmp>/research`, `checklists/` to `<tmp>/checklists`, the rest to `<tmp>/timeline`, with `BASE`), `pub fn strings(list: &[Diagnostic]) -> Vec<String>`, `pub fn has(list: &[String], text: &str) -> bool`.

- [ ] **Step 1: Write the failing tests** in `tests/research_sources.rs`

```rust
const META: &str = r#"
id = "why-607"
title = { en = "Why 607 BCE", it = "Perché il 607 a.E.V." }
summary = { en = "The date of the fall of Jerusalem.", it = "La data della caduta di Gerusalemme." }
about = ["david", "jeremiah-25"]
refs = ["Jer 25:11-12"]
updated = "2026-11-20"
"#;

#[test]
fn accepts_an_article_with_an_italian_body_only() {
   let (_, report) = load_all_from(&[("research/why-607/meta.toml", META), ("research/why-607/it.md", "Testo.\n")]);
   assert!(report.errors.is_empty(), "{:?}", strings(&report.errors));
   assert_eq!(report.stats.articles, 1);
}

#[test]
fn rejects_broken_articles() {
   let bad = META.replace("\"david\"", "\"goliath\"").replace("2026-11-20", "2026-02-30");
   let (_, report) = load_all_from(&[
      ("research/why-607/meta.toml", &bad),
      ("research/other/meta.toml", &META.replace("why-607", "other-name")),
      ("research/other/en.md", "x\n"),
      ("research/other/notes.txt", ""),
      ("research/stray.md", ""),
      ("checklists/people.xlsx", ""),
   ]);
   let errors = strings(&report.errors);
   for expected in [
      "research/why-607/meta.toml:5: unknown id `goliath` in `about`",
      "research/why-607/meta.toml:7: `updated` must be a date written YYYY-MM-DD",
      "research/why-607: an article needs at least one body: it.md, en.md or pt.md",
      "research/other/meta.toml:2: `id` must be the folder name `other`",
      "research/other/notes.txt: does not belong here",
      "research/stray.md: does not belong here",
      "checklists/people.xlsx: does not belong here",
   ] { assert!(has(&errors, expected), "{expected}\n{errors:?}"); }
}

#[test]
fn title_and_summary_need_english() {
   let meta = META.replace("en = \"Why 607 BCE\", ", "");
   let (_, report) = load_all_from(&[("research/why-607/meta.toml", &meta), ("research/why-607/it.md", "x\n")]);
   assert!(has(&strings(&report.errors), "research/why-607/meta.toml:3: `title` needs `en`"));
}

#[test]
fn about_takes_former_ids_with_a_warning() {
   // adds people/extra.toml with a person `shelomoh-test` renamed: id "solomon-2", formerIds ["shelomoh"];
   // about = ["shelomoh"]
   assert!(has(&warnings, "`about` uses the former id `shelomoh`: write `solomon-2`"));
}

#[test]
fn an_empty_about_is_a_warning() {
   assert!(has(&warnings, "article `why-607` is not about any entry (`about = []`)"));
}

#[test]
fn check_reads_the_sibling_research_folder() {
   // runs the binary: `check <tmp>/timeline`; a broken meta.toml in <tmp>/research makes it exit 1
   // and stderr contains "error: research/why-607/meta.toml:5: unknown id `goliath` in `about`"
}
```

- [ ] **Step 2: Run and see them fail.** `cargo test -p bibliamap-timeline --offline --test research_sources`. Expected: FAIL to compile (`load_all` missing).
- [ ] **Step 3: Implement** as listed. Checks in `check_articles`, at the line of the named field (folder-level findings at path `research/<id>`, line 0):
  - folder name not kebab-case → `` article folder `{folder}` is not kebab-case ``; `id` ≠ folder → `` `id` must be the folder name `{folder}` ``.
  - `title`/`summary`: the existing empty-text check; no `en` → `` `title` needs `en` `` / `` `summary` needs `en` `` (no missing-Italian warning for articles).
  - `about`: a former id → warning `` `about` uses the former id `{old}`: write `{new}` ``; not an entry, former id or chapter id → error `` unknown id `{x}` in `about` ``; repeated → error `` `{x}` is listed twice in `about` ``; empty → warning `` article `{id}` is not about any entry (`about = []`) ``.
  - `refs` → `check_refs`; `updated`: `YYYY-MM-DD`, month 1–12, day valid for the month (Gregorian leap years) → else `` `updated` must be a date written YYYY-MM-DD ``.
  - review: C1's two warnings and blank-`reviewedBy` error, with no `[defaults]`; the article counts in `Stats.checked`/`pending`.
  - no body → `an article needs at least one body: it.md, en.md or pt.md`; bodies without `meta.toml` → `` `meta.toml` is missing `` at `research/<id>`.
- [ ] **Step 4: Run the tests.** `cargo test -p bibliamap-timeline --offline`. Expected: PASS.
- [ ] **Step 5: Document.** `data-model.md` new `## Research articles` after Writings: the folder, the `meta.toml` table (the ten fields, which are required), bodies, "the Markdown accepted is in compiled-contract §7", the findings above; §5 rows. `data-model-additions.md` §3 status: "format decided in compiled-contract §7; implemented by plan 2026-12-04-timeline-compile".
- [ ] **Step 6: Verify** (four commands).

---

### Task 3: Output types, compile skeleton, manifest, CLI, test helpers

**Files:**
- Create: `src/compiled.rs`, `src/compile.rs`, `src/compile/{core,events,chapters,prophecies,people,lineages,passages,territories,simplify,journeys,research,checklists}.rs` (stubs), `src/markdown.rs` (stub), `src/mark.rs` (stub)
- Modify: `src/lib.rs`, `src/main.rs`, `crates/bibliamap-timeline/Cargo.toml` (`sha2.workspace = true`; `Cargo.lock` gains only this edge)
- Modify: `tests/common/mod.rs`; Create: `tests/common/contract.rs`, `tests/compile_foundation.rs`

**Interfaces:**
- Consumes: Task 2 (`Index`, `Lang`, `LangText`, `EntryKind`, `load_all`, `parse_sources`).
- Produces:
  - `src/compiled.rs`: one Rust type per interface of `contract.ts`, same names (Rust `Event` for `TimelineEvent`, `Manifest` for `TimelineManifest`), re-exporting `Lang`, `LangText`, `EntryKind` from `index`. Notes on the shapes the derive cannot infer:
    - `pub struct EntryMeta { confidence: Confidence, review: Review, reviewed_by: Option<String> /*skip if none*/, sources: Vec<Source>, unverified_links: u32 }`, placed as the **last** field of every entry struct with `#[serde(flatten)]`. `ArticleSummary` has `ArticleMeta` = the same without `confidence`.
    - `When`: `#[serde(untagged)] enum When { Instant(Instant), Span(Span) }`; `Instant { lo: Option<i32>, hi: Option<i32>, q: Qualifier, p: Precision, label?, chronology?, confidence?, sources?, alt?: Vec<AltDate> }`; `Span { from: Option<Instant>, to: Option<Instant>, label?, chronology?, confidence?, sources?, alt? }`; `AltDate` untagged `AltInstant | AltSpan` (no `alt`). `chronology` is `Option<Chronology>` with only `Secular` (`"secular"`).
    - `pub type VerseRange = [i32; 2]; pub type Position = [f64; 2];` `Source { cite, url?, verses?: Vec<VerseRange> }`.
    - `RefersTo`: `#[serde(tag = "target", rename_all = "lowercase")]`, variants `Event { event, at, mode, forward, label, refs, prophecy?, confidence, sources }`, `Person { person, when, at, … }`, `Period { when, regions, places, at, … }`, `Future { at, … }`.
    - `Section { verses: [u16; 2], written?: When, written_from?, writers?, writers_label: Option<Option<LangText>>, regions?, places?, place_name: Option<Option<LangText>>, refers_to: Option<Option<Vec<RefersTo>>>, confidence?, sources?, review?, reviewed_by? }`.
    - `Chapter.written: Option<When>`, `written_from: Option<WrittenFrom>`; `Book.written`, `composed: Option<When>`; `Prophecy.spoken: Option<When>`, `spoken_from: Option<SpokenFrom>`.
    - `Block`: `#[serde(tag = "type", rename_all = "lowercase")]` `Heading { level: u8, anchor, children }`, `Paragraph { children }`, `List { ordered, start: Option<u32>, items: Vec<Vec<Block>> }`, `Quote { children: Vec<Block> }`, `Table { align: Vec<Option<Align>>, head: Vec<Vec<Inline>>, rows: Vec<Vec<Vec<Inline>>> }`, `Rule`. `Inline`: `#[serde(untagged)] enum Inline { Text(String), Node(InlineNode) }`, `InlineNode` tagged `type`: `Emphasis { children }`, `Strong { children }`, `Code { text }`, `Break`, `Link { href, host, children }`, `Entry { id, kind, children }`, `Verse { refs, children }`.
    - `Manifest { format: "bibliamap-timeline", version: 3, languages: ["en","it","pt"], passage_buckets: 32, default_set: "all", sets: BTreeMap<String, SetManifest> /* keys "all", "checked" */, checklists: FileRef }`; `SetManifest { data_hash, counts: Counts, files: BTreeMap<String, FileRef> }`.
    - `ChecklistsFile { lists: Vec<ChecklistList>, counts: ChecklistCounts }`, `ChecklistList { list, counts, items }`, `ChecklistCounts { total, todo, pending, checked }`, `ChecklistItem { id, name, kind: Option<String>, first_ref: Vec<VerseRange>, other_refs: Vec<VerseRange>, what: Option<String>, needs_check: bool, entry: Option<String>, entry_kind: Option<ChecklistEntryKind>, status, reviewed_by? }` where `ChecklistEntryKind` serialises an `EntryKind` value or `"article"`.
    - `ReviewMarks { format, version, by, date, checked: Vec<String>, unchecked: Vec<String> }` with `Deserialize` and `deny_unknown_fields`.
  - `src/compile.rs`:
    ```rust
    pub type Output = BTreeMap<String, Vec<u8>>;                  // path under timeline/ → bytes
    pub fn compile(sources: &[Source]) -> Result<Output, Vec<Diagnostic>>;
    pub fn write_output(out: &Path, output: &Output) -> anyhow::Result<()>;
    pub fn bucket(id: &str) -> String;                              // "00".."1f"
    pub(crate) fn hash16(bytes: &[u8]) -> String;
    pub(crate) fn to_json<T: Serialize>(value: &T) -> Vec<u8>;
    pub(crate) struct SetFiles { pub files: BTreeMap<String, Vec<u8>>, pub bodies: BTreeMap<String, Vec<u8>>, pub counts: Counts }
    pub(crate) fn compile_set(ctx: &Context) -> Result<SetFiles, Vec<Diagnostic>>;
    ```
    `compile`: `validate(sources)`; any error → `Err(errors)`. Then `parse_sources`, `Index::build`, `compile_set(&Context::new(&parsed, &index, Set::All))`, `compile_set(&Context::new(&parsed, &index, Set::Checked))`, `checklists::checklists(&all_context)` → `checklists.json`, then `manifest.json`. Paths: `manifest.json`, `checklists.json`, `all/<p>`, `checked/<p>`. `compile_set` calls the module functions, splits people and events by effective importance (`minor` → the `-minor` file; `core.minor` = the minor ids, sorted), buckets passages, serialises; research bodies go in `bodies` (written, not listed in `files`).
  - Stubs (final signatures; tracks fill them):
    - Track A: `core::regions(ctx) -> Vec<Region>`, `core::groups(ctx) -> Vec<Group>`, `core::places(ctx) -> Vec<Place>`, `core::redirects(ctx) -> BTreeMap<String, String>`, `events::events(ctx) -> Vec<Event>`
    - Track B: `chapters::books(ctx) -> Vec<Book>`, `chapters::chapters(ctx) -> Result<Vec<Chapter>, Vec<Diagnostic>>`, `prophecies::prophecies(ctx) -> Vec<Prophecy>`
    - Track C: `people::people(ctx) -> Vec<Person>`, `lineages::lineages(ctx) -> Vec<Lineage>`, `passages::passages(ctx) -> BTreeMap<String, Vec<Passage>>`
    - Track D: `territories::territories(ctx) -> Result<Vec<Territory>, Vec<Diagnostic>>`, `journeys::journeys(ctx) -> Vec<Journey>`
    - Track R: `research::research(ctx) -> (Vec<ArticleSummary> /*bodies empty*/, BTreeMap<String /*research/<id>.<lang>.json*/, ArticleBody>)` (`compile_set` serialises the bodies, fills `bodies` with their `FileRef`s, builds `byEntry`/`entries` via `research::index(ctx, &articles) -> ResearchIndex`, a second stub); `markdown::parse(text: &str, lang: Lang, index: &Index) -> MdOutput` with `pub struct MdOutput { pub blocks: Vec<Block>, pub errors: Vec<(u64, String)>, pub warnings: Vec<(u64, String)> }`
    - Track K: `checklists::checklists(all: &Context) -> ChecklistsFile`
    - Track M: `mark::run(marks: &Path, data: &Path, research: &Path, by: Option<&str>) -> anyhow::Result<MarkReport>`, `pub struct MarkReport { pub changed: Vec<String> /* one printable line each */, pub unchanged: Vec<String> }`
  - `main.rs`: `compile [--data data/timeline] [--research <data>/../research] [--checklists <data>/../checklists] [--out frontend/public/generated/timeline]` prints diagnostics like `check`; with an error it writes nothing and exits 1; on success it prints `wrote {n} files to {out}; all: {e} entries, checked: {c} entries`. `mark-checked [--by NAME] [--data …] [--research …] <MARKS>`.
  - `write_output`: when `out` exists and holds anything other than `manifest.json`, `checklists.json`, `all/`, `checked/` → error, nothing deleted; otherwise those four are removed and every path is written, creating folders.
  - `tests/common/mod.rs`: `pub fn dataset(extra) -> tempfile::TempDir` writes like `load_all_from` and, for every book without a `writings/NN-*.toml` in `extra`, a minimal `writings/{NN:02}-{slug}.toml` = `book = N\nwritten = "1513 BCE"\n` (1–39) or `"96 CE"` (40–66); `pub fn compile_fixture(extra) -> Output` (panics printing diagnostics on `Err`); `pub fn json(output: &Output, path: &str) -> serde_json::Value`.
  - `tests/common/contract.rs`: `pub fn interfaces() -> BTreeMap<String, Vec<Key>>` parsing `frontend/src/timeline/contract.ts` (path from `CARGO_MANIFEST_DIR`): each `(export )?interface Name( extends A, B)? {` block, one member per line `name?: type;` (comments skipped), inherited members appended; `Key { name, optional, nullable }`, `nullable` = the type text has a top-level `| null`. `pub fn assert_shape(value: &Value, interface: &str)`: an object; every non-optional key present; no undeclared key; a non-nullable key never `null`. Not recursive.

- [ ] **Step 1: Write the failing tests** in `tests/compile_foundation.rs` and `compile.rs` `mod tests`

```rust
#[test]
fn bucket_matches_the_contract_vectors() {
   for (id, b) in [("abraham", "1f"), ("fall-of-jerusalem", "15"), ("jesus", "1d"), ("paul", "13"), ("babylonian-empire", "1d")] {
      assert_eq!(bibliamap_timeline::compile::bucket(id), b);
   }
}

#[test]
fn hash16_is_a_sha256_prefix() { assert_eq!(hash16(b""), "e3b0c44298fc1c14"); }

#[test]
fn a_small_dataset_compiles_to_every_file() {
   let output = compile_fixture(&[]);
   let manifest = json(&output, "manifest.json");
   assert_shape(&manifest, "TimelineManifest");
   assert_eq!((manifest["format"].as_str(), manifest["version"].as_u64(), manifest["defaultSet"].as_str()),
              (Some("bibliamap-timeline"), Some(3), Some("all")));
   for set in ["all", "checked"] {
      assert_shape(&manifest["sets"][set], "SetManifest");
      let files = manifest["sets"][set]["files"].as_object().unwrap();
      assert_eq!(files.len(), 9 + 32 + 1, "{set}");
      assert_eq!(json(&output, &format!("{set}/passages/00.json")), serde_json::json!({ "byEntry": {} }));
      for (path, file) in files {
         let bytes = &output[&format!("{set}/{path}")];
         assert_eq!((file["bytes"].as_u64(), file["hash"].as_str()), (Some(bytes.len() as u64), Some(hash16(bytes).as_str())));
         assert!(!bytes.ends_with(b"\n") && !bytes.starts_with(&[0xef, 0xbb, 0xbf]));
      }
   }
   assert_eq!(manifest["checklists"]["hash"], hash16(&output["checklists.json"]));
}

#[test] fn data_hash_is_the_hash_of_path_hash_lines() { /* recompute for each set */ }
#[test] fn compiling_twice_gives_the_same_bytes() { assert_eq!(compile_fixture(&[]), compile_fixture(&[])); }
#[test] fn an_error_writes_nothing() { /* binary `compile` on a dataset with a broken event: exit 1, `out` not created */ }
#[test] fn refuses_to_empty_a_foreign_directory() { /* out holds notes.txt → exit 1, notes.txt still there */ }
```

In `compiled.rs` `mod tests`: `Instant` without extras → `{"lo":-606,"hi":-606,"q":"exact","p":"year"}`; `Section { writers_label: Some(None), .. }` → contains `"writersLabel":null`, `None` → key absent; an entry with `EntryMeta { reviewed_by: None, .. }` ends `…,"review":"pending","sources":[],"unverifiedLinks":0}`.

- [ ] **Step 2: Run and see them fail.** `cargo test -p bibliamap-timeline --offline --test compile_foundation`. Expected: FAIL to compile.
- [ ] **Step 3: Implement** as listed. With the stubs, `core.json` holds `axis` (the zone constants), empty lists and `minor: { people: [], events: [] }`; `checklists.json` is `{"lists":[],"counts":{"total":0,"todo":0,"pending":0,"checked":0}}`.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Verify** (four commands).

---

### Task 4: `Context`, set membership, shared converters, colours, lineage paths

**Files:**
- Create: `src/compile/context.rs`
- Modify: `src/compile.rs` (`mod context; pub(crate) use context::{Context, Set, MetaLayer};`), `tests/compile_foundation.rs`

**Interfaces:**
- Consumes: Tasks 2–3.
- Produces (`pub(crate)`):
  ```rust
  #[derive(Clone, Copy, PartialEq, Eq)] pub enum Set { All, Checked }
  pub struct Context<'a> { pub parsed: &'a Parsed, pub index: &'a Index, pub set: Set, /* private: members, colours, paths */ }
  pub struct Links { pub dropped: u32 }                         // one per entry being built
  impl<'a> Context<'a> {
     pub fn new(parsed: &'a Parsed, index: &'a Index, set: Set) -> Self;
     pub fn has(&self, id: &str) -> bool;                      // entry in this set (regions: always); `article:<id>` for articles
     pub fn list(&self, ids: impl IntoIterator<Item = &'a str>, links: &mut Links) -> Vec<String>;   // drops absent items, +1 each
     pub fn optional(&self, id: Option<&'a str>, links: &mut Links) -> Option<String>;            // absent → None, +1
     pub fn sub<T>(&self, target: &str, links: &mut Links, keep: impl FnOnce() -> T) -> Option<T>; // a sub-record: absent → None, +1
     pub fn effective_review(&self, chain: &[MetaLayer]) -> (Review, Option<String>);
     pub fn meta(&self, chain: &[MetaLayer], links: &Links) -> EntryMeta;          // unverified_links = links.dropped in Checked, 0 in All
     pub fn sub_meta(&self, chain: &[MetaLayer]) -> (Confidence, Vec<compiled::Source>);
     pub fn text(&self, text: &raw::Text) -> LangText;
     pub fn refs(&self, refs: &ScalarList) -> Vec<VerseRange>;
     pub fn sources(&self, sources: &raw::Sources) -> Vec<compiled::Source>;
     pub fn when(&self, when: &raw::When) -> compiled::When;
     pub fn instant(&self, when: &raw::When) -> Option<compiled::Instant>;
     pub fn where_(&self, regions: &ScalarList, places: &ScalarList, links: &mut Links) -> (Vec<String>, Vec<String>);
     pub fn top_region(&self, region: &str) -> &'a str;
     pub fn region_color(&self, id: &str) -> PaletteKey;  pub fn group_color(&self, id: &str) -> PaletteKey;  pub fn journey_color(&self, id: &str) -> PaletteKey;
     pub fn lineage_path(&self, id: &str) -> Option<&[String]>;        // computed over the members of this set
     pub fn territories_of(&self, group: &str) -> Vec<&'a raw::Territory>; // members, by start year (open start first), then file order
     pub fn leg_travellers<'b>(&self, journey: &'b raw::Journey, leg: &'b raw::Leg) -> &'b ScalarList;
     pub fn fulfilment_people_groups(&self, f: &raw::Fulfilment) -> (Vec<&'a str>, Vec<&'a str>); // given first, then the event's, no repeats (unfiltered)
     pub fn person_order(&self, id: &str) -> usize;
  }
  pub struct MetaLayer<'a> { pub confidence: Option<Confidence>, pub sources: &'a raw::Sources, pub review: Option<Review>, pub reviewed_by: Option<&'a str> }
  impl<'a> MetaLayer<'a> { pub fn defaults(d: &'a raw::Defaults) -> Self; }
  pub fn person_color(roles: &[raw::PersonRole]) -> PersonColor;
  pub fn zone(year: i32) -> ZoneId;
  ```
  - `when`: `q`/`p` from `date::Instant`; `label` → `LangText`; `chronology` only when `secular`; `confidence?`/`sources?` only when the date table has its own; `alt` from `alternatives`, converted the same way without `alt`; a span's `from`/`to` keep their own extras and `alt`; `notes` dropped. `sources`: `verses` = `parse_ref(cite)` when the whole `cite` parses, else omitted.
  - `meta`: chain innermost first, `[defaults]` last. `confidence` = first set, else `unverified`; `sources` = first non-empty, else `[]`; `review` = first set, else `pending`; `reviewed_by` = first set, kept only when `review` is `checked`.
  - **Membership** (contract §15.1), computed in `new`. `All`: every entry and article. `Checked`: regions always; places, groups, territories, people, lineages, events, journeys, prophecies, articles when their effective review is `checked`; a fulfilment when its effective review (fulfilment → prophecy → `[defaults]`) is `checked` and its prophecy is a member. Then, to a fixed point, an entry leaves the set when a **required** link is absent: `Territory.group`; a journey leg's `from` or `to`; a lineage's `from`, `to`, or no path over member people (computed with the rule below); `Fulfilment.event` when set. Books and chapters are not entries of this filter (Task 5 handles them).
  - **Lineage path** (contract §8): start at `to`, go up to each `through` in reverse order and finally to `from`; each step is a breadth-first search over `parents` then `ancestors` links of member people, neighbours in the order the links are written, so the first shortest chain found wins; the list is reversed to read from the ancestor down. `None` when a step has no chain.
  - **Colours** (contract §8, over members): regions — own `color`, else the parent's effective colour; top-level regions without one take, in file order, the palette keys no top-level region chose, in palette order, then continue cycling `c1`…`c12`. Groups — own, else the parent's effective colour (parent a member), else the same assignment over the groups that have neither, file order, with "chosen" = every own group colour. Journeys — own, else the same scheme over journeys. `person_color`: the table in Global Constraints.
  - `zone`: `main` for `year <= 100`, `gap` for `100 < year < 1870`, `modern` for `year >= 1870`.

- [ ] **Step 1: Write the failing tests** in `context.rs` `mod tests` (a helper `fn with_ctx(files: &[(&str, FileKind, &str)], set: Set, f: impl FnOnce(&Context))` over `parse_sources`) and in `tests/compile_foundation.rs`

```rust
#[test] fn region_colours_follow_the_contract() { /* top a (own c2), b, c, child b1 of b → a c2, b c1, c c3, b1 c1 */ }
#[test] fn colours_cycle_after_the_palette() { /* 13 uncoloured top regions → the 13th is c1 */ }
#[test] fn group_takes_its_parents_colour() { … }
#[test] fn meta_falls_back_to_defaults() {
   // [defaults] confidence medium, review checked, reviewedBy "owner"; entry sets sources only
   // → confidence medium, review checked, reviewedBy Some("owner"), the entry's sources, unverifiedLinks 0
}
#[test] fn reviewed_by_is_dropped_when_pending() { … }
#[test] fn source_verses_only_for_a_whole_reference() { /* "Jer 25:1" → [[24025001,24025001]]; "it-1 p. 460" → no key */ }
#[test] fn dates_keep_label_alternatives_and_own_sources() {
   // { year = "607 BCE", alternatives = [{ year = "587 BCE", chronology = "secular", notes = "x" }] } →
   // {"lo":-606,"hi":-606,"q":"exact","p":"year","alt":[{"lo":-586,"hi":-586,"q":"exact","p":"year","chronology":"secular"}]}
}
#[test] fn zones() { assert_eq!([zone(-4025), zone(100), zone(101), zone(1869), zone(1870), zone(2100)], [Main, Main, Gap, Gap, Modern, Modern]); }
#[test] fn lineage_path_takes_the_first_shortest_chain() { /* tests/everything.rs data → ["david","solomon","valley-heir","valley-scribe"] */ }

// tests/compile_foundation.rs, through `Context` exposed for tests via a `#[doc(hidden)] pub fn membership(sources, set) -> BTreeSet<String>` in compile.rs
#[test]
fn checked_membership_follows_the_link_rule() {
   // david checked; solomon pending (parents david); rehoboam checked (parents solomon);
   // group kingdom-of-judah pending; territory of that group checked;
   // prophecy checked with fulfilment f1 checked (event pending) and f2 checked (when only);
   // journey checked whose leg goes to a pending place
   // checked members: david, rehoboam, the prophecy, f2; not: solomon, the territory, f1, the journey
}
```

- [ ] **Step 2: Fail.** - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.** - [ ] **Step 5: Verify** (four commands).

---

### Task 5: The chapter cascade, per set

**Files:** Create `src/compile/cascade.rs`; modify `src/compile.rs` (`mod cascade;`), `tests/compile_foundation.rs`

**Interfaces:**
- Consumes: Task 4.
- Produces:
  ```rust
  pub struct ResolvedBook<'a> { pub book: u8, pub file: Option<&'a raw::WritingFile>, pub checked: bool, pub chain: Vec<MetaLayer<'a>> /* book → [defaults] */, pub blank: bool }
  pub struct ResolvedChapter<'a> {
     pub book: u8, pub chapter: u16, pub id: String,
     pub written: Option<(compiled::When, WrittenFrom)>,
     pub writers: Vec<&'a str>, pub writers_label: Option<&'a raw::Text>,
     pub place: Option<&'a raw::WritingPlace>,
     pub refers_to: Option<Vec<RawItem<'a>>>,
     pub meta: Vec<MetaLayer<'a>>,     // the chapter's effective chain (below)
     pub checked: bool, pub blank: bool,
     pub sections: Vec<ResolvedSection<'a>>,   // verse order, fully resolved
  }
  pub struct ResolvedSection<'a> { pub verses: (u16, u16), pub checked: bool, /* same fields as the chapter */ }
  pub struct RawItem<'a> { pub item: &'a raw::RefersTo, pub chain: Vec<MetaLayer<'a>> }   // item → its override or book → [defaults]
  pub fn books<'a>(ctx: &Context<'a>) -> Vec<ResolvedBook<'a>>;          // 66
  pub fn chapters<'a>(ctx: &Context<'a>) -> Vec<ResolvedChapter<'a>>;    // 1,189, canonical order
  ```
  - Cascade (data-model "Resolving a chapter"): book-level keys, then every covering override without `verses`, in file order, field by field. `written` = the last override `written` (`Chapter`), else the book's `composed` as a `between` instant `{ lo: from.lo, hi: to.hi, q: between, p: year }` (`Composed`), else the book's `written` (`Book`), else `None`.
  - Chapter metadata, per field (`confidence`, `sources`, `review`, `reviewedBy`): the book's effective value, replaced by each covering override that sets that field, in file order. (Values *inside* an override — its writers, its date, its refersTo items — fall back to the override, then `[defaults]`, as the validator does.)
  - `Set::Checked`: `blank = !checked` for books and chapters. A blank chapter has no sections; a checked chapter drops its sections that are not `checked` (Task 8 counts them).

- [ ] **Step 1: Failing tests** in `tests/compile_foundation.rs` (a Psalms file like data-model's example: override 1 `chapters = ["3-9", "11-32"]`, writers `david`, `confidence = "high"`, `written` between 1107 and 1037 BCE; override 2 `chapters = 3`, `refersTo = []`, `written` between 1070 and 1037 BCE; book `composed = "1513 BCE - c. 460 BCE"`, `written = "c. 460 BCE"`; a section `chapters = 1`, `verses = "1-3"`): `chapter_three_takes_both_overrides` (lo −1069, hi −1036, `Chapter`, writers `["david"]`, refersTo `Some([])`, confidence high), `an_undated_chapter_falls_back_to_composed_then_book` (Ps 10: `{lo: -1512, hi: -459, q: between}`, `Composed`), `every_chapter_is_resolved` (1,189), `a_review_only_override_marks_one_chapter` (an override `chapters = 2`, `review = "checked"`, `reviewedBy = "owner"` → chapter 2 checked, chapter 1 pending, chapter 2's confidence still the book's), `blank_in_checked_when_pending`.
- [ ] **Step 2: Fail.** - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.** - [ ] **Step 5: Verify.**

**End of Sprint 0.** The PM commits and creates one worktree per track from this commit.

---

## Track A — core

### Task 6: Regions, groups, places, redirects (`core.json`)

**Files:** `src/compile/core.rs`; Create `tests/compile_core.rs`

**Interfaces:** Consumes `Context`. Produces the bodies of `core::regions`, `core::groups`, `core::places`, `core::redirects`.

Rules (§6.1, §8, §15.1): regions — all, file order; `top` = root of the `parent` chain; `color` = `region_color`; `lat`/`lon` both or `null`. Groups and places — members, file order. Group: `kind`, `scope`/`importance` effective, `parent` via `optional`, `when` or `null`, where, `color`, `territories` = ids of `territories_of`, `refs`, `tags`. Place: `region`, `lat`/`lon`, `when`, `ended` (a string → `{ "event": id }`, through `optional`, absent → `ended: null`, counted; a table → `{ "text": LangText }`), `today` → `{ name: LangText | null, state | null }` or `null`, `importance` (default `normal`), `refs`. `redirects`: each `formerIds` value of a member → its current id.

- [ ] **Step 1: Failing tests:** `regions_have_top_and_colour`, `group_lists_its_territories_by_start_year`, `place_ended_is_an_event_or_a_text`, `redirects_map_former_ids` (`core.redirects.shelomoh == "solomon-2"`), `checked_core_keeps_every_region_and_only_checked_groups`, `checked_place_loses_a_pending_ended_event` (`ended: null`, `unverifiedLinks: 1`); every row through `assert_shape(…, "Region" | "Group" | "Place")`.
- [ ] **Step 2: Fail.** `cargo test -p bibliamap-timeline --offline --test compile_core`. - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.** - [ ] **Step 5: Verify.**

### Task 7: Events (`events.json`, `events-minor.json`)

**Files:** `src/compile/events.rs`, `tests/compile_core.rs`

Rules (§6.2, §8): members, file order; `kind`; `short` on eras, else `null`; `scope`/`importance` effective (`[defaults].scope` counts); `when`; where; `people`, `groups` via `list`; `partOf` via `optional`; `parts` = member events whose `partOf` is this id, file order (derived, not counted); `color` = colour of the first remaining group for a `world` event with groups, else `region_color(top_region(regions[0]))`, else `null`; `refs`, `tags`; meta with the dropped count.

- [ ] **Step 1: Failing tests:** `event_colour_comes_from_the_land`, `world_event_takes_its_first_groups_colour`, `era_has_short_and_event_has_null`, `parts_in_file_order`, `minor_events_go_to_the_minor_file` (in `core.minor.events`, in `events-minor.json`, not in `events.json`), `checked_event_drops_pending_people_and_counts_them`; `assert_shape(e, "TimelineEvent")`.
- [ ] **Step 2: Fail.** - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.** - [ ] **Step 5: Verify.**

---

## Track B — writings

### Task 8: Books and chapters (`core.json` books, `chapters.json`)

**Files:** `src/compile/chapters.rs`; Create `tests/compile_chapters.rs`

**Interfaces:**
- Consumes: `cascade::{books, chapters}`, `Context`.
- Produces: `chapters::books`, `chapters::chapters`, and `pub(super) fn prophecy_chapters(ctx: &Context, prophecy: &raw::Prophecy) -> Vec<String>` (chapter ids covered by `refs`: a range covers each chapter from its start chapter to its end chapter; a whole-chapter id covers that chapter; in order, no repeats), used by Task 9.

Rules (§6.1 Book, §6.4, §8, §15.1): Book `name` = `{ en, it }` from `books::book_name`; `slug`; `chapters`; `written`, `composed`; `writers` (`list`); `writersLabel`; where and `placeName` from the writing `place`; `refersTo` (book-level items, no prophecy tag); meta. A blank book: the §15.1 values, `unverifiedLinks 0`. Chapter: `id`, `book`, `chapter`, `written`/`writtenFrom`, `writers`, `writersLabel`, where, `placeName`, `refersTo`, `prophecies` = member prophecies whose `prophecy_chapters` contain it, file order; `sections`; meta. In `Set::All`, a chapter with no `written` is an error `` {Book} {n} has no date: give the book `written` `` at `writings/NN-slug.toml` (or `writings`, line 0, when the book has no file). A blank chapter: the §15.1 values, `prophecies` kept, `unverifiedLinks 0`. A dropped pending section counts 1.
RefersTo item → `RefersTo`: a plain string is an event; an item whose `event`/`person` is absent is dropped and counted (`sub`); `at` = the event's `when` | the person item's `when` | for a person item without `when`, `Span { from: born, to: died }` with the person's exported instants (`null` if both unknown) | the period's `when` | `null` for future; `forward` (§8): S from the target start, W from the chapter's or the section's `written` (`lo`,`hi` of an instant; `from.lo`, `to.hi` of a span; `null` side when open), `true` if `S.lo > W.hi`, `false` if `S.hi <= W.lo`, else `null`; `future` → `true`; `prophecy?` = the first member prophecy in file order whose `prophecy_chapters` contain this chapter and one of whose member fulfilments has `event` equal to the item's event; `mode`; `label`; `refs` as written; `confidence`/`sources` from the item chain. Sections: only keys whose resolved value differs from the chapter's (compare serialised values), using `Option<Option<_>>` for the three nullable ones.

- [ ] **Step 1: Failing tests:** `all_1189_chapters_in_canonical_order` (`genesis-1` first, `revelation-22` last), `chapter_shape_matches_the_contract` (`assert_shape(c, "Chapter")`, refersTo items by `target` against `RefersToEvent`/`RefersToPerson`/`RefersToPeriod`/`RefersToFuture`), `forward_compares_bounds` (written 625 BCE: event 607 BCE → `true`; 1513 BCE → `false`; `between 630 and 600 BCE` → `null`), `person_item_without_when_lands_on_the_life`, `refers_to_absent_empty_and_list_stay_distinct`, `item_gets_the_prophecy_tag`, `section_carries_only_what_differs`, `a_book_with_no_date_stops_the_compile`, `pending_book_and_chapter_are_blank_in_checked` (`written`, `writtenFrom`, `refersTo` `null`, `sections []`, `unverifiedLinks 0`), `book_names_have_italian`.
- [ ] **Step 2: Fail.** - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.** - [ ] **Step 5: Verify.**

### Task 9: Prophecies and fulfilments (`prophecies.json`)

**Files:** `src/compile/prophecies.rs`, `tests/compile_chapters.rs`

Rules (§6.5, §8, §15.1): members, file order. `chapters` = `prophecy_chapters`; `spoken` = own (`"prophecy"`), else the resolved `written`/`writtenFrom` of `chapters[0]` in this set (so `null`/`null` when that chapter is blank); `by` via `list`; where; `importance`, `tags`; `fulfilments` = member fulfilments, file order: `kind`; `event`; `when` = the event's `when` when `event` is set, else own `when`, else `null` (future); `future`; `order` (future only, else `null`); `zone` = `zone` of the start year (`from.lo` of a span, else `lo`; the end year when the start is open), `"future"` for a future one; `zoneEnd` = zone of the end year (`to.hi`, else `hi`) when it differs, else `null`; `beforeWriting` = `kind == type` and end year `<` the start year of `spoken` (`false` when unknown or `spoken` is `null`); `extends` via `optional`; `extendedBy` = member fulfilments extending it (derived); `label`; `people`/`groups` = `fulfilment_people_groups` through `list`; where = given, then the event's regions and places, no repeats; `refs`; meta chain fulfilment → prophecy → `[defaults]`.

- [ ] **Step 1: Failing tests:** `chapters_come_from_refs` (`["Dan 4:10-17", "Dan 4:20-26"]` → `["daniel-4"]`; `"Jer 25:1-26:3"` → `["jeremiah-25","jeremiah-26"]`), `spoken_falls_back_to_the_first_chapter` (`spokenFrom "book"`), `gentile_times_run_from_main_to_modern` (`"607 BCE - 1914 CE"` → `zone "main"`, `zoneEnd "modern"`), `future_fulfilment_is_in_the_future_zone`, `event_fulfilment_copies_the_date_and_people`, `extended_by_reverses_extends`, `a_type_before_the_prophecy_is_marked`, `spoken_is_null_in_checked_when_its_chapter_is_blank`; `assert_shape(…, "Prophecy" | "Fulfilment")`.
- [ ] **Step 2: Fail.** - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.** - [ ] **Step 5: Verify.**

---

## Track C — people

### Task 10: People and lineages (`people.json`, `people-minor.json`, `core.json` lineages)

**Files:** `src/compile/people.rs`, `src/compile/lineages.rs`; Create `tests/compile_people.rs`

**Interfaces:** Consumes `Context` (incl. `lineage_path`, `person_color`, `leg_travellers`), `cascade::chapters`. Produces `people::people`, `lineages::lineages`.

Rules (§6.3, §8, §15.1): members, file order. `sex` or `null`; `roles` as written; `color` from `roles[0]`; `born`/`died`; `periods` = written periods in source order (`role` default `lived`, `of` via `optional`, `label`, `journey: null`, item chain period → person → `[defaults]`; a period whose places are all absent and that has no region is dropped and counted), then one derived period per member journey and traveller (travellers = the journey's remaining `people`, then leg-only people, in order; one on no leg gets none): `role "travelled"`, `of null`, `label` = journey title, `journey` = id, `places` = `from`/`to` of that traveller's legs in order, no repeats, `regions` from them; `when` = the leg's `when` for one leg; else a span from the first leg's start instant to the last leg's end instant (only `lo`, `hi`, `q`, `p`) when all those legs have a `when`; else the journey's `when`; journey's confidence and sources. `parents`, `ancestors`, `relations` (`label` or `null`, item chain) — each a sub-record dropped when its person is absent; `children`, `descendants`, `relatedFrom` = reverses over members, person file order, with `kind` and `label`; `spouses` = union of both sides over members, person file order (a written spouse that is absent counts); `groups` via `list`; `tags`, `refs`; `writings` = book numbers where the person is a writer at book, chapter or section level in this set's resolved data, ascending; `region` = the first written region, else `regions[0]` of the longest period (length `to.hi − from.lo` when both known, else 0; ties → earlier), else the first region of the first chapter (canonical order) the person wrote, else `null`; `lineages` = member lineages whose path contains the person. Lineage: `title`, `from`, `to`, `through` as written, `path` = `lineage_path`, `refs`, meta.

- [ ] **Step 1: Failing tests:** `person_shape_and_colour` (`["king","prophet"]` → `"c3"`; none → `"neutral"`), `children_reverse_parents_with_the_label`, `spouses_are_symmetric`, `related_from_reverses_relations`, `home_region_is_the_longest_period`, `writer_gets_writings_and_a_region`, `journey_adds_a_travelled_period`, `lineage_lists_its_path_and_people_list_their_lineages`, `minor_people_go_to_the_minor_file`, `checked_person_loses_a_pending_parent_and_counts_it` (`parents []`, `unverifiedLinks 1`; the parent's id appears nowhere in `checked/people*.json`); `assert_shape` on `Person`, `Period`, `ParentLink`, `AncestorLink`, `KinLink`, `Relation`, `RelatedFrom`, `Lineage`.
- [ ] **Step 2: Fail.** - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.** - [ ] **Step 5: Verify.**

### Task 11: Passages (`passages/<bb>.json`)

**Files:** `src/compile/passages.rs`, `tests/compile_people.rs`

Rules (§6.8, §8; built only from this set's data): for every member person, event and group — `refs`: one `narrates` passage with all `refs` (none when empty), label `null`, the entry's confidence and sources; `passage` (people, events): one per item, `mode` default `narrates`, item chain; `refersTo`: one per item of a non-blank chapter or section whose target is this person (`person` items) or event (`event` items): mode = item mode or `narrates`, refs = item refs, else the whole chapter `[BBCCC000, BBCCC000]`, else for a section item the section's verse range; `chapter` = chapter id; label = item label; `prophecy`: for each member fulfilment, `foretells` with the prophecy's `refs`, `prophecy` and `fulfilment` set, label = fulfilment `label`, the fulfilment's confidence and sources, given to its event, each of its people and each of its groups (members only); `writer` (people): `wrote`, one passage per run of consecutive chapters of one book the person wrote with equal effective confidence and sources (`[[BBC₁000, BBC₂000]]`), plus one per section the person wrote inside a chapter they did not (the section's verse range). Identical items kept once. Order: `mode` (`narrates`, `speaks`, `recalls`, `foretells`, `wrote`), `refs[0][0]`, `from` (`refs`, `passage`, `refersTo`, `prophecy`, `writer`), then gathering order (stable).

- [ ] **Step 1: Failing tests:** `passages_land_in_the_right_bucket` (`abraham` → `all/passages/1f.json`), `passage_order_follows_the_contract`, `a_whole_chapter_refers_to_gives_the_chapter`, `moses_wrote_runs_are_merged` (books 1–5 by `moses` → five `wrote` passages, the first `[[1001000, 1050000]]`), `fulfilment_people_get_foretells`, `identical_passages_are_kept_once`, `checked_passages_come_only_from_checked_data`; `assert_shape(p, "Passage")`.
- [ ] **Step 2: Fail.** - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.** - [ ] **Step 5: Verify.**

---

## Track D — map

### Task 12: Territories (`territories.json`)

**Files:** `src/compile/territories.rs`, `src/compile/simplify.rs`; Create `tests/compile_map.rs`

**Interfaces:** Produces `territories::territories`; in `simplify.rs` `pub(super) fn ring(points: &[[f64; 2]]) -> Vec<[f64; 2]>` (simplify + round), `pub(super) fn douglas_peucker(points: &[[f64; 2]], tolerance: f64) -> Vec<[f64; 2]>`, `pub(super) fn signed_area(ring: &[[f64; 2]]) -> f64`.

Per ring: drop a closing position equal to the first; with 4 or more distinct positions, run Douglas–Peucker (planar degrees, perpendicular distance to the segment, tolerance 0.005) on the closed path split at position 0 and at the position farthest from it, both split points kept; if fewer than 4 distinct positions remain, keep the ring unsimplified. Round to 3 decimals, `-0.0` → `0.0`, drop consecutive duplicates and a last position equal to the first. A hole with fewer than 3 distinct positions after rounding is dropped; an outer ring with fewer than 3 is an error `` territory `{id}`: outline too small to keep at 3 decimals ``. Outer ring counter-clockwise (positive signed area), holes clockwise. `bbox` over the result. Inline `points` = one polygon of one ring; shape files via `geo::parse_shape` of the `Shape` source. Order: groups' file order, then start year (open first), then file order. `name` = `label`, else the group's name; `within` via `list`; `divisions` = member territories whose `within` contains it (derived); `importance` (default `normal`); `color` = `group_color`.

- [ ] **Step 1: Failing tests:** unit `drops_points_within_tolerance`, `a_triangle_is_kept_as_written`, `rings_are_wound_by_rfc_7946`, `a_collapsed_hole_is_dropped`; integration `territory_from_a_shape_file` (`tests/everything.rs` data: `judah-border` polygons `[[[35,31.5],[35.5,31.5],[35.5,32],[35,32]]]`, bbox `[35,31.5,35.5,32]`, `divisions ["valley-allotment"]`), `territories_ordered_by_group_then_start`, `assert_shape(t, "Territory")`.
- [ ] **Step 2: Fail.** - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.** - [ ] **Step 5: Verify.**

### Task 13: Journeys (`journeys.json`)

**Files:** `src/compile/journeys.rs`, `tests/compile_map.rs`

Rules (§6.7, §8): members, file order; `people` via `list`; `when`; `color` = `journey_color`; `importance`; `stops` = `legs[0].from`, then each leg's `to`; legs: `from`, `to`, `by`, `when` or `null`, `days` or `null`, `people` = `leg_travellers` through `list`, `via` via `list`, `route` = `{ points, confidence, sources }` (chain route → leg → journey → `[defaults]`) or `null`, `path` = `from`, then the route points, else the coordinates of `via` places that have them, then `to` (`null` when `from` or `to` has no coordinates), `supposed` = route set and path not `null`, `distanceKm` = haversine over `path`, rounded (`null` with `path`), `refs`, `label`, confidence and sources (chain leg → journey → `[defaults]`); journey `distanceKm` = sum of the rounded leg values, `null` if any is `null`; `refs`; meta.

- [ ] **Step 1: Failing tests:** `visit_to_the_fords` (`stops ["jerusalem","upper-ford","lower-ford"]`; leg 0 `supposed true` with path jerusalem → `[35.24,31.79]` → upper-ford; distances equal to a haversine computed in the test, rounded; the total is their sum), `a_leg_to_a_place_without_coordinates_has_no_path`, `leg_people_apply_to_that_leg_only`; `assert_shape` on `Journey`, `Leg`, `Route`.
- [ ] **Step 2: Fail.** - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.** - [ ] **Step 5: Verify.**

---

## Track R — research

### Task 14: The strict Markdown subset, and body checks in `check`

**Files:** `src/markdown.rs`, `src/validate/research_body.rs`; Create `tests/research.rs`

**Interfaces:**
- Consumes: `Index::resolve`, `compiled::{Block, Inline, InlineNode, Align}`, `Lang`.
- Produces: `markdown::parse` (stub signature from Task 3; lines 1-based in the body file); `research_body::check(checker, parsed, index)` reports each `(line, message)` at `research/<id>/<lang>.md:<line>`.

Grammar (contract §7; anything else is an error at its line):
- Input: a leading BOM skipped; `\r\n` read as `\n`; a tab in leading whitespace → `use spaces, not tabs, to indent`; nothing but whitespace → `the body is empty`.
- Blocks, separated by blank lines. ATX heading: 1–6 `#` then a space; closing `#`s dropped; `#` → `` `#` is the article title, which comes from meta.toml: start at `##` ``; 5–6 `#` → level 4. Paragraph: consecutive non-blank lines; an ATX heading, `>`, `- `, `N. `, a `---` line or a table start interrupts it. Rule: a line of three or more `-` only, after a blank line or at the start; directly under text → `` put a blank line before `---` (a line under text would make a heading) ``; `***`, `___`, `===` lines → `` use `---` for a rule ``. Lists: `- ` (unordered) or `N. ` (ordered, `start` = the first N); `* `, `+ `, `N) ` → `` use `-` or `1.` for lists ``; continuation lines and nested blocks indented to the item's content column; each item is `Vec<Block>`; a change of marker kind ends the list. Quote: lines starting `>` (one optional space dropped), parsed again as blocks; a line without `>` ends it. Table: a row with `|` followed by a delimiter row of `-` with optional `:` per cell; outer pipes optional; `\|` is a literal pipe inside a cell; a body row with more cells than the head → `table row has {n} cells, the header has {m}`, fewer → padded with empty cells. Errors: a fence (```` ``` ````, `~~~`) or 4-space indented code outside a list → `code blocks are not allowed`; a line starting `<` + letter, `/`, `!` or `?` → `raw HTML is not allowed`; `[x]: …` → `link reference definitions are not allowed`; `[^` anywhere → `footnotes are not allowed`.
- Inlines: backslash escapes of ASCII punctuation; code spans (equal backtick runs); `**`/`__` strong, `*`/`_` emphasis (opener followed by non-space, closer preceded by non-space; `_` inside a word literal; unmatched delimiters stay text); two trailing spaces or a trailing `\` → `break`, other line ends → one space; `[text](https://…)` → `link`, `host` = authority up to `/`, `?`, `#` or `:`, lowercased; another scheme or a relative URL → `` links must start with `https://` ``; an authority with `@` or a link title → `link not allowed: {url}`; `![` → `images are not allowed`; `<` + letter/`/`/`!`/`?` → raw HTML error; `[[target]]`/`[[target|text]]` → `Index::resolve`: `Entry` → `entry` (children `[text]`, else `[name.get(lang)]`), plus warning `` `{old}` was renamed: write `[[{new}]]` `` when `former` is set; `Verse(refs)` → `verse` (children `[text]` or `[target]`); `Article`/`Unknown` → `` `[[{target}]]` is neither an entry id, a chapter id nor a Bible reference ``; `[[…]]` inside link text → `an entry link cannot sit inside a link`. Adjacent strings merge.
- `anchor`: the heading's plain text lowercased; `à á â ä ã å`→a, `è é ê ë`→e, `ì í î ï`→i, `ò ó ô ö õ`→o, `ù ú û ü`→u, `ç`→c, `ñ`→n; each run of other characters outside `[a-z0-9]` → `-`; trimmed of `-`; empty → `section`; repeats get `-2`, `-3`… in document order.

- [ ] **Step 1: Failing tests** in `markdown.rs` `mod tests` (assertions on `serde_json::to_value(&out.blocks)`):

```rust
#[test] fn headings_get_unique_anchors() { /* "## Perché 607\n\n## Perché 607\n" → "perche-607", "perche-607-2" */ }
#[test] fn entry_and_verse_links() {
   // "Vedi [[david]] e [[Ger 25:11-12]] e [[jeremiah-25|il capitolo]].\n" (lang It) →
   // ["Vedi ", {"type":"entry","id":"david","kind":"person","children":["Davide"]}, " e ",
   //  {"type":"verse","refs":[[24025011,24025012]],"children":["Ger 25:11-12"]}, " e ",
   //  {"type":"entry","id":"jeremiah-25","kind":"chapter","children":["il capitolo"]}, "."]
}
#[test] fn a_former_id_link_is_redirected_with_a_warning() { … }
#[test] fn https_links_keep_their_host() { /* https://wol.jw.org/it/wol/d/r6/lp-i/1200001 → "wol.jw.org" */ }
#[test] fn rejects_everything_outside_the_subset() {
   for (body, message) in [("# T\n", "start at `##`"), ("<b>x</b>\n", "raw HTML"), ("![a](https://x.org/a.png)\n", "images"),
      ("[a](http://x.org)\n", "`https://`"), ("```\nx\n```\n", "code blocks"), ("x[^1]\n", "footnotes"),
      ("[[nobody]]\n", "neither an entry id"), ("* a\n", "use `-` or `1.`"), ("text\n---\n", "blank line before `---`")] {
      assert!(parse(body, Lang::It, &index).errors.iter().any(|(_, m)| m.contains(message)), "{body}");
   }
}
#[test] fn lists_quotes_tables_and_rules() { /* the exact block JSON of a small document holding each */ }
#[test] fn errors_carry_the_line() { /* "ok\n\nok\n\n<div>\n" → line 5 */ }
```

and in `tests/research.rs`: `a_broken_body_is_reported_by_check_with_file_and_line` (binary `check`: stderr contains `error: research/why-607/it.md:3: raw HTML is not allowed`).
- [ ] **Step 2: Fail.** - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.** - [ ] **Step 5: Verify.**

### Task 15: Research output (`research/index.json`, bodies)

**Files:** `src/compile/research.rs`, `tests/research.rs`

Rules (§7, §15.1): member articles; `articles` by `updated` descending, then id ascending; summary: `id`, `title`, `summary`, `about` (current ids, `list`), `refs`, `updated`, `bodies` (filled by `compile_set`), `review`, `reviewedBy?`, `sources`, `unverifiedLinks`; `byEntry`: id → article ids in `articles` order; `entries`: every id in a member's `about` → `{ kind, name }`. Body `research/<id>.<lang>.json` = `{ id, lang, blocks }` from `markdown::parse`; in `Set::Checked` an `entry` inline whose id is not a member is replaced by its children (spliced) and counts on the article.

- [ ] **Step 1: Failing tests:** `index_lists_articles_newest_first`, `by_entry_and_entries` (`entries["jeremiah-25"] == {"kind":"chapter","name":{"en":"Jeremiah 25","it":"Geremia 25"}}`), `bodies_are_listed_with_hash_and_bytes` (and absent from the manifest), `checked_index_holds_only_checked_articles`, `pending_entry_link_becomes_text_in_checked` (`unverifiedLinks 1`); `assert_shape` on `ResearchIndex`, `ArticleSummary`, `ResearchEntryRef`, `ArticleBody`.
- [ ] **Step 2: Fail.** - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.** - [ ] **Step 5: Verify.**

---

## Track K — checklists

### Task 16: Checklists: reading, checking, `checklists.json`

**Files:** `src/checklist/csv.rs`, `src/validate/checklists.rs`, `src/compile/checklists.rs`; Create `tests/checklists.rs`; `docs/timeline/data-model.md` new section "Checklists" (only that section)

**Interfaces:**
- Produces (in `checklist/csv.rs`):
  ```rust
  pub struct Record { pub line: u64, pub cells: Vec<String> }
  pub fn read(text: &str) -> Result<Vec<Record>, (u64, String)>;          // RFC 4180
  pub struct Row { pub line: u64, pub id: String, pub name_en: String, pub name_it: String, pub name_pt: String, pub kind: String,
     pub first_ref: String, pub other_refs: Vec<String>, pub what: String, pub needs_check: String, pub entry: String }
  pub const HEADER: &str = "id,name_en,name_it,name_pt,kind,first_ref,other_refs,what,needs_check,entry";
  pub fn rows(text: &str) -> (Vec<Row>, Vec<(u64, String)>);
  ```
  `read`: `,` between fields, `\n` or `\r\n` between records; a quoted field holds `,`, line breaks and `""`; a quote inside an unquoted field or text after a closing quote → `malformed quotes`; an unterminated quote → error at its opening line; `line` = the record's first line; the final newline optional; BOM skipped. `rows`: the first record must equal `HEADER` (else line 1 `` header must be `{HEADER}` ``); each record has 10 cells (`row has {n} cells, expected 10`); a record of one empty cell is skipped; `other_refs` split on `;`, trimmed, empty pieces dropped.
- Checks (`check_checklists`, at `checklists/<list>.csv:<line>`), contract §15.2: list name (file stem) not kebab-case → error at line 0; header; cell count; quotes; `id` not kebab-case → `` `{id}` is not kebab-case ``; repeated `id` → `` `{id}` is already listed at line {n} ``; empty `name_en` → `` `name_en` is empty ``; `first_ref` or an `other_refs` item that does not parse → `bad Bible reference: {message}`; `needs_check` other than `yes` or empty → `` `needs_check` is `yes` or empty ``; `entry` through `Index::resolve_ref`: unknown → `` unknown entry `{x}` `` (for `article:<id>`, `` unknown article `{id}` ``); a former id → warning `` `entry` uses the former id `{old}`: write `{new}` ``. `Stats.checklist_items` = rows.
- Output (`checklists::checklists(all)`), per contract §15.2 / `ChecklistsFile`: lists sorted by `list` (file stem), items in CSV order; `name` = `{ en, it?, pt? }` (empty cells omitted); `kind`, `what` → `null` when empty; `firstRef`, `otherRefs` → `VerseRange[]`; `needsCheck` = `needs_check == "yes"`; effective `entry` = the `entry` cell (redirected; `article:` prefix stripped) if filled, else the item's `id` when an entry with that id exists, else `null`; `entryKind` = the entry's kind, `"chapter"`, `"article"` or `null`; `status` = `todo` without an entry, else the entry's (or article's, or chapter's) effective review in `all`; `reviewedBy?` when `checked` and recorded; `counts` per list and over all lists.

- [ ] **Step 1: Failing tests:**

```rust
#[test] fn reads_quoted_cells_and_keeps_line_numbers() {
   let records = read("a,b\n\"x, y\",\"say \"\"hi\"\"\"\n\"two\nlines\",z\nlast,row\n").unwrap();
   assert_eq!(records[1].cells, ["x, y", "say \"hi\""]);
   assert_eq!(records[2].cells, ["two\nlines", "z"]);
   assert_eq!((records[2].line, records[3].line), (3, 5));
}
#[test] fn an_unterminated_quote_names_its_line() { assert_eq!(read("a,\"b\nc\n").unwrap_err().0, 1); }

// tests/checklists.rs
#[test] fn check_reports_bad_rows_with_file_and_line() {
   // checklists/people.csv rows: 2 adam ok (entry david); 3 adam again; 4 first_ref "Gen 99:1"; 5 entry "goliath";
   // 6 nine cells; 7 needs_check "maybe"; 8 entry "article:nowhere"
   // errors contain ":3: `adam` is already listed at line 2", ":4: bad Bible reference", ":5: unknown entry `goliath`",
   // ":6: row has 9 cells, expected 10", ":7: `needs_check` is `yes` or empty", ":8: unknown article `nowhere`"
}
#[test] fn status_follows_the_entry_review() {
   // david checked (reviewedBy owner) → "checked" + reviewedBy; solomon via its own id (no entry cell) → "pending";
   // an item without entry → "todo"; a chapter id → entryKind "chapter"; counts {total:4,todo:1,pending:2,checked:1}
   // assert_shape on ChecklistsFile, ChecklistList, ChecklistItem, ChecklistCounts
}
#[test] fn former_entry_is_redirected() { … }
#[test] fn the_real_lists_check_clean() { /* load_all on the repo's data: no error, no warning from checklists/ */ }
```
- [ ] **Step 2: Fail.** - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.**
- [ ] **Step 5: Document** in `data-model.md` a section "Checklists": where the files live, the header, the column rules of contract §15.2, the checks, and that the status is derived.
- [ ] **Step 6: Verify** (four commands; the real `data/checklists/*.csv` must check clean — if they do not, report the findings instead of editing `data/`).

---

## Track M — review marks

### Task 17: `mark-checked`

**Files:** `src/mark.rs`; Create `tests/mark_checked.rs`

**Interfaces:**
- Consumes: `load_all`, `validate`, `parse_sources`, `Index` (`entry(id).path/line`, `article`, `chapter`, `redirect`), `compiled::ReviewMarks`.
- Produces: `mark::run` (Task 3 signature) and the pure core
  ```rust
  pub enum Action { Check { by: String }, Uncheck }
  pub fn apply(text: &str, id_line: u64, action: &Action) -> Result<String, String>;      // one entry, by the line of its `id`
  pub fn apply_chapter(text: &str, chapter: u16, action: &Action) -> Result<String, String>; // a writing file
  ```

Behaviour (contract §15.3):
1. Read the marks file: `format == "bibliamap-review-marks"`, `version == 1`, non-blank `by`, `date` `YYYY-MM-DD`, no id twice and none in both lists; each failing case is an error naming the field. `--by`, when given, must equal the file's `by` (the file is authoritative).
2. `load_all` + `validate`; refuse when the data has errors (print them).
3. Resolve every id with `Index::resolve_ref`: an entry id, a chapter id, or `article:<id>`. Unknown → `` unknown id `{x}` ``; a former id → `` `{old}` was renamed: use `{new}` ``. Any refusal → nothing is written.
4. An entry: its file and the line of its `id` from the `Index`. The entry's own keys run from the nearest table-header line above (`[[…]]` or `[…]` after trimming) to the line before the next table-header line; for `meta.toml`, from the top of the file to the first header. Lines inside a multi-line string (`"""`/`'''`) are skipped. When the `id` line is not under a `[[…]]` header (an inline table entry) → refuse `` `{id}` is not written as a [[table]]; mark it by hand ``.
5. `Check { by }`: a line matching `^\s*review\s*=` in that range becomes `review = "checked"`, keeping its indentation and any trailing ` # comment`; none → inserted after the `id` line, with its indentation. Then `reviewedBy = "{by}"` the same way (inserted after the `review` line). `Uncheck`: `review = "pending"` (replaced or inserted) and the `reviewedBy` line removed. `[defaults]` is never inside an entry's range.
6. A chapter: in `writings/NN-slug.toml`, an `[[overrides]]` block without `verses` whose `chapters` selects only that chapter (`N`, `"N"`, `[N]`) is edited as in 5 (its range starts at its `[[overrides]]` line); otherwise a block is appended at the end of the file: `\n[[overrides]]\nchapters = N\nreview = "checked"\nreviewedBy = "{by}"\n` (or `review = "pending"` for `unchecked`).
7. All edits are made in memory; the edited sources are validated again and the effective review of every marked id is read back (`Context` meta for entries, the cascade for chapters); only then are the files written, whole, with their own line endings. A second run with the same file changes nothing and lists every id under `unchanged`.
8. `main` prints one line per change (`checked people/03-united-kingdom.toml david`, `pending …`) and a final count.

- [ ] **Step 1: Failing tests** in `mark.rs` `mod tests` (on `apply`) and `tests/mark_checked.rs` (on temp trees through `run`):

```rust
const FILE: &str = "[defaults]\nreview = \"pending\"   # keep\n\n# Kings\n[[people]]\nid = \"david\"     # the king\nname = { en = \"David\", it = \"Davide\" }\nreview = \"pending\" # was unsure\n\n[[people.periods]]\nregion = \"judah\"\nwhen = \"1077-1037 BCE\"\n\n[[people]]\nid = \"solomon\"\nname = { en = \"Solomon\", it = \"Salomone\" }\n";

#[test] fn marks_only_the_entry_lines() {
   let out = apply(FILE, 6, &Action::Check { by: "Owner".into() }).unwrap();
   assert_eq!(out, FILE.replace("review = \"pending\" # was unsure", "review = \"checked\" # was unsure\nreviewedBy = \"Owner\""));
}
#[test] fn inserts_after_the_id_when_missing() {
   let out = apply(FILE, 15, &Action::Check { by: "Owner".into() }).unwrap();
   assert!(out.ends_with("id = \"solomon\"\nreview = \"checked\"\nreviewedBy = \"Owner\"\nname = { en = \"Solomon\", it = \"Salomone\" }\n"));
}
#[test] fn is_idempotent() { let a = Action::Check { by: "Owner".into() }; let once = apply(FILE, 6, &a).unwrap(); assert_eq!(apply(&once, 6, &a).unwrap(), once); }
#[test] fn uncheck_sets_pending_and_removes_the_reviewer() { … }
#[test] fn defaults_are_never_edited() { /* line 2 identical after every action */ }
#[test] fn a_chapter_gets_its_own_override() { /* apply_chapter on a file without one → the appended block; with `chapters = 3` already → edited in place */ }
// tests/mark_checked.rs
#[test] fn rejects_a_bad_marks_file() { /* wrong format, version 2, empty by, date "4/12/2026", id twice, id in both lists */ }
#[test] fn refuses_unknown_and_renamed_ids_and_writes_nothing() { … every file byte-identical }
#[test] fn marks_a_fulfilment_an_article_and_a_chapter() { … `[[prophecies.fulfilments]]`, `article:why-607`, `jeremiah-25` }
#[test] fn the_result_validates_and_reads_back() { … check --strict clean; compile puts the ids in checked/ }
```
- [ ] **Step 2: Fail.** - [ ] **Step 3: Implement.** - [ ] **Step 4: PASS.** - [ ] **Step 5: Verify.**

---

## Finish

### Task 18: Golden fixture, contract walk, closed `checked` set

**Files:** Create `tests/golden.rs`, `tests/golden/expected/**` (the full output tree, committed); Modify `tests/common/contract.rs` (`assert_file_shape`)

**Interfaces:** Produces `pub fn assert_file_shape(path: &str, value: &Value)` walking each file with a fixed map: `manifest.json` → `TimelineManifest` (`sets.*` SetManifest, `FileRef`s); `checklists.json` → `ChecklistsFile`; per set: `core.json` → `TimelineCore` (Region, Group, Place, Book, Lineage, Axis, Zone), `events*.json` → TimelineEvent, `people*.json` → Person and its link types, `chapters.json` → Chapter (Section, RefersTo by `target`), `prophecies.json` → Prophecy/Fulfilment, `territories.json`, `journeys.json` (Leg, Route), `passages/*` → Passage, `research/index.json`, bodies → ArticleBody (blocks by `type`); every `When` (`from` key → Span, else Instant; `alt[]` → AltInstant/AltSpan), `LangText`, `Source`.

The fixture `GOLDEN` (a constant in `golden.rs`): the data of `tests/everything.rs` (copied, not imported) plus a world event with groups; a minor person and a minor event; three writing files (two overrides and a section; a book `refersTo` with all four targets; a book with `composed`); two prophecies (an event fulfilment, a `type`/`antitype` pair, `607 BCE - 1914 CE`, a future one); people with `sex`, `roles`, a labelled legal parent, relations, a one-sided spouse; one article with `it.md` and `en.md` using every Markdown construct; one checklist of four rows; `review = "checked"`/`reviewedBy` on about half the entries, chosen so that `checked` drops at least one link of each kind in the §15.1 table (list item, optional id, sub-record, required link, body link).

- [ ] **Step 1: Write the tests**

```rust
#[test] fn golden_output_matches() {
   let output = compile_fixture(GOLDEN);
   if std::env::var_os("BLESS").is_some() { /* rewrite tests/golden/expected */ }
   // same set of paths; each file byte-identical; on mismatch print the path and the first differing 200 bytes
}
#[test] fn every_file_matches_the_contract() { for (path, bytes) in compile_fixture(GOLDEN) { assert_file_shape(&path, &serde_json::from_slice(&bytes).unwrap()); } }
#[test] fn checked_set_is_closed() {
   // defined = ids of every row of checked/ (all entry kinds, chapter ids) and its article ids;
   // referenced = every id-valued field: parent, top, region(s), place(s), group(s), people, person, partOf, parts,
   // territories, within, divisions, of, journey, event, extends, extendedBy, by, writers, prophecy, prophecies,
   // fulfilment, chapter, chapters, about, lineages, Lineage.from/to/through/path, Leg.from/to/via, stops, PlaceEnded.event,
   // byEntry keys, entries keys, entry inline ids, redirects values, minor lists;
   // assert referenced ⊆ defined, and that some row has unverifiedLinks > 0; every row of all/ has unverifiedLinks == 0
}
#[test] fn checked_has_every_region_book_and_chapter() { /* counts books 66, chapters 1189, regions = all's */ }
#[test] fn every_minor_id_is_in_a_minor_file() { … both sets }
#[test] fn compile_is_deterministic() { assert_eq!(compile_fixture(GOLDEN), compile_fixture(GOLDEN)); }
```

- [ ] **Step 2: Run** `BLESS=1 cargo test -p bibliamap-timeline --offline --test golden`, then read `tests/golden/expected/{all,checked}/*.json` against contract §6–§8 and §15 (the PM reviews this diff: it is where the whole output is seen at once). Where they disagree, fix the code, not the expectation.
- [ ] **Step 3: Run without `BLESS`.** Expected: PASS.
- [ ] **Step 4: Verify** (four commands).

### Task 19: Wiring, generated output, documentation

**Files:** Modify `scripts/generate_all_datasets.sh`, `crates/bibliamap-timeline/tests/seed.rs`, `docs/timeline/data-model.md` (status line, §5 commands, §6 step 5, §7), `.claude/skills/timeline-ingest/SKILL.md` (Procedure step 6; the validator lines near 527 and 575), `docs/timeline/compiled-contract.md` (status line only); Create `frontend/public/generated/timeline/**` (generated).

- [ ] **Step 1: Write the failing test** in `tests/seed.rs`

```rust
/// The committed compiled output is what the committed data compiles to.
#[test]
fn committed_compiled_output_is_up_to_date() {
   let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
   let sources = load_all(&root.join("data/timeline"), &root.join("data/research"), &root.join("data/checklists")).unwrap();
   let output = compile(&sources).expect("committed data compiles");
   // every path exists under frontend/public/generated/timeline with the same bytes, and nothing else is there
}
```

- [ ] **Step 2: Run it** → FAIL (no folder).
- [ ] **Step 3: Script.** At the end of `generate_all_datasets.sh`, outside the asset loop (it needs no `.jwpub`): `cargo run -q -p bibliamap-timeline -- compile --out frontend/public/generated/timeline`; one header-comment line saying so.
- [ ] **Step 4: Generate** `cargo run -q -p bibliamap-timeline --offline -- compile`. Expected: `all/` has the seed's 60 people and 44 events, 66 books, 1,189 chapters; `checked/` holds only what the owner has marked (66 books and 1,189 chapters always, blank while pending); `checklists.json` lists the files of `data/checklists/`.
- [ ] **Step 5: Docs.** `data-model.md`: status "schema, validator, seed and compile step shipped; the pages are not built"; §5 adds `cargo run -q -p bibliamap-timeline -- compile` and "`check` reports everything that stops `compile`"; §6 step 5 "check, compile, and commit the data together with `frontend/public/generated/timeline/`"; §7 a paragraph on what `compile` writes (two sets, checklists) and on `mark-checked <review-marks.json>` for the owner. Ingest skill: step 6 adds the compile and including the generated folder; the final checklist gains "Compile: done"; "an agent never runs `mark-checked` and never writes `review = \"checked\"`". `compiled-contract.md` status: "implemented by plan 2026-12-04-timeline-compile".
- [ ] **Step 6: Verify** (four commands) and `cargo test --workspace --offline`.

---

## Decisions made in this plan

The owner or the contract author can overrule any of these.

1. **The data checks of §11 and §15.2 run in `check`**, so `check --strict` clean means `compile` succeeds, except "a chapter with no date", which stays a compile error (the validator already warns "no `written`" and "no writing file").
2. **Research and checklist files are `Source`s** with paths `research/<id>/<file>` and `checklists/<list>.csv`; `check` and `compile` take `--research` and `--checklists`, defaulting to the siblings of the data folder.
3. **`meta.toml`** requires `id`, `title`, `summary`, `about`, `updated`; accepts `refs`, `sources`, `review`, `reviewedBy`, `notes`; `id` must equal the folder name; `updated` is a quoted `YYYY-MM-DD`. A former id in `about` or in a checklist `entry` is accepted with a warning, as `[[former-id]]` is.
4. **Italian book names** are a constant table in `src/books.rs`, tested against `nwtsty-i/books.json`; no Portuguese names yet (`pt` omitted).
5. **Chapter metadata** is cascaded field by field from the book's effective values through the covering overrides; values inside an override fall back to the override, then `[defaults]`. This lets `mark-checked` mark one chapter with a review-only override.
6. **Person `region`**, a list in the schema and one id in the contract: the first written wins.
7. **Prophecy `by`** is exported as written; the comment in `raw.rs` ("Omitted = the writers of that chapter") is not applied.
8. **Zones**: `main` up to and including 100, `gap` 101–1869, `modern` from 1870 (also after 2050).
9. **Colour assignment** counts "chosen" keys over own colours of top-level regions, of all groups, of all journeys; after the free keys run out, `c1`…`c12` cycle.
10. **Derived travel periods**: travellers = the journey's people then leg-only people; endpoints copy `lo`, `hi`, `q`, `p` only; a one-leg period copies the leg's `when`.
11. **Passages**: `wrote` is one passage per run of chapters with equal metadata; an item with empty `refs` gives the whole chapter, or the section's verses for a section item; a fulfilment passage carries the fulfilment's `label`.
12. **Journey `distanceKm`** = the sum of the rounded leg values.
13. **Territories with an open start** sort first among their group's.
14. **Markdown**: exactly the constructs of Task 14; `*`/`+` bullets, `N)` lists, setext headings, `***` rules, autolinks, HTML entities (left as text) and lazy quote continuation are not accepted.
15. **Lineage paths and the required-link fixpoint are computed in Sprint 0** (`Context`), because membership depends on them; a fulfilment whose event is pending is absent from `checked`.
16. **`write_output` refuses** to empty a folder holding anything besides the compiled layout.
17. **The seed test checks that the committed output is fresh**, so a data edit without a compile fails CI.
18. **`mark-checked` takes the reviewer from the file's `by`**; the coordinator's `--by` flag is kept as an optional check that must equal it. Chapters are marked through a single-chapter override, appended when none exists. Any refused id stops the whole run before writing; the edit is re-validated in memory first.
19. **Checklist rows**: `needs_check` other than `yes`/empty and a non-kebab list name are errors; a record of one empty cell is skipped.
20. **`sha2`** is added to the crate (already locked); Markdown and CSV are read by code in the crate.

## Contract defects found

1. **A three-point territory** is valid data (data-model, validator, `tests/everything.rs`) but §6.6 says "a ring is never reduced below 4 distinct positions … a hole that collapses to under 4 positions … is dropped". The plan keeps a 3-position ring as written and drops holes under 3; §6.6 should say "a ring of 4 or more distinct positions is never simplified below 4; a ring of 3 is kept".
2. **Books cannot be marked** (§15.3 accepts entry ids, chapter ids and `article:<id>`, but a book has no id), so a book stays `pending` — and blank in `checked` — unless edited by hand. Suggest accepting the book slug (`jeremiah`) or a `book:<n>` form.
3. **The review-marks reviewer**: §15.3 puts `by` in the file, while the owner's request names a `--by "<name>"` flag (Decision 18).
4. **Chapter metadata under the cascade** is not defined in §4/§8 (Decision 5).
5. **`Person.region: string | null`** while the schema accepts a list (Decision 6).
6. **Zone boundaries** share endpoints (`main` to 100, `gap` from 100; `gap` to 1870, `modern` from 1870) and a year after 2050 has no zone (Decision 8).
7. **Prophecy `by`**: `raw.rs` documents a fallback the contract does not list (Decision 7).
8. **Person-role enum name**: the C1b brief calls it `Role`, which is already the period-role enum in `raw.rs`; `contract.ts` uses `PersonRole` and `Role` the same way as this plan.
