# People batch 43: Levi's line (Ex 6), tribal chiefs of Numbers, Num 26 clan founders

File: `data/timeline/people/02-exodus-and-judges-b43.toml`. Verses read from the on-disk NWT text (EN and IT): Ex 6:14-25, 24:1,9, 38:21, Lev 9:1, 10:1-4, Num 1:5-16, 3:1-35, 4:28, 7:1-2, 10:11-36, 24:7, 26:5-37, 26:58-61, 27:1, 36:10-11, Josh 17:1-3. Pages opened: it-2 "Jethro" (https://wol.jw.org/en/wol/d/r1/lp-e/1200002454), it-1 "Abi-ezer" (.../1200000035), it-1 "Agag" (.../1200000130).

## Counts

- Added: 64 of the 65 ids. Already present: 0. Left out: 1 (`agag-amalekite-king-named`).
- Own periods written (datable people, brief's exception): 25. Estimator periods written by `--write`: 35.
- Strict check (with a temporary stub for `gershon` and `merari`, removed): 0 errors; warnings "cannot be placed" only for `putiel`, `nemuel`, `izhar-son-of-kohath`, `uzziel-son-of-kohath`.

## Left out

- `agag-amalekite-king-named` (Num 24:7): only the comparison in Balaam's saying ("higher than Agag"); no family tie, no scene he acts in, so no time basis. it-1 "Agag" (opened) dates the words to c. 1473 BCE, says Agag may be an Amalekite royal title or a repeated personal name, and does not say whether he is the Agag of 1 Sam 15 (existing `agag-amalekite-king-spared`). Not merged.

## Ids renamed

- `tirzah` -> `tirzah-daughter-of-zelophehad` (the id `tirzah` is a place in `places/more-places.toml`).

## In b42 and the dependency on it

None of my people is a Gen 46 son of Jacob's sons (Libni, Shimei, Izhar and the others are grandsons; Gen 46:11 lists only Gershon, Kohath, Merari), so nothing was left out as "in b42". I use two b42 ids as parents: `gershon` (Libni, Shimei) and `merari` (Mahli, Mushi). Until 01-patriarchs-b42.toml is merged, the strict check reports an unknown parent for these four.

## People added

Window = estimator dry run. "own" = a period I wrote (all notes start `Window:`; confidence low unless stated).

| id | parents | window or own period | verse |
|---|---|---|---|
| libni-son-of-gershon | gershon | 1710-1585 BCE | Ex 6:17; Num 3:18 |
| shimei-son-of-gershon | gershon | 1710-1585 BCE | Ex 6:17; Num 3:18 |
| izhar-son-of-kohath | kohath | conflict, none written | Ex 6:18; Num 3:19 |
| uzziel-son-of-kohath | kohath | conflict, none written | Ex 6:18; Num 3:19 |
| mahli-son-of-merari | merari | 1710-1585 BCE | Ex 6:19 |
| mushi | merari | 1710-1585 BCE | Ex 6:19 |
| korah-son-of-izhar | izhar-son-of-kohath | own: 1512-1474 BCE (rebellion, as Dathan/Abiram) | Ex 6:21; Num 16:1; 26:9-11 |
| nepheg-son-of-izhar | izhar-son-of-kohath | 1680-1490 BCE | Ex 6:21 |
| zichri-son-of-izhar | izhar-son-of-kohath | 1680-1490 BCE | Ex 6:21 |
| elizaphan-son-of-uzziel | uzziel-son-of-kohath | own: 1512 BCE (chieftain, Num 3:30) | Ex 6:22; Lev 10:4; Num 3:30 |
| mishael-son-of-uzziel | uzziel-son-of-kohath | own: 1512 BCE (Lev 10:4) | Ex 6:22; Lev 10:4 |
| sithri | uzziel-son-of-kohath | 1680-1490 BCE | Ex 6:22 |
| nadab-son-of-aaron | aaron, elisheba | own: 1513-1512 BCE | Ex 6:23; 24:1; Lev 10:1-2; Num 3:4 |
| abihu | aaron, elisheba | own: 1513-1512 BCE | same |
| ithamar | aaron, elisheba | own: 1513-1512 BCE | Ex 6:23; 38:21; Num 3:4; 4:28 |
| abiasaph | korah-son-of-izhar | 1650-1400 BCE | Ex 6:24 |
| assir-son-of-korah | korah-son-of-izhar | 1650-1400 BCE | Ex 6:24 |
| elkanah-son-of-korah | korah-son-of-izhar | 1650-1400 BCE | Ex 6:24 |
| putiel | none (relation to eleazar-son-of-aaron: father of his wife) | unreachable | Ex 6:25 |
| elizur | shedeur | own: 1512 BCE, medium | Num 1:5; 10:18 |
| shedeur | - | 1565-1520 BCE | Num 1:5 |
| shelumiel | zurishaddai | own: 1512 BCE, medium | Num 1:6; 10:19 |
| zurishaddai | - | 1565-1520 BCE | Num 1:6 |
| nethanel-son-of-zuar | zuar | own: 1512 BCE, medium | Num 1:8; 10:15 |
| zuar | - | 1565-1520 BCE | Num 1:8 |
| eliab-son-of-helon | helon | own: 1512 BCE, medium | Num 1:9; 10:16 |
| helon | - | 1565-1520 BCE | Num 1:9 |
| elishama-son-of-ammihud | ammihud-father-of-elishama | own: 1512 BCE, medium | Num 1:10; 10:22 |
| ammihud-father-of-elishama | - | 1565-1520 BCE | Num 1:10 |
| gamaliel-son-of-pedahzur | pedahzur | own: 1512 BCE, medium | Num 1:10; 10:23 |
| pedahzur | - | 1565-1520 BCE | Num 1:10 |
| abidan | gideoni | own: 1512 BCE, medium | Num 1:11; 10:24 |
| gideoni | - | 1565-1520 BCE | Num 1:11 |
| ahiezer-son-of-ammishaddai | ammishaddai | own: 1512 BCE, medium | Num 1:12; 10:25 |
| ammishaddai | - | 1565-1520 BCE | Num 1:12 |
| pagiel | ochran | own: 1512 BCE, medium | Num 1:13; 10:26 |
| ochran | - | 1565-1520 BCE | Num 1:13 |
| eliasaph-son-of-deuel | deuel | own: 1512 BCE, medium | Num 1:14; 10:20 |
| deuel | - | 1565-1520 BCE | Num 1:14 |
| ahira | enan | own: 1512 BCE, medium | Num 1:15; 10:27 |
| enan | - | 1565-1520 BCE | Num 1:15 |
| eliasaph-son-of-lael | lael | own: 1512 BCE (Num 3 lies between Num 1:1 and 10:11) | Num 3:24 |
| lael | - | 1565-1520 BCE | Num 3:24 |
| zuriel | abihail-father-of-zuriel | own: 1512 BCE | Num 3:35 |
| abihail-father-of-zuriel | - | 1565-1520 BCE | Num 3:35 |
| hobab | jethro (see below) | own: 1512 BCE (Num 10:29 follows 10:11) | Num 10:29 |
| nemuel | eliab-son-of-pallu | unreachable (father has only "before 1474 BCE", no period) | Num 26:9 |
| gilead-son-of-machir | machir-son-of-manasseh | 1625-1545 BCE | Num 26:29; 27:1 |
| abi-ezer-son-of-gilead | gilead-son-of-machir | 1645-1455 BCE | Num 26:30; Josh 17:2 |
| helek | gilead-son-of-machir | 1645-1455 BCE | Num 26:30 |
| asriel | gilead-son-of-machir | 1645-1455 BCE | Num 26:31 |
| shechem-son-of-gilead | gilead-son-of-machir | 1645-1455 BCE | Num 26:31 |
| hepher-son-of-gilead | gilead-son-of-machir | 1575-1495 BCE | Num 26:32; 27:1 |
| shemida | gilead-son-of-machir | 1645-1455 BCE | Num 26:32 |
| zelophehad | hepher-son-of-gilead | 1525-1480 BCE | Num 26:33; 27:1; Josh 17:3 |
| mahlah-daughter-of-zelophehad, noah-daughter-of-zelophehad, hoglah, milcah-daughter-of-zelophehad, tirzah-daughter-of-zelophehad | zelophehad | own: 1474-1473 BCE (Num 27:1-7, plains of Moab) | Num 26:33; 27:1; 36:11 |
| shuthelah-son-of-ephraim | ephraim | 1705-1640 BCE | Num 26:35-36 |
| becher-son-of-ephraim | ephraim | 1705-1640 BCE | Num 26:35 |
| tahan-son-of-ephraim | ephraim | 1705-1640 BCE | Num 26:35 |
| eran | shuthelah-son-of-ephraim | 1675-1545 BCE | Num 26:36 |

Chiefs' periods are 1512 BCE at `medium` (Num 1:1 says "second year", 1513 - 1 as in the entry census-at-sinai; Num 7 and 10:11-28 fall in the same year). The other own periods are `low` windows derived from entries (law-covenant, aaron-and-sons-installed, census-at-sinai, departure-from-sinai, korah-rebellion, death-of-moses). Nahshon (Num 1:7) already exists and is not touched.

## Judgment calls

- Hobab: `parents = ["jethro"]`. Num 10:29 says "son of Reuel the Midianite, the father-in-law of Moses"; the link to the existing Jethro rests on it-2 "Jethro" (opened), which says Jethro is also called Reuel and calls Hobab his son. The page does not say it as "Reuel is Hobab's father" and notes that Judg 4:11 also calls Hobab Moses' father-in-law. The owner may prefer to drop the link.
- Abi-ezer: id kept; name Abi-ezer with alias Iezer (Num 26:30 prints Iezer; it-1 "Abi-ezer" says it is the short form).
- Elizaphan: name per Num 3:30, alias Elzaphan (Ex 6:22; Lev 10:4).
- No tribe groups exist in `groups/groups.toml`, so `groups` is not written; the tribe is in notes and period labels.
- Chiefs' fathers are not linked to the tribal forefather: the verses say "of Reuben" and do not state the generations.

## Estimator conflicts (nothing written)

`izhar-son-of-kohath` (above 1710-1586, below 1562-1485) and `uzziel-son-of-kohath` (above 1710-1586, below 1562-1523): the sons' periods (Korah 1512-1474; Mishael and Elizaphan 1512) are adult scenes, not first appearances, and the estimator reads them as the start of life. The links are right per Ex 6:18, 21-22; these two stay unplaced.

## Possible same-person pairs (not merged)

- Nemuel of Simeon (Num 26:12) = Jemuel of Gen 46:10 (b42); my `nemuel` is the Reuben one (Num 26:9).
- `becher-son-of-ephraim` (Num 26:35) vs Becher son of Benjamin (Gen 46:21, b42): different fathers, two men.
- `shuthelah-son-of-ephraim` vs 1 Chr 7:20; `asriel` vs 1 Chr 7:14; `abi-ezer-son-of-gilead` vs 1 Chr 7:18 (son of Hammolecheth, sister of Gilead; it-1 "Abi-ezer" says some take him for the same man and does not decide): batch 50 decides.
- `gilead-son-of-machir` vs existing `gilead-father-of-jephthah`; `shechem-son-of-gilead` vs `shechem-son-of-hamor`; `elkanah-son-of-korah` vs the Elkanahs of 1 Chr 6: no verse read says one man.
- Agag of Num 24:7 vs `agag-amalekite-king-spared`.

## Links to add to entries outside my file

- `eliab-son-of-pallu`: `parents = ["pallu"]` (Num 26:8, once b42 adds Pallu); this would also place `nemuel`.
- Tribe groups (none exist) would let `groups` be filled for chiefs and clan founders.
