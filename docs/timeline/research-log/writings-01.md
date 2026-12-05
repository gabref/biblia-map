# Research log — writings-01

Chapter-level `[[overrides]]` (`refersTo`) for Genesis, 1 Samuel, 2 Samuel, 1 Kings, 2 Kings and Acts.
Files: `data/timeline/writings/01-genesis.toml`, `09-1-samuel.toml`, `10-2-samuel.toml`, `11-1-kings.toml`,
`12-2-kings.toml`, `44-acts.toml`.

## Counts

- Books done: all six, every chapter: Genesis 50, 1 Samuel 31, 2 Samuel 24, 1 Kings 22, 2 Kings 25, Acts 28 = 180 chapters.
  Nothing left out.
- 111 new `[[overrides]]` (ranges used where a run of chapters tells one period), carrying 145 `refersTo` items
  (78 `high`, 45 `medium`, 22 `low`).
- Entries added of other kinds: none (no people, events, places). Existing entries changed: none.
  Book-level lines and the two existing 1 Samuel writer overrides are untouched; `written` is untouched in every book.
- `cargo run -q -p bibliamap-timeline --offline -- check --strict data/timeline`: 0 errors, 0 warnings.

## Method

- Every chapter was read on disk (`frontend/public/generated/nwtsty/verse-text/NN.*.json`), at least its opening and closing
  verses and the verses cited. No web page and no JW publication was opened for this batch: the basis of each item is the chapter
  verses (in `sources`) plus the dated entry in `data/timeline/` that it points to. Every year comes from an existing event,
  person reign or journey entry; none is mine.
- `high`: the chapter (or the cited verses) narrates an existing event. `medium`: a span derived from lives or reigns already in
  the data, arithmetic in `notes`. `low`: only bounded by two dated entries.
- Each item carries its own `confidence`, `sources` and `mode = "narrates"`; the override-level fields are not set, so the writer and
  `written` cascade of the existing 1 Samuel overrides is unaffected.
- `refs` names the verses of the chapter that make the reference wherever a chapter points to more than one thing.
- A later override replaces `refersTo` whole, so no chapter is covered by two overrides that both set `refersTo`.
- Italian labels are mine, for `when` items only (events and people carry their own names).
- Chapter content was read in English only; Italian label wording was not checked against the Italian text.

## Facts added (one row per `refersTo` item)

First column: chapters of the override, then in brackets the verses the item covers when it is only part of the chapter.

### Genesis

| Chapters | Refers to | Ids / dates used | Basis (and derivation) | Conf. |
| --- | --- | --- | --- | --- |
| 1 | From “the beginning” to the creation of man | when `{'to': '4026 BCE'}` | Gen 1:1-31 ; The creation days end with the making of man (Gen 1:26-31), dated by the event creation-of-adam; the start is not dated by the chapter. | medium |
| 2 [Gen 2:7-25] | creation-of-adam | event `creation-of-adam` | Gen 2:7-8, Gen 2:21-22 | high |
| 3 | Adam and Eve in Eden and expelled | when `4026 BCE - 3896 BCE` region `mesopotamia` | Gen 3:23-24, Gen 4:1, Gen 4:25 ; Bounded only: after Adam was created (4026 BCE) and before Seth was born (3896 BCE), since Cain and Abel are born after the expulsion (Gen 4:1-2, 4:25). | low |
| 4 | Cain and Abel; Cain’s line; Seth and Enosh | when `4026 BCE - 3791 BCE` | Gen 4:1-26, Gen 5:6 ; Bounded only: from Adam’s creation (4026 BCE) to the birth of Enosh, Seth’s son (3791 BCE, Gen 4:26 with Gen 5:6). | low |
| 5 | From Adam to the birth of Noah’s sons | when `4026 BCE - 2470 BCE` | Gen 5:1-32 ; Derived: the genealogy runs from Adam (4026 BCE) to Noah’s 500th year (Gen 5:32), when Shem, Ham and Japheth begin to be born; 2970 - 500 = 2470 BCE, the date stored for Japheth. | medium |
| 6 | noah-builds-ark | event `noah-builds-ark` | Gen 6:13-22 ; Gen 6:1-8 sets the scene (wickedness before the Flood); the ark is commanded at 6:13-22. | high |
| 7 | flood | event `flood` | Gen 7:1-24 | high |
| 8 [Gen 8:1-19] | flood | event `flood` | Gen 8:1-19 | high |
| 8 [Gen 8:20-22] | noah-sacrifice-and-rainbow | event `noah-sacrifice-and-rainbow` | Gen 8:20-22 | high |
| 9 [Gen 9:1-17] | noah-sacrifice-and-rainbow | event `noah-sacrifice-and-rainbow` | Gen 9:1-17 | high |
| 9 [Gen 9:18-29] | life of noah | person `noah` when `2369 BCE - 2020 BCE` | Gen 9:18-29 ; Derived: after the Flood (2369 BCE) Noah lived 350 years (Gen 9:28), to 2020 BCE, the death year stored for him. | medium |
| 10 | Nations descended from Noah’s sons | when `2369 BCE - 2030 BCE` | Gen 10:1-32 ; Bounded only: after the Flood (2369 BCE) and in the days of Peleg (Gen 10:25), whose life ends 2030 BCE; the chapter gives no dates. | low |
| 11 [Gen 11:1-9] | tower-of-babel | event `tower-of-babel` | Gen 11:1-9 | high |
| 11 [Gen 11:10-32] | From Shem to the death of Terah | when `2370 BCE - 1943 BCE` | Gen 11:10-32 ; Derived: the line from Shem (Arpachshad born 2 years after the Flood, Gen 11:10) to the death of Terah in Haran (Gen 11:32), 1943 BCE in the data. | medium |
| 12 [Gen 12:1-9] | abraham-enters-canaan | event `abraham-enters-canaan` | Gen 12:1-9 | high |
| 12 [Gen 12:10-20] | abram-in-egypt | event `abram-in-egypt` | Gen 12:10-20 | high |
| 13 [Gen 13:5-18] | abram-and-lot-separate | event `abram-and-lot-separate` | Gen 13:5-18 ; Gen 13:1-4 returns from Egypt, closing the stay of abram-in-egypt. | high |
| 14 | war-of-the-kings-melchizedek | event `war-of-the-kings-melchizedek` | Gen 14:1-24 | high |
| 15 | abrahamic-covenant-vision | event `abrahamic-covenant-vision` | Gen 15:1-21 | high |
| 16 | hagar-and-ishmael-birth | event `hagar-and-ishmael-birth` | Gen 16:1-16 | high |
| 17 | circumcision-covenant | event `circumcision-covenant` | Gen 17:1-27 | high |
| 18 | three-angels-visit-abraham | event `three-angels-visit-abraham` | Gen 18:1-33 | high |
| 19 | destruction-of-sodom | event `destruction-of-sodom` | Gen 19:1-38 | high |
| 20 | Abraham and Abimelech at Gerar | when `c. 1919 BCE - 1918 BCE` region `canaan` | Gen 20:1-18, Gen 21:1-2 ; Bounded only: after Sodom (c. 1919 BCE, Gen 19) and before Isaac’s birth (1918 BCE), which Sarah’s pregnancy at Gen 20:17-18 and 21:1-2 puts right after. | low |
| 21 [Gen 21:1-7] | birth-of-isaac | event `birth-of-isaac` | Gen 21:1-7 | high |
| 21 [Gen 21:8-21] | hagar-sent-away | event `hagar-sent-away` | Gen 21:8-21 | high |
| 22 | Abraham tested with Isaac | when `1913 BCE - 1881 BCE` region `canaan` | Gen 22:1-19 ; Bounded only: Isaac is a boy (Gen 22:5-12), so after he was weaned (1913 BCE, hagar-sent-away) and before Sarah’s death (1881 BCE) which Gen 23 follows. | low |
| 23 | death-of-sarah | event `death-of-sarah` | Gen 23:1-20 | high |
| 24 | isaac-marries-rebekah | event `isaac-marries-rebekah` | Gen 24:1-67 | high |
| 25 [Gen 25:7-11] | death-of-abraham | event `death-of-abraham` | Gen 25:7-11 | high |
| 25 [Gen 25:19-34] | birth-of-esau-and-jacob | event `birth-of-esau-and-jacob` | Gen 25:19-34 | high |
| 26 | Isaac in Gerar and Beer-sheba | when `1858 BCE - 1818 BCE` region `canaan` | Gen 26:1-35 ; Bounded only: Isaac has the twins (born 1858 BCE) and the chapter closes with Esau marrying at 40 (Gen 26:34), 1858 - 40 = 1818 BCE; the famine itself is undated. | low |
| 27 | Isaac blesses Jacob; Jacob flees | when `c. 1781 BCE` region `canaan` | Gen 27:41-45, Gen 28:1-5 ; Derived: the blessing is followed at once by the flight to Haran (Gen 27:41-45; 28:1-5), dated 1781 BCE by jacob-dream-at-bethel. | medium |
| 28 [Gen 28:10-22] | jacob-dream-at-bethel | event `jacob-dream-at-bethel` | Gen 28:10-22 | high |
| 29-30 [Gen 29:1-30:43] | jacob-in-haran | event `jacob-in-haran` | Gen 29:1-30:43 | high |
| 29-30 [Gen 29:31-30:24] | birth-of-jacobs-sons | event `birth-of-jacobs-sons` | Gen 29:31-30:24 | high |
| 31 | jacob-leaves-laban | event `jacob-leaves-laban` | Gen 31:1-55 | high |
| 32 [Gen 32:22-32] | jacob-wrestles-at-jabbok | event `jacob-wrestles-at-jabbok` | Gen 32:22-32 | high |
| 32 [Gen 32:3-21] | jacob-meets-esau | event `jacob-meets-esau` | Gen 32:3-21 ; Preparations for the meeting; the meeting itself is Gen 33:1-17. | medium |
| 33 [Gen 33:1-17] | jacob-meets-esau | event `jacob-meets-esau` | Gen 33:1-17 | high |
| 34 | dinah-and-shechem | event `dinah-and-shechem` | Gen 34:1-31 | high |
| 35 [Gen 35:16-20] | death-of-rachel-birth-of-benjamin | event `death-of-rachel-birth-of-benjamin` | Gen 35:16-20 | high |
| 35 [Gen 35:27-29] | death-of-isaac | event `death-of-isaac` | Gen 35:27-29 | high |
| 36 | life of esau | person `esau` | Gen 36:1-43 ; Esau’s family and the lords of Edom; the chapter gives no dates and also lists kings of Edom (Gen 36:31-43). Only the person is linked. | low |
| 37 | joseph-dreams-and-is-sold | event `joseph-dreams-and-is-sold` | Gen 37:1-36 | high |
| 38 | Judah and Tamar | when `1750 BCE - 1728 BCE` region `canaan` | Gen 38:1-30, Gen 46:12 ; Bounded only: the account follows the sale of Joseph (1750 BCE) and Perez is already born when Jacob enters Egypt (1728 BCE, Gen 46:12). | low |
| 39 | joseph-in-potiphars-house | event `joseph-in-potiphars-house` | Gen 39:1-23 | high |
| 40 | joseph-in-potiphars-house | event `joseph-in-potiphars-house` | Gen 40:1-23 ; Joseph is in prison; the event covers the years from the sale to his promotion (1750-1737 BCE). | medium |
| 41 [Gen 41:1-45] | joseph-made-ruler-of-egypt | event `joseph-made-ruler-of-egypt` | Gen 41:1-45 | high |
| 41 [Gen 41:46-57] | famine-in-josephs-time | event `famine-in-josephs-time` | Gen 41:46-57 | high |
| 42-44 [Gen 42:1-44:34] | famine-in-josephs-time | event `famine-in-josephs-time` | Gen 42:1-44:34 | high |
| 45 [Gen 45:1-15] | joseph-reveals-himself | event `joseph-reveals-himself` | Gen 45:1-15 | high |
| 45 [Gen 45:6-28] | famine-in-josephs-time | event `famine-in-josephs-time` | Gen 45:6-28 | medium |
| 46 | jacob-enters-egypt | event `jacob-enters-egypt` | Gen 46:1-34 | high |
| 47 [Gen 47:1-12] | jacob-enters-egypt | event `jacob-enters-egypt` | Gen 47:1-12 | high |
| 47 [Gen 47:13-26] | famine-in-josephs-time | event `famine-in-josephs-time` | Gen 47:13-26 | high |
| 47 [Gen 47:27-31] | Jacob’s last years in Egypt | when `1728 BCE - 1711 BCE` region `egypt` | Gen 47:27-31 ; Derived: Jacob lived 17 years in Egypt (Gen 47:28), from 1728 BCE to his death in 1711 BCE. | medium |
| 48 | Jacob blesses Ephraim and Manasseh | when `c. 1711 BCE` region `egypt` | Gen 48:1-21 ; Derived: Jacob is dying (Gen 48:1-2, 21), so shortly before his death in 1711 BCE; no year is given. | medium |
| 49 [Gen 49:1-28] | jacob-blesses-twelve-sons | event `jacob-blesses-twelve-sons` | Gen 49:1-28 | high |
| 49 [Gen 49:29-33] | death-of-jacob | event `death-of-jacob` | Gen 49:29-33 | high |
| 50 [Gen 50:1-14] | death-of-jacob | event `death-of-jacob` | Gen 50:1-14 | high |
| 50 [Gen 50:22-26] | death-of-joseph | event `death-of-joseph` | Gen 50:22-26 | high |

### 1 Samuel

| Chapters | Refers to | Ids / dates used | Basis (and derivation) | Conf. |
| --- | --- | --- | --- | --- |
| 1-7 [1 Sam 1:1-7:17] | life of samuel | person `samuel` when `c. 1180 BCE - 1117 BCE` | 1 Sam 1:1-7:17 ; Derived: Samuel’s birth (c. 1180 BCE, stored on samuel) to the anointing of Saul (1117 BCE), when his years as judge give way to the kingship (1 Sam 8-10). | medium |
| 8-12 [1 Sam 8:1-12:25] | saul-anointed | event `saul-anointed` | 1 Sam 8:1-12:25 ; Ch. 8 (the request for a king) leads to the anointing (9-10); 11-12 confirm Saul at Gilgal. | high |
| 13-15 [1 Sam 13:1-15:35] | Saul’s reign: wars and his rejection | when `1117 BCE - 1078 BCE` region `canaan` | 1 Sam 13:1-15:35 ; Bounded only: the events fall within Saul’s reign (1117-1078 BCE, stored on saul); the chapters give no year (1 Sam 13:1 has no number in the text). | low |
| 16 [1 Sam 16:1-13] | david-anointed-by-samuel | event `david-anointed-by-samuel` | 1 Sam 16:1-13 | high |
| 17-30 [1 Sam 17:1-30:31] | David in Saul’s service and on the run | when `1107 BCE - 1078 BCE` region `canaan` | 1 Sam 17:1-30:31 ; Bounded only: from David’s birth (c. 1107 BCE, the start of the window of david-anointed-by-samuel) to Saul’s death (1078 BCE); the chapters give no years. | low |
| 31 | Death of Saul and Jonathan on Mount Gilboa | when `1078 BCE` region `canaan` | 1 Sam 31:1-13 ; Derived: the year stored for Saul’s death (1117 + 40 years of reign, counted inclusively: 1078 BCE); 1 Sam 31 narrates it. | medium |

### 2 Samuel

| Chapters | Refers to | Ids / dates used | Basis (and derivation) | Conf. |
| --- | --- | --- | --- | --- |
| 1 | David hears of Saul’s death | when `1078 BCE - 1077 BCE` region `canaan` | 2 Sam 1:1-27, 2 Sam 2:1-4 ; Derived: Saul dies 1078 BCE and David becomes king in Hebron 1077 BCE (david-king-of-judah); the news comes between (2 Sam 1:1; 2:1-4). | medium |
| 2 [2 Sam 2:1-11] | david-king-of-judah | event `david-king-of-judah` | 2 Sam 2:1-11 | high |
| 2 [2 Sam 2:1-32] | David king in Hebron over Judah | when `1077 BCE - 1070 BCE` region `judah` place `hebron` | 2 Sam 2:1-32 ; Derived: 7½ years in Hebron (2 Sam 2:11; 5:5) from 1077 BCE, to 1070 BCE. | medium |
| 3-4 [2 Sam 3:1-4:12] | David king in Hebron over Judah | when `1077 BCE - 1070 BCE` region `judah` place `hebron` | 2 Sam 3:1-4:12 ; Derived: 7½ years in Hebron (2 Sam 2:11; 5:5) from 1077 BCE, to 1070 BCE. | medium |
| 5 | jerusalem-becomes-capital | event `jerusalem-becomes-capital` | 2 Sam 5:1-25 | high |
| 6-24 [2 Sam 6:1-24:25] | David’s reign in Jerusalem | when `1070 BCE - 1037 BCE` region `canaan` | 2 Sam 6:1-24:25 ; Bounded only: after the capture of Jerusalem (1070 BCE) and before David’s death (1037 BCE, stored on david); 33 years in Jerusalem (2 Sam 5:5). The chapters give no years of their own. | low |

### 1 Kings

| Chapters | Refers to | Ids / dates used | Basis (and derivation) | Conf. |
| --- | --- | --- | --- | --- |
| 1 | adonijah-bid-solomon-anointed | event `adonijah-bid-solomon-anointed` | 1 Ki 1:1-53 | high |
| 2 | David’s death; Solomon secures the throne | when `1037 BCE` place `jerusalem` | 1 Ki 2:1-46 ; Derived: David’s death year as stored (1037 BCE, 1 Ki 2:10-12) where Solomon’s reign begins. | medium |
| 3-4 [1 Ki 3:1-4:34] | Solomon’s reign: wisdom and administration | when `1037 BCE - 998 BCE` place `jerusalem` | 1 Ki 3:1-4:34 ; Bounded only: within Solomon’s 40 years (1037-998 BCE, 1 Ki 11:42); the chapters give no year. | low |
| 5-6 [1 Ki 5:1-6:38] | temple-built | event `temple-built` | 1 Ki 5:1-6:38 | high |
| 7 [1 Ki 7:1-12] | Solomon’s palace buildings | when `1027 BCE - 1014 BCE` place `jerusalem` | 1 Ki 7:1-12 ; Derived: 13 years for his own house (1 Ki 7:1), counted from the temple’s completion (1027 BCE): 1027 - 13 = 1014 BCE; 1 Ki 9:10 gives 20 years for both houses. | medium |
| 7 [1 Ki 7:13-51] | temple-built | event `temple-built` | 1 Ki 7:13-51 ; Furnishing of the temple (Hiram of Tyre’s bronzework). | medium |
| 8 | temple-dedication | event `temple-dedication` | 1 Ki 8:1-66 | high |
| 9 [1 Ki 9:1-9] | temple-dedication | event `temple-dedication` | 1 Ki 9:1-9 ; God’s reply to the dedication prayer (9:1-9). | medium |
| 9 [1 Ki 9:10-28] | Solomon’s building projects and trade | when `1037 BCE - 998 BCE` place `jerusalem` | 1 Ki 9:10-28 ; Bounded only: within Solomon’s reign (1037-998 BCE); 9:10 counts 20 years after the temple and palace, not dated further. | low |
| 10-11 [1 Ki 10:1-11:43] | Solomon’s glory, apostasy and death | when `1037 BCE - 998 BCE` place `jerusalem` | 1 Ki 10:1-11:43 ; Bounded only: within Solomon’s 40 years (1037-998 BCE); 11:41-43 reports his death. | low |
| 12 [1 Ki 12:1-24] | kingdom-divided | event `kingdom-divided` | 1 Ki 12:1-24 | high |
| 12 [1 Ki 12:25-33] | Jeroboam’s calf worship at Bethel and Dan | when `997 BCE` region `samaria` | 1 Ki 12:25-33 ; Bounded only: set at the start of Jeroboam’s reign (997 BCE, stored on jeroboam); the text gives no year. | low |
| 13-14 [1 Ki 13:1-14:31] | life of jeroboam | person `jeroboam` when `997 BCE - 976 BCE` | 1 Ki 13:1-14:31 ; Bounded only: the chapters fall in Jeroboam’s reign (997-976 BCE, stored on jeroboam) and close with the death of Rehoboam (980 BCE), 14:21-31. | low |
| 15 | Abijam and Asa of Judah; Nadab and Baasha of Israel | when `980 BCE - 937 BCE` region `['judah', 'samaria']` | 1 Ki 15:1-34 ; Derived: from the start of Abijah’s reign (980 BCE) to the end of Asa’s 41 years (937 BCE), both stored in the people file; Nadab and Baasha (15:25-34) fall inside. | medium |
| 16 [1 Ki 16:1-28] | Baasha, Elah, Zimri and Omri of Israel | when `c. 975 BCE - c. 940 BCE` region `samaria` | 1 Ki 16:1-28 ; Derived: Baasha’s reign (from c. 975 BCE) to the death of Omri (c. 940 BCE), per the reigns stored in the people file. 16:29-34 begins Ahab’s reign (c. 940 BCE), narrated in ch. 17-22. | medium |
| 17-21 [1 Ki 16:29-21:29] | life of ahab | person `ahab` when `c. 940 BCE - c. 920 BCE` | 1 Ki 16:29-21:29 ; Bounded only: Elijah, Naboth and the wars with Syria all fall in Ahab’s reign (c. 940-c. 920 BCE, stored on ahab); the chapters give no year of their own (the 3-year drought, 18:1, is not dated). | low |
| 22 | Ahab’s death at Ramoth-gilead; Jehoshaphat of Judah | when `c. 920 BCE` region `['samaria', 'judah']` | 1 Ki 22:1-53 ; Derived: the end of Ahab’s reign as stored (c. 920 BCE; an alternative c. 919 BCE is recorded on ahab), 1 Ki 22:34-40. | medium |

### 2 Kings

| Chapters | Refers to | Ids / dates used | Basis (and derivation) | Conf. |
| --- | --- | --- | --- | --- |
| 1 | life of ahaziah-king-of-israel | person `ahaziah-king-of-israel` when `c. 919 BCE - c. 917 BCE` | 2 Ki 1:1-18 ; Derived: Ahaziah’s short reign as stored (c. 919-c. 917 BCE); his illness and Elijah’s message fill the chapter. | medium |
| 2-7 [2 Ki 2:1-7:20] | Elijah taken up; Elisha’s early ministry; the wars with Moab and Syria | when `c. 919 BCE - c. 905 BCE` region `['samaria', 'aram']` | 2 Ki 2:1-7:20 ; Bounded only: from Ahaziah of Israel (c. 919 BCE) to the end of Jehoram of Israel (c. 905 BCE), both stored in the people file; the chapters name no year and the order of Elisha’s miracles within it is not dated. | low |
| 8 | Elisha and Hazael; Jehoram and Ahaziah of Judah | when `913 BCE - c. 905 BCE` region `['judah', 'aram']` | 2 Ki 8:1-29 ; Derived: from the start of Jehoram of Judah (913 BCE) to the end of Jehoram of Israel (c. 905 BCE), stored in the people file. 8:1-6 (the Shunammite’s land) is not dated within it. | medium |
| 9 | jehu-anointed-and-kills-joram | event `jehu-anointed-and-kills-joram` | 2 Ki 9:1-37 | high |
| 10 [2 Ki 10:1-28] | jehu-anointed-and-kills-joram | event `jehu-anointed-and-kills-joram` | 2 Ki 10:1-28 ; The destruction of Ahab’s house and Baal worship continues the coup of ch. 9. | medium |
| 10 [2 Ki 10:29-36] | Jehu’s reign over Israel | when `904 BCE - 877 BCE` region `samaria` | 2 Ki 10:29-36 ; Derived: 28 years (2 Ki 10:36) from 904 BCE (stored on jehu-son-of-nimshi), to 877 BCE. | medium |
| 11 | Athaliah’s rule; Jehoash made king | when `c. 905 BCE - 898 BCE` place `jerusalem` | 2 Ki 11:1-21 ; Derived: Athaliah’s reign (c. 905-c. 899 BCE) and the start of Jehoash’s (898 BCE), both stored in the people file; 2 Ki 11:21 has him 7 years old. | medium |
| 12 | Jehoash of Judah and the temple repairs | when `898 BCE - 859 BCE` place `jerusalem` | 2 Ki 12:1-21 ; Derived: his 40 years (2 Ki 12:1) as stored: 898-859 BCE. | medium |
| 13 | Jehoahaz and Jehoash of Israel; Elisha’s death | when `876 BCE - c. 844 BCE` region `samaria` | 2 Ki 13:1-25 ; Derived: from the start of Jehoahaz (876 BCE) to the end of Jehoash of Israel (c. 844 BCE), stored in the people file; Elisha dies in Jehoash’s reign (13:14-20). | medium |
| 14 | Amaziah of Judah and Jeroboam II of Israel | when `858 BCE - c. 803 BCE` region `['judah', 'samaria']` | 2 Ki 14:1-29 ; Derived: from the start of Amaziah (858 BCE) to the end of Jeroboam II (c. 803 BCE), stored in the people file. | medium |
| 15 | Azariah (Uzziah) and Jotham of Judah; the kings of Israel to Pekah and Hoshea | when `829 BCE - c. 748 BCE` region `['judah', 'samaria']` | 2 Ki 15:1-38 ; Derived: from the start of Uzziah (829 BCE) to Hoshea’s conspiracy against Pekah (c. 748 BCE, start of Hoshea’s reign in the data), 2 Ki 15:30. Where the chapter counts years it does not match the stored reigns exactly; the stored values are used. | medium |
| 16 | life of ahaz-king-of-judah | person `ahaz-king-of-judah` when `762 BCE - 746 BCE` | 2 Ki 16:1-20 ; Derived: Ahaz’s 16 years (2 Ki 16:2) as stored: 762-746 BCE. | medium |
| 17 [2 Ki 17:1-6] | fall-of-samaria | event `fall-of-samaria` | 2 Ki 17:1-6 ; 17:7-41 reflects on the exile and the resettlement of the land; not dated by the chapter. | high |
| 18 [2 Ki 18:1-8] | hezekiah-reforms | event `hezekiah-reforms` | 2 Ki 18:1-8 | high |
| 18 [2 Ki 18:9-12] | fall-of-samaria | event `fall-of-samaria` | 2 Ki 18:9-12 ; An aside in the account of Hezekiah: Samaria falls in his 6th year (18:10). | medium |
| 18 [2 Ki 18:13-37] | sennacherib-invades-judah | event `sennacherib-invades-judah` | 2 Ki 18:13-37 | high |
| 19 | sennacherib-invades-judah | event `sennacherib-invades-judah` | 2 Ki 19:1-37 | high |
| 20 [2 Ki 20:1-19] | Hezekiah’s illness and the envoys of Babylon | when `732 BCE` place `jerusalem` | 2 Ki 20:1-19 ; Derived: 15 years were added (2 Ki 20:6) to a reign that ends 717 BCE (stored on hezekiah): 717 + 15 = 732 BCE. | medium |
| 21 | Manasseh and Amon of Judah | when `716 BCE - 660 BCE` place `jerusalem` | 2 Ki 21:1-26 ; Derived: Manasseh 55 years (2 Ki 21:1) from 716 BCE and Amon’s 2 years, to 660 BCE, as stored in the people file. | medium |
| 22 [2 Ki 22:3-20] | josiah-finds-the-law-book | event `josiah-finds-the-law-book` | 2 Ki 22:3-20 ; 22:1-2 introduces Josiah (8 years old at his accession, 659 BCE). | high |
| 23 [2 Ki 23:1-25] | josiah-reforms-and-passover | event `josiah-reforms-and-passover` | 2 Ki 23:1-25 | high |
| 23 [2 Ki 23:29-30] | josiah-killed-at-megiddo | event `josiah-killed-at-megiddo` | 2 Ki 23:29-30 | high |
| 23 [2 Ki 23:31-37] | Jehoahaz and Jehoiakim of Judah | when `628 BCE - 618 BCE` place `jerusalem` | 2 Ki 23:31-37 ; Derived: Jehoahaz (628 BCE, 3 months) then Jehoiakim’s 11 years (2 Ki 23:36) to 618 BCE, as stored. | medium |
| 24 [2 Ki 24:1-7] | Jehoiakim and Nebuchadnezzar’s first attacks | when `628 BCE - 618 BCE` region `judah` | 2 Ki 24:1-7 ; Derived: Jehoiakim’s reign as stored (628-618 BCE); the verses say only “in his days”. | medium |
| 24 [2 Ki 24:8-17] | jehoiachin-exiled | event `jehoiachin-exiled` | 2 Ki 24:8-17 | high |
| 24 [2 Ki 24:18-20] | Zedekiah made king and his rebellion | when `617 BCE` place `jerusalem` | 2 Ki 24:18-20 ; Derived: the start of Zedekiah’s reign as stored (617 BCE). | medium |
| 25 [2 Ki 25:1-2] | jerusalem-siege-begins | event `jerusalem-siege-begins` | 2 Ki 25:1-2 | high |
| 25 [2 Ki 25:3-21] | fall-of-jerusalem | event `fall-of-jerusalem` | 2 Ki 25:3-21 | high |
| 25 [2 Ki 25:22-26] | Gedaliah and the flight to Egypt | when `after 607 BCE` region `['judah', 'egypt']` | 2 Ki 25:22-26 ; Bounded only: after the fall of Jerusalem (607 BCE); the text gives no year. | low |
| 25 [2 Ki 25:27-30] | Jehoiachin freed in Babylon | when `580 BCE` region `babylonia` | 2 Ki 25:27-30 ; Derived: 37th year of the exile (2 Ki 25:27) counted from 617 BCE (jehoiachin-exiled): 617 - 37 = 580 BCE, the value the Jeremiah 52 override already uses. | medium |

### Acts

| Chapters | Refers to | Ids / dates used | Basis (and derivation) | Conf. |
| --- | --- | --- | --- | --- |
| 1 [Acts 1:1-11] | jesus-ascends | event `jesus-ascends` | Acts 1:1-11 | high |
| 1 [Acts 1:12-26] | matthias-chosen | event `matthias-chosen` | Acts 1:12-26 | high |
| 2 | pentecost-33 | event `pentecost-33` | Acts 2:1-47 | high |
| 3-7 [Acts 3:1-7:60] | The early congregation in Jerusalem, to Stephen’s death | when `33 CE - c. 34 CE` place `jerusalem` | Acts 3:1-7:60 ; Bounded only: after Pentecost 33 CE (Acts 2) and before Saul’s conversion c. 34 CE (Acts 9), since Saul is present at Stephen’s death (Acts 7:58; 8:1; 9:1). The chapters give no dates. | low |
| 8 | Persecution; Philip in Samaria and on the Gaza road | when `33 CE - 36 CE` region `['samaria', 'judah']` | Acts 8:1-40, Acts 10:1-48 ; Bounded only: follows Stephen’s death (Acts 8:1-3) and precedes the baptism of Cornelius, 36 CE (Acts 10). | low |
| 9 [Acts 9:1-19] | saul-conversion | event `saul-conversion` | Acts 9:1-19 | high |
| 9 [Acts 9:20-43] | Saul’s first preaching; Peter at Lydda and Joppa | when `c. 34 CE - 36 CE` | Acts 9:20-43 ; Bounded only: after the conversion (c. 34 CE) and before Cornelius (36 CE, Acts 10), which the account leads to. | low |
| 10 | cornelius-baptized | event `cornelius-baptized` | Acts 10:1-48 | high |
| 11 [Acts 11:1-18] | cornelius-baptized | event `cornelius-baptized` | Acts 11:1-18 | high |
| 11 [Acts 11:19-30] | antioch-congregation-and-famine-relief | event `antioch-congregation-and-famine-relief` | Acts 11:19-30 ; The founding of the Antioch congregation (Acts 11:19-26) comes before the dated famine relief (11:27-30); the event is dated c. 46 CE. | medium |
| 12 [Acts 12:1-23] | herod-agrippa-kills-james-peter-freed | event `herod-agrippa-kills-james-peter-freed` | Acts 12:1-23 | high |
| 13-14 [Acts 13:1-14:28] | Paul’s first missionary tour | when `c. 47 CE - c. 48 CE` region `['aram', 'asia-minor']` | Acts 13:1-14:28 ; Dates taken from the entry paul-first-journey (c. 47-48 CE), whose legs run Acts 13:1-14:28. | medium |
| 15 [Acts 15:1-35] | jerusalem-council | event `jerusalem-council` | Acts 15:1-35 | high |
| 16-17 [Acts 15:36-18:22] | Paul’s second missionary tour | when `c. 49 CE - c. 52 CE` region `['asia-minor', 'greece']` | Acts 15:36-18:22 ; Dates taken from the entry paul-second-journey (c. 49-52 CE), whose legs run Acts 15:40-18:22; Acts 16-17 are the stages from Lystra to Athens. | medium |
| 18 [Acts 18:1-18] | paul-in-corinth | event `paul-in-corinth` | Acts 18:1-18 | high |
| 18 [Acts 18:19-23] | Return to Antioch; start of the third tour | when `c. 52 CE` | Acts 18:19-23 ; Dates taken from the entries paul-second-journey (ends c. 52 CE) and paul-third-journey (starts c. 52 CE). | medium |
| 19-20 [Acts 18:23-21:17] | Paul’s third missionary tour: Ephesus, Macedonia, Greece, Miletus | when `c. 52 CE - c. 56 CE` region `['asia-minor', 'greece']` | Acts 18:23-21:17 ; Dates taken from the entry paul-third-journey (c. 52-56 CE), whose legs run Acts 18:23-21:17. | medium |
| 21 [Acts 21:17-40] | paul-arrested-in-temple | event `paul-arrested-in-temple` | Acts 21:17-40 | high |
| 22-23 [Acts 22:1-23:35] | paul-arrested-in-temple | event `paul-arrested-in-temple` | Acts 22:1-23:35 ; Paul’s defence, the Sanhedrin and the transfer to Caesarea follow the arrest in the temple (c. 56 CE). | medium |
| 24 | paul-before-felix | event `paul-before-felix` | Acts 24:1-27 | high |
| 25-26 [Acts 25:1-26:32] | paul-before-festus-and-agrippa | event `paul-before-festus-and-agrippa` | Acts 25:1-26:32 | high |
| 27 | paul-voyage-and-shipwreck | event `paul-voyage-and-shipwreck` | Acts 27:1-44 | high |
| 28 [Acts 28:1-16] | paul-voyage-and-shipwreck | event `paul-voyage-and-shipwreck` | Acts 28:1-16 | high |
| 28 [Acts 28:17-31] | paul-in-rome | event `paul-in-rome` | Acts 28:17-31 | high |

## Could not place (period only, no event link)

Chapters given a bare `when` because the data has no event for them (each `low` or `medium`, bounded by dated entries):

- Genesis 1, 3, 4, 5, 10, 20, 22, 26, 27, 38, 48. Genesis 36 has no dated span at all: it links the person Esau only (low).
- 1 Samuel 1-7, 13-15, 17-30; 2 Samuel 1, 6-24 (David's Jerusalem years, one low span for 19 chapters).
- 1 Kings 3-4, 7:1-12, 9:10-28, 10-11, 12:25-33, 13-14, 15, 16, 17-21, 22.
- 2 Kings 2-7 (Elisha, one low span), 8, 11-16, 20, 21, 23:31-37, 24:1-7, 25:22-30.
- Acts 3-7, 8, 9:20-43, 13-14, 16-17, 18:19-23, 19-20 (the three tours use the dated entries of `journeys/paul.toml`).
- No chapter was left with only the book-level span.

## Disagreements and oddities

- 2 Ki 15:30 puts Hoshea's conspiracy in "the 20th year of Jotham", while Jotham's reign in the data (777-762 BCE) is 16 years and
  Hoshea's accession is c. 748 BCE. The 2 Kings 15 span ends at the stored c. 748 BCE; not reconciled here.
- `jehu-anointed-and-kills-joram` is c. 904 BCE while `jehoram-king-of-israel` ends c. 905 BCE in the people file (one year apart);
  2 Ki 9 is linked to the event, 2 Ki 8 spans to c. 905 BCE. Left as stored.
- Genesis 22 (Isaac's age) and Genesis 26 (famine at Gerar) have no source that fixes the year; bounded only.
- 1 Ki 6:1 ("480th year") and the 1026 BCE dedication were not re-derived.

## Needs outside my files

Events present in `data/checklists/events.csv` but not yet in `data/timeline/events/` that would replace several period-only items:
`creation-week` (Gen 1), `hannah-prays-samuel-born`, `ark-captured-eli-dies`, `ark-among-philistines`,
`ark-at-kiriath-jearim-mizpah-victory` (1 Sam 1-7), `samuel-farewell-speech` (1 Sam 12), `ark-brought-to-jerusalem` (2 Sam 6),
`nathan-rebukes-david-solomon-born` (2 Sam 12), the `absalom-*` events (2 Sam 13-19), `solomon-wisdom-at-gibeon` (1 Ki 3),
`shishak-invades-judah` (1 Ki 14), `ahab-becomes-king`, the `elijah-*` events, `naboths-vineyard`, `ahab-killed-at-ramoth-gilead`
(1 Ki 16-22), `elijah-taken-up` and the `elisha-*` events (2 Ki 1-8), `stephen-stoned` (Acts 6-7).
Not looked up in the checklist: the Akedah (Gen 22), Judah and Tamar (Gen 38), Paul's three tours as events (Acts 13-20; only journeys
exist, so the chapters carry bare `when` values copied from the journey dates), Philip in Samaria (Acts 8), Gedaliah (2 Ki 25:22-26).

People missing from `data/timeline/people/` that these chapters feature: `elijah`, `elisha`, `eli`, `absalom`, `joab`, `hiram`,
`jonathan-son-of-saul`, `naaman`, `hazael`, `ben-hadad`, `stephen`, `philip-evangelist`, `cornelius`.
Places that would sharpen items: `gerar`, `moriah`, `gibeon`, `ziklag`, `ramoth-gilead`, `cyprus`.

## Second check 2026-12-05

Every `refersTo` item of the first pass was re-read against its chapter (English verse text on disk), against the dated entries
as they stand now (events, people with periods, journeys, regions, loaded by script), and, for the Italian labels, against the
Italian verse text. No web page was opened; no `review` field written.

### Counts

- Items checked: 145 (all of them, in 111 overrides).
- Items changed: 25 (value, confidence, mode, label or notes). Items added: 3 (one in Genesis 11, two from splitting Acts 22-23).
  Items left as they were: 120. Now 148 items in 112 overrides (high 77, medium 47, low 24).
- Re-sync with the corrected dates: 4 items changed (2 Ki 10, 15, 16; the Jehu event note in 2 Ki 9). All other copied or derived
  `when` values were recomputed from the current entries and agree (Uzziah, Jotham, Hezekiah, Manasseh, Josiah, Jehoiakim, Zedekiah,
  Hoshea's neighbours, Paul's three journeys, the Flood and Noah dates). `noah-builds-ark` is linked by id and no date is copied.
- `refersTo = []` is used nowhere (no chapter here is itself the event), as it should be.
- `check --strict`: 0 errors, 0 warnings.

### Changes

| Book and chapters | Field | Before → after | Reason |
| --- | --- | --- | --- |
| 2 Ki 10 [10:29-36] | `when`, notes | 904 BCE - 877 BCE → c. 904 BCE - c. 877 BCE | Jehu's reign is now c. 904 - c. 877 BCE in `jehu-son-of-nimshi`. |
| 2 Ki 15 | `when`, notes | 829 BCE - c. 748 BCE → 829 BCE - c. 758 BCE | Hoshea's reign now starts c. 758 BCE. |
| 2 Ki 15 | notes | added the 15:30 oddity | "20th year of Jotham" against 16 years (777-762): Hoshea's entry draws c. 758 and keeps c. 748 for the nine years of 17:1; 777 - 19 = 758 agrees with counting from the start of Jotham's kingship. Stays unreconciled and says so. |
| 2 Ki 16 | `when`, notes | 762 BCE - 746 BCE → 761 BCE - 746 BCE | Ahaz now starts 761 BCE. |
| 2 Ki 9 | notes | none → added | `jehu-anointed-and-kills-joram` is c. 904 BCE, Jehoram of Israel ends c. 905 BCE: one year, both circa, and Jehoram's entry says his last year touches Jehu's first. Not a contradiction. |
| 2 Ki 2-7 | `when`, notes | c. 919 BCE - c. 905 BCE → c. 917 BCE - c. 905 BCE | Ch. 2 follows Ahaziah's death (2 Ki 1:17), so it cannot start before Jehoram of Israel (c. 917). |
| 2 Ki 8 | Italian label | Ioram e Acazia → Ieoram e Acazia | Italian text writes Ieoràm. |
| Gen 5 | notes | added | The chapter also lists deaths down to Methuselah (2370 BCE); only the births are drawn, as before. |
| Gen 9 [9:18-29] | notes | "after the Flood (2369) ... 350 years ... 2020" → counted from the Flood's start 2370 (Noah 600) | The old arithmetic was off by one; the dates are unchanged. |
| Gen 11 [11:10-32] | `when`, label | 2370 BCE - 1943 BCE, "From Shem to the death of Terah" / "Da Sem alla morte di Terach" → 2368 BCE - 1943 BCE, "From Arpachshad ..." / "Da Arpacsad alla morte di Tera" | Gen 11:10 gives Arpachshad's birth (2368, stored), not the Flood year; the Italian text writes Tera. |
| Gen 11 [11:27-32] | new item | none → event `abraham-leaves-ur` (high) | Gen 11:31 narrates leaving Ur; the event exists (dated only "before 1943 BCE"). |
| Gen 20 | Italian label | a Gerar → a Gherar | Italian text: Gherar. |
| Gen 26 | Italian label | Gerar, Beer-Sheba → Gherar, Beer-Seba | Italian text. |
| Gen 25 [25:19-34] | `refs`, `sources`, notes | Gen 25:19-34 → Gen 25:19-26 | Only 25:19-26 narrates the birth (1858 BCE); the grown boys and the birthright (25:27-34) are undated. |
| Gen 48 | notes | reworded | The year rests on the sequence into ch. 49 (c. 1711 in `jacob-blesses-twelve-sons`), not on an invented count. Confidence kept (medium). |
| 1 Sam 8-12 | confidence, notes | high → medium | Only 9:1-10:27 narrates the anointing; ch. 8 leads up to it, 11-12 follow. |
| 2 Sam 1 | confidence, notes | medium → low | Only bounded by two dated entries (1078, 1077): the rule for `low`. |
| 2 Sam 6-24 | notes | added | Ch. 21-24 are an appendix out of time order and 22:1, 23:8-39 look back to before David reigned. |
| 1 Ki 2 | `when`, confidence | 1037 BCE (medium) → 1037 BCE - c. 1034 BCE (low) | The chapter runs to Shimei's three years (2:36-46); the end is a bounded guess. |
| 1 Ki 5-6 | confidence, notes | high → medium | Ch. 6 narrates the building (`temple-built`); ch. 5 is the preparation before it starts (6:1). |
| 1 Ki 9 [9:1-9] | item | event `temple-dedication` (medium) → `when = "1014 BCE"`, "Jehovah appears to Solomon a second time" (medium) | 9:1 places it after both houses were finished (20 years from 1034 = 1014), not at the dedication of 1026; 7:1-12 already uses 1014. |
| 1 Ki 12 | Italian label | Jeroboamo → Geroboamo | Italian text. |
| 1 Ki 22 | Italian label | Ramot di Galaad → Ramot-Galaad | Italian text. |
| Acts 9 | Italian label | Giaffa → Ioppe | Italian text. |
| Acts 11 [11:1-18] | `mode`, confidence | narrates, high → recalls, medium | Peter's report to the brothers looks back on ch. 10. |
| Acts 13-14 | `region` | aram, asia-minor → aram, cyprus, asia-minor | The first tour crosses Cyprus (13:4-12); the region exists. |
| Acts 22-23 | override | one override "22-23" (arrest event, medium) → ch. 22 (arrest event, medium) and ch. 23: 23:1-22 (arrest event, medium) + 23:23-35 `paul-before-felix` (high) | The event's own verses start at 23:23. |

### Checked and left (no change needed)

- All `high` items on a single event: verses read, and the item's `refs` inside the chapter. Gen 29-30, 42-44, 2 Ki 25, Acts 25-26
  and the other high ranges fit their event; the split points (Gen 8/9, 11, 12, 21, 41, 45, 47, 49/50; 1 Ki 7/8/9, 12; 2 Ki 10, 17/18, 22/23,
  24/25; Acts 1, 9, 11, 18, 28) fall at the verses named.
- Paul's tours: the data model lets `refersTo` name an event, a person, a period or the future, not a journey, so the three tours stay
  bare `when` values equal to the journey dates (c. 47-48, c. 49-52, c. 52-56 CE), and agree with `paul-missionary-tours` (c. 47-56 CE),
  which covers the three together and would be too wide for Acts 13-14.
- Names in the Italian labels were all checked in the Italian verse text; the ones not listed above are as printed there (Abraamo,
  Abimelec, Noè, Ghilboa, Ebron, Acab, Giosafat, Ieu, Atalia, Ioas, Ioacaz, Osea, Peca, Ezechia, Sedechia, Ghedalia, Nabucodonosor).

### Doubts, left for the owner

- Gen 3, 4, 10, 20, 22, 26, 38: `low` spans bounded by two entries; Gen 26 starts at the twins' birth (1858) only because the text order puts
  Gerar after Gen 25, and Gen 22 starts at Isaac's weaning (1913) as a guess for "a boy".
- Gen 27 is `medium` on the sequence into `jacob-dream-at-bethel` (1781, medium); the blessing itself could be earlier.
- 1 Sam 1-7 (medium): the start (Samuel's birth, c. 1180) is derived, the end (1117) is only the point where Saul comes in.
- 1 Sam 17-30 starts at David's birth (1107), the loosest possible bound; the data has no anointing year to tighten it.
- 1 Ki 9:10-28 could start at 1014 ("at the end of 20 years"), but 9:15-25 looks back over the whole reign; left at 1037-998.
- 2 Ki 2-7: Elisha's miracles of ch. 4-6 do not name the king of Israel; they are placed in Jehoram's reign by sequence only.
- Event dates the items inherit and that were not re-derived here: `noah-builds-ark` (low, c. 2420-2370), `jehu-anointed-and-kills-joram`
  (c. 904 against Jehoram's end c. 905), `hezekiah-reforms` (745) against 2 Ki 20 (732) and the 14th-year count of 18:13.
- Gen 20: `abimelech-in-abrahams-time` exists as a person with a point period (c. 1919); not linked, the bare span is richer.
