# People batch 44 (genealogy phase): Num 34:20 to 1 Ki 4:31

File: `data/timeline/people/02-exodus-and-judges-b44.toml`. Verse text read on disk (English and Italian); no web page opened, so no Insight page is cited. Everything is `review = pending` (default). No `born`/`died`.

## Counts

- Added: 71 (all the ids of the batch; none was already in the data under its own name).
- Placed by the estimator: 11 (the nine fathers of the Num 34 chieftains, Zabdi, Achsah).
- Dated from a scene (judgment call, see below): 10 (the nine Num 34 chieftains, and Bedan with a wide bound).
- Unreachable (no dated relative in the file): 50. These are almost all fathers whose son is an entry already in the data without a `parents` link (the link lives in the son, outside this file), plus the Elkanah and Kish lines, whose chain also ends in entries outside this file. The strict check has 0 errors and exactly these 50 "cannot be placed" warnings from this file, nothing else.
- Left out: none.
- Already present: none of the 71. Many of their sons are (see "To add outside this file").

## Judgment calls

- **The nine Num 34 chieftains** (Shemuel, Elidad, Bukki, Hanniel, Kemuel, Elizaphan, Paltiel, Ahihud, Pedahel) are named in a command spoken on the plains of Moab (Num 33:50-34:29). I gave each a `served` period 1474-1473 BCE (the same window the existing entries war-against-midian and death-of-moses use), confidence low, notes `Window:`. The verse names them as living men; it does not say what they did later. If the project manager prefers them as pure genealogy, delete the nine periods and the estimator reaches nothing for these 18 people.
- **Bedan**: id changed to `bedan-who-rescued-israel` (the verse, 1 Sam 12:11, does not call him a judge). Period `between 1467 BCE and 1117 BCE`, role `led`, low: after the land division (entry land-divided-caleb-hebron) and before Saul (entry saul), as one of the men Jehovah sent before Samuel's speech. No Insight page was opened; his identity is left open.
- **Tribe groups**: the verses name the tribe of each chieftain, but `groups.toml` has no tribe groups (only kingdoms and nations), so no `groups` is written; the tribe is in the notes and the period label.
- **No roles** written: the fixed vocabulary has no word for chieftain, father, deputy.
- **Ahohi** is written as a `ancestors` link of Dodo (2 Sam 23:9 "son of an Ahohite"), not a `parents` link, since the verse may name a clan.

## Ids changed

- `paltiel` -> `paltiel-son-of-azzan` (the name Paltiel also belongs to Palti son of Laish, 2 Sam 3:15).
- `bedan-judge-israel` -> `bedan-who-rescued-israel` (see above).

## Possible same-person pairs (not merged)

- `dodo-the-ahohite` (2 Sam 23:9; 1 Chr 11:12) and existing `dodai` (Dodai the Ahohite, 1 Chr 27:4).
- `ahohi` and Ahoah son of Bela (1 Chr 8:4, batch 51).
- `eliam-father-of-bath-sheba` and existing `eliam-son-of-ahithophel` (2 Sam 23:34); 1 Chr 3:5 reads Ammiel for Bath-sheba's father (alias written).
- `maoch` / `maacah-father-of-achish`, and existing `achish-son-of-maoch` and `achish-son-of-maacah` (1 Sam 27:2; 1 Ki 2:39).
- `ithra` = Jether, father of Amasa (1 Chr 2:17; 1 Ki 2:5): alias written because both are the father of Amasa; 2 Sam 17:25 says Israelite, 1 Chr 2:17 Ishmaelite.
- `jashen` (2 Sam 23:32, "sons of Jashen, Jonathan") and Hashem the Gizonite / Shagee the Hararite (1 Chr 11:34); `agee` (2 Sam 23:11) and Shagee: close names.
- `sharar` = Sacar the Hararite (1 Chr 11:35), alias written; not the existing `sacar` (Obed-edom's son).
- `calcol` and `darda` (1 Ki 4:31, sons of Mahol) and Calcol and Dara among the sons of Zerah (1 Chr 2:6, batch 45). Only 1 Ki 4:31 is linked. If they are the same men, Mahol/Zerah is an open conflict; Heman of 1 Ki 4:31 is not in this batch.
- `zabdi-son-of-zerah` and Zimri son of Zerah (1 Chr 2:6, batch 45); `elihu-ancestor-of-samuel` and Eliel (1 Chr 6:34) / Eliab (1 Chr 6:27); `tohu` and Toah (1 Chr 6:34, batch 49); `zuph` and Zuph son of Elkanah (1 Chr 6:35, batch 49).
- `ahitub-father-of-zadok` and `ahitub-son-amariah-father` (1 Chr 6:7-8, batch 49).
- `abiel`: 1 Sam 9:1 and 14:51 make him father of Kish and of Ner (brothers), while 1 Chr 8:33 and the existing `kish-father-of-saul` make Ner the father of Kish. Not reconciled.
- `abigail-sister-of-zeruiah`: 2 Sam 17:25 gives father Nahash; 1 Chr 2:16 calls her and Zeruiah sisters of Jesse's sons. Only Nahash is linked.
- `kenaz-father-of-othniel`: Othniel is called Caleb's (younger) brother (Josh 15:17; Judg 1:13) while his father is Kenaz; the existing `caleb-son-of-jephunneh` is son of Jephunneh. No tie written for Kenaz and Caleb.

## To add outside this file

Each line: the entry to change, the field, the value, the verse. (A `parents` link on the child is what lets the estimator date the father; rerun it after these are added.)

- `anak`: parents = ["arba"] (Josh 15:13).
- `carmi-father-of-achar`: parents = ["zabdi-son-of-zerah"] (Josh 7:1, 18).
- `othniel`: parents = ["kenaz-father-of-othniel"]; spouses += "achsah"; relations sibling to `caleb-son-of-jephunneh` (Josh 15:17; Judg 1:13; 3:9).
- `puah-father-of-tola`: parents = ["dodo-grandfather-of-tola"] (Judg 10:1).
- `jeroham-father-of-elkanah`: parents = ["elihu-ancestor-of-samuel"]; `elkanah-father-of-samuel`: parents = ["jeroham-father-of-elkanah"] (1 Sam 1:1). With these the Tohu and Elihu entries are reached.
- `kish-father-of-saul`: parents = ["abiel"] (1 Sam 9:1), in conflict with the present parents = ["ner"] (1 Chr 8:33): the owner should decide; `ner`: parents = ["abiel"] (1 Sam 14:51). This would reach Abiel, Zeror, Becorath and Aphiah.
- `ahijah-priest` and `ahimelech-priest-of-nob`: parents = ["ahitub-father-of-ahimelech"] (1 Sam 14:3; 22:9, 11).
- `ahinoam-wife-of-saul`: parents = ["ahimaaz-father-of-ahinoam"] (1 Sam 14:50).
- `palti-son-of-laish`: parents = ["laish"] (1 Sam 25:44; 2 Sam 3:15).
- `achish-son-of-maoch`: parents = ["maoch"] (1 Sam 27:2).
- `rizpah`: parents = ["aiah-father-of-rizpah"] (2 Sam 3:7; 21:8).
- `baanah-son-of-rimmon`, `rechab-son-of-rimmon`: parents = ["rimmon"] (2 Sam 4:2).
- `jehoshaphat-son-of-ahilud`, `baana-son-of-ahilud`: parents = ["ahilud"] (2 Sam 8:16; 1 Ki 4:12).
- `zadok-son-ahitub-priest`: parents = ["ahitub-father-of-zadok"] (2 Sam 8:17).
- `benaiah-son-of-jehoiada`: parents = ["jehoiada-father-of-benaiah"] (2 Sam 8:18).
- `machir-son-of-ammiel`: parents = ["ammiel-father-of-machir"] (2 Sam 9:4).
- `bath-sheba`: parents = ["eliam-father-of-bath-sheba"] (2 Sam 11:3).
- `talmai-king-of-geshur`: parents = ["ammihud-father-of-talmai"] (2 Sam 13:37).
- `amasa-son-of-abigail`: parents = ["abigail-sister-of-zeruiah", "ithra"] (2 Sam 17:25; 1 Chr 2:17).
- `zeruiah`: relations sibling to `abigail-sister-of-zeruiah` (2 Sam 17:25).
- `sheba-son-of-bichri`: parents = ["bichri"] (2 Sam 20:1).
- `elhanan-son-of-jaare-oregim`: parents = ["jaare-oregim"] (2 Sam 21:19).
- `eleazar-son-of-dodo`: parents = ["dodo-the-ahohite"] (2 Sam 23:9; 1 Chr 11:12).
- `shammah-son-of-agee`: parents = ["agee"] (2 Sam 23:11).
- `ira-son-of-ikkesh`: parents = ["ikkesh"] (2 Sam 23:26).
- `heleb`: parents = ["baanah-the-netophathite"] (2 Sam 23:29).
- `ittai-son-of-ribai`: parents = ["ribai"] (2 Sam 23:29).
- `jonathan-one-of-the-thirty`: parents = ["jashen"] (2 Sam 23:32; 1 Chr 11:34 reads differently).
- `ahiam`: parents = ["sharar"] (2 Sam 23:33).
- `eliphelet-son-of-ahasbai`: parents = ["ahasbai"] (2 Sam 23:34).
- `igal-son-of-nathan`: parents = ["nathan-of-zobah"] (2 Sam 23:36).
- `achish-son-of-maacah`: parents = ["maacah-father-of-achish"] (1 Ki 2:39).
- `elihoreph`, `ahijah-son-of-shisha`: parents = ["shisha"] (1 Ki 4:3).
- `adoniram`: parents = ["abda-father-of-adoniram"] (1 Ki 4:6).
- `ahinadab`: parents = ["iddo-father-of-ahinadab"] (1 Ki 4:14).
- `jehoshaphat-son-of-paruah`: parents = ["paruah"] (1 Ki 4:17).
- `shimei-son-of-ela`: parents = ["ela"] (1 Ki 4:18).
- `geber`: parents = ["uri-father-of-geber"] (1 Ki 4:19).
- Tribe groups for the Num 34 chieftains (Simeon, Benjamin, Dan, Manasseh, Ephraim, Zebulun, Issachar, Asher, Naphtali): no tribe group exists in `groups.toml`.
- No named child exists for `deker`, `hesed`, `abinadab-father-of-an-official` (the deputies of 1 Ki 4:9-11 are given only as "the son of ..."), nor for `mahol`'s son Heman.

## Unreachable people (no dated relative through the links of this file)

`ahitub-father-of-ahimelech`, `ahimaaz-father-of-ahinoam`, `laish`, `maoch`, `aiah-father-of-rizpah`, `rimmon`, `ahilud`, `ahitub-father-of-zadok`, `jehoiada-father-of-benaiah`, `ammiel-father-of-machir`, `eliam-father-of-bath-sheba`, `ammihud-father-of-talmai`, `abigail-sister-of-zeruiah` (parent nahash, sibling zeruiah), `nahash-father-of-abigail`, `ithra`, `bichri`, `jaare-oregim`, `ahohi`, `dodo-the-ahohite` (ancestor ahohi), `agee`, `ikkesh`, `baanah-the-netophathite`, `ribai`, `jashen`, `sharar`, `ahasbai`, `nathan-of-zobah`, `maacah-father-of-achish`, `shisha`, `abda-father-of-adoniram`, `deker`, `hesed`, `abinadab-father-of-an-official`, `iddo-father-of-ahinadab`, `paruah`, `ela`, `uri-father-of-geber`, `mahol`, `calcol` and `darda` (parent mahol), `arba`, `kenaz-father-of-othniel`, `dodo-grandfather-of-tola`, `zuph`, `tohu` (parent zuph), `elihu-ancestor-of-samuel` (parent tohu), `aphiah`, `becorath`, `zeror`, `abiel` (chain up to aphiah). Their sons are mostly entries already in the data; the link lines above date them once added.

## Every person added

| id | links | window | verse |
| --- | --- | --- | --- |
| `ammihud-father-of-shemuel` | - | 1525 BCE to 1480 BCE (estimated) | Num 34:20 |
| `shemuel-son-of-ammihud` | parents: ammihud-father-of-shemuel | 1474 BCE to 1473 BCE (dated from the scene) | Num 34:20 |
| `chislon` | - | 1525 BCE to 1480 BCE (estimated) | Num 34:21 |
| `elidad` | parents: chislon | 1474 BCE to 1473 BCE (dated from the scene) | Num 34:21 |
| `bukki-son-of-jogli` | parents: jogli | 1474 BCE to 1473 BCE (dated from the scene) | Num 34:22 |
| `jogli` | - | 1525 BCE to 1480 BCE (estimated) | Num 34:22 |
| `ephod` | - | 1525 BCE to 1480 BCE (estimated) | Num 34:23 |
| `hanniel-son-of-ephod` | parents: ephod | 1474 BCE to 1473 BCE (dated from the scene) | Num 34:23 |
| `kemuel-son-of-shiphtan` | parents: shiphtan | 1474 BCE to 1473 BCE (dated from the scene) | Num 34:24 |
| `shiphtan` | - | 1525 BCE to 1480 BCE (estimated) | Num 34:24 |
| `elizaphan-son-of-parnach` | parents: parnach | 1474 BCE to 1473 BCE (dated from the scene) | Num 34:25 |
| `parnach` | - | 1525 BCE to 1480 BCE (estimated) | Num 34:25 |
| `azzan` | - | 1525 BCE to 1480 BCE (estimated) | Num 34:26 |
| `paltiel-son-of-azzan` | parents: azzan | 1474 BCE to 1473 BCE (dated from the scene) | Num 34:26 |
| `ahihud-son-of-shelomi` | parents: shelomi | 1474 BCE to 1473 BCE (dated from the scene) | Num 34:27 |
| `shelomi` | - | 1525 BCE to 1480 BCE (estimated) | Num 34:27 |
| `ammihud-father-of-pedahel` | - | 1525 BCE to 1480 BCE (estimated) | Num 34:28 |
| `pedahel` | parents: ammihud-father-of-pedahel | 1474 BCE to 1473 BCE (dated from the scene) | Num 34:28 |
| `zabdi-son-of-zerah` | parents: zerah-son-of-judah | 1710 BCE to 1585 BCE (estimated) | Josh 7:1, Josh 7:17-18 |
| `arba` | - | unplaced | Josh 14:15, Josh 15:13 |
| `achsah` | parents: caleb-son-of-jephunneh; spouse: othniel | 1545 BCE to 1500 BCE (estimated) | Josh 15:16-17, Judg 1:12-13 |
| `kenaz-father-of-othniel` | - | unplaced | Josh 15:17, Judg 1:13, Judg 3:9 |
| `dodo-grandfather-of-tola` | - | unplaced | Judg 10:1 |
| `elihu-ancestor-of-samuel` | parents: tohu | unplaced | 1 Sam 1:1 |
| `tohu` | parents: zuph | unplaced | 1 Sam 1:1 |
| `zuph` | - | unplaced | 1 Sam 1:1 |
| `abiel` | parents: zeror | unplaced | 1 Sam 9:1, 1 Sam 14:51 |
| `aphiah` | - | unplaced | 1 Sam 9:1 |
| `becorath` | parents: aphiah | unplaced | 1 Sam 9:1 |
| `zeror` | parents: becorath | unplaced | 1 Sam 9:1 |
| `bedan-who-rescued-israel` | - | 1467 BCE to 1117 BCE (dated from the scene) | 1 Sam 12:11 |
| `ahitub-father-of-ahimelech` | - | unplaced | 1 Sam 14:3, 1 Sam 22:9, 1 Sam 22:11-12 |
| `ahimaaz-father-of-ahinoam` | - | unplaced | 1 Sam 14:50 |
| `laish` | - | unplaced | 1 Sam 25:44, 2 Sam 3:15 |
| `maoch` | - | unplaced | 1 Sam 27:2 |
| `aiah-father-of-rizpah` | - | unplaced | 2 Sam 3:7, 2 Sam 21:8 |
| `rimmon` | - | unplaced | 2 Sam 4:2, 2 Sam 4:5, 2 Sam 4:9 |
| `ahilud` | - | unplaced | 2 Sam 8:16, 1 Ki 4:12 |
| `ahitub-father-of-zadok` | - | unplaced | 2 Sam 8:17, 1 Chr 18:16 |
| `jehoiada-father-of-benaiah` | - | unplaced | 2 Sam 8:18, 1 Ki 1:8, 1 Ki 4:4 |
| `ammiel-father-of-machir` | - | unplaced | 2 Sam 9:4 |
| `eliam-father-of-bath-sheba` | - | unplaced | 2 Sam 11:3, 1 Chr 3:5 |
| `ammihud-father-of-talmai` | - | unplaced | 2 Sam 13:37 |
| `abigail-sister-of-zeruiah` | parents: nahash-father-of-abigail; sibling: zeruiah | unplaced | 2 Sam 17:25, 1 Chr 2:16-17 |
| `ithra` | - | unplaced | 2 Sam 17:25, 1 Chr 2:17 |
| `nahash-father-of-abigail` | - | unplaced | 2 Sam 17:25 |
| `bichri` | - | unplaced | 2 Sam 20:1 |
| `jaare-oregim` | - | unplaced | 2 Sam 21:19 |
| `ahohi` | - | unplaced | 2 Sam 23:9 |
| `dodo-the-ahohite` | ancestors: ahohi | unplaced | 2 Sam 23:9, 1 Chr 11:12 |
| `agee` | - | unplaced | 2 Sam 23:11 |
| `ikkesh` | - | unplaced | 2 Sam 23:26, 1 Chr 11:28, 1 Chr 27:9 |
| `baanah-the-netophathite` | - | unplaced | 2 Sam 23:29, 1 Chr 11:30 |
| `ribai` | - | unplaced | 2 Sam 23:29, 1 Chr 11:31 |
| `jashen` | - | unplaced | 2 Sam 23:32 |
| `sharar` | - | unplaced | 2 Sam 23:33, 1 Chr 11:35 |
| `ahasbai` | - | unplaced | 2 Sam 23:34 |
| `nathan-of-zobah` | - | unplaced | 2 Sam 23:36 |
| `maacah-father-of-achish` | - | unplaced | 1 Ki 2:39 |
| `shisha` | - | unplaced | 1 Ki 4:3 |
| `abda-father-of-adoniram` | - | unplaced | 1 Ki 4:6 |
| `deker` | - | unplaced | 1 Ki 4:9 |
| `hesed` | - | unplaced | 1 Ki 4:10 |
| `abinadab-father-of-an-official` | - | unplaced | 1 Ki 4:11 |
| `iddo-father-of-ahinadab` | - | unplaced | 1 Ki 4:14 |
| `paruah` | - | unplaced | 1 Ki 4:17 |
| `ela` | - | unplaced | 1 Ki 4:18 |
| `uri-father-of-geber` | - | unplaced | 1 Ki 4:19 |
| `calcol` | parents: mahol | unplaced | 1 Ki 4:31, 1 Chr 2:6 |
| `darda` | parents: mahol | unplaced | 1 Ki 4:31, 1 Chr 2:6 |
| `mahol` | - | unplaced | 1 Ki 4:31 |

The estimated windows come from `python3 -I scripts/timeline/estimate_genealogy.py --write --only ...` (generation length from the pairs in the data; the arithmetic is in each period's `notes`, marked `Estimated:`, confidence low). No window was impossible: the nine fathers of the chieftains come out at 1525-1480 BCE, Zabdi at 1710-1585 BCE (two generations below Judah, a wide bound until Carmi and Achan are linked to him), Achsah at 1545-1500 BCE (one generation below Caleb, born 1552 BCE; the early end of the window is a statistical lower bound, since she was given in marriage after 1467 BCE).
