# Genealogy estimator v5

Branch `worktree-agent-a43f672abf11aa2b8`. Script `scripts/timeline/estimate_genealogy.py`,
tests `scripts/timeline/test_estimate_genealogy.py` (57 tests, all pass:
`python3 -I -m unittest discover -s scripts/timeline`), method for readers in
`docs/timeline/estimates.md`. Each fix was written tests first and committed on its own.

Numbers below are from the dry run on all data after merging `feat/timeline-build` (1712b19,
batches 42-50 included), `python3 -I scripts/timeline/estimate_genealogy.py --refresh` (dry run,
nothing written): 2467 people; 537 estimates, 3 conflicts, 207 unreachable, 53 beyond
`--max-gen`, 14 "no region" (all have a stated birth bound), 0 too few pairs. Of the 537, 39 would
be written as the birth (no region anywhere). The strict check
(`cargo run -q -p bibliamap-timeline --offline -- check --strict`) gives 0 errors and 260
warnings, all "cannot be placed" (the 207 unreachable + 53 beyond max-gen).

I did not run `--write` on the data: the project manager had already written the estimates with
this estimator (up to fix 4) and asked me not to. What `--refresh` would change is listed at the
end.

## Fix 1: the Flood bound

**Diagnosis.** Nimrod, Heth and Sidon got 2775-2405 BCE. Their nearest *precise* anchor was Noah
(born 2970 BCE), three generations up. Ham (born "2470-2370 BCE", a 100-year window) is an
imprecise anchor, so the walk passed through him, and Canaan ("born after 2369 BCE") is dated only
by a bound, so the walk passed through him too; neither was used. All three generations were then
counted with the era of the *anchor* (Noah: before the Flood, 66-187 years a generation), so
2970 − 3 × 187 = 2409 BCE at the latest: wholly before the Flood.

**Changes.**
- (a) Every relative on the counted line who has a stated birth narrows the count at that
  person: a bound clamps it; a window clamps it, and when the count misses the window entirely
  the stated window is used instead (a stated date outweighs a measured average). A count that
  misses an open bound is a conflict. Bounds of relatives off the counted line are propagated:
  a "born after" ancestor n generations up gives "not before bound + the shortest gap of each
  generation in between", a "born before" descendant the same downwards. The person's own bound
  is applied last, and rounding to five years never moves the window outside it. People dated
  only by a before/after birth (Canaan, Jesse, the queen mothers...) are now estimated too, inside
  their bound: 74 such people, 53 estimated.
- (b) Rule: **each generation uses the range of the era its parent falls in** (the pairs are
  grouped by the parent's year too). When a parent's possible years straddle 2370 or 1700 BCE,
  every era it may fall in is tried and the widest result kept (exact interval arithmetic, not a
  guess). 175 estimates cross an era boundary.
- (c) `01-patriarchs-b40.toml`: the 14 sons of Shem, Ham and Japheth in Gen 10 got
  `born = { year = "after 2370 BCE", confidence = "medium", sources = ["Gen 10:1"], notes = … }`
  (Gomer, Magog, Madai, Javan, Tubal, Meshech, Tiras; Cush, Mizraim, Put; Elam, Asshur, Lud,
  Aram). Canaan already had "after 2369 BCE" in `01-patriarchs.toml` (not touched). Arpachshad has
  a stated birth. The data model allows a bound in `born` (table form with `year`, `sources`,
  `notes`); the check stays clean. I kept the year the brief gave, 2370 BCE (the start of the
  Flood, as in the `noah` entry; Gen 11:10 counts Arpachshad's 2368 BCE "two years after the
  Flood" from it), not Canaan's 2369 BCE.

**Result.** Nimrod, Heth, Sidon 2340-2090 BCE; Cush 2370-2180 BCE; Gomer's and Javan's sons
2340-2190 BCE; Joktan 2275-2210 BCE. No window of a post-Flood person starts before 2370 BCE.
In 12 estimates a stated window was used in place of the count (Ham's, for example).

## Fix 2: no region

**Diagnosis.** 54 people of b40 (Cain's line, the table of nations) had a window but no region:
neither they nor their anchors (Adam, Noah, Japheth, Shem, Eber) have one, because Eden and the
pre-Flood world are not located.

**Changes.**
- (a) Region order: the person's own; the anchors' (nearest first; longest real period, else the
  entry's `region`); then the nearest relative straight up or down within `--max-gen` that has
  one (estimated periods never count). Cush now takes his son Nimrod's.
- (b) `01-patriarchs-b40.toml`, verse-stated places only: Nimrod
  `region = ["babylonia", "assyria"]` (Gen 10:10, kingdom in Shinar; Gen 10:11, "from that land
  he went into Assyria and built Nineveh": in the NWT the subject is Nimrod, so Asshur gets
  nothing); Heth and Sidon `region = "canaan"` (Gen 10:18-19, the Canaanite families and their
  boundary from Sidon to Gaza and Sodom). The verse is in each note.
- (c) Still no region: the window is written as the person's `born = { between = [...],
  confidence = "low", sources = [...], notes = "Estimated: …" }`. The schema allows `notes`,
  `confidence` and `sources` on a date table, so no Rust change was needed. This is done only for a
  birth window (counted from births) and only when the person has no stated birth. The loader reads
  such a birth back as an estimate (not placed, not an anchor), and `--refresh` replaces it in
  place or moves it to a period once a region turns up (tested).

**Result.** 39 b40 people would be written as the birth (Cain's line, the wives of Lamech, the
sons of Gomer, Javan, Cush, Raamah, Aram and Joktan, Joktan himself). 4 b40 people get a period
(Nimrod, Heth, Sidon, Cush). **Still nothing written (13 in b40, 1 elsewhere):** the 13 sons of
Japheth, Ham and Shem other than Cush, and Cain. They have no region anywhere, and their stated
"after" birth bound already fills `born`, so the estimate cannot go there. They are not unplaced:
the bound places them, and the strict check gives no warning for them. **Proposal (no change
made):** let a period have neither `region` nor `place` when its notes start with `Estimated:`,
or add an `estimate` field on the person, so these 14 can carry a window too.

## Fix 3: spouses

**Measured.** Only **2** couples in the data have both births known within 10 years (Adam and
Eve, 0 years; Abraham and Sarah, 10), fewer than 5. **Fixed allowance ±20 years**, stated in each
note as not measured. Reasoning: the two measured gaps are 0 and 10; the patriarchs married
late (Isaac at 40, Esau at 40, Gen 25:20, 26:34) and wives were younger, so 20 years each way
covers the usual cases without letting a spouse anchor drift a full generation. With 5 or more
couples the script switches by itself to the measured 90th percentile.

**Rule.** A spouse is a link of 0 generations. It is tried only when no blood relative (straight
or, after fix 5, on a side line) is dated within reach, and only as the first step of the walk:
a wife may be counted from her husband or from her husband's parents, but nobody is counted on
*through* a wife known only from her husband.

**Result.** 11 people placed through a spouse: `adah-wife-of-lamech`, `zillah` (through Lamech,
up to Adam, written as the birth), `oholibamah-wife-of-esau` (1880-1835 BCE), `azubah-wife-of-caleb`,
`ephrath`, `abijah-wife-of-hezron`, `atarah`, `abihail-wife-of-abishur`, `helah`, `naarah`,
`maacah-wife-of-machir`. `adah-wife-of-esau` is now counted from her sister Basemath (fix 5, a blood
relative): 1885-1755 BCE. Not reached, by the one-hop rule: `anah-parent-of-oholibamah` and
`zibeon-the-hivite` (only through their daughter's husband Esau).

## Fix 4: adult-scene anchors

**Diagnosis** (b43 copied in temporarily, with local stubs for `gershon` and `merari`, both
deleted, never committed; b43 is now merged anyway). For `izhar-son-of-kohath` the anchor above is
Levi (born 1774-1767 BCE), two generations up by birth gaps: Izhar's *birth* 1710-1608 BCE. The
anchor below is his son Korah, whose only period is the rebellion (Num 16, 1512-1474 BCE), an adult
scene: counted with first-period gaps it gives Izhar's *first period* 1562-1485 BCE. The
estimator intersected the two as if they were the same moment, so "no overlap". Uzziel the same,
through Elizaphan and Mishael (Lev 10:4, 1512 BCE).

**Change.** A birth window and a first-period window are kept apart. Same kind: intersected as
before; if they do not meet, it is a conflict, reported with both anchors and both windows
("usually a wrong link or date"). I chose to report rather than widen to the union, because the
brief tells batches to fix the link, not the window, and a union would hide the wrong links.
Different kinds: joined, from the earliest birth to the latest first period, with a note; a
conflict only if the birth would come after the first period. A birth bound narrows the
first-period window only from below.

**Result.** Izhar 1710-1485 BCE, Uzziel 1710-1520 BCE (region sinai, from the son's period). 10
estimates are such joined windows. Remaining conflicts (3, all people dated only by a bound,
newly estimable under fix 1, nothing written for them):
- `perez`: born 1740-1728 BCE counting from Judah, but his son Hezron's first period (Gen 46:12,
  the move to Egypt, 1728 BCE) counted up gives Perez a first period of 1827-1764 BCE: the
  first-period gap of Hezron, listed as a child, is too long for a scene that starts at birth.
- `jesse`: born 1157-1118 BCE counting from David; first period 1469-1313 BCE counting from
  Nahshon (Num 1:7, 1512 BCE) through four generations of Ruth 4:20-22 with first-period gaps of
  11-50 years. The Ruth line covers about 400 years in four generations; the measured gaps cannot.
- `jezebel-wife-of-ahab`: from her father Ethbaal 929-890 BCE, from her son Ahaziah 969-930 BCE.

## Fix 5: siblings and cousins

**Diagnosis** (b45, now merged). Nethanel, Raddai and Ozem, sons of Jesse, got 1460-1260 BCE,
region sinai: counted from Nahshon five generations up, because the walk went only straight up
and down, and their brother David (born 1107 BCE) is two steps away through Jesse, who has only a
"before 1107 BCE" bound.

**Change.** A third walk goes up k generations and then down m (k, m ≥ 1): sibling (1, 1),
nephew, uncle, cousin. It follows `parents` only, never turns back down the line it came up, stops
at max-gen steps, and its anchor competes with the straight-up anchor for the "above" slot. The
anchor is the nearest by number of steps, the straight line winning a tie. The count runs
through each step with its own era and clamps, as in fix 1 (up one from David, then down one). The
note says "1 generation up to jesse and 1 generation down to david (a sibling)". The dry run now
lists, under "Region from far away", every estimate whose region comes from more than 3
generations away while a nearer relative is placed: 15 now (Korah's sons and grandsons take
Levi's canaan while Korah, one step away, is in sinai; Saul's forefathers; Eleazar's line; the
Manasseh clans of b50).

**Deviation.** The coordinator asked for "fewest steps, precise anchors preferred at equal
distance". I kept the v4 rule, which the owner approved: a precise anchor within max-gen is
preferred over any imprecise one, and fewest steps decides among the precise ones (then among
the imprecise ones if there is no precise one). The reason: an imprecise anchor's window carries
its whole width (Obed's "1400-1301 BCE"), so a nearer imprecise anchor usually gives a wider and
less sound window than a precise one a step further; the existing test of that rule still holds.
In the Jesse case both rules pick David.

**Result.** Jesse's three sons: 1150-1107 BCE, region judah (they now carry the stated
"before 1107 BCE" the project manager added, so the window ends there). 13 estimates count from a
side line; 7 people are newly placed through one (table below).

## What `--refresh` would change on the data as written now

171 people would change. The written estimates come from runs without `--refresh`, so many still
hold an earlier version's window. 7 newly placed, 93 shifted by more than 50 years at either end,
71 by 50 years or less.

Main cause of the large shifts: the per-generation era of fix 1(b). Lines that start before
1700 BCE (Levi, Ephraim, Manasseh, born about 1770-1730 BCE) used to be counted entirely with the
Flood-to-Joseph birth range (30-92 years). Now every generation whose parent falls after 1700 BCE
uses the "after 1700 BCE" range. Almost no births are dated there, so it borrows the first-period
range of the same era (11-50 years, mostly kings). The windows become earlier and narrower. For
Ephraim's line to Joshua (about ten generations from 1733 BCE to Joshua's birth) that fits, but for
the four generations Levi-Kohath-Amram-Moses it is too short. **Concern for the owner:** the
"after 1700 BCE" birth range is borrowed from kings' reigns; a separate era for the sojourn in Egypt
(1728-1513 BCE), or a minimum of five pairs of *birth* gaps before borrowing, would be worth
deciding before a full `--refresh`.

The b41 shifts come from fix 1(a): Nahor and Milcah are "born after 2078 BCE", so their children
cannot be born before about 2020-2050 BCE (was 2090 BCE).

## Still unplaced in b40 and b41, and why

- b40, beyond `--max-gen` (4): `jabal`, `jubal`, `tubal-cain`, `naamah-sister-of-tubal-cain`.
  They are 7 generations below Adam, the only dated relative of Cain's line.
- b40, window but nothing written (13): see fix 2. Placed by their "after 2370 BCE" bound.
- b41, unreachable (28):
  - Seir the Horite and his line (23: `seir`, `lotan`, `shobal-son-of-seir`,
    `zibeon-son-of-seir`, `anah-son-of-seir`, `dishon-son-of-seir`, `ezer-son-of-seir`, `dishan`,
    `hori-son-of-lotan`, `hemam`, `timna-sister-of-lotan`, `alvan`, `manahath`, `ebal`, `shepho`,
    `onam-son-of-shobal`, `aiah-son-of-zibeon`, `anah-son-of-zibeon`, `dishon-son-of-anah`, `hemdan`,
    `eshban`, `ithran-son-of-dishon`, `cheran`). No link to any dated person (Gen 36:20-30).
  - `anah-parent-of-oholibamah`, `zibeon-the-hivite`: reachable only through Oholibamah's
    husband. The one-hop spouse rule (fix 3) stops them.
  - `timna-concubine-of-eliphaz`, `reumah`: concubines, linked by `relations`, not `spouses`
    (the verses state no marriage), so the spouse walk does not see them.
  - `iscah`: her father Haran has a death bound ("before 1943 BCE") as well as a birth bound. A
    person with `died` is placed and the walk does not pass through him (rule kept from v4). A
    possible v6 change: pass through people whose dates are only bounds, died included.

Elsewhere: 207 unreachable and 53 beyond max-gen in all files (b42 28, b44 8, b45 13 + 2, b46
31 + 16, b47 54 + 1, b48 7 + 2, b49 1 + 27, b50 32 + 1, b02 4, b43 1). These are the 260
"cannot be placed" warnings of the strict check.

## Commits

- `292c5df` stated birth bounds and per-generation eras (fix 1, with the b40 bounds)
- `a6eb8ba` region from the nearest relative, else the birth (fix 2, with the b40 regions)
- `7252370` spouses (fix 3)
- `f0e264b` birth and first-period windows (fix 4)
- `4a6c904` merge of `feat/timeline-build` (batches 42-48, 50), then a fast-forward to `1712b19` (batch 49 and the estimates the project manager wrote)
- `54cbfd1` side lines and the far-region flag (fix 5)

## Tables

### Newly placed (7)

| id | file | window after `--refresh` (region) |
|---|---|---|
| `nethanel-son-of-jesse` | 04-divided-kingdom-b45 | 1150 BCE–1107 BCE (judah) |
| `raddai` | 04-divided-kingdom-b45 | 1150 BCE–1107 BCE (judah) |
| `ozem-son-of-jesse` | 04-divided-kingdom-b45 | 1150 BCE–1107 BCE (judah) |
| `seraiah-son-of-kenaz` | 04-divided-kingdom-b47 | 1510 BCE–1130 BCE (canaan) |
| `joab-son-of-seraiah` | 04-divided-kingdom-b47 | 1495 BCE–1080 BCE (canaan) |
| `nahath-son-of-zophai` | 04-divided-kingdom-b49 | 1280 BCE–1120 BCE (canaan) |
| `toah` | 04-divided-kingdom-b49 | 1280 BCE–1120 BCE (canaan) |

### Shifted by more than 50 years (93)

Window as written now, then after `--refresh`; the shift is the larger of the moves at either end.

| id | file | written now (region) | after --refresh (region) | largest shift (years) |
|---|---|---|---|---|
| `uz-son-of-nahor` | 01-patriarchs-b41 | 2090 BCE–1960 BCE (aram) | 2020 BCE–1960 BCE (aram) | 70 |
| `buz-son-of-nahor` | 01-patriarchs-b41 | 2090 BCE–1960 BCE (aram) | 2020 BCE–1960 BCE (aram) | 70 |
| `kemuel-son-of-nahor` | 01-patriarchs-b41 | 2090 BCE–1960 BCE (aram) | 2020 BCE–1960 BCE (aram) | 70 |
| `aram-son-of-kemuel` | 01-patriarchs-b41 | 2060 BCE–1870 BCE (aram) | 1990 BCE–1870 BCE (aram) | 70 |
| `chesed` | 01-patriarchs-b41 | 2090 BCE–1960 BCE (aram) | 2020 BCE–1960 BCE (aram) | 70 |
| `hazo` | 01-patriarchs-b41 | 2090 BCE–1960 BCE (aram) | 2020 BCE–1960 BCE (aram) | 70 |
| `pildash` | 01-patriarchs-b41 | 2090 BCE–1960 BCE (aram) | 2020 BCE–1960 BCE (aram) | 70 |
| `jidlaph` | 01-patriarchs-b41 | 2090 BCE–1960 BCE (aram) | 2020 BCE–1960 BCE (aram) | 70 |
| `adah-wife-of-esau` | 01-patriarchs-b41 | 1880 BCE–1835 BCE (canaan) | 1885 BCE–1755 BCE (canaan) | 80 |
| `pallu` | 01-patriarchs-b42 | 1740 BCE–1675 BCE (canaan) | 1740 BCE–1495 BCE (canaan) | 180 |
| `nepheg-son-of-izhar` | 02-exodus-and-judges-b43 | 1680 BCE–1490 BCE (canaan) | 1690 BCE–1555 BCE (canaan) | 65 |
| `zichri-son-of-izhar` | 02-exodus-and-judges-b43 | 1680 BCE–1490 BCE (canaan) | 1690 BCE–1555 BCE (canaan) | 65 |
| `sithri` | 02-exodus-and-judges-b43 | 1680 BCE–1490 BCE (canaan) | 1555 BCE–1470 BCE (sinai) | 125 |
| `abiasaph` | 02-exodus-and-judges-b43 | 1650 BCE–1400 BCE (canaan) | 1680 BCE–1505 BCE (canaan) | 105 |
| `assir-son-of-korah` | 02-exodus-and-judges-b43 | 1650 BCE–1400 BCE (canaan) | 1680 BCE–1505 BCE (canaan) | 105 |
| `elkanah-son-of-korah` | 02-exodus-and-judges-b43 | 1650 BCE–1400 BCE (canaan) | 1680 BCE–1505 BCE (canaan) | 105 |
| `nemuel` | 02-exodus-and-judges-b43 | 1680 BCE–1490 BCE (canaan) | 1690 BCE–1555 BCE (canaan) | 65 |
| `gilead-son-of-machir` | 02-exodus-and-judges-b43 | 1625 BCE–1545 BCE (transjordan) | 1690 BCE–1505 BCE (egypt) | 65 |
| `abi-ezer-son-of-gilead` | 02-exodus-and-judges-b43 | 1645 BCE–1455 BCE (egypt) | 1680 BCE–1540 BCE (egypt) | 85 |
| `helek` | 02-exodus-and-judges-b43 | 1645 BCE–1455 BCE (egypt) | 1680 BCE–1540 BCE (egypt) | 85 |
| `asriel` | 02-exodus-and-judges-b43 | 1645 BCE–1455 BCE (egypt) | 1680 BCE–1540 BCE (egypt) | 85 |
| `shechem-son-of-gilead` | 02-exodus-and-judges-b43 | 1645 BCE–1455 BCE (egypt) | 1680 BCE–1540 BCE (egypt) | 85 |
| `hepher-son-of-gilead` | 02-exodus-and-judges-b43 | 1575 BCE–1495 BCE (transjordan) | 1680 BCE–1495 BCE (transjordan) | 105 |
| `shemida` | 02-exodus-and-judges-b43 | 1645 BCE–1455 BCE (egypt) | 1680 BCE–1540 BCE (egypt) | 85 |
| `zelophehad` | 02-exodus-and-judges-b43 | 1525 BCE–1480 BCE (transjordan) | 1670 BCE–1480 BCE (transjordan) | 145 |
| `zabdi-son-of-zerah` | 02-exodus-and-judges-b44 | 1710 BCE–1585 BCE (canaan) | 1710 BCE–1490 BCE (canaan) | 95 |
| `azariah-son-of-ethan` | 04-divided-kingdom-b45 | 1680 BCE–1490 BCE (canaan) | 1690 BCE–1555 BCE (canaan) | 65 |
| `eker` | 04-divided-kingdom-b45 | 1620 BCE–1430 BCE (egypt) | 1670 BCE–1525 BCE (egypt) | 95 |
| `jamin-son-of-ram` | 04-divided-kingdom-b45 | 1620 BCE–1430 BCE (egypt) | 1670 BCE–1525 BCE (egypt) | 95 |
| `maaz` | 04-divided-kingdom-b45 | 1620 BCE–1430 BCE (egypt) | 1670 BCE–1525 BCE (egypt) | 95 |
| `shammai-son-of-onam` | 04-divided-kingdom-b45 | 1620 BCE–1430 BCE (egypt) | 1670 BCE–1525 BCE (egypt) | 95 |
| `jada` | 04-divided-kingdom-b45 | 1620 BCE–1430 BCE (egypt) | 1670 BCE–1525 BCE (egypt) | 95 |
| `nadab-son-of-shammai` | 04-divided-kingdom-b45 | 1585 BCE–1330 BCE (egypt) | 1660 BCE–1475 BCE (egypt) | 145 |
| `abishur` | 04-divided-kingdom-b45 | 1585 BCE–1330 BCE (egypt) | 1660 BCE–1475 BCE (egypt) | 145 |
| `ahban` | 04-divided-kingdom-b45 | 1550 BCE–1230 BCE (egypt) | 1650 BCE–1425 BCE (egypt) | 195 |
| `molid` | 04-divided-kingdom-b45 | 1550 BCE–1230 BCE (egypt) | 1650 BCE–1425 BCE (egypt) | 195 |
| `seled` | 04-divided-kingdom-b45 | 1550 BCE–1230 BCE (egypt) | 1650 BCE–1425 BCE (egypt) | 195 |
| `appaim` | 04-divided-kingdom-b45 | 1550 BCE–1230 BCE (egypt) | 1650 BCE–1425 BCE (egypt) | 195 |
| `ishi-son-of-appaim` | 04-divided-kingdom-b45 | 1515 BCE–1130 BCE (egypt) | 1640 BCE–1375 BCE (egypt) | 245 |
| `jether-son-of-jada` | 04-divided-kingdom-b45 | 1585 BCE–1330 BCE (egypt) | 1660 BCE–1475 BCE (egypt) | 145 |
| `jonathan-son-of-jada` | 04-divided-kingdom-b45 | 1585 BCE–1330 BCE (egypt) | 1660 BCE–1475 BCE (egypt) | 145 |
| `peleth-son-of-jonathan` | 04-divided-kingdom-b45 | 1550 BCE–1230 BCE (egypt) | 1650 BCE–1425 BCE (egypt) | 195 |
| `zaza` | 04-divided-kingdom-b45 | 1550 BCE–1230 BCE (egypt) | 1650 BCE–1425 BCE (egypt) | 195 |
| `ziph-son-of-mesha` | 04-divided-kingdom-b46 | 1620 BCE–1430 BCE (egypt) | 1670 BCE–1525 BCE (egypt) | 95 |
| `gazez` | 04-divided-kingdom-b46 | 1620 BCE–1430 BCE (egypt) | 1670 BCE–1525 BCE (egypt) | 95 |
| `madmannah` | 04-divided-kingdom-b46 | 1620 BCE–1430 BCE (egypt) | 1670 BCE–1525 BCE (egypt) | 95 |
| `machbenah` | 04-divided-kingdom-b46 | 1620 BCE–1430 BCE (egypt) | 1670 BCE–1525 BCE (egypt) | 95 |
| `gibea` | 04-divided-kingdom-b46 | 1620 BCE–1430 BCE (egypt) | 1670 BCE–1525 BCE (egypt) | 95 |
| `mibsam-son-of-shallum` | 04-divided-kingdom-b47 | 1680 BCE–1490 BCE (canaan) | 1690 BCE–1555 BCE (canaan) | 65 |
| `mishma-son-of-mibsam` | 04-divided-kingdom-b47 | 1650 BCE–1400 BCE (canaan) | 1680 BCE–1505 BCE (canaan) | 105 |
| `hammuel` | 04-divided-kingdom-b47 | 1620 BCE–1310 BCE (canaan) | 1670 BCE–1455 BCE (canaan) | 145 |
| `zaccur-son-of-hammuel` | 04-divided-kingdom-b47 | 1590 BCE–1215 BCE (canaan) | 1655 BCE–1405 BCE (canaan) | 190 |
| `shemaiah-son-of-joel` | 04-divided-kingdom-b48 | 1070 BCE–830 BCE (assyria) | 985 BCE–830 BCE (transjordan) | 85 |
| `jahath-son-of-libni` | 04-divided-kingdom-b49 | 1680 BCE–1490 BCE (canaan) | 1690 BCE–1555 BCE (canaan) | 65 |
| `zimmah` | 04-divided-kingdom-b49 | 1650 BCE–1400 BCE (canaan) | 1680 BCE–1505 BCE (canaan) | 105 |
| `joah-gershonite-levite` | 04-divided-kingdom-b49 | 1620 BCE–1310 BCE (canaan) | 1670 BCE–1455 BCE (canaan) | 145 |
| `iddo-gershonite-levite` | 04-divided-kingdom-b49 | 1590 BCE–1215 BCE (canaan) | 1655 BCE–1405 BCE (canaan) | 190 |
| `elkanah-son-of-assir` | 04-divided-kingdom-b49 | 1620 BCE–1310 BCE (canaan) | 1670 BCE–1455 BCE (canaan) | 145 |
| `ebiasaph` | 04-divided-kingdom-b49 | 1470 BCE–1215 BCE (canaan) | 1655 BCE–1405 BCE (canaan) | 190 |
| `libni-son-of-mahli` | 04-divided-kingdom-b49 | 1680 BCE–1490 BCE (canaan) | 1690 BCE–1555 BCE (canaan) | 65 |
| `shimei-son-of-libni` | 04-divided-kingdom-b49 | 1650 BCE–1400 BCE (canaan) | 1680 BCE–1505 BCE (canaan) | 105 |
| `uzzah-son-of-shimei` | 04-divided-kingdom-b49 | 1620 BCE–1310 BCE (canaan) | 1670 BCE–1455 BCE (canaan) | 145 |
| `shimea-son-of-uzzah` | 04-divided-kingdom-b49 | 1590 BCE–1215 BCE (canaan) | 1655 BCE–1405 BCE (canaan) | 190 |
| `shimei-gershonite-ancestor-asaph` | 04-divided-kingdom-b49 | 1650 BCE–1400 BCE (canaan) | 1680 BCE–1505 BCE (canaan) | 105 |
| `zimmah-son-of-shimei` | 04-divided-kingdom-b49 | 1620 BCE–1310 BCE (canaan) | 1670 BCE–1455 BCE (canaan) | 145 |
| `ethan-son-of-zimmah` | 04-divided-kingdom-b49 | 1590 BCE–1215 BCE (canaan) | 1655 BCE–1405 BCE (canaan) | 190 |
| `mahli-son-of-mushi` | 04-divided-kingdom-b49 | 1680 BCE–1490 BCE (canaan) | 1690 BCE–1555 BCE (canaan) | 65 |
| `shemer-father-of-bani` | 04-divided-kingdom-b49 | 1650 BCE–1400 BCE (canaan) | 1680 BCE–1505 BCE (canaan) | 105 |
| `bani-son-of-shemer` | 04-divided-kingdom-b49 | 1620 BCE–1310 BCE (canaan) | 1670 BCE–1455 BCE (canaan) | 145 |
| `amzi-son-of-bani` | 04-divided-kingdom-b49 | 1590 BCE–1215 BCE (canaan) | 1655 BCE–1405 BCE (canaan) | 190 |
| `jeush-son-of-bilhan` | 04-divided-kingdom-b50 | 1670 BCE–1480 BCE (canaan) | 1685 BCE–1555 BCE (canaan) | 75 |
| `ehud-son-of-bilhan` | 04-divided-kingdom-b50 | 1670 BCE–1480 BCE (canaan) | 1685 BCE–1555 BCE (canaan) | 75 |
| `chenaanah-son-of-bilhan` | 04-divided-kingdom-b50 | 1670 BCE–1480 BCE (canaan) | 1685 BCE–1555 BCE (canaan) | 75 |
| `zethan` | 04-divided-kingdom-b50 | 1670 BCE–1480 BCE (canaan) | 1685 BCE–1555 BCE (canaan) | 75 |
| `tarshish-son-of-bilhan` | 04-divided-kingdom-b50 | 1670 BCE–1480 BCE (canaan) | 1685 BCE–1555 BCE (canaan) | 75 |
| `ahishahar` | 04-divided-kingdom-b50 | 1670 BCE–1480 BCE (canaan) | 1685 BCE–1555 BCE (canaan) | 75 |
| `ulam-son-of-sheresh` | 04-divided-kingdom-b50 | 1645 BCE–1455 BCE (egypt) | 1680 BCE–1540 BCE (egypt) | 85 |
| `bedan-son-of-ulam` | 04-divided-kingdom-b50 | 1615 BCE–1365 BCE (egypt) | 1670 BCE–1490 BCE (egypt) | 125 |
| `ahian` | 04-divided-kingdom-b50 | 1615 BCE–1365 BCE (egypt) | 1670 BCE–1490 BCE (egypt) | 125 |
| `likhi` | 04-divided-kingdom-b50 | 1615 BCE–1365 BCE (egypt) | 1670 BCE–1490 BCE (egypt) | 125 |
| `aniam` | 04-divided-kingdom-b50 | 1615 BCE–1365 BCE (egypt) | 1670 BCE–1490 BCE (egypt) | 125 |
| `tahath-son-of-bered` | 04-divided-kingdom-b50 | 1645 BCE–1455 BCE (egypt) | 1680 BCE–1540 BCE (egypt) | 85 |
| `eleadah` | 04-divided-kingdom-b50 | 1615 BCE–1365 BCE (egypt) | 1670 BCE–1490 BCE (egypt) | 125 |
| `tahath-son-of-eleadah` | 04-divided-kingdom-b50 | 1585 BCE–1270 BCE (egypt) | 1655 BCE–1440 BCE (egypt) | 170 |
| `zabad-son-of-tahath` | 04-divided-kingdom-b50 | 1555 BCE–1180 BCE (egypt) | 1645 BCE–1390 BCE (egypt) | 210 |
| `birzaith` | 04-divided-kingdom-b50 | 1680 BCE–1490 BCE (canaan) | 1690 BCE–1555 BCE (canaan) | 65 |
| `japhlet` | 04-divided-kingdom-b50 | 1680 BCE–1490 BCE (canaan) | 1690 BCE–1555 BCE (canaan) | 65 |
| `shomer-son-of-heber` | 04-divided-kingdom-b50 | 1680 BCE–1490 BCE (canaan) | 1690 BCE–1555 BCE (canaan) | 65 |
| `hotham-son-of-heber` | 04-divided-kingdom-b50 | 1680 BCE–1490 BCE (canaan) | 1690 BCE–1555 BCE (canaan) | 65 |
| `shua-sister-of-japhlet` | 04-divided-kingdom-b50 | 1680 BCE–1490 BCE (canaan) | 1690 BCE–1555 BCE (canaan) | 65 |
| `pasach` | 04-divided-kingdom-b50 | 1650 BCE–1400 BCE (canaan) | 1680 BCE–1505 BCE (canaan) | 105 |
| `bimhal` | 04-divided-kingdom-b50 | 1650 BCE–1400 BCE (canaan) | 1680 BCE–1505 BCE (canaan) | 105 |
| `ashvath` | 04-divided-kingdom-b50 | 1650 BCE–1400 BCE (canaan) | 1680 BCE–1505 BCE (canaan) | 105 |


### Shifted by 50 years or less (71)

`tebah`, `gaham`, `tahash`, `maacah-son-of-nahor`, `hamul`, `heber-son-of-beriah`, `malchiel`, `libni-son-of-gershon`, `shimei-son-of-gershon`, `mahli-son-of-merari`, `mushi`, `eran`, `kish-father-of-saul`, `ethan-son-of-zerah`, `heman-son-of-zerah`, `ardon`, `jesher`, `shobab-son-of-caleb`, `tekoa-son-of-ashhur`, `ram-son-of-jerahmeel`, `ahijah-son-of-jerahmeel`, `bunah`, `oren`, `ozem-son-of-jerahmeel`, `onam-son-of-jerahmeel`, `mesha-son-of-caleb`, `haran-son-of-caleb`, `moza-son-of-caleb`, `sheber`, `tirhanah`, `shaaph-son-of-caleb`, `sheva`, `er-son-of-shelah`, `laadah`, `jokim`, `joash-married-moabite-women`, `saraph`, `jashubi-lehem`, `shallum-son-of-shaul`, `gog-son-of-shemaiah`, `shimei-son-of-gog`, `hebron-son-of-kohath`, `amminadab-son-of-kohath`, `assir-son-of-ebiasaph`, `tahath-son-of-assir`, `uriel-kohathite-levite`, `zephaniah-kohathite-ancestor-heman`, `uzzi-son-of-tola`, `rephaiah-son-of-tola`, `jeriel`, `jahmai`, `ibsam`, `shemuel-son-of-tola`, `ezbon-son-of-bela`, `uzzi-son-of-bela`, `uzziel-son-of-bela`, `jerimoth-son-of-bela`, `iri`, `zemirah`, `joash-son-of-becher`, `eliezer-son-of-becher`, `elioenai-son-of-becher`, `omri-son-of-becher`, `jeremoth-son-of-becher`, `abijah-son-of-becher`, `anathoth`, `alemeth-son-of-becher`, `bilhan-son-of-jediael`, `peresh`, `sheresh`, `bered`
