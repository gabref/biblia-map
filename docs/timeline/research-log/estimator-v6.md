# Genealogy estimator v6

Branch `worktree-agent-a39b600e7dfa36234`, based on `feat/timeline-build` at f49bf4b. Script
`scripts/timeline/estimate_genealogy.py`, tests `scripts/timeline/test_estimate_genealogy.py`
(71 tests, all pass: `python3 -I -m unittest discover -s scripts/timeline`; v5 had 57), method
for readers in `docs/timeline/estimates.md`. Every change was written tests first. Everything
else of v5 is kept: the three eras, `--max-gen 6`, two counts that disagree write nothing, notes
start with "Estimated:", `confidence = "low"`, `review` stays pending.

## Commits

| commit | what |
|---|---|
| a58ea2f | v6 code and the 12 new tests |
| c42a7d2 | the note of a stated-date window names the anchor counted from |
| 5d89fa6 | `--write`: 21 new estimates |
| af37442 | `--write --refresh`: every estimate recomputed |
| 6154c1a | the 6 Assyria estimates of the Reubenite Joel's line removed by hand (see (c)) |
| 8c77064 | PM ruling on (a): only a parent's birth or open-start period limits the child (2 new tests) |
| 224a0c0 | `--write --refresh` after the ruling: 13 windows back to v5 |

## (a) Parents first

**Why the mother was ignored.** Keturah's only date is her period as Abraham's wife,
`{ from = "after 1881 BCE", to = "before 1843 BCE" }`: an open start, so she is an *imprecise*
anchor. `nearest()` keeps only precise anchors when one is reachable, and Abraham (born 2018 BCE)
is one, one generation up; so the count was made from Abraham alone (1988-1926 BCE, before
Isaac's birth). The bounds then looked only at relatives with a stated `born` (Keturah has none)
and at `ancestors` links. Nothing ever looked at an imprecise parent's period, and nothing
compared the child with a second parent at all: with two precise parents, the second was ignored
too.

**Fix (general), as ruled by the PM.** A relative up the person's own line (not through a spouse)
limits the child's window start by its birth (the lower end of a stated `born`) or by a period
whose start is open ("after X": a relationship that begins then, as Keturah's marriage). The
rounding to five years does not move the window before it either. A period with a known start is
a scene that shows the parent alive, not that the children came after it, so it does not limit
(Korah's rebellion, 1512-1474 BCE; Ex 6:24 lists his sons before the Exodus). A parent's
estimated window limits the child the same way when it starts with a birth (counted from a
birth, joined with a first period, or taken from the stated dates; a window counted only from
first periods does not): after all estimates of a run are made, a child whose window starts
before such a parent's (this run's estimate, or the one in the file when the parent is skipped)
is raised to it, repeated until nothing moves; if that leaves no room it is a conflict. Tests:
`ParentsFirst.test_mother_dated_by_a_period_bounds_the_child`,
`ParentsFirst.test_estimated_parent_window_floors_the_child`,
`ParentsFirst.test_parent_scene_with_a_closed_start_does_not_limit`,
`ParentsFirst.test_estimated_first_period_window_of_a_parent_does_not_floor`.

The first version (af37442) let any reference limit, scenes included; it moved Korah's sons and
their line to 1512 BCE and Nahor's sons by Milcah to 1975 BCE. The ruling (8c77064) and refresh
(224a0c0) put those 13 windows back exactly on their v5 values.

For Keturah's sons this limit (after 1881 BCE) leaves the count from Abraham (1988-1926 BCE) no
room: they are handled by (e).

## (b) A stated "born before X" wins

Joses and James the less (`born before 33 CE`, Mark 15:40) were counted from their mother's first
period (reference year 31 CE) with the first-period gap, 42-81 CE, and v5 did not apply a "before" bound to a
first-period window. Now such a window starts no later than X, and the note says "the window
starts no later than 33 CE: its own stated birth (before 33 CE) means it was alive by then".
Both now read 30-85 CE. Test: `StatedBounds.test_before_bound_moves_a_first_period_window_back`.

## (c) No region from an exile or a prison

A period with `role = "exiled"` or `"imprisoned"` is skipped when a region is copied from a
relative; the next relative's is taken, else none. Tests: `ExiledRegion`.

Joel's line in 1 Chr 5:4-6 (Shemaiah, Gog, Shimei, Micah, Reaiah, Baal) had `assyria` from
Beerah's deportation. No other relative within six generations has a region, and their windows
are first-period windows, so no region means nothing can be written (as in v5). `--refresh` keeps
an older estimate it cannot replace, so I removed these six by hand (6154c1a). They are now
"cannot be placed" (402 → 408 such warnings).

## (d) `--only` takes person ids

`--only` accepts files and person ids, mixed; an argument that is neither stops the run before
anything is written (`--only: not a file or a person id: …`). Tests:
`Writing.test_only_accepts_person_ids`, `Writing.test_only_mixes_files_and_ids_and_rejects_unknown`.

## (e) A stated bound the measured generation cannot fit

Judah was born 1774-1767 BCE; Perez and his son Hamul entered Egypt in 1728 BCE (Gen 46:12). With
the shortest measured generation of the era (30 years, the 10th percentile), Hamul comes after
1711 BCE. The measured range is the middle 80% of the data, not a law: here it is simply too long.

**My call: derive the window from the stated dates alone, write it, and flag it.** When a stated
date leaves the count no room, the window is: not before the latest reference of a parent or
forefather on the own line (or the person's own "born after"), not after the earliest reference
of a child or descendant (or its own "born before"), with no generation length counted. If that
is open on one side or empty, nothing is written and the person stays a conflict. Two counts that
disagree (a wrong link, usually) are never resolved this way. Why this and not "write none": the
window is then made only of stated dates and the rule that a child is born after its parent, so
it cannot be wrong unless a stated date is; writing none would drop 19 people whose time the
verses fix within about 40-50 years. Why not keep the count's end and cut it at the bound (Perez
1740-1728 BCE): that keeps a 30-year generation for Judah to Perez while needing almost none for
Perez to Hamul, which is not consistent. The note begins "Estimated: from the stated dates alone,
with no generation length counted: not before …; not after …", then says what the count could
not fit; the dry run lists these people under "Stated dates used instead of the count (…; check
by hand)" and counts them ("from stated dates: 19").

The same rule is used on the way: when the count misses a relative's "born before" bound (Heber,
Gen 46:17), that relative is taken between the bound and the stated dates above it, and the count
goes on from there to Heber's sons and grandsons.

Tests: `StatedBounds.test_keturahs_son_between_his_mother_and_his_fathers_death`,
`test_gen46_grandson_inside_his_stated_bound`, `test_parent_whose_child_has_a_stated_bound`,
`test_count_goes_on_from_the_stated_bound`, `test_fallback_listed_in_the_dry_run`.

The 19, all now written:

| people | window | why |
|---|---|---|
| zimran, jokshan, medan, midian-son-of-abraham, ishbak, shuah | 1881-1843 BCE | after Keturah's period starts, before Abraham's death (their `born`) |
| perez, hamul, beriah-son-of-asher, heber-son-of-beriah, malchiel | 1774-1728 BCE | after Judah's / Asher's birth window starts, before 1728 BCE |
| birzaith, japhlet, shomer-son-of-heber, hotham-son-of-heber, shua-sister-of-japhlet | 1745-1635 BCE | one generation below Malchiel / Heber taken as 1774-1728 BCE |
| pasach, bimhal, ashvath | 1715-1540 BCE | one generation below Japhlet |

## Runs on the data

Dry run after v6 (`--refresh`): 2871 people; 714 estimated (19 of them from stated dates),
4 conflicts, 326 unreachable, 80 beyond `--max-gen`, 20 no region, 0 too few pairs.

| step | added | windows changed | removed |
|---|---|---|---|
| `--write` (5d89fa6) | 21 | 0 | 0 |
| `--write --refresh` (af37442) | 0 | 23 | 0 |
| hand removal (6154c1a) | 0 | 0 | 6 |
| `--write --refresh` after the ruling (224a0c0) | 0 | 13 (back to v5) | 0 |
| **net, against the file before v6** | **21** | **10** | **6** |

Note-only changes are not counted (233, all a measured pair count going from 37 to 38 after the
Jeduthun links of f49bf4b). The 21 added: the 19 above and Joses and James the less (30-85 CE).

The 10 windows changed against the file before v6:

| person | before | after | reason |
|---|---|---|---|
| abida, eldaah, ephah-, epher-, hanoch-son-of-midian, dedan-, sheba-son-of-jokshan | 1960-1830 BCE | 1881-1830 BCE (79) | (a): Keturah's period, open start after 1881 BCE, two generations up |
| hilkiah-father-of-amaziah | 1655-1120 BCE | 1590-1120 BCE (65) | (a): his parent Amzi's estimated window, which starts with a birth |
| kore-father-of-shallum, nethanel-father-of-shemaiah | 1090-1045 BCE | 1135-1045 BCE (45) | not v6: their notes were from an older estimator (era split at 1700 BCE); v5's dry run gives the same |

**Windows that moved more than 100 years versus v5** (v5's dry run with `--refresh`, before any
v6 change, against the data now): only Keturah's six sons, zimran, jokshan, medan,
midian-son-of-abraham, ishbak and shuah, 1990-1925 BCE in v5 and 1881-1843 BCE now (109 years):
(a) and (e), after their mother's period starts and before Abraham's death. They had no estimate
in the file before v6, so in the table above they count as added. The Korah windows that moved
138 and 108 years in af37442 are back on their v5 values.

Strict check after every data commit:
`cargo run -q -p bibliamap-timeline --offline -- check --strict 2>&1 | grep -v 'cannot be placed'`
→ 0 errors, no other warnings (408 warnings, all "cannot be placed").

## Concerns for the owner

- **The stated-date windows of (e) still take any forefather reference as their lower end**,
  scenes included (unchanged, as ruled). None of the 19 uses a scene today (Keturah's open-start
  period, Judah's and Asher's births), but a future one could.
- **Telling a written estimate's kind.** When a parent is skipped (no `--refresh`), whether its
  written window starts with a birth is read from its note ("from its born", or "from the stated
  dates alone"). Notes written by hand in another form are not used as limits.
- **Stated-date windows are loose by design**: Perez and Hamul, father and son, get the same
  1774-1728 BCE; nothing excludes a father and son born in the same year.
- **Joel's line** (1 Chr 5:4-6) is now unplaced: 6 more "cannot be placed" warnings.
- **Unchanged from v5**: zadok-son-of-azor, achim and eliud (Matt 1:13-15) are conflicts between
  Zerubbabel and Joseph; their older estimates stay in the file. Jezebel (Ethbaal vs Ahaziah) is
  a conflict with no estimate.
