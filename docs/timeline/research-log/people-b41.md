# People batch 41: Nahor's and Abraham's other families, Esau's line, the Horites of Seir

Genealogy phase. File: `data/timeline/people/01-patriarchs-b41.toml`. Source: the verse texts on disk
(`nwtsty` English, `nwtsty-i` Italian; Gen 11, 14, 22, 23, 25, 26, 28, 36:1-30; 1 Chr 1:28-43 read for the
parallels). No Insight page was needed: every person is a name in a list; Bela of Gen 14 is dated by the
scene, as the other kings of that war already are. Nothing was written to `born`/`died`; the estimator wrote
one `Estimated:` period each. `importance = "minor"` for all (editorial). The kings of Edom (Gen 36:31 on) are
Batch 42 and are not touched.

## Counts

- Checklist ids in the batch: 85. All 85 added (3 under a changed id, see below), plus 2 new ids from splits (`timna-concubine-of-eliphaz`, `anah-son-of-zibeon`): 87 entries.
- Already present: none of the 85 (existing anchors used as links: `nahor-son-of-terah`, `haran-son-of-terah`, `milcah-wife-of-nahor`, `abraham`, `keturah`, `ishmael-son-of-abraham`, `esau`).
- Dated by a scene: 1 (`bela-king-of-zoar`, window of the war of Gen 14, same as `bera`, low).
- Estimated (period written by the script): 53. Unreachable ("cannot be placed", 33): listed below.
- Left out: nothing. Not in the checklist and not added: the sons of Dedan (Asshurim, Letushim, Leummim, Gen 25:3).
- `check --strict`: 0 errors; 33 warnings, all "cannot be placed" for the unreachable people.

## Ids changed (old -> new)

- `maacah-concubine-of-nahor` -> `maacah-son-of-nahor`: Gen 22:24 says Reumah, the concubine, bore sons: Tebah, Gaham, Tahash, Maacah. Maacah is a son, sex male.
- `midian` -> `midian-son-of-abraham`: `midian` is already a region id.
- `anah-father-of-oholibamah` -> `anah-parent-of-oholibamah`: Gen 36:2 does not say if this Anah is a man or a woman (no `sex` written).
- `timna-sister-of-lotan`: kept, but only for the Timna of Gen 36:22; the concubine of Gen 36:12 is the new id `timna-concubine-of-eliphaz`.

## Splits (new ids that are not in the checklist)

- `timna-concubine-of-eliphaz` (Gen 36:12) and `timna-sister-of-lotan` (Gen 36:22): no verse says they are one woman, and 36:12 does not mention Lotan. Kept apart; Amalek's parents are Eliphaz and the concubine Timna. A `relations` entry ties the concubine to Eliphaz and the sister to Lotan (sibling). Effect: the Horite branch has no dated relative and is unreachable (see below); if the owner decides they are one woman, merging links the Horites to Esau's line and they get dated.
- `anah-son-of-zibeon` (Gen 36:24-25; 1 Chr 1:40-41): the checklist had one `anah-son-of-seir` for "son of Seir, found hot springs". Gen 36:20 lists Anah among the sons of Seir, and Gen 36:24 lists an Anah as son of Zibeon, who is himself a son of Seir. One man cannot have both Seir and Zibeon as father without the verse saying so, so there are two: `anah-son-of-seir` (36:20) and `anah-son-of-zibeon` (36:24-25; father of Dishon and of a daughter Oholibamah). Dishon-son-of-anah's parent and the hot-springs note sit on the second.

## Family links, by decision

- `parents` only where the verse says "son of", "bore", "became father": Gen 22:20-24 (Nahor with Milcah or Reumah), 25:2-4 (Abraham with Keturah; Jokshan; Midian), 25:13-16 (Ishmael), 36:4-5, 10-14 (Esau with the wife), 36:11-13, 36:20-26.
- Haran is the father of Iscah (Gen 11:29). `milcah-wife-of-nahor` already has Haran as parent.
- Esau's wives: `spouses = ["esau"]` on Adah, Oholibamah and Basemath daughter of Ishmael (Gen 36:2-3 "Esau took his wives"). Esau's entry lists only Judith, Basemath daughter of Elon and Mahalath: see "To add outside".
- Oholibamah: `parents = anah-parent-of-oholibamah`, `ancestors = zibeon-the-hivite` (36:2 "granddaughter of Zibeon": one generation skipped by the verse's own words, Anah's own father is not stated as a "son of" for this Anah).
- Concubines (Reumah, Timna) have no `spouses`: no marriage is stated. Gen 25:1 calls Keturah a wife but 1 Chr 1:32 a concubine: left as the existing entry has it.
- The kings of Edom: none linked (Batch 42). Gen 36:15-19 and 36:29-30 "sheikh" lists are not father-son lines and are cited only as roles in notes. Korah appears among Eliphaz's sheikhs in Gen 36:16 and as Esau's son in 36:5, 14, 18: the verses do not explain it; nothing is linked from it.
- `Dishon`: 1 Chr 1:41 reads "the son of Anah was Dishon; the sons of Dishon were Hemdan, Eshban, Ithran, Cheran", so the four have `dishon-son-of-anah` as parent. Gen 36:26 alone is ambiguous (Dishon son of Seir, Gen 36:21, comes in the same list order).
- `groups` not written: there is no group for Hittites, Hivites, Horites, Edomites or Ishmaelites in `data/timeline/groups/`. Verses state "Hittite" (Beeri, Elon), "Hivite" (Zibeon), "Horite" (Seir).

## People added

| id | parents / ancestors | estimated window (dry run) | verse |
| --- | --- | --- | --- |
| `iscah` | haran-son-of-terah | unreachable | Gen 11:29 |
| `uz-son-of-nahor` | nahor-son-of-terah, milcah-wife-of-nahor | 2090 BCE – 1960 BCE (scene) | Gen 22:21 |
| `buz-son-of-nahor` | nahor-son-of-terah, milcah-wife-of-nahor | 2090 BCE – 1960 BCE (scene) | Gen 22:21 |
| `kemuel-son-of-nahor` | nahor-son-of-terah, milcah-wife-of-nahor | 2090 BCE – 1960 BCE (scene) | Gen 22:21 |
| `aram-son-of-kemuel` | kemuel-son-of-nahor | 2060 BCE – 1870 BCE (scene) | Gen 22:21 |
| `chesed` | nahor-son-of-terah, milcah-wife-of-nahor | 2090 BCE – 1960 BCE (scene) | Gen 22:22 |
| `hazo` | nahor-son-of-terah, milcah-wife-of-nahor | 2090 BCE – 1960 BCE (scene) | Gen 22:22 |
| `pildash` | nahor-son-of-terah, milcah-wife-of-nahor | 2090 BCE – 1960 BCE (scene) | Gen 22:22 |
| `jidlaph` | nahor-son-of-terah, milcah-wife-of-nahor | 2090 BCE – 1960 BCE (scene) | Gen 22:22 |
| `reumah` | - | unreachable | Gen 22:24 |
| `tebah` | nahor-son-of-terah, reumah | 2090 BCE – 1960 BCE (scene) | Gen 22:24 |
| `gaham` | nahor-son-of-terah, reumah | 2090 BCE – 1960 BCE (scene) | Gen 22:24 |
| `tahash` | nahor-son-of-terah, reumah | 2090 BCE – 1960 BCE (scene) | Gen 22:24 |
| `maacah-son-of-nahor` | nahor-son-of-terah, reumah | 2090 BCE – 1960 BCE (scene) | Gen 22:24 |
| `zohar` | - | unreachable | Gen 23:8, Gen 25:9 |
| `zimran` | abraham, keturah | 1990 BCE – 1925 BCE (scene) | Gen 25:2 |
| `jokshan` | abraham, keturah | 1990 BCE – 1925 BCE (scene) | Gen 25:2 |
| `medan` | abraham, keturah | 1990 BCE – 1925 BCE (scene) | Gen 25:2 |
| `midian-son-of-abraham` | abraham, keturah | 1990 BCE – 1925 BCE (scene) | Gen 25:2 |
| `ishbak` | abraham, keturah | 1990 BCE – 1925 BCE (scene) | Gen 25:2 |
| `shuah` | abraham, keturah | 1990 BCE – 1925 BCE (scene) | Gen 25:2 |
| `sheba-son-of-jokshan` | jokshan | 1960 BCE – 1830 BCE (scene) | Gen 25:3 |
| `dedan-son-of-jokshan` | jokshan | 1960 BCE – 1830 BCE (scene) | Gen 25:3 |
| `ephah-son-of-midian` | midian-son-of-abraham | 1960 BCE – 1830 BCE (scene) | Gen 25:4 |
| `epher-son-of-midian` | midian-son-of-abraham | 1960 BCE – 1830 BCE (scene) | Gen 25:4 |
| `hanoch-son-of-midian` | midian-son-of-abraham | 1960 BCE – 1830 BCE (scene) | Gen 25:4 |
| `abida` | midian-son-of-abraham | 1960 BCE – 1830 BCE (scene) | Gen 25:4 |
| `eldaah` | midian-son-of-abraham | 1960 BCE – 1830 BCE (scene) | Gen 25:4 |
| `nebaioth` | ishmael-son-of-abraham | 1905 BCE – 1840 BCE (scene) | Gen 25:13-15 |
| `kedar` | ishmael-son-of-abraham | 1905 BCE – 1840 BCE (scene) | Gen 25:13-15 |
| `adbeel` | ishmael-son-of-abraham | 1905 BCE – 1840 BCE (scene) | Gen 25:13-15 |
| `mibsam-son-of-ishmael` | ishmael-son-of-abraham | 1905 BCE – 1840 BCE (scene) | Gen 25:13-15 |
| `mishma-son-of-ishmael` | ishmael-son-of-abraham | 1905 BCE – 1840 BCE (scene) | Gen 25:13-15 |
| `dumah` | ishmael-son-of-abraham | 1905 BCE – 1840 BCE (scene) | Gen 25:13-15 |
| `massa` | ishmael-son-of-abraham | 1905 BCE – 1840 BCE (scene) | Gen 25:13-15 |
| `hadad-son-of-ishmael` | ishmael-son-of-abraham | 1905 BCE – 1840 BCE (scene) | Gen 25:13-15 |
| `tema` | ishmael-son-of-abraham | 1905 BCE – 1840 BCE (scene) | Gen 25:13-15 |
| `jetur` | ishmael-son-of-abraham | 1905 BCE – 1840 BCE (scene) | Gen 25:13-15 |
| `naphish` | ishmael-son-of-abraham | 1905 BCE – 1840 BCE (scene) | Gen 25:13-15 |
| `kedemah` | ishmael-son-of-abraham | 1905 BCE – 1840 BCE (scene) | Gen 25:13-15 |
| `beeri-father-of-judith` | - | unreachable | Gen 26:34 |
| `elon-the-hittite` | - | unreachable | Gen 26:34, Gen 36:2 |
| `adah-wife-of-esau` | elon-the-hittite | unreachable | Gen 36:2, Gen 36:4, Gen 36:10 |
| `anah-parent-of-oholibamah` | - | unreachable | Gen 36:2, Gen 36:14, Gen 36:18 |
| `zibeon-the-hivite` | - | unreachable | Gen 36:2 |
| `oholibamah-wife-of-esau` | anah-parent-of-oholibamah ; anc: zibeon-the-hivite | unreachable | Gen 36:2, Gen 36:5, Gen 36:14, Gen 36:18 |
| `basemath-daughter-of-ishmael` | ishmael-son-of-abraham | 1905 BCE – 1840 BCE (scene) | Gen 36:3, Gen 36:4, Gen 36:10 |
| `eliphaz-son-of-esau` | esau, adah-wife-of-esau | 1830 BCE – 1765 BCE (scene) | Gen 36:4, Gen 36:10, Gen 36:11, Gen 36:15 |
| `reuel-son-of-esau` | esau, basemath-daughter-of-ishmael | 1830 BCE – 1765 BCE (scene) | Gen 36:4, Gen 36:10, Gen 36:13 |
| `jeush-son-of-esau` | esau, oholibamah-wife-of-esau | 1830 BCE – 1765 BCE (scene) | Gen 36:5, Gen 36:14, Gen 36:18 |
| `jalam` | esau, oholibamah-wife-of-esau | 1830 BCE – 1765 BCE (scene) | Gen 36:5, Gen 36:14, Gen 36:18 |
| `korah-son-of-esau` | esau, oholibamah-wife-of-esau | 1830 BCE – 1765 BCE (scene) | Gen 36:5, Gen 36:14, Gen 36:18 |
| `teman` | eliphaz-son-of-esau | 1800 BCE – 1670 BCE (scene) | Gen 36:11, Gen 36:15 |
| `omar` | eliphaz-son-of-esau | 1800 BCE – 1670 BCE (scene) | Gen 36:11, Gen 36:15 |
| `zepho` | eliphaz-son-of-esau | 1800 BCE – 1670 BCE (scene) | Gen 36:11, Gen 36:15 |
| `gatam` | eliphaz-son-of-esau | 1800 BCE – 1670 BCE (scene) | Gen 36:11, Gen 36:15 |
| `kenaz-son-of-eliphaz` | eliphaz-son-of-esau | 1800 BCE – 1670 BCE (scene) | Gen 36:11, Gen 36:15 |
| `timna-concubine-of-eliphaz` | - | unreachable | Gen 36:12 |
| `amalek` | eliphaz-son-of-esau, timna-concubine-of-eliphaz | 1800 BCE – 1670 BCE (scene) | Gen 36:12, Gen 36:16 |
| `nahath-son-of-reuel` | reuel-son-of-esau | 1800 BCE – 1670 BCE (scene) | Gen 36:13, Gen 36:17 |
| `zerah-son-of-reuel` | reuel-son-of-esau | 1800 BCE – 1670 BCE (scene) | Gen 36:13, Gen 36:17 |
| `shammah-son-of-reuel` | reuel-son-of-esau | 1800 BCE – 1670 BCE (scene) | Gen 36:13, Gen 36:17 |
| `mizzah` | reuel-son-of-esau | 1800 BCE – 1670 BCE (scene) | Gen 36:13, Gen 36:17 |
| `seir` | - | unreachable | Gen 36:20, Gen 36:21 |
| `lotan` | seir | unreachable | Gen 36:20, Gen 36:21, Gen 36:29, Gen 36:30 |
| `shobal-son-of-seir` | seir | unreachable | Gen 36:20, Gen 36:21, Gen 36:29, Gen 36:30 |
| `zibeon-son-of-seir` | seir | unreachable | Gen 36:20, Gen 36:21, Gen 36:29, Gen 36:30 |
| `anah-son-of-seir` | seir | unreachable | Gen 36:20, Gen 36:21, Gen 36:29, Gen 36:30 |
| `dishon-son-of-seir` | seir | unreachable | Gen 36:20, Gen 36:21, Gen 36:29, Gen 36:30 |
| `ezer-son-of-seir` | seir | unreachable | Gen 36:20, Gen 36:21, Gen 36:29, Gen 36:30 |
| `dishan` | seir | unreachable | Gen 36:20, Gen 36:21, Gen 36:29, Gen 36:30 |
| `hori-son-of-lotan` | lotan | unreachable | Gen 36:22 |
| `hemam` | lotan | unreachable | Gen 36:22 |
| `timna-sister-of-lotan` | - | unreachable | Gen 36:22 |
| `alvan` | shobal-son-of-seir | unreachable | Gen 36:23 |
| `manahath` | shobal-son-of-seir | unreachable | Gen 36:23 |
| `ebal` | shobal-son-of-seir | unreachable | Gen 36:23 |
| `shepho` | shobal-son-of-seir | unreachable | Gen 36:23 |
| `onam-son-of-shobal` | shobal-son-of-seir | unreachable | Gen 36:23 |
| `aiah-son-of-zibeon` | zibeon-son-of-seir | unreachable | Gen 36:24 |
| `anah-son-of-zibeon` | zibeon-son-of-seir | unreachable | Gen 36:24, Gen 36:25 |
| `dishon-son-of-anah` | anah-son-of-zibeon | unreachable | Gen 36:25, Gen 36:26 |
| `hemdan` | dishon-son-of-anah | unreachable | Gen 36:26 |
| `eshban` | dishon-son-of-anah | unreachable | Gen 36:26 |
| `ithran-son-of-dishon` | dishon-son-of-anah | unreachable | Gen 36:26 |
| `cheran` | dishon-son-of-anah | unreachable | Gen 36:26 |
| `bela-king-of-zoar` | - | 1943 BCE – 1933 BCE (scene) | Gen 14:2, Gen 14:8 |

## Unreachable (no dated relative through `parents`), with their links

- `iscah` (parent haran-son-of-terah): Haran has a birth only as "after 2078 BCE", no reference year. `reumah` (no parents stated; the estimator walks only `parents`, so her dated sons do not date her).
- `zohar` (no link, see below), `beeri-father-of-judith` (no link, see below).
- `elon-the-hittite` (father of Adah), `adah-wife-of-esau` (parent elon-the-hittite), `oholibamah-wife-of-esau` (parent anah-parent-of-oholibamah; ancestor zibeon-the-hivite), `anah-parent-of-oholibamah`, `zibeon-the-hivite`: the estimator does not date from `spouses` or from estimated children, so the mothers of Esau's sons have no window although their children do. `timna-concubine-of-eliphaz` likewise.
- The whole Horite branch: `seir`, `lotan`, `shobal-son-of-seir`, `zibeon-son-of-seir`, `anah-son-of-seir`, `dishon-son-of-seir`, `ezer-son-of-seir`, `dishan`, `hori-son-of-lotan`, `hemam`, `timna-sister-of-lotan`, `alvan`, `manahath`, `ebal`, `shepho`, `onam-son-of-shobal`, `aiah-son-of-zibeon`, `anah-son-of-zibeon`, `dishon-son-of-anah`, `hemdan`, `eshban`, `ithran-son-of-dishon`, `cheran`. The verses give no tie to a dated person (Esau settles in Seir's land, Gen 36:8, but no verse makes the Horites his relatives by blood). Seir's own words: "the inhabitants of the land" (Gen 36:20).

## Possible same-person pairs (not merged)

- `timna-concubine-of-eliphaz` and `timna-sister-of-lotan` (Gen 36:12; 36:22; 1 Chr 1:36, 39).
- `zibeon-the-hivite` (Gen 36:2) and `zibeon-son-of-seir` (Gen 36:20, 24): Hivite or Horite; the Zibeon of 36:24 has a son Anah with a daughter Oholibamah, which matches 36:2 (granddaughter of Zibeon). The textual difference Hivite/Horite is not explained by the verses.
- `anah-parent-of-oholibamah` (36:2) and `anah-son-of-zibeon` (36:24-25), `oholibamah-wife-of-esau` and the Oholibamah of Gen 36:25 (no separate entry made for her).
- `anah-son-of-seir` (36:20) and `anah-son-of-zibeon` (36:24): see Splits.
- `dishon-son-of-seir` (36:21) and `dishon-son-of-anah` (36:25).
- `adah-wife-of-esau` and `basemath-daughter-of-elon` (Gen 26:34 vs 36:2: both daughters of Elon the Hittite, different names), `basemath-daughter-of-ishmael` (36:3) and `mahalath-daughter-of-ishmael` (28:9): both daughters of Ishmael and sisters of Nebaioth, different names.

## To add outside this file

- `ephron` (01-patriarchs.toml): `parents = ["zohar"]` (Gen 23:8; 25:9). This would date Zohar.
- `judith` (01-patriarchs.toml): `parents = ["beeri-father-of-judith"]` (Gen 26:34).
- `basemath-daughter-of-elon`: `parents = ["elon-the-hittite"]` (Gen 26:34).
- `esau`: `spouses` add `adah-wife-of-esau`, `oholibamah-wife-of-esau`, `basemath-daughter-of-ishmael` (Gen 36:2-3).
- `jobab` of Gen 36:33 (Batch 42, `jobab-king-of-edom`): `parents = ["zerah-son-of-reuel"]` ("Jobab the son of Zerah of Bozrah"), a "son of" link; I did not read 36:31+.
- Batch 42 children of Seir's line (Bilhan, Zaavan, Akan of Ezer; Uz, Aran of Dishan) should use `ezer-son-of-seir` and `dishan`; `hori-son-of-lotan`.
- Region/groups: Hittite, Hivite, Horite, Edomite, Ishmaelite groups for the `groups` field if the owner wants them.
- Possible `Esau`-Seir link: none stated.
