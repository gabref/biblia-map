# Chronology guide in the admin — short design

Status: owner approved on 2026-12-11 (chat). PM calls are marked **[PM call]**.

## Why

The owner wants every date on the timeline to be computable: from years the Bible states and
from external (historical) sources. They need to know where to start and in what order to build
and verify the chain, without a detailed manual.

## What

1. `docs/timeline/chronology-guide.md`: the order of work as numbered steps. Each step, 2–3 lines:
   what to establish, from which source (publication article, verses, secular source), and the
   ids of the data entries it settles. Steps (to be checked against sources while drafting):
   539 B.C.E. fixed by secular sources → 537 return (Ezra 1:1) → 607 (seventy years) → kings'
   reigns back to 997 → 1034 temple / 1513 Exodus (1 Ki 6:1) → 1943 covenant, Abraham 2018
   (430 years) → Flood 2370 and Adam 4026 (Gen 11, Gen 5) → Greek Scriptures: 15th year of
   Tiberius (Luke 3:1), 29 and 33 C.E., 455 B.C.E. and Daniel 9 → secondary anchors (625
   Carchemish, 632 Nineveh, 70 C.E.) → then everything hanging from these (judges, kings' events,
   people from genealogies via the estimator).
2. Each step also names what is still open (for example the two dates the articles discuss).
3. Admin page `GET /api/admin/guide` (nav "Guide"), rendering that Markdown, with each listed entry
   id shown with its state (checked in data / ticked / to verify) using the research checklist
   page's data and script **[PM call]**. Built after the research checklist branch merges.
4. The research-checklist doc and the ingest skill link to the guide.

## Rules

- Every statement carries its basis (publication article, verse, or secular source with link).
  Facts already sourced in `data/` are preferred; anything new is read from the source, never
  recalled. The draft is AI-written: the page says so at the top and the owner verifies it.
- Short: one screen per step at most. Not a research article.
- Italian first, as the owner reads it; ids and file names in English **[PM call]**.

## Approaches

1. Markdown in `docs/` rendered by the admin — chosen: agents and the owner read the same text.
2. Hard-coded admin HTML — no: agents could not read it, edits need Rust changes.
3. A research article on the public site — no: the owner wants a work guide, not a public article.
