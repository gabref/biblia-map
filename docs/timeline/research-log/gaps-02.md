# Research log: gaps-02

Batch of known gaps left by gaps-kingdom-01 (kingdom period). Strict check: 0 errors, 0 warnings. The corrections in the
`## Review 2026-12-05` section of gaps-kingdom-01.md were read first and not touched. Verses read from the NWT text on disk
(English and Italian); Insight pages opened as raw text on wol.jw.org; coordinates from the Wikipedia API. Everything is
`review = pending`. `importance` was left at the default everywhere.

## Counts

- Added: 6 places (`places/more-places-02.toml`), 7 people (ahithophel, hushai, zeruiah, ner, maacah-wife-of-david, tabrimmon,
  ethbaal) plus sergius-paulus = 8 people, 0 events.
- Changed (links only): 2 events got a `place` (region replaced by the place), 2 events got `people`, 5 people got `parents`.

## Facts added

### Places (`places/more-places-02.toml`)

| Id | Field | Value | Basis | Conf. |
| --- | --- | --- | --- | --- |
| ashdod | name it, region | Asdod; philistia | 1 Sam 5:1 (IT text); it-1 "Ashdod" (1200000412): one of five Philistine cities | medium |
| ashdod | coordinates | 31.7536, 34.6617 | Wikipedia "Ashdod (ancient city)"; Insight: Tel Ashdod about 6 km SSE of modern Ashdod (agrees) | medium |
| beth-shemesh | name it, region | Bet-Semes; judah | 1 Sam 6:13; it-1 "Beth-shemesh" No. 1 (1200000710), Judah's northern boundary | medium |
| beth-shemesh | coordinates | 31.7506, 34.975 | Wikipedia "Tel Beit Shemesh"; Insight: Tell er-Rumeileh, about 26 km W of Jerusalem | medium |
| kiriath-jearim | name it, region | Chiriat-Iearim; judah | 1 Sam 7:1; Josh 15:60; it-2 "Kiriath-jearim" (1200002627) | medium |
| kiriath-jearim | coordinates | 31.8047, 35.1108 | Wikipedia "Abu Ghosh" (the article says the biblical place was identified with it). Insight gives Deir el-Azar (Tel Qiryat Yearim) as the site commonly suggested, which has no coordinates in the API: the point only marks the neighbourhood, note begins "Approximate position:" | low |
| zarephath | name it, region | Sarepta; phoenicia | 1 Ki 17:9 (IT "Sarepta"); it-2 "Zarephath" (1200004663) | medium |
| zarephath | coordinates | 33.4575, 35.2958 | Wikipedia "Sarepta"; Insight: Sarafand about 13 km SSW of Sidon, ancient site perhaps a little away | medium |
| mahanaim | name it, region | Maanaim; transjordan | 2 Sam 17:24; it-2 "Mahanaim" (1200002842): east of the Jordan, north of the Jabbok | medium |
| mahanaim | coordinates | 32.1856, 35.6866 | Wikipedia "Tulul adh-Dhahab" (Aharoni's Tell edh-Dhahab el-Gharbi, named by Insight); site uncertain | low |
| forest-of-ephraim | all | kind area, transjordan, same point as Mahanaim | 2 Sam 18:6; it-1 "Ephraim" No. 4 (1200001401): east of the Jordan in Gilead, site unknown, probably near Mahanaim. Approximate position | low |

Horeb: not added; it is already an alias of `mount-sinai`.

### People

| Id | Field | Value | Basis | Conf. |
| --- | --- | --- | --- | --- |
| ahithophel | name, sex, region | Ahitofel; male; judah (Giloh in the hills of Judah) | 2 Sam 15:12; it-1 "Ahithophel" (1200000169) | medium |
| ahithophel | period served | window 1070-1037 BCE, adviser | 2 Sam 15:12, 16:23; 1 Chr 27:33; window = David's reign at Jerusalem (derived) | low |
| ahithophel | died | window 1070-1037 BCE | 2 Sam 17:23 (hanged himself during the revolt); same window as Absalom's death | low |
| hushai | name, sex, period | Husai; male; served 1070-1037 BCE | 2 Sam 15:32; 1 Chr 27:33; it-1 "Hushai" (1200002114); window derived | low (period) |
| zeruiah | name, sex | Zeruia; female | 2 Sam 2:18; it-2 "Zeruiah" (1200004717) | medium |
| zeruiah | born | before 1077 BCE | derived: Joab already commands at Gibeon in 2 Sam 2:13 (Hebron years from 1077); Insight: considerably older than David | low |
| joab-son-of-zeruiah | parents | zeruiah | 2 Sam 2:18; 17:25 | medium |
| ner | name, sex, born | Ner; male; before 1117 BCE | 1 Sam 14:50; 1 Chr 8:33; it-2 "Ner" (1200003226); the bound is Saul's accession, loose | low |
| abner | parents | ner | 1 Sam 14:50 | high |
| kish-father-of-saul | parents | ner | 1 Chr 8:33 (Ner became father to Kish) | high |
| maacah-wife-of-david | name, sex, spouse | Maaca (moglie di Davide); female; david | 2 Sam 3:3 (Italian text "Maaca"); it-2 "Maacah" No. 5 (1200002803) | medium |
| maacah-wife-of-david | period | Hebron, 1077-1070 BCE | derived: Absalom born at Hebron (2 Sam 3:2-3), birth window from it-1 "Absalom" | medium |
| absalom | parents | david, maacah-wife-of-david | 2 Sam 3:3 | high |
| tabrimmon | name, sex, born | Tabrimmon; male; before 962 BCE | 1 Ki 15:18; it-2 "Tabrimmon" (1200004299); bound from Ben-hadad I first attested c. 962 | low |
| ben-hadad-son-of-tabrimmon | parents | tabrimmon | 1 Ki 15:18 | high |
| ethbaal | name, sex, roles | Etbaal; male; ruler | 1 Ki 16:31; it-1 "Ethbaal" (1200001436) | medium (the entry as a whole is `low`, because of the derived reign below) |
| ethbaal | reign | from c. 940 BCE, open end, place sidon | Derived reign: first attestation at Jezebel's marriage, told with Ahab's start (1 Ki 16:29-31; Ahab c. 940 BCE). No end: the 32 years of Menander quoted in the article are not tied to a year | low |
| jezebel-wife-of-ahab | parents | ethbaal | 1 Ki 16:31 | high |
| sergius-paulus | name, sex, roles, scope | Sergio Paolo; male; ruler; world | Acts 13:7; it-2 "Paulus" (1200003407) | medium |
| sergius-paulus | period | c. 47 CE, proconsul of Cyprus, Paphos | Insight: Paul's visit about 47 CE, resident at Paphos. An attestation, not a term | medium |

### Events changed

| Event | Change | Basis |
| --- | --- | --- |
| elijah-drought-and-widow-of-zarephath | region phoenicia replaced by place zarephath | 1 Ki 17:9-10 |
| absalom-killed-in-forest-of-ephraim | region transjordan replaced by place forest-of-ephraim | 2 Sam 18:6 |
| absalom-in-jerusalem-ahithophel, absalom-conspiracy | people + ahithophel, hushai | 2 Sam 15:12, 15:32-37, 16:15-17:23 |

## Could not place / not done

- Nero: not added. He already exists as `nero` in `people/world/01-rulers.toml` (54-68 CE, it-2 "Rome", links the Caesar of
  Acts 25:11, 12, 21). The brief's secular reign (`chronology = "secular"`) is not drawn there. File is not mine, so nothing was
  changed.
- Sergius Paulus: no event links (the event paul-missionary-tours is in `events/04-first-century.toml`, not mine).
- Ziklag, Tirzah: events in `02-kingdom.toml` do not happen there; no event added to use the places.
- Abishai and Asahel are not in the data, so Zeruiah is linked only to Joab.
- Ethbaal: no secular reign (no historical source with years was opened).
- Horeb: alias of mount-sinai. `elijah-at-horeb` keeps `region = "sinai"` (the event is in 02-kingdom.toml; I could have set
  place `mount-sinai`, but 1 Ki 19:8 names Horeb, the mountain of God, as the verse; left unchanged to avoid asserting the
  identification on that event).

## Disagreements and observations

- Insight "Ner" says Ner was father of Abner and Kish and grandfather of Saul; 1 Sam 14:51 (verse text) calls Kish Saul's father
  and Abner "son of Ner" (14:50 reads "the uncle of Saul"). Consistent with 1 Chr 8:33. Both parents links follow that.
- Kiriath-jearim: Insight prefers Deir el-Azar; Wikipedia says Abu Ghosh. Coordinates are of Abu Ghosh, flagged.
- Maacah: the existing entry `maacah-mother-of-abijam` is Absalom's granddaughter per it-2 "Maacah" No. 9: a different person.

## Needs outside my files

- `events/01-genesis-to-judges.toml`: `ark-among-philistines` (region canaan; verses 1 Sam 5:1 Ashdod, 6:13 Beth-shemesh) could take
  `place = "ashdod"`; `ark-at-kiriath-jearim-mizpah-victory` is at Mizpah. Its notes say Ashdod etc. have no place entries.
- The notes of three events in 02-kingdom.toml still say that Zarephath and the forest of Ephraim have no place entry and that
  Ahithophel is not in the data (`elijah-drought-and-widow-of-zarephath`, `absalom-killed-in-forest-of-ephraim`,
  `absalom-in-jerusalem-ahithophel`); notes were not changed by instruction. Likewise the notes of abner, joab, absalom
  ("Ner/Zeruiah/Maacah are not in the data"), and of ben-hadad I ("Tabrimmon is not in the data yet").
- `people/04-divided-kingdom.toml`, `people/world/02-neighbours.toml` and `03-united-kingdom.toml` edits are links only.
- Frontend `generated/` not regenerated (as instructed).

## Checklist rows to link (entry column empty; not edited)

people.csv: ahithophel, hushai, zeruiah, ner, maacah-wife-of-david, tabrimmon, ethbaal, sergius-paulus.
places.csv: ashdod, beth-shemesh, kiriath-jearim, zarephath, mahanaim. (Horeb row: alias of mount-sinai. forest-of-ephraim has no
checklist row.)
New ids not in a checklist: forest-of-ephraim.
