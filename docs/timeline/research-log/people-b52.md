# People batch 52: 1 Chr 8:29 to 9:17 (genealogy phase)

File: `data/timeline/people/04-divided-kingdom-b52.toml`. Source of every fact: the verse text on disk
(NWT, English and Italian). No Insight page was opened, so no publication is cited.

## Counts

- Batch ids: 85 checklist rows. Added: 81 rows. Already present: 3 (`sallu-son-of-meshullam`,
  `adaiah-son-of-jeroham`, `shemaiah-son-of-hasshub`, all Neh 11 entries, not duplicated). Left out: 1
  (`gibeon`, see below). Own ids with no checklist row: 4 (`baal-son-of-jeiel`, `ner-son-of-jeiel`,
  `ishmael-son-of-azel`, `jeroham-father-of-ibneiah`). In the file: 85 people.
- Dated by a period of their own (scene of the resettlement, 1 Chr 9:3-17): 17. Estimated by the script: 30.
  Unplaced: 38 (shown "unplaced" in the table): they have no dated relative yet, because the links from existing entries are still to add.
- Strict check: 0 errors; the only b52 warnings are "cannot be placed" for the unplaced people.

## Notes on scope

- `gibeon`: the row is the phrase "father of Gibeon", i.e. Jeiel (1 Chr 8:29). Gibeon is a place; no person added.
  The row `jeiel-father-of-gibeon` carries the Italian name "Gabaon" by mistake (should be Ieiel); the entry uses Ieiel.
- Window of the resettlement people: the same 455-443 BCE as the Neh 11 entries, as instructed. 1 Chr 9:2 says
  "the first to return", which could also point to the return of 537 BCE; the verse gives no year, so the project
  manager may want to widen it.
- Azariah son of Hilkiah (1 Chr 9:11) is not in this batch; the entry `azariah-son-of-hilkiah` (1 Chr 6:13) exists and
  Neh 11:11 has Seraiah son of Hilkiah in the same place. No link made. Zadok in 9:11 is son of Meraioth son of Ahitub,
  which differs from 1 Chr 6:8-12, so `meshullam-son-of-zadok` has no parent.

## Ids renamed

- Own ids replaced by the checklist row id (first draft -> row id): `abdon-son-of-jeiel` -> `abdon-firstborn-jeiel-benjamin`,
  `azel-son-of-eleasah` -> `azel`, `bocheru-son-of-azel` -> `bocheru`, `sheariah-son-of-azel` -> `sheariah`,
  `melech-son-of-micah` -> `melech`, `jehoaddah-son-of-ahaz` -> `jehoaddah`, `raphah-son-of-binea` -> `raphah`,
  `shimeah-son-of-mikloth` -> `shimeah`, `zecher-son-of-jeiel` -> `zecher`,
  `ulam-son-of-eshek` -> `ulam-firstborn-eshek-benjamin`.
- Checklist ids that contradict the verse (row id -> id used):
  - `omri-father-of-imri` -> `omri-son-of-imri` (1 Chr 9:4: Omri is the son of Imri)
  - `hodaviah-father-of-hassenuah` -> `hodaviah-son-of-hassenuah` (9:7)
  - `pashhur-father-of-malchijah` -> `pashhur-father-of-jeroham` (9:12: Pashhur is Malchijah's son; the plain id `pashhur-son-of-malchijah` is already the Pashhur of Jer 21:1)
  - `azrikam-father-of-hashabiah` -> `azrikam-son-of-hashabiah` (9:14)
  - `hashabiah-father-of-shemaiah` -> `hashabiah-father-of-azrikam` (9:14)
- Own ids kept because no row exists: `baal-son-of-jeiel` (8:30), `ner-son-of-jeiel` (9:36), `ishmael-son-of-azel` (8:38), `jeroham-father-of-ibneiah` (9:8, a man named only as Ibneiah's father).

## Possible same-person pairs (not merged)

- `ner-son-of-jeiel` (1 Chr 9:36) and the Ner who became father to Kish (8:33, 9:39; entry `ner`): the verses do not say.
- `kish-son-of-jeiel` (8:30, 9:36) and `kish-father-of-saul` (8:33): kept apart.
- 1 Chr 8:30-31 and 9:36-37 are one list, merged into one person each: Zecher/Zechariah, Jehoaddah/Jarah, Raphah/Rephaiah, Shimeah/Shimeam, Tarea/Tahrea (same place in both lists).
- `mattaniah-son-of-mica` (9:15, Zichri) and `mattaniah-son-of-micah` (Neh 11:17, Zabdi): likely the same man.
- `obadiah-son-of-shemaiah` (9:16) and Abda son of Shammua son of Galal son of Jeduthun (Neh 11:17); `bakbakkar` and Bakbukiah (Neh 11:17); `zichri-ancestor-mica-levite` and Zabdi.
- `jedaiah-priest` and `jedaiah-son-of-joiarib`; `jachin-priest-head-st` and `jachin-priest` (Neh 11:10); `maasai` and Amashsai (Neh 11:13); `meshullam-son-of-zadok`/Azariah and Seraiah (Neh 11:11); `uthai-son-of-ammihud` and Athaiah (Neh 11:4, a different line).
- `pashhur-father-of-jeroham` (9:12) and `pashhur-son-of-malchijah` (Jer 21:1).

## To add outside this file

- `saul`: refs `1 Chr 8:33`, `1 Chr 9:39` (sons Jonathan, Malchi-shua, Abinadab, Eshbaal).
- `jonathan-son-of-saul`: refs `1 Chr 8:33`, `1 Chr 9:39`; and `1 Chr 8:34`, `9:40` (his son Merib-baal).
- `ish-bosheth`: refs `1 Chr 8:33`, `1 Chr 9:39` (named Eshbaal).
- `malchi-shua`: refs `1 Chr 8:33`, `1 Chr 9:39`.
- `mephibosheth-son-of-jonathan`: refs `1 Chr 8:34`, `1 Chr 9:40` (named Merib-baal; father of Micah).
- `mica-son-of-merib-baal`: refs `1 Chr 8:34`, `9:40`; his sons are the Pithon, Melech, Tarea and Ahaz entries here (8:35, 9:41).
- `ner`: refs `1 Chr 8:33`, `1 Chr 9:39` (Ner became father to Kish).
- `kish-father-of-saul`: refs `1 Chr 8:33`, `1 Chr 9:39`.
- `sallu-son-of-meshullam`: refs `1 Chr 9:7`; parents `meshullam-father-of-sallu` (9:7; Neh 11:7 names Meshullam son of Joed, a different line).
- `judah-son-of-hassenuah` (Neh 11:9): parents `hassenuah` (Neh 11:9 gives Hassenuah as his father).
- `adaiah-son-of-jeroham`: refs `1 Chr 9:12`; parents `jeroham-father-of-adaiah` (9:12).
- `shemaiah-son-of-hasshub`: refs `1 Chr 9:14`; parents `hasshub-father-of-shemaiah` (9:14).
- `akkub-gatekeeper`, `talmon-gatekeeper`: refs `1 Chr 9:17` (gatekeepers with Ahiman and Shallum).
- Unreachable for the estimator (no dated relative): Azel's line (8:37-38; nine generations from the nearest dated relative), Jeiel's house, Eshek's house, and the 1 Chr 9 fathers whose sons are in entries outside this file. The verses give no link from Jeiel or Eshek to Saul's line.

## People added

| id | parents / ancestors | window | verse |
| --- | --- | --- | --- |
| `jeiel-father-of-gibeon` | - | unplaced | 1 Chr 8:29, 1 Chr 9:35 |
| `maacah-wife-of-jeiel` | - | unplaced | 1 Chr 8:29, 1 Chr 9:35 |
| `abdon-firstborn-jeiel-benjamin` | jeiel-father-of-gibeon | unplaced | 1 Chr 8:30, 1 Chr 9:36 |
| `zur-son-of-jeiel` | jeiel-father-of-gibeon | unplaced | 1 Chr 8:30, 1 Chr 9:36 |
| `kish-son-of-jeiel` | jeiel-father-of-gibeon | unplaced | 1 Chr 8:30, 1 Chr 9:36 |
| `baal-son-of-jeiel` | jeiel-father-of-gibeon | unplaced | 1 Chr 8:30, 1 Chr 9:36 |
| `ner-son-of-jeiel` | jeiel-father-of-gibeon | unplaced | 1 Chr 9:36 |
| `nadab-son-of-jeiel` | jeiel-father-of-gibeon | unplaced | 1 Chr 8:30, 1 Chr 9:36 |
| `gedor-son-of-jeiel` | jeiel-father-of-gibeon | unplaced | 1 Chr 8:31, 1 Chr 9:37 |
| `ahio-son-of-jeiel` | jeiel-father-of-gibeon | unplaced | 1 Chr 8:31, 1 Chr 9:37 |
| `zecher` | jeiel-father-of-gibeon | unplaced | 1 Chr 8:31, 1 Chr 9:37 |
| `mikloth-son-of-jeiel` | jeiel-father-of-gibeon | unplaced | 1 Chr 8:32, 1 Chr 9:37 |
| `shimeah` | mikloth-son-of-jeiel | unplaced | 1 Chr 8:32, 1 Chr 9:38 |
| `abinadab-son-of-saul` | saul | est 1110 BCE to 1065 BCE | 1 Chr 8:33, 1 Chr 9:39 |
| `pithon` | mica-son-of-merib-baal | est 1065 BCE to 980 BCE | 1 Chr 8:35, 1 Chr 9:41 |
| `melech` | mica-son-of-merib-baal | est 1065 BCE to 980 BCE | 1 Chr 8:35, 1 Chr 9:41 |
| `tarea` | mica-son-of-merib-baal | est 1065 BCE to 980 BCE | 1 Chr 8:35, 1 Chr 9:41 |
| `ahaz-son-of-micah` | mica-son-of-merib-baal | est 1065 BCE to 980 BCE | 1 Chr 8:35, 1 Chr 9:41 |
| `jehoaddah` | ahaz-son-of-micah | est 1050 BCE to 930 BCE | 1 Chr 8:36, 1 Chr 9:42 |
| `alemeth-son-of-jehoaddah` | jehoaddah | est 1040 BCE to 880 BCE | 1 Chr 8:36, 1 Chr 9:42 |
| `azmaveth-son-of-jehoaddah` | jehoaddah | est 1040 BCE to 880 BCE | 1 Chr 8:36, 1 Chr 9:42 |
| `zimri-son-of-jehoaddah` | jehoaddah | est 1040 BCE to 880 BCE | 1 Chr 8:36, 1 Chr 9:42 |
| `moza-son-of-zimri` | zimri-son-of-jehoaddah | est 1030 BCE to 830 BCE | 1 Chr 8:36, 1 Chr 8:37 |
| `binea` | moza-son-of-zimri | est 1020 BCE to 780 BCE | 1 Chr 8:37, 1 Chr 9:43 |
| `raphah` | binea | est 1005 BCE to 735 BCE | 1 Chr 8:37, 1 Chr 9:43 |
| `eleasah-son-of-raphah` | raphah | unplaced | 1 Chr 8:37, 1 Chr 9:43 |
| `azel` | eleasah-son-of-raphah | unplaced | 1 Chr 8:37, 1 Chr 8:38 |
| `azrikam-son-of-azel` | azel | unplaced | 1 Chr 8:38, 1 Chr 9:44 |
| `bocheru` | azel | unplaced | 1 Chr 8:38, 1 Chr 9:44 |
| `ishmael-son-of-azel` | azel | unplaced | 1 Chr 8:38, 1 Chr 9:44 |
| `sheariah` | azel | unplaced | 1 Chr 8:38, 1 Chr 9:44 |
| `obadiah-son-of-azel` | azel | unplaced | 1 Chr 8:38, 1 Chr 9:44 |
| `hanan-son-of-azel` | azel | unplaced | 1 Chr 8:38, 1 Chr 9:44 |
| `eshek` | - | unplaced | 1 Chr 8:39 |
| `ulam-firstborn-eshek-benjamin` | eshek | unplaced | 1 Chr 8:39, 1 Chr 8:40 |
| `jeush-son-of-eshek` | eshek | unplaced | 1 Chr 8:39 |
| `eliphelet-son-of-eshek` | eshek | unplaced | 1 Chr 8:39 |
| `bani-father-of-imri` | anc:perez | est 650 BCE to 490 BCE | 1 Chr 9:4 |
| `imri-son-of-bani` | bani-father-of-imri | est 600 BCE to 480 BCE | 1 Chr 9:4 |
| `omri-son-of-imri` | imri-son-of-bani | est 550 BCE to 470 BCE | 1 Chr 9:4 |
| `ammihud-father-of-uthai` | omri-son-of-imri | est 500 BCE to 460 BCE | 1 Chr 9:4 |
| `uthai-son-of-ammihud` | ammihud-father-of-uthai | dated 455 BCE to 443 BCE | 1 Chr 9:3, 1 Chr 9:4 |
| `asaiah-firstborn-shilonites` | anc:shelah-son-of-judah | dated 455 BCE to 443 BCE | 1 Chr 9:3, 1 Chr 9:5 |
| `jeuel-sons-zerah-judah` | anc:zerah-son-of-judah | dated 455 BCE to 443 BCE | 1 Chr 9:3, 1 Chr 9:6 |
| `hassenuah` | anc:benjamin | unplaced | 1 Chr 9:7, Neh 11:9 |
| `hodaviah-son-of-hassenuah` | hassenuah | unplaced | 1 Chr 9:7 |
| `meshullam-father-of-sallu` | hodaviah-son-of-hassenuah | unplaced | 1 Chr 9:7 |
| `jeroham-father-of-ibneiah` | anc:benjamin | est 500 BCE to 460 BCE | 1 Chr 9:8 |
| `ibneiah` | jeroham-father-of-ibneiah | dated 455 BCE to 443 BCE | 1 Chr 9:7, 1 Chr 9:8 |
| `michri` | anc:benjamin | est 550 BCE to 470 BCE | 1 Chr 9:8 |
| `uzzi-father-of-elah` | michri | est 500 BCE to 460 BCE | 1 Chr 9:8 |
| `elah-son-of-uzzi` | uzzi-father-of-elah | dated 455 BCE to 443 BCE | 1 Chr 9:7, 1 Chr 9:8 |
| `ibnijah` | anc:benjamin | est 600 BCE to 480 BCE | 1 Chr 9:8 |
| `reuel-father-of-shephatiah` | ibnijah | est 550 BCE to 470 BCE | 1 Chr 9:8 |
| `shephatiah-son-of-reuel` | reuel-father-of-shephatiah | est 500 BCE to 460 BCE | 1 Chr 9:8 |
| `meshullam-son-of-shephatiah` | shephatiah-son-of-reuel | dated 455 BCE to 443 BCE | 1 Chr 9:7, 1 Chr 9:8 |
| `jehoiarib` | - | dated 455 BCE to 443 BCE | 1 Chr 9:10 |
| `jedaiah-priest` | - | dated 455 BCE to 443 BCE | 1 Chr 9:10 |
| `jachin-priest-head-st` | - | dated 455 BCE to 443 BCE | 1 Chr 9:10 |
| `meshullam-son-of-zadok` | - | unplaced | 1 Chr 9:11 |
| `malchijah-priest-father-pashhur` | - | unplaced | 1 Chr 9:12 |
| `pashhur-father-of-jeroham` | malchijah-priest-father-pashhur | unplaced | 1 Chr 9:12 |
| `jeroham-father-of-adaiah` | pashhur-father-of-jeroham | unplaced | 1 Chr 9:12, Neh 11:12 |
| `immer-priest-head-th` | - | est 700 BCE to 500 BCE | 1 Chr 9:12 |
| `meshillemith` | immer-priest-head-th | est 650 BCE to 490 BCE | 1 Chr 9:12 |
| `meshullam-son-of-meshillemith` | meshillemith | est 600 BCE to 480 BCE | 1 Chr 9:12 |
| `jahzerah` | meshullam-son-of-meshillemith | est 550 BCE to 470 BCE | 1 Chr 9:12 |
| `adiel-father-of-maasai` | jahzerah | est 500 BCE to 460 BCE | 1 Chr 9:12 |
| `maasai` | adiel-father-of-maasai | dated 455 BCE to 443 BCE | 1 Chr 9:12 |
| `azrikam-son-of-hashabiah` | hashabiah-father-of-azrikam | unplaced | 1 Chr 9:14, Neh 11:15 |
| `hashabiah-father-of-azrikam` | anc:merari | unplaced | 1 Chr 9:14, Neh 11:15 |
| `hasshub-father-of-shemaiah` | azrikam-son-of-hashabiah | unplaced | 1 Chr 9:14 |
| `bakbakkar` | - | dated 455 BCE to 443 BCE | 1 Chr 9:15 |
| `heresh` | - | dated 455 BCE to 443 BCE | 1 Chr 9:15 |
| `jeduthun` | - | est 500 BCE to 460 BCE | 1 Chr 9:16 |
| `galal` | jeduthun | dated 455 BCE to 443 BCE | 1 Chr 9:15, 1 Chr 9:16 |
| `shemaiah-father-of-obadiah` | galal | unplaced | 1 Chr 9:16 |
| `obadiah-son-of-shemaiah` | shemaiah-father-of-obadiah | dated 455 BCE to 443 BCE | 1 Chr 9:16 |
| `zichri-ancestor-mica-levite` | asaph | unplaced | 1 Chr 9:15 |
| `mica-son-of-zichri` | zichri-ancestor-mica-levite | unplaced | 1 Chr 9:15 |
| `mattaniah-son-of-mica` | mica-son-of-zichri | dated 455 BCE to 443 BCE | 1 Chr 9:15 |
| `elkanah-ancestor-berechiah-levite` | - | est 550 BCE to 470 BCE | 1 Chr 9:16 |
| `asa-father-of-berechiah` | elkanah-ancestor-berechiah-levite | est 500 BCE to 460 BCE | 1 Chr 9:16 |
| `berechiah-son-of-asa` | asa-father-of-berechiah | dated 455 BCE to 443 BCE | 1 Chr 9:16 |
| `ahiman-gatekeeper-levi` | - | dated 455 BCE to 443 BCE | 1 Chr 9:17 |
