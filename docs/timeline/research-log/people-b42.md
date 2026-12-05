# People batch 42 (genealogy phase): Gen 36:27-43, Gen 38:2, Gen 46:8-24

File: `data/timeline/people/01-patriarchs-b42.toml`. Verses read on disk (`nwtsty` English, `nwtsty-i` Italian): Gen 36:20-43, Gen 38:2-3, Gen 46:1-34.

## Counts

- Added: 77 (all of the batch). Already present: 0 (searched all of `data/timeline/` by id; Jacob's sons, Perez, Esau are existing anchors and are linked, not re-added).
- Estimated by the script (`--write`): 49 (Gen 46 people). 
- Not placed: 28 (see "Unreachable"). Left out: none.
- Strict check: 0 errors; the only warnings are "cannot be placed" for the 28 below. This holds with two throw-away stubs (`ezer-son-of-seir`, `dishan`, see "Depends on batch 41"); without batch 41 merged the check reports 5 `unknown person` errors.

## Depends on batch 41

`bilhan-son-of-ezer`, `zaavan`, `akan` have `parents = ["ezer-son-of-seir"]` and `uz-son-of-dishan`, `aran` have `parents = ["dishan"]` (Gen 36:27-28). Those ids are the checklist/triage ids of batch 41 (not in the data at the time of this run). Merge batch 41 first. Afterwards re-run `estimate_genealogy.py --write --only data/timeline/people/01-patriarchs-b42.toml` so these five get an estimated window (I wrote none: no dated relative existed).

## Ids renamed

- `zerah-son-of-simeon -> zohar-son-of-simeon` (Gen 46:10 says Zohar; Zerah is the Num 26:13 / 1 Chr 4:24 form).
- `jashub-son-of-issachar -> iob-son-of-issachar` (Gen 46:13 says Iob; Jashub is the Num 26:24 / 1 Chr 7:1 form).
- `naaman-son-of-bela -> naaman-son-of-benjamin` (Gen 46:21 lists him among Benjamin's sons; Num 26:40 and 1 Chr 8:4,7 make him son of Bela).
- No other id changed. `gera-son-of-benjamin` kept (Gen 46:21: son of Benjamin; 1 Chr 8:3 has a Gera son of Bela, see pairs).

## Decisions

- Kings of Edom (Gen 36:32-39): no `parents` among them except where the verse says "son of" (Bela son of Beor, Hadad son of Bedad, Baal-hanan son of Achbor). The sequence is recorded as `relations = [{ kind = "successor" }]` (each "began to reign in his place" of the one before), `groups = ["kingdom-of-edom"]`, `roles = ["ruler"]`. No periods: no source or anchor dates them (only "before any king reigned over the Israelites", Gen 36:31).
- Jobab (Gen 36:33) is "son of Zerah from Bozrah": no parent link, because the verse does not say which Zerah (batch 41 has `zerah-son-of-reuel`, Gen 36:13, 17; not stated to be the same).
- Hadar's wife Mehetabel is "daughter of Matred the daughter of Mezahab" (Gen 36:39): read as Mehetabel dau. of Matred, Matred dau. of Mezahab; `mezahab` has no `sex` (the verse does not show it; the checklist says "father").
- Sheikhs of Esau (Gen 36:40-43: Timna, Alvah, Jetheth, Elah, Pinon, Mibzar, Magdiel, Iram): not a father-son line. Each has `ancestors = [{ person = "esau", refs = "Gen 36:40-43" }]` with `confidence = "medium"` (verse: "sheikhs of Esau according to their families ... Esau the father of Edom"; generations unknown). No `sex` (a sheikh title does not show it; the checklist says "man" for Timna, but Timna is also a woman in Gen 36:12, 22). Kenaz and Teman (Gen 36:42) are batch 41; Oholibamah (Gen 36:41) is batch 45 (`oholibamah-sheikh-edom`); not created here.
- Serah: `parents = ["asher"]` from "their sister was Serah" (Gen 46:17); `confidence = "medium"` (Num 26:46 says daughter outright).
- Shua the Canaanite (Gen 38:2): no parents; `relations` = relative of `judah-son-of-jacob` (label: father of the woman Judah took as wife). Judah's wife is not in the data under an id, so no `parents` link from her.
- Gen 46 people take `parents` from "the sons of X were ...". Mothers are not stated per person, so no mother links. Shaul son of Simeon: "son of a Canaanite woman" (Gen 46:10), unnamed.
- Gen 46 people are only named in a list: no periods of mine; the 49 windows come from the estimator (Jacob's sons are the anchors: 1770 BCE for the Leah and maid sons, 1756 BCE for Benjamin).

## Possible same person in Num 26 / 1 Chr / Ex 6 (another batch adds those; no entries made here)

| Gen 46 id | Likely match elsewhere (from the checklist `what` and other_refs) |
| --- | --- |
| `hanoch-son-of-reuben`, `pallu`, `hezron-son-of-reuben`, `carmi-son-of-reuben` | Ex 6:14; Num 26:5-6; 1 Chr 5:3 (same spellings) |
| `jemuel` | Nemuel, Num 26:12; 1 Chr 4:24 |
| `jamin-son-of-simeon`, `ohad`, `jachin-son-of-simeon` | Ex 6:15; Num 26:12 (Ohad not in Num 26 / 1 Chr 4:24); Jachin also called Jarib, 1 Chr 4:24 |
| `zohar-son-of-simeon` | Zerah, Num 26:13; 1 Chr 4:24 |
| `shaul-son-of-simeon` | Shaul, Ex 6:15; Num 26:13; 1 Chr 4:24 |
| `gershon`, `merari` | Ex 6:16; Num 3:17; 1 Chr 6:1 (Gershon is Gershom in 1 Chr 6:16 forms) |
| `hamul` | Num 26:21; 1 Chr 2:5 (son of Perez; Hezron his brother is `hezron-son-of-perez`, existing) |
| `tola-son-of-issachar`, `puvah`, `shimron` | Num 26:23-24; 1 Chr 7:1-2 (Puvah is Puah in Num 26:23) |
| `iob-son-of-issachar` | Jashub, Num 26:24; 1 Chr 7:1 |
| `sered`, `elon-son-of-zebulun`, `jahleel` | Num 26:26 |
| `ziphion`, `haggi`, `shuni`, `ezbon-son-of-gad`, `eri`, `arodi`, `areli` | Num 26:15-17 (Ziphion = Zephon, Ezbon = Ozni, Arodi = Arod) |
| `imnah-son-of-asher`, `ishvi-son-of-asher`, `beriah-son-of-asher`, `serah`, `heber-son-of-beriah`, `malchiel` | Num 26:44-46; 1 Chr 7:30-32 (`ishvah` only in 1 Chr 7:30) |
| `bela-son-of-benjamin`, `ashbel`, `ehi` | Num 26:38; 1 Chr 7:6; 8:1 (Ehi = Ahiram, Num 26:38; Aharah, 1 Chr 8:1) |
| `becher-son-of-benjamin` | 1 Chr 7:6, 8 |
| `gera-son-of-benjamin` | Gera son of Bela, 1 Chr 8:3 (possibly another man, a grandson) |
| `naaman-son-of-benjamin` | Naaman son of Bela, Num 26:40; 1 Chr 8:4, 7 |
| `ard` | Num 26:40; 1 Chr 8:3 (Addar) |
| `huppim`, `muppim` | Num 26:39 (Shephupham, Hupham); 1 Chr 7:12, 15 (Shuppim, Huppim) |
| `rosh` | No Num 26 / 1 Chr match in the checklist |
| `hushim-son-of-dan` | Shuham, Num 26:42 |
| `jahzeel`, `guni-son-of-naphtali`, `jezer`, `shillem` | Num 26:48-49; 1 Chr 7:13 (Jahziel; Shallum) |
| `bela-son-of-beor` vs `bela-son-of-benjamin` | Different men (Gen 36:32 vs Gen 46:21); 1 Chr 1:43-44 repeats the Edom king. Also `bela-king-of-zoar` (batch 41) is a third Bela. |
| `hadar` | Hadad in 1 Chr 1:50 (checklist) |
| `hadad-son-of-bedad` | 1 Chr 1:46-47; not the same as `hadad-the-edomite` (1 Ki 11) |

Also: Num 26 / 1 Chr 7 repeat Gen 46 under "sons of" tables where some names are grandsons in one list and sons in another (Benjamin's list differs in all four sources: Gen 46:21 ten sons; Num 26:38-41 five sons and two grandsons; 1 Chr 7:6 three; 1 Chr 8:1-5 five). Merge decisions belong to the batch that adds those.

## Unreachable (no dated relative; no period written)

All 23 + 5 not placed:

- Kings and house of Edom, no father-son line to a dated person: `bela-son-of-beor` (parent `beor-father-of-bela`), `jobab-king-of-edom`, `husham`, `hadad-son-of-bedad` (parent `bedad`), `samlah`, `shaul-king-of-edom`, `baal-hanan-son-of-achbor` (parent `achbor-father-of-king-baal-hanan`), `hadar` (spouse `mehetabel-wife-of-hadar`), `beor-father-of-bela`, `bedad`, `achbor-father-of-king-baal-hanan`, `mehetabel-wife-of-hadar` (parent `matred`), `matred` (parent `mezahab`), `mezahab`.
- Sheikhs, `ancestors` esau only (bound: after 1798 BCE): `timna-sheikh-edom`, `alvah`, `jetheth`, `elah-chief-of-edom`, `pinon`, `mibzar`, `magdiel`, `iram`.
- `shua-the-canaanite` (relation to Judah only; the estimator walks `parents`).
- Waiting for batch 41: `bilhan-son-of-ezer`, `zaavan`, `akan` (parent `ezer-son-of-seir`), `uz-son-of-dishan`, `aran` (parent `dishan`).

## Links to add to entries outside my file

- `jobab-king-of-edom`: parent, if a source says which Zerah (Gen 36:33; maybe `zerah-son-of-reuel`).
- `hezron-son-of-perez` and the existing `er-son-of-judah`, `onan`, `shelah-son-of-judah`, `perez`, `zerah-son-of-judah` (Gen 46:12): existing; `perez` already a parent of Hezron; `hamul` links to `perez` here.
- `timna-sister-of-lotan`, `kenaz-son-of-eliphaz`, `teman` (batch 41) and `oholibamah-sheikh-edom` (batch 45) are also in the Gen 36:40-43 sheikh list; they may want the same `ancestors` link to `esau`.
- The checklist rows `zerah-son-of-simeon`, `jashub-son-of-issachar`, `naaman-son-of-bela` (and `what` fields) should be pointed at the new ids when the Num 26 / 1 Chr batches decide on merging.

## Table of every person added

`parents`/`ancestors` as written; the window is the estimator's dry run (low confidence, "Estimated:" period); verse is the Gen reference that names them.

| id | links | estimated window (BCE) | verse |
| --- | --- | --- | --- |
| `bilhan-son-of-ezer` | parents: ezer-son-of-seir | not placed | Gen 36:27 |
| `zaavan` | parents: ezer-son-of-seir | not placed | Gen 36:27 |
| `akan` | parents: ezer-son-of-seir | not placed | Gen 36:27 |
| `uz-son-of-dishan` | parents: dishan | not placed | Gen 36:28 |
| `aran` | parents: dishan | not placed | Gen 36:28 |
| `bela-son-of-beor` | parents: beor-father-of-bela | not placed | Gen 36:32 |
| `jobab-king-of-edom` | none; successor of bela-son-of-beor | not placed | Gen 36:33 |
| `husham` | none; successor of jobab-king-of-edom | not placed | Gen 36:34 |
| `hadad-son-of-bedad` | parents: bedad; successor of husham | not placed | Gen 36:35 |
| `samlah` | none; successor of hadad-son-of-bedad | not placed | Gen 36:36 |
| `shaul-king-of-edom` | none; successor of samlah | not placed | Gen 36:37 |
| `baal-hanan-son-of-achbor` | parents: achbor-father-of-king-baal-hanan; successor of shaul-king-of-edom | not placed | Gen 36:38 |
| `hadar` | none; successor of baal-hanan-son-of-achbor; spouse: mehetabel-wife-of-hadar | not placed | Gen 36:39 |
| `beor-father-of-bela` | none | not placed | Gen 36:32 |
| `bedad` | none | not placed | Gen 36:35 |
| `achbor-father-of-king-baal-hanan` | none | not placed | Gen 36:38 |
| `mehetabel-wife-of-hadar` | parents: matred; spouse: hadar | not placed | Gen 36:39 |
| `matred` | parents: mezahab | not placed | Gen 36:39 |
| `mezahab` | none | not placed | Gen 36:39 |
| `timna-sheikh-edom` | ancestors: esau | not placed | Gen 36:40 |
| `alvah` | ancestors: esau | not placed | Gen 36:40 |
| `jetheth` | ancestors: esau | not placed | Gen 36:40 |
| `elah-chief-of-edom` | ancestors: esau | not placed | Gen 36:41 |
| `pinon` | ancestors: esau | not placed | Gen 36:41 |
| `mibzar` | ancestors: esau | not placed | Gen 36:42 |
| `magdiel` | ancestors: esau | not placed | Gen 36:43 |
| `iram` | ancestors: esau | not placed | Gen 36:43 |
| `shua-the-canaanite` | none; relative of judah-son-of-jacob | not placed | Gen 38:2 |
| `hanoch-son-of-reuben` | parents: reuben | 1740-1675 BCE | Gen 46:9 |
| `pallu` | parents: reuben | 1740-1675 BCE | Gen 46:9 |
| `hezron-son-of-reuben` | parents: reuben | 1740-1675 BCE | Gen 46:9 |
| `carmi-son-of-reuben` | parents: reuben | 1740-1675 BCE | Gen 46:9 |
| `jemuel` | parents: simeon-son-of-jacob | 1740-1675 BCE | Gen 46:10 |
| `jamin-son-of-simeon` | parents: simeon-son-of-jacob | 1740-1675 BCE | Gen 46:10 |
| `ohad` | parents: simeon-son-of-jacob | 1740-1675 BCE | Gen 46:10 |
| `jachin-son-of-simeon` | parents: simeon-son-of-jacob | 1740-1675 BCE | Gen 46:10 |
| `zohar-son-of-simeon` | parents: simeon-son-of-jacob | 1740-1675 BCE | Gen 46:10 |
| `shaul-son-of-simeon` | parents: simeon-son-of-jacob | 1740-1675 BCE | Gen 46:10 |
| `gershon` | parents: levi-son-of-jacob | 1740-1675 BCE | Gen 46:11 |
| `merari` | parents: levi-son-of-jacob | 1740-1675 BCE | Gen 46:11 |
| `hamul` | parents: perez | 1710-1585 BCE | Gen 46:12 |
| `tola-son-of-issachar` | parents: issachar | 1740-1675 BCE | Gen 46:13 |
| `puvah` | parents: issachar | 1740-1675 BCE | Gen 46:13 |
| `iob-son-of-issachar` | parents: issachar | 1740-1675 BCE | Gen 46:13 |
| `shimron` | parents: issachar | 1740-1675 BCE | Gen 46:13 |
| `sered` | parents: zebulun | 1740-1675 BCE | Gen 46:14 |
| `elon-son-of-zebulun` | parents: zebulun | 1740-1675 BCE | Gen 46:14 |
| `jahleel` | parents: zebulun | 1740-1675 BCE | Gen 46:14 |
| `ziphion` | parents: gad-son-of-jacob | 1740-1675 BCE | Gen 46:16 |
| `haggi` | parents: gad-son-of-jacob | 1740-1675 BCE | Gen 46:16 |
| `shuni` | parents: gad-son-of-jacob | 1740-1675 BCE | Gen 46:16 |
| `ezbon-son-of-gad` | parents: gad-son-of-jacob | 1740-1675 BCE | Gen 46:16 |
| `eri` | parents: gad-son-of-jacob | 1740-1675 BCE | Gen 46:16 |
| `arodi` | parents: gad-son-of-jacob | 1740-1675 BCE | Gen 46:16 |
| `areli` | parents: gad-son-of-jacob | 1740-1675 BCE | Gen 46:16 |
| `imnah-son-of-asher` | parents: asher | 1740-1675 BCE | Gen 46:17 |
| `ishvah` | parents: asher | 1740-1675 BCE | Gen 46:17 |
| `ishvi-son-of-asher` | parents: asher | 1740-1675 BCE | Gen 46:17 |
| `beriah-son-of-asher` | parents: asher | 1740-1675 BCE | Gen 46:17 |
| `serah` | parents: asher | 1740-1675 BCE | Gen 46:17 |
| `heber-son-of-beriah` | parents: beriah-son-of-asher | 1710-1585 BCE | Gen 46:17 |
| `malchiel` | parents: beriah-son-of-asher | 1710-1585 BCE | Gen 46:17 |
| `bela-son-of-benjamin` | parents: benjamin | 1730-1660 BCE | Gen 46:21 |
| `becher-son-of-benjamin` | parents: benjamin | 1730-1660 BCE | Gen 46:21 |
| `ashbel` | parents: benjamin | 1730-1660 BCE | Gen 46:21 |
| `gera-son-of-benjamin` | parents: benjamin | 1730-1660 BCE | Gen 46:21 |
| `naaman-son-of-benjamin` | parents: benjamin | 1730-1660 BCE | Gen 46:21 |
| `ehi` | parents: benjamin | 1730-1660 BCE | Gen 46:21 |
| `rosh` | parents: benjamin | 1730-1660 BCE | Gen 46:21 |
| `muppim` | parents: benjamin | 1730-1660 BCE | Gen 46:21 |
| `huppim` | parents: benjamin | 1730-1660 BCE | Gen 46:21 |
| `ard` | parents: benjamin | 1730-1660 BCE | Gen 46:21 |
| `hushim-son-of-dan` | parents: dan-son-of-jacob | 1740-1675 BCE | Gen 46:23 |
| `jahzeel` | parents: naphtali | 1740-1675 BCE | Gen 46:24 |
| `guni-son-of-naphtali` | parents: naphtali | 1740-1675 BCE | Gen 46:24 |
| `jezer` | parents: naphtali | 1740-1675 BCE | Gen 46:24 |
| `shillem` | parents: naphtali | 1740-1675 BCE | Gen 46:24 |
