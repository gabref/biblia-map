# People batch 49 (genealogy phase): 1 Chr 6:2-46 (priest and Levite lines)

File: `data/timeline/people/04-divided-kingdom-b49.toml`. Branch `worktree-agent-a955eb14f07721d5c`.

## Counts

- Triage list: 65 checklist rows with a verse in 1 Chr 6:2-47. 34 of them were already in the data (Kohath's sons, Aaron's line to Phinehas, Zadok, Ahimaaz, Hilkiah, Seraiah, Samuel's line, Heman, Asaph, Ethan the singer, Korah's sons and others): linked, not duplicated.
- Added: 67 entries = 63 list rows under their checklist id + 1 list row renamed (`azariah-son-of-joel`) + 3 new people not in the checklist. The 65th row, `zophai`, is the existing `zuph` (not added).
- Dated from a scene: 0 (1 Chr 6 gives no scene; every date is the estimator's).
- Dated by the estimator (`--write`): 37. The `Estimated:` periods are the estimator's and were not edited.
- Unplaced ("cannot be placed", the only warnings of this file): 30, listed with "unplaced" in the table. They are too far (more than 6 generations) from any dated relative, or hang from such a man.
- Left out: none.
- `check --strict`: 0 errors; the only warnings of this file are those 30.

## Ids renamed (old -> new)

- `azariah-son-of-joel` -> `azariah-son-of-zephaniah` (1 Chr 6:36: Azariah is Zephaniah's son and Joel's father; the checklist row has it backwards).
- `zophai` (checklist row, no entry): not added; Zophai is the existing `zuph` (Insight on Zuph and Zophai). `nahath-son-of-zophai` has `parents = ["zuph"]`.
- New ids not in the checklist: `elkanah-son-of-assir` (6:23), `zimmah-son-of-shimei` (6:42), `mahli-son-of-mushi` (6:47).

## Possible same-person pairs (not merged)

- `zimmah` (6:20) and `zimmah-son-of-shimei` (6:42): Insight on Zimmah says only "possibly" one man.
- `ethan-son-of-zimmah` (Gershonite, 6:42) and the singer `ethan` (Merarite, son of Kishi, 6:44): kept apart.
- `elkanah-son-of-assir` (6:23) and the existing `elkanah-son-of-korah` (Ex 6:24, brother of Assir): different position in the line. The Elkanahs of 6:25 and 6:35-36 are separate entries.
- `ebiasaph` (6:23, 6:37) and the existing `abiasaph` (Ex 6:24): possibly the same.
- Names that recur in several lines (Libni, Mahli, Shimei, Uzzah, Shimea, Amaziah, Hilkiah, Azariah, Zerah) are each their own entry with a distinguishing id.

## To add outside this file

- `hilkiah-high-priest` (`data/timeline/people/04-prophets.toml`): add `parents = ["shallum-son-of-zadok"]` (1 Chr 6:13, Ezra 7:1-2: Shallum became father to Hilkiah). It has no parent now; this also lets Shallum and his line be placed.
- Checklist `data/checklists/people.csv`: add rows for `elkanah-son-of-assir`, `zimmah-son-of-shimei`, `mahli-son-of-mushi`; rename `azariah-son-of-joel` to `azariah-son-of-zephaniah`; point the `zophai` row at `zuph`; fill the `entry` column for the rows added here.
- `ahimoth` has no parent: 1 Chr 6:25 does not say which Elkanah is his father (6:23 or 6:36), so the link is not written.
- Outside this batch: 6:47-53 (the priest line repeated) and 6:54-81 (Levite cities).

## Unreachable people

The 30 unplaced entries (the table rows marked "unplaced") get a window once a nearer relative is dated, for example the Shallum-Hilkiah link above, or a date for the Kohathite line of Samuel.

## People added

| id | parents | window (est. = estimator) | verses |
| --- | --- | --- | --- |
| `abishua` | phinehas-son-of-eleazar | est. 1455 BCE to 1370 BCE | 1 Chr 6:4 |
| `bukki-son-of-abishua` | abishua | est. 1445 BCE to 1320 BCE | 1 Chr 6:5 |
| `uzzi-son-of-bukki` | bukki-son-of-abishua | est. 1430 BCE to 1270 BCE | 1 Chr 6:5 |
| `zerahiah-son-of-uzzi` | uzzi-son-of-bukki | est. 1420 BCE to 1220 BCE | 1 Chr 6:6 |
| `meraioth-son-of-zerahiah` | zerahiah-son-of-uzzi | est. 1410 BCE to 1170 BCE | 1 Chr 6:6 |
| `amariah-son-of-meraioth` | meraioth-son-of-zerahiah | est. 1405 BCE to 815 BCE | 1 Chr 6:7 |
| `azariah-son-of-ahimaaz` | ahimaaz-son-of-zadok | est. 1060 BCE to 985 BCE | 1 Chr 6:9 |
| `johanan-son-of-azariah` | azariah-son-of-ahimaaz | est. 1050 BCE to 935 BCE | 1 Chr 6:9, 1 Chr 6:10 |
| `azariah-son-johanan-priest` | johanan-son-of-azariah | est. 1040 BCE to 885 BCE | 1 Chr 6:10, 1 Chr 6:11 |
| `amariah-son-of-azariah` | azariah-son-johanan-priest | est. 1030 BCE to 835 BCE | 1 Chr 6:11 |
| `ahitub-son-amariah-father` | amariah-son-of-azariah | est. 1015 BCE to 785 BCE | 1 Chr 6:11 |
| `zadok-son-ahitub-later` | ahitub-son-amariah-father | est. 1005 BCE to 735 BCE | 1 Chr 6:12 |
| `shallum-son-of-zadok` | zadok-son-ahitub-later | unplaced | 1 Chr 6:12 |
| `azariah-son-of-hilkiah` | hilkiah-high-priest | est. 635 BCE to 590 BCE | 1 Chr 6:13, 1 Chr 6:14 |
| `jehozadak-son-of-seraiah` | seraiah-chief-priest | est. 600 BCE to 555 BCE | 1 Chr 6:14, 1 Chr 6:15 |
| `hebron-son-of-kohath` | kohath | est. 1710 BCE to 1585 BCE | 1 Chr 6:2, 1 Chr 6:18 |
| `jahath-son-of-libni` | libni-son-of-gershon | est. 1680 BCE to 1490 BCE | 1 Chr 6:20, 1 Chr 6:43 |
| `zimmah` | jahath-son-of-libni | est. 1650 BCE to 1400 BCE | 1 Chr 6:20 |
| `joah-gershonite-levite` | zimmah | est. 1620 BCE to 1310 BCE | 1 Chr 6:21 |
| `iddo-gershonite-levite` | joah-gershonite-levite | est. 1590 BCE to 1215 BCE | 1 Chr 6:21 |
| `zerah-son-of-iddo` | iddo-gershonite-levite | unplaced | 1 Chr 6:21 |
| `jeatherai` | zerah-son-of-iddo | unplaced | 1 Chr 6:21 |
| `amminadab-son-of-kohath` | kohath | est. 1710 BCE to 1585 BCE | 1 Chr 6:22 |
| `elkanah-son-of-assir` | assir-son-of-korah | est. 1620 BCE to 1310 BCE | 1 Chr 6:23 |
| `ebiasaph` | elkanah-son-of-assir | est. 1470 BCE to 1215 BCE | 1 Chr 6:23, 1 Chr 6:37 |
| `assir-son-of-ebiasaph` | ebiasaph | est. 1460 BCE to 1270 BCE | 1 Chr 6:23, 1 Chr 6:37 |
| `tahath-son-of-assir` | assir-son-of-ebiasaph | est. 1450 BCE to 1220 BCE | 1 Chr 6:24, 1 Chr 6:37 |
| `uriel-kohathite-levite` | tahath-son-of-assir | est. 1440 BCE to 1170 BCE | 1 Chr 6:24 |
| `uzziah-kohathite-levite` | uriel-kohathite-levite | unplaced | 1 Chr 6:24 |
| `shaul-kohathite-levite` | uzziah-kohathite-levite | unplaced | 1 Chr 6:24 |
| `elkanah-son-joel-kohathite` | joel-son-azariah-ancestor | unplaced | 1 Chr 6:36 |
| `amasai-son-of-elkanah` | elkanah-son-joel-kohathite | unplaced | 1 Chr 6:25, 1 Chr 6:35 |
| `ahimoth` | - | unplaced | 1 Chr 6:25 |
| `mahath-son-of-amasai` | amasai-son-of-elkanah | unplaced | 1 Chr 6:35 |
| `elkanah-son-of-mahath` | mahath-son-of-amasai | unplaced | 1 Chr 6:35 |
| `nahath-son-of-zophai` | zuph | unplaced | 1 Chr 6:26 |
| `toah` | zuph | unplaced | 1 Chr 6:34 |
| `zephaniah-kohathite-ancestor-heman` | tahath-son-of-assir | est. 1440 BCE to 1170 BCE | 1 Chr 6:36 |
| `azariah-son-of-zephaniah` | zephaniah-kohathite-ancestor-heman | unplaced | 1 Chr 6:36 |
| `joel-son-azariah-ancestor` | azariah-son-of-zephaniah | unplaced | 1 Chr 6:36 |
| `libni-son-of-mahli` | mahli-son-of-merari | est. 1680 BCE to 1490 BCE | 1 Chr 6:29 |
| `shimei-son-of-libni` | libni-son-of-mahli | est. 1650 BCE to 1400 BCE | 1 Chr 6:29 |
| `uzzah-son-of-shimei` | shimei-son-of-libni | est. 1620 BCE to 1310 BCE | 1 Chr 6:29 |
| `shimea-son-of-uzzah` | uzzah-son-of-shimei | est. 1590 BCE to 1215 BCE | 1 Chr 6:30 |
| `haggiah` | shimea-son-of-uzzah | unplaced | 1 Chr 6:30 |
| `asaiah-merarite-levite-chief` | haggiah | unplaced | 1 Chr 6:30 |
| `shimei-gershonite-ancestor-asaph` | jahath-son-of-libni | est. 1650 BCE to 1400 BCE | 1 Chr 6:42 |
| `zimmah-son-of-shimei` | shimei-gershonite-ancestor-asaph | est. 1620 BCE to 1310 BCE | 1 Chr 6:42 |
| `ethan-son-of-zimmah` | zimmah-son-of-shimei | est. 1590 BCE to 1215 BCE | 1 Chr 6:42 |
| `adaiah-father-of-ethni` | ethan-son-of-zimmah | unplaced | 1 Chr 6:41 |
| `zerah-son-of-adaiah` | adaiah-father-of-ethni | unplaced | 1 Chr 6:41 |
| `ethni` | zerah-son-of-adaiah | unplaced | 1 Chr 6:41 |
| `malchijah-father-of-michael` | ethni | unplaced | 1 Chr 6:40 |
| `baaseiah` | malchijah-father-of-michael | unplaced | 1 Chr 6:40 |
| `michael-father-of-baaseiah` | baaseiah | unplaced | 1 Chr 6:40 |
| `shimea-son-of-michael` | michael-father-of-baaseiah | unplaced | 1 Chr 6:39 |
| `berechiah-father-of-asaph` | shimea-son-of-michael | unplaced | 1 Chr 6:39 |
| `mahli-son-of-mushi` | mushi | est. 1680 BCE to 1490 BCE | 1 Chr 6:47 |
| `shemer-father-of-bani` | mahli-son-of-mushi | est. 1650 BCE to 1400 BCE | 1 Chr 6:46 |
| `bani-son-of-shemer` | shemer-father-of-bani | est. 1620 BCE to 1310 BCE | 1 Chr 6:46 |
| `amzi-son-of-bani` | bani-son-of-shemer | est. 1590 BCE to 1215 BCE | 1 Chr 6:46 |
| `hilkiah-father-of-amaziah` | amzi-son-of-bani | unplaced | 1 Chr 6:45 |
| `amaziah-father-of-hashabiah` | hilkiah-father-of-amaziah | unplaced | 1 Chr 6:45 |
| `hashabiah-son-of-amaziah` | amaziah-father-of-hashabiah | unplaced | 1 Chr 6:45 |
| `malluch-merarite-levite` | hashabiah-son-of-amaziah | unplaced | 1 Chr 6:44 |
| `abdi-father-of-kish` | malluch-merarite-levite | unplaced | 1 Chr 6:44 |
| `kishi` | abdi-father-of-kish | unplaced | 1 Chr 6:44 |
