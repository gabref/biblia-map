# People batch 53 (genealogy phase): 1 Chr 9:17 to 24:27

File: `data/timeline/people/03-united-kingdom-b53.toml`. Branch `worktree-agent-afc8b3d1dead8cc2e`.
Strict check: 0 errors; the only warnings of this file are the 22 "cannot be placed" below.

## Counts

- Checklist ids in the batch: 85.
- Added: 80 entries (79 checklist rows, 25 of them under a new id (list below), plus 1 new man not in the checklist: `shelomoth-son-of-zichri`).
- Already present, not added (5): `akkub-gatekeeper`, `talmon` (as `talmon-gatekeeper`), `mahli-son-of-mushi`, `shimei-gershonite-levite-four` (as `shimei-son-of-gershon`), `aziel` (as `jaaziel`).
- Left out (1): `satan`. A spirit person with no family and no single dated scene in the data (1 Chr 21:1, Job 1, Matt 4:10); no census event exists to anchor him.
- Dated by the exception (acting in the arrangement of David's last years, window 1038-1037 BCE, confidence low, the same window and wording as the existing 1 Chr 25-26 entries): 55 men (Levite heads of 1 Chr 23-24 and 26, the 19 priestly division heads, Shemaiah the secretary, Meshelemiah and his son Zechariah).
- Dated by the estimator: 3 (`kore-father-of-shallum`, `rehabiah`, `nethanel-father-of-shemaiah`).
- Unplaced ("cannot be placed", 22): see the list at the end.

## Dating choices

- 1 Chr 23 and 24 list houses: "sons of Ladan", "sons of Hebron", "sons of Mushi" are heads counted in David's time, while Ladan, Hebron, Mushi are of Moses' time. Those men are linked with `ancestors` (not `parents`) and dated by the exception. A first run with `parents` gave Moses-era dates to men who cast lots before David. Only where the verse gives a single generation (Rehabiah, Eliezer's only son, 23:17; sons of Jaaziah; Shamir, Zechariah, Jehdeiah, Jahath of 24:20-25) is `parents` used.
- 1 Chr 9:19: Kore son of Ebiasaph son of Korah is linked to Ebiasaph by `ancestors`: with `parents` the estimator found no overlap between Korah's time and his son Meshelemiah's (David's time).
- The estimator does not walk from one child to a sibling through the parent, so Shallum son of Kore and Mattithiah are unplaced although their father is estimated.

## Table of people added

Window: from the entry itself (D = dated by the exception, 1038-1037 BCE; E = estimator).

| id | parents / ancestors | window | verse |
|---|---|---|---|
| kore-father-of-shallum | anc ebiasaph | E 1090-1045 BCE | 1 Chr 9:19 |
| shallum-son-of-kore | kore-father-of-shallum | unplaced | 9:19, 9:31 |
| meshelemiah | kore-father-of-shallum | D | 9:21, 26:1 |
| zechariah-son-of-meshelemiah | meshelemiah | D | 9:21, 26:14 |
| mattithiah-son-of-shallum | shallum-son-of-kore | unplaced | 9:31 |
| zechariah-son-of-jeiel | none (see dependencies) | unplaced | 9:37 |
| ariel-of-moab | none | unplaced | 11:22 |
| dodo-father-of-elhanan | none | unplaced | 11:26 |
| shagee | none | unplaced | 11:34 |
| ur-father-of-eliphal | none | unplaced | 11:35 |
| ezbai | none | unplaced | 11:37 |
| hagri | none | unplaced | 11:38 |
| nathan-brother-of-joel | none | unplaced | 11:38 |
| shiza | none | unplaced | 11:42 |
| maacah-father-of-hanan | none | unplaced | 11:43 |
| hotham-father-of-shama | none | unplaced | 11:44 |
| shimri-father-of-jediael | none | unplaced | 11:45 |
| elnaam | none | unplaced | 11:46 |
| azmaveth-father-of-jeziel | none | unplaced | 12:3 |
| shemaah | none | unplaced | 12:3 |
| jeroham-of-gedor | none | unplaced | 12:7 |
| kushaiah | none | unplaced | 15:17 |
| jair-father-of-elhanan | none | unplaced | 20:5 |
| ladan-son-of-gershon | anc gershon | unplaced | 23:7 |
| jehiel-chief-sons-ladan, zetham, joel-son-of-ladan | anc ladan | D | 23:8, 26:22, 29:8 |
| shelomoth-son-of-shimei, haziel, haran-son-of-shimei | anc ladan | D | 23:9 |
| jahath-son-of-shimei, zina, jeush-son-of-shimei, beriah-son-of-shimei | anc shimei-son-of-gershon | D | 23:10-11 |
| shebuel-son-of-gershom | anc gershom-son-of-moses | D | 23:16, 24:20, 26:24 |
| rehabiah | eliezer-son-of-moses | E 1575-1490 BCE | 23:17 |
| shelomith-son-of-izhar | anc izhar-son-of-kohath | D | 23:18 |
| jeriah, amariah-son-of-hebron, jahaziel-son-of-hebron, jekameam | anc hebron-son-of-kohath | D | 23:19, 24:23 |
| micah-son-of-uzziel, isshiah-son-of-uzziel | anc uzziel-son-of-kohath | D | 23:20, 24:24-25 |
| eleazar-son-of-mahli | anc mahli-son-of-merari | unplaced (died, no sons) | 23:21-22 |
| kish-son-of-mahli | anc mahli-son-of-merari | D | 23:21, 24:29 |
| eder-son-of-mushi, jeremoth-son-of-mushi | anc mushi | D | 23:23, 24:30 |
| nethanel-father-of-shemaiah | none | E 1090-1045 BCE | 24:6 |
| shemaiah-son-of-nethanel | nethanel-father-of-shemaiah | D | 24:6 |
| 19 priestly heads: harim-priest-3rd-division, seorim, mijamin-priest-6th-division, hakkoz, abijah-priest-8th-division, jeshua-priest-9th-division, shecaniah-priest-10th-division, eliashib-priest-11th-division, jakim, huppah, jeshebeab, bilgah, hezir-priest-17th-division, happizzez, pethahiah-priest-19th-division, jehezkel, gamul, delaiah-priest-23rd-division, maaziah | anc aaron | D | 24:8-18 |
| jehdeiah-son-of-shubael | shebuel-son-of-gershom | D | 24:20 |
| isshiah-son-of-rehabiah | anc rehabiah | D | 24:21 |
| shelomoth-izharite-levite | anc izhar-son-of-kohath | D | 24:22 |
| jahath-son-of-shelomoth | shelomoth-izharite-levite | D | 24:22 |
| shamir | micah-son-of-uzziel | D | 24:24 |
| zechariah-son-of-isshiah | isshiah-son-of-uzziel | D | 24:25 |
| jaaziah | anc merari | D | 24:26-27 |
| beno, shoham, zaccur-son-of-jaaziah, ibri | jaaziah | D | 24:26-27 |
| shelomoth-son-of-zichri (not a checklist row) | zichri-of-eliezers-line | D | 26:25-26 |

## Ids renamed (old -> new)

- `ur` -> `ur-father-of-eliphal` (taken by the city)
- `ariel-moabite-whose-two` -> `ariel-of-moab` (cut-off id)
- `jeroham-gedor-father-two` -> `jeroham-of-gedor`
- `mattithiah-firstborn-shallum-korahite` -> `mattithiah-son-of-shallum`
- `joel-son-of-jehiel` -> `joel-son-of-ladan` (1 Chr 23:8 says son of Ladan)
- `shelomoth-izharite-levite-over` -> `shelomoth-izharite-levite` (24:22 only; the "over the treasuries" of 26:26 is the Eliezer line, now `shelomoth-son-of-zichri`)
- Priest ids with "-rd" or "-th" -> `...-priest-Nth-division` for the nine whose plain name is shared (harim, mijamin, abijah, jeshua, shecaniah, eliashib, hezir, pethahiah, delaiah); the others (seorim, hakkoz, jakim, huppah, jeshebeab, bilgah, happizzez, jehezkel, gamul, maaziah) lost their "-head-th-priestly" ending.

## Possible same-person pairs (not merged)

- Ladan (23:7) and Libni (Ex 6:17, `libni-son-of-gershon`).
- Jehiel (23:8, 29:8) and Jehieli (26:21, entry `jehieli`); 26:22 makes Zetham and Joel sons of Jehieli, 23:8 sons of Ladan.
- Joel son of Ladan (23:8) and Joel chief of the Gershonites (15:7, `joel-gershonite-levite-chief`).
- Zina (23:10) and Zizah (23:11), one entry.
- Shelomith (23:18) and Shelomoth the Izharite (24:22); Shelomoth the Izharite and Shelomoth of Eliezer's line (26:25).
- Shebuel (23:16, 26:24) and Shubael (24:20), one entry as the checklist has it.
- Jeriah (23:19) and Jerijah (26:31, `jerijah`).
- Shallum son of Kore (9:19), Shallum "the head" (9:17) and Meshelemiah/Shelemiah (26:1, 26:14, `shelemiah-gatekeeper-east-gate`).
- Zechariah son of Jeiel (9:37) and Zecher (8:31, batch 52).
- Kushaiah (15:17) and Kishi (1 Chr 6:44, `kishi`), both fathers of Ethan.
- The Mahli of 23:23 and `mahli-son-of-mushi` (6:47, placed in Moses' time).
- 1 Chr 11 against 2 Sam 23 (flagged, not merged): Shagee/Agee (and Jonathan son of Shagee against `jonathan-one-of-the-thirty`, parents jashen); Ur/Ahasbai (Eliphal/Eliphelet); Ezbai (Naarai, with Paarai); Hagri (Mibhar, against Bani the Gadite); Nathan (11:38) against Nathan of Zobah (2 Sam 23:36); Ariel of Moab (11:22) against the wording of 2 Sam 23:20; Elhanan son of Jair (20:5) against Elhanan son of Jaare-oregim (2 Sam 21:19).
- 1 Chr 15:20 Aziel is the Jaaziel of 15:18 (`jaaziel`, aliases Aziel), so no new entry.

## Dependency on batch 52

`zechariah-son-of-jeiel` needs `jeiel-father-of-gibeon` (batch 52). No stub was made; add `parents = ["jeiel-father-of-gibeon"]` after the merge.

## To add outside this file

- `akkub-gatekeeper`: add ref 1 Chr 9:17; `talmon-gatekeeper`: add ref 1 Chr 9:17 (the same two names, with Shallum and Ahiman, head the gatekeepers there).
- `elhanan-son-of-dodo` (1 Chr 11:26): parents = [dodo-father-of-elhanan].
- `mibhar` (11:38): parents = [hagri].
- `adina` (11:42): parents = [shiza].
- `hanan-son-of-maacah` (11:43): parents = [maacah-father-of-hanan]. `shephatiah-son-of-maacah` (27:16): decide whether his Maacah is the same man.
- `shama`, `jeiel-son-of-hotham` (11:44): parents = [hotham-father-of-shama].
- `jediael-son-of-shimri`, `joha-son-of-shimri` (11:45): parents = [shimri-father-of-jediael].
- `jeribai`, `joshaviah` (11:46): parents = [elnaam].
- `jeziel`, `pelet-son-of-azmaveth` (12:3): parents = [azmaveth-father-of-jeziel].
- `ahiezer-benjamite-warrior-joined`, `joash-benjamite-warrior-joined` (12:3): parents = [shemaah].
- `joelah`, `zebadiah-son-of-jeroham` (12:7): parents = [jeroham-of-gedor].
- `ethan` (1 Chr 15:17): parents = [kushaiah], if the entry is the Merarite singer.
- `jonathan-one-of-the-thirty`: parents jashen (2 Sam 23:32) or shagee (1 Chr 11:34), to decide.
- `jediael-son-of-meshelemiah`, `zebadiah-son-of-meshelemiah`, `elam-son-of-meshelemiah`, `jehohanan-son-of-meshelemiah`, `elieho-enai-son-of-meshelemiah`, the fourth son (Jathniel, b10) (26:2-3): parents = [meshelemiah]. `shelemiah-gatekeeper-east-gate`: note the possible link to Meshelemiah.
- `jehieli` (26:21-22): note or link to `ladan-son-of-gershon` and `jehiel-chief-sons-ladan`.
- `jeshaiah-of-eliezers-line` (26:25): parents = [rehabiah]; `joram-of-eliezers-line`: parents = [jeshaiah-of-eliezers-line]; `zichri-of-eliezers-line`: parents = [joram-of-eliezers-line] (the chain "his son").
- `libni-son-of-gershon`, `shimei-son-of-gershon`, `ebiasaph`: no change needed; `ebiasaph` is now an ancestors link target of `kore-father-of-shallum`.
- `jerahmeel-son-of-kish` (batch 54, 24:29): parents = [kish-son-of-mahli].
- Eliphal (1 Chr 11:35) and Naarai (11:37) have no entries; the checklist treats them as other names of Eliphelet and Paarai, which conflicts with their fathers Ur and Ezbai.

## Unplaced, with their links

All have no dated relative within reach, or the dated relative is only a sibling (the estimator does not count siblings).

- `shallum-son-of-kore`, `mattithiah-son-of-shallum` (father Kore estimated; brother Meshelemiah dated).
- `ladan-son-of-gershon` (ancestors gershon; his dated descendants are only an ancestors bound), `eleazar-son-of-mahli` (ancestors mahli-son-of-merari; died without sons).
- 18 fathers whose sons' entries do not yet link them: `zechariah-son-of-jeiel`, `ariel-of-moab`, `dodo-father-of-elhanan`, `shagee`, `ur-father-of-eliphal`, `ezbai`, `hagri`, `nathan-brother-of-joel`, `shiza`, `maacah-father-of-hanan`, `hotham-father-of-shama`, `shimri-father-of-jediael`, `elnaam`, `azmaveth-father-of-jeziel`, `shemaah`, `jeroham-of-gedor`, `kushaiah`, `jair-father-of-elhanan`. After the links above are added in the sons' entries, a rerun of the estimator will place all of them except `ariel-of-moab`, `ur-father-of-eliphal`, `ezbai` and `nathan-brother-of-joel` (no son or brother entry to link).
