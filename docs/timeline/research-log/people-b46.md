# People batch 46 (genealogy phase): 1 Chr 2:39 to 3:24

File: `data/timeline/people/04-divided-kingdom-b46.toml`. Verses read from the NWT text on disk (English and Italian).

## Counts

- Checklist ids in the batch: 85. Added: 85 (5 of them renamed) plus 1 new person not in the checklist (`hur-firstborn-of-ephrathah`) = 86 entries.
- Already present under any id: none of the 85. Existing people linked to, not duplicated: `azariah-son-of-jehu`, `eleasah-son-of-helez` (b45), `caleb-son-of-hezron`, `david`, `josiah`, `jehoiakim`, `jehoiachin`, `zerubbabel`.
- Estimated (one `Estimated:` period written by the script): 39. Unplaced ("cannot be placed", the only warnings, 47): see below.
- Strict check: 0 errors; the only warnings of this file are the 47 "cannot be placed".
- Left out: Tappuah (1 Chr 2:43, son of Hebron in the verse) has no checklist row (also a place name); not added. The second Elishama of 1 Chr 3:6/3:8 and other David sons are not in this batch.
- No person acts in a dated scene, so no hand-written periods. Italian names are from the verse text; no `pt`.

## Renamed ids (old -> new)

- `mesha-brother-of-jerahmeel` -> `mesha-son-of-caleb` (1 Chr 2:42: Caleb is the brother of Jerahmeel)
- `ziph-son-of-mareshah` -> `ziph-son-of-mesha` (2:42: Mesha the father of Ziph)
- `eliphelet-also-called-elpelet` -> `eliphelet-first-of-two-sons-of-david` (no verse says Elpelet, 1 Chr 14:5, is this man)
- `zedekiah-son-of-jeconiah` -> `zedekiah-son-of-jehoiakim` (3:16 "the sons of Jehoiakim were Jeconiah his son and Zedekiah his son")
- `shemaiah-son-shecaniah-descendant` -> `shemaiah-son-of-shecaniah`
- New id: `hur-firstborn-of-ephrathah` (2:50), because the Hur of 2:19 has no entry apart from `hur-friend-of-moses` (whose note leaves the identification open).
- Checklist rows corrected without renaming: `sheva` is not a son of Shaaph (2:49: Maacah bore both Shaaph and Sheva); `name_it` "Caleb" for the two concubines is wrong (Efa, Maaca).

## Shealtiel / Pedaiah (flag, not resolved)

- 1 Chr 3:17: the sons of Jeconiah the prisoner were Shealtiel; 3:18 lists Pedaiah too. Matt 1:12: Jeconiah became father to Shealtiel, Shealtiel became father to Zerubbabel.
- Ezra 3:2, Ezra 5:2, Hag 1:1: Zerubbabel the son of Shealtiel.
- 1 Chr 3:19: the sons of Pedaiah were Zerubbabel and Shimei.
- Written: `shealtiel` and `pedaiah-son-of-jeconiah` both have parent `jehoiachin`; `shimei-son-of-pedaiah` has parent Pedaiah; no link between either man and Zerubbabel. The existing `zerubbabel` entry has no `parents` and its notes already mention the question: the decision is the project manager's.

## Possible same-person pairs (not merged)

- `gazez`: named twice in 1 Chr 2:46 (borne by Ephah, and Haran's son). One entry, linked to Haran.
- `daniel-son-of-david` (1 Chr 3:1) and existing `chileab` (2 Sam 3:3): both second son of David by Abigail.
- `eliphelet-first-of-two-sons-of-david` (3:6) / Elpelet (14:5) / existing `eliphelet-son-of-david` (3:8, 2 Sam 5:16).
- `zedekiah-son-of-jehoiakim` (3:16) and the king `zedekiah` (son of Josiah, 3:15).
- `hattush-son-of-shemaiah` (3:22) and `hattush-sons-david-returned` (Ezra 8:2 "of the sons of David, Hattush").
- `shemaiah-son-of-shecaniah` (3:22) and `shemaiah-son-shecaniah-keeper` (Neh 3:29).
- `shaaph-son-of-jahdai` (2:47) and `shaaph-son-of-caleb` (2:49); `hur-firstborn-of-ephrathah` and the Hur of 2:19 / `hur-friend-of-moses`.
- `rechab-ancestor-house-rechab` (2:55 names only the house) and `rechab-father-of-jehonadab` (2 Ki 10:15).
- 1 Chr 4:1 lists Shobal among the sons of Judah, 2:50 as son of Hur: compressed list, one parent link written.
- Town-like names written as persons because the verse says "father of": Raham, Jorkeam, Maon, Madmannah, Machbenah, Gibea, Ziph, Menuhoth (clan, ancestors link, no sex).

## To add outside this file

- `eleasah-son-of-helez` (b45): add `parents = ["helez-son-of-azariah"]` (1 Chr 2:39).
- `zerubbabel`: `parents` undecided (see above); `hananiah-son-of-zerubbabel` etc. already point to him.
- `jehoiachin`: could take alias Jeconiah (1 Chr 3:16-17; Jer 24:1) and ref 1 Chr 3:16-17.
- `achsah`: 1 Chr 2:49 "Caleb's daughter was Achsah" (existing note leaves the Caleb open).
- `caleb-son-of-hezron`: children above (`mesha-son-of-caleb`, Ephah's and Maacah's sons) already point to him.
- Dependency: Batch 47 (`reaiah-son-of-shobal`, `ezer-son-of-hur`, etc., 1 Chr 4:1-4) should link to `shobal-son-of-hur` and `hur-firstborn-of-ephrathah`; `ahumai`/`jahath` are not touched here.
- `jehoiakim`/`josiah`: sons `johanan-son-of-josiah`, `zedekiah-son-of-jehoiakim` link back to them.

## Unplaced (47, with links)

- Helez line, no dated relative (b45 chain unreachable): `helez-son-of-azariah` (parent azariah-son-of-jehu), `sismai`, `shallum-son-of-sismai`, `jekamiah-son-of-shallum`, `elishama-son-of-jekamiah`.
- Only an ancestors bound (after 1620-1476 BCE from Hezron): `mareshah`, `hebron-son-of-mareshah`, `korah-son-of-hebron`, `rekem-son-of-hebron`, `shema-son-of-hebron`, `raham`, `jorkeam`, `shammai-son-of-rekem`, `maon`, `hur-firstborn-of-ephrathah`, `shobal-son-of-hur`, `salma`, `hareph`, `haroeh`, `menuhoth`.
- No parent dated: `ephah-concubine-caleb`, `maacah-concubine-caleb`, `jahdai` and his six sons (`regem`, `jotham-son-of-jahdai`, `geshan`, `pelet-son-of-jahdai`, `ephah-son-of-jahdai`, `shaaph-son-of-jahdai`), `hammath`, `rechab-ancestor-house-rechab`.
- Beyond 6 generations from Zerubbabel (7-10): `shemaiah-son-of-shecaniah`, `hattush-son-of-shemaiah`, `igal-son-of-shemaiah`, `bariah`, `neariah-son-of-shemaiah`, `shaphat-son-of-shemaiah`, `elioenai-son-of-neariah`, `hizkiah`, `azrikam-son-of-neariah` and the seven sons of Elioenai (`hodaviah-`, `eliashib-`, `pelaiah-`, `akkub-`, `johanan-`, `delaiah-son-of-elioenai`, `anani`).

## People added

| id | parents / ancestors | estimated window | verse |
|---|---|---|---|
| `helez-son-of-azariah` | azariah-son-of-jehu | unplaced | 1 Chr 2:39 |
| `sismai` | eleasah-son-of-helez | unplaced | 1 Chr 2:40 |
| `shallum-son-of-sismai` | sismai | unplaced | 1 Chr 2:40, 1 Chr 2:41 |
| `jekamiah-son-of-shallum` | shallum-son-of-sismai | unplaced | 1 Chr 2:41 |
| `elishama-son-of-jekamiah` | jekamiah-son-of-shallum | unplaced | 1 Chr 2:41 |
| `mesha-son-of-caleb` | caleb-son-of-hezron | 1660 BCE - 1530 BCE | 1 Chr 2:42 |
| `ziph-son-of-mesha` | mesha-son-of-caleb | 1620 BCE - 1430 BCE | 1 Chr 2:42 |
| `mareshah` | ancestors: caleb-son-of-hezron | unplaced | 1 Chr 2:42 |
| `hebron-son-of-mareshah` | mareshah | unplaced | 1 Chr 2:42, 1 Chr 2:43 |
| `korah-son-of-hebron` | hebron-son-of-mareshah | unplaced | 1 Chr 2:43 |
| `rekem-son-of-hebron` | hebron-son-of-mareshah | unplaced | 1 Chr 2:43, 1 Chr 2:44 |
| `shema-son-of-hebron` | hebron-son-of-mareshah | unplaced | 1 Chr 2:43, 1 Chr 2:44 |
| `raham` | shema-son-of-hebron | unplaced | 1 Chr 2:44 |
| `jorkeam` | raham | unplaced | 1 Chr 2:44 |
| `shammai-son-of-rekem` | rekem-son-of-hebron | unplaced | 1 Chr 2:44, 1 Chr 2:45 |
| `maon` | shammai-son-of-rekem | unplaced | 1 Chr 2:45 |
| `ephah-concubine-caleb` | - | unplaced | 1 Chr 2:46 |
| `haran-son-of-caleb` | caleb-son-of-hezron, ephah-concubine-caleb | 1660 BCE - 1530 BCE | 1 Chr 2:46 |
| `moza-son-of-caleb` | caleb-son-of-hezron, ephah-concubine-caleb | 1660 BCE - 1530 BCE | 1 Chr 2:46 |
| `gazez` | haran-son-of-caleb | 1620 BCE - 1430 BCE | 1 Chr 2:46 |
| `jahdai` | - | unplaced | 1 Chr 2:47 |
| `regem` | jahdai | unplaced | 1 Chr 2:47 |
| `jotham-son-of-jahdai` | jahdai | unplaced | 1 Chr 2:47 |
| `geshan` | jahdai | unplaced | 1 Chr 2:47 |
| `pelet-son-of-jahdai` | jahdai | unplaced | 1 Chr 2:47 |
| `ephah-son-of-jahdai` | jahdai | unplaced | 1 Chr 2:47 |
| `shaaph-son-of-jahdai` | jahdai | unplaced | 1 Chr 2:47 |
| `maacah-concubine-caleb` | - | unplaced | 1 Chr 2:48, 1 Chr 2:49 |
| `sheber` | caleb-son-of-hezron, maacah-concubine-caleb | 1660 BCE - 1530 BCE | 1 Chr 2:48 |
| `tirhanah` | caleb-son-of-hezron, maacah-concubine-caleb | 1660 BCE - 1530 BCE | 1 Chr 2:48 |
| `shaaph-son-of-caleb` | caleb-son-of-hezron, maacah-concubine-caleb | 1660 BCE - 1530 BCE | 1 Chr 2:49 |
| `sheva` | caleb-son-of-hezron, maacah-concubine-caleb | 1660 BCE - 1530 BCE | 1 Chr 2:49 |
| `madmannah` | shaaph-son-of-caleb | 1620 BCE - 1430 BCE | 1 Chr 2:49 |
| `machbenah` | sheva | 1620 BCE - 1430 BCE | 1 Chr 2:49 |
| `gibea` | sheva | 1620 BCE - 1430 BCE | 1 Chr 2:49 |
| `hur-firstborn-of-ephrathah` | ancestors: caleb-son-of-hezron | unplaced | 1 Chr 2:50 |
| `shobal-son-of-hur` | hur-firstborn-of-ephrathah | unplaced | 1 Chr 2:50, 1 Chr 2:52, 1 Chr 4:1 |
| `salma` | hur-firstborn-of-ephrathah | unplaced | 1 Chr 2:51, 1 Chr 2:54 |
| `hareph` | hur-firstborn-of-ephrathah | unplaced | 1 Chr 2:51 |
| `haroeh` | shobal-son-of-hur | unplaced | 1 Chr 2:52 |
| `menuhoth` | ancestors: shobal-son-of-hur | unplaced | 1 Chr 2:52 |
| `hammath` | - | unplaced | 1 Chr 2:55 |
| `rechab-ancestor-house-rechab` | - | unplaced | 1 Chr 2:55 |
| `daniel-son-of-david` | david | 1100 BCE - 1055 BCE | 1 Chr 3:1 |
| `eliphelet-first-of-two-sons-of-david` | david | 1100 BCE - 1055 BCE | 1 Chr 3:6, 1 Chr 14:5 |
| `nogah` | david | 1100 BCE - 1055 BCE | 1 Chr 3:7, 1 Chr 14:6 |
| `johanan-son-of-josiah` | josiah | 650 BCE - 605 BCE | 1 Chr 3:15 |
| `zedekiah-son-of-jehoiakim` | jehoiakim | 620 BCE - 575 BCE | 1 Chr 3:16 |
| `shealtiel` | jehoiachin | 610 BCE - 565 BCE | 1 Chr 3:17, Ezra 3:2, Ezra 5:2, Hag 1:1, Matt 1:12 |
| `malchiram` | jehoiachin | 610 BCE - 565 BCE | 1 Chr 3:18 |
| `shenazzar` | jehoiachin | 610 BCE - 565 BCE | 1 Chr 3:18 |
| `jekamiah-son-of-jeconiah` | jehoiachin | 610 BCE - 565 BCE | 1 Chr 3:18 |
| `hoshama` | jehoiachin | 610 BCE - 565 BCE | 1 Chr 3:18 |
| `nedabiah` | jehoiachin | 610 BCE - 565 BCE | 1 Chr 3:18 |
| `pedaiah-son-of-jeconiah` | jehoiachin | 610 BCE - 565 BCE | 1 Chr 3:18, 1 Chr 3:19 |
| `shimei-son-of-pedaiah` | pedaiah-son-of-jeconiah | 600 BCE - 515 BCE | 1 Chr 3:19 |
| `meshullam-son-of-zerubbabel` | zerubbabel | 530 BCE - 485 BCE | 1 Chr 3:19 |
| `hananiah-son-of-zerubbabel` | zerubbabel | 530 BCE - 485 BCE | 1 Chr 3:19, 1 Chr 3:21 |
| `shelomith-daughter-of-zerubbabel` | zerubbabel | 530 BCE - 485 BCE | 1 Chr 3:19 |
| `hashubah` | zerubbabel | 530 BCE - 485 BCE | 1 Chr 3:20 |
| `ohel` | zerubbabel | 530 BCE - 485 BCE | 1 Chr 3:20 |
| `berechiah-son-of-zerubbabel` | zerubbabel | 530 BCE - 485 BCE | 1 Chr 3:20 |
| `hasadiah` | zerubbabel | 530 BCE - 485 BCE | 1 Chr 3:20 |
| `jushab-hesed` | zerubbabel | 530 BCE - 485 BCE | 1 Chr 3:20 |
| `pelatiah-son-of-hananiah` | hananiah-son-of-zerubbabel | 515 BCE - 435 BCE | 1 Chr 3:21 |
| `jeshaiah-son-of-hananiah` | hananiah-son-of-zerubbabel | 515 BCE - 435 BCE | 1 Chr 3:21 |
| `rephaiah-son-of-jeshaiah` | jeshaiah-son-of-hananiah | 505 BCE - 385 BCE | 1 Chr 3:21 |
| `arnan` | rephaiah-son-of-jeshaiah | 495 BCE - 335 BCE | 1 Chr 3:21 |
| `obadiah-son-of-arnan` | arnan | 485 BCE - 285 BCE | 1 Chr 3:21 |
| `shecaniah-son-of-obadiah` | obadiah-son-of-arnan | 475 BCE - 235 BCE | 1 Chr 3:21, 1 Chr 3:22 |
| `shemaiah-son-of-shecaniah` | shecaniah-son-of-obadiah | unplaced | 1 Chr 3:22 |
| `hattush-son-of-shemaiah` | shemaiah-son-of-shecaniah | unplaced | 1 Chr 3:22 |
| `igal-son-of-shemaiah` | shemaiah-son-of-shecaniah | unplaced | 1 Chr 3:22 |
| `bariah` | shemaiah-son-of-shecaniah | unplaced | 1 Chr 3:22 |
| `neariah-son-of-shemaiah` | shemaiah-son-of-shecaniah | unplaced | 1 Chr 3:22, 1 Chr 3:23 |
| `shaphat-son-of-shemaiah` | shemaiah-son-of-shecaniah | unplaced | 1 Chr 3:22 |
| `elioenai-son-of-neariah` | neariah-son-of-shemaiah | unplaced | 1 Chr 3:23, 1 Chr 3:24 |
| `hizkiah` | neariah-son-of-shemaiah | unplaced | 1 Chr 3:23 |
| `azrikam-son-of-neariah` | neariah-son-of-shemaiah | unplaced | 1 Chr 3:23 |
| `hodaviah-son-of-elioenai` | elioenai-son-of-neariah | unplaced | 1 Chr 3:24 |
| `eliashib-son-of-elioenai` | elioenai-son-of-neariah | unplaced | 1 Chr 3:24 |
| `pelaiah-son-of-elioenai` | elioenai-son-of-neariah | unplaced | 1 Chr 3:24 |
| `akkub-son-of-elioenai` | elioenai-son-of-neariah | unplaced | 1 Chr 3:24 |
| `johanan-son-of-elioenai` | elioenai-son-of-neariah | unplaced | 1 Chr 3:24 |
| `delaiah-son-of-elioenai` | elioenai-son-of-neariah | unplaced | 1 Chr 3:24 |
| `anani` | elioenai-son-of-neariah | unplaced | 1 Chr 3:24 |
