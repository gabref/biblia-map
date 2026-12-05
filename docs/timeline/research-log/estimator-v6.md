# Genealogy estimator v6

Branch `worktree-agent-a39b600e7dfa36234`, based on `feat/timeline-build` at f49bf4b. Script
`scripts/timeline/estimate_genealogy.py`, tests `scripts/timeline/test_estimate_genealogy.py`
(69 tests, all pass: `python3 -I -m unittest discover -s scripts/timeline`; v5 had 57), method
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

## (a) Parents first

**Why the mother was ignored.** Keturah's only date is her period as Abraham's wife,
`{ from = "after 1881 BCE", to = "before 1843 BCE" }`: an open start, so she is an *imprecise*
anchor. `nearest()` keeps only precise anchors when one is reachable, and Abraham (born 2018 BCE)
is one, one generation up; so the count was made from Abraham alone (1988-1926 BCE, before
Isaac's birth). The bounds then looked only at relatives with a stated `born` (Keturah has none)
and at `ancestors` links. Nothing ever looked at an imprecise parent's period, and nothing
compared the child with a second parent at all: with two precise parents, the second was ignored
too.

**Fix (general).** Every relative up the person's own line (not through a spouse) that has a
reference gives a limit: the child's window does not start before the start of that reference
(the lower end of a stated birth, or of the first period's start), and the rounding to five
years does not move it there either. A parent with an estimated window limits the child the same
way: after all estimates of a run are made, a child whose window starts before its parent's
(this run's estimate, or the one in the file when the parent is skipped) is raised to it,
repeated until nothing moves; if that leaves no room it is a conflict. Tests:
`ParentsFirst.test_mother_dated_by_a_period_bounds_the_child`,
`ParentsFirst.test_estimated_parent_window_floors_the_child`.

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
| **total** | **21** | **23** | **6** |

Note-only changes are not counted (233 in the refresh, all a measured pair count going from 37
to 38 after the Jeduthun links of f49bf4b). The 21 added: the 19 above and Joses and James the
less (30-85 CE).

**Windows that moved more than 100 years** (start of the window):

| person | before | after | reason |
|---|---|---|---|
| abiasaph, assir-son-of-korah, elkanah-son-of-korah | 1650-1400 BCE | 1512-1400 BCE (138) | (a): not before the start of their father Korah's period, 1512-1474 BCE (the rebellion, Num 16) |
| elkanah-son-of-assir | 1620-1310 BCE | 1512-1310 BCE (108) | (a): Korah, two generations up |

Not in the file before, so counted as added, but 109 years later than v5's dry run: Keturah's six
sons (v5 1990-1925 BCE, now 1881-1843 BCE). The other moves are under 80 years: Keturah's
grandsons through Midian and Jokshan (1960 → 1881 BCE, 79), Ebiasaph (78), Hilkiah father of
Amaziah (65, his parent's estimate), Nahor's sons by Milcah (2020 → 1975 BCE, 45, Milcah's
estimate), Kore and Nethanel (1090 → 1135 BCE, 45: their file notes were still from an older
estimator; the dry run of v5 gives the same), Aram son of Kemuel (15).

Strict check after every data commit:
`cargo run -q -p bibliamap-timeline --offline -- check --strict 2>&1 | grep -v 'cannot be placed'`
→ 0 errors, no other warnings (408 warnings, all "cannot be placed").

## Concerns for the owner

- **A parent dated by a later scene.** Rule (a) places Korah's sons no earlier than his rebellion
  (1512-1474 BCE), though Ex 6:24 already lists them around the Exodus, so they were probably born
  before it. The window still covers years they were alive (they survived, Num 26:11), but as a
  birth window it is late. If the rule should apply only to parents dated by birth, or to a
  period such as Keturah's marriage but not to a single scene, that needs a decision; it affects
  the 4 Korah windows above.
- **Mixed kinds.** An estimated parent's window floors a child's even when one is a first-period
  window and the other a birth window (Milcah's window is counted from her son Bethuel's period;
  it moves Nahor's sons from 2020 to 1975 BCE).
- **Stated-date windows are loose by design**: Perez and Hamul, father and son, get the same
  1774-1728 BCE; nothing excludes a father and son born in the same year.
- **Unchanged from v5**: zadok-son-of-azor, achim and eliud (Matt 1:13-15) are conflicts between
  Zerubbabel and Joseph; their older estimates stay in the file. Jezebel (Ethbaal vs Ahaziah) is
  a conflict with no estimate.
