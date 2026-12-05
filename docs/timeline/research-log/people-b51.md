# People batch 51: 1 Chr 7:37 to 8:27 (genealogy phase)

File: `data/timeline/people/04-divided-kingdom-b51.toml`. Names, Italian names and links were re-read in the verse texts on disk (`frontend/public/generated/nwtsty/verse-text/13.1-chronicles.json` English, `nwtsty-i` Italian); every `en` and `it` name was checked against those verses (Italian without inner stress accents). The first version of this file went beyond the batch (to 8:40, batch 52) and was cut back.

## Counts

- Batch list (`people-triage.md`, Batch 51): 85 ids. Added: 85. Plus 2 men with no checklist row, both inside 7:37-8:27: `bezer` (7:37) and `abishua-son-of-bela` (8:4) = 87 entries. Already present under another entry: 0.
- Estimated window written: 11. Not placed: 76 (the only warnings of this file, "cannot be placed"). Strict check: 0 errors.
- Left out: Aharah (8:1, third son of Benjamin) has no checklist row and is not added (possibly `ehi`); Addar (8:3) is not added (possibly `ard`); Naaman (8:4, 8:7) is not added (`naaman-son-of-benjamin` exists, same-name pair flagged). No groups, no hand-written periods, no `pt`.

## Ids renamed (old -> new)

- `gera-son-bela-led -> gera-son-of-bela-exiler` (8:5 son of Bela; 8:7 the one who took them into exile)
- `ahijah-son-of-bela -> ahijah-son-of-ehud` (8:6-7 "the sons of Ehud ... Naaman, Ahijah and Gera")
- `abdon-son-of-shimei -> abdon-son-of-shashak` (8:23 is among the sons of Shashak, 8:25)

## Judgement calls

- Bezer, Hod, Shamma, Shilshah, Ithran, Beera (7:37): `parents = zophah`, as the coordinator directed; 7:37 follows the sons of Zophah (7:36) without a new father.
- Beriah and Shema (8:13) are listed in "the sons of Elpaal were Eber, Misham, Shemed ... Beriah, and Shema": parents `elpaal`. Ahio to Joha (8:14-16): "the sons of Beriah".
- Gera is a son of Bela (8:5) and is also named in 8:7 after "the sons of Ehud"; given as Bela's son, 8:7 in the note. Ahijah (8:7) is given as a son of Ehud.
- Shaharaim (8:8-11): children by Hodesh (8:9-10) and by Hushim (8:11) have both parents; Baara has none. Hushim and Baara are wives (8:8), Hodesh "his wife" (8:9).
- Shaharaim, Jether, Ulla, Elpaal's father line, Shimei and Jeroham have no parent stated.

## Possible same-person pairs (flagged, not merged)

- Ithran (7:37) and Jether (7:38): similar names, no verse says so.
- Aharah (8:1) and `ehi`; Addar (8:3) and `ard`.
- Gera of 8:3, 8:5 and 8:7, and `gera-son-of-benjamin`.
- Naaman of 8:4 and 8:7, and `naaman-son-of-benjamin`.
- Shephuphan (8:5) and the Shephupham of Num 26:39.
- Hushim wife of Shaharaim (8:8) and Hushim (1 Chr 7:12).
- Eber (8:12, 8:22) and Heber (8:17); the two Zebadiahs, Jobabs, Elihs, Eliels and Zichris of 8:15-27 are different men (different fathers).

## To add outside this file

- None required. Parents used from existing data: `benjamin`, `bela-son-of-benjamin`, `ehud-son-of-bilhan`, `zophah` (batch 50).
- `ner` (existing, `parents = abiel`): 8:30 is batch 52.

## People not placed by the estimator (76)

beera (zophah); hod (zophah); ithran-son-of-zophah (zophah); shamma (zophah); shilshah (zophah); ara (jether-father-of-jephunneh); jephunneh-son-of-jether (jether-father-of-jephunneh); jether-father-of-jephunneh (none stated); pispah (jether-father-of-jephunneh); arah-son-of-ulla (ulla); hanniel-son-of-ulla (ulla); rizia (ulla); ulla (none stated); baara (spouse: shaharaim); hushim-wife-of-shaharaim (spouse: shaharaim); shaharaim (none stated); hodesh (spouse: shaharaim); jobab-son-of-shaharaim (shaharaim, hodesh); malcam (shaharaim, hodesh); mesha-son-of-shaharaim (shaharaim, hodesh); zibia (shaharaim, hodesh); jeuz (shaharaim, hodesh); mirmah (shaharaim, hodesh); sachia (shaharaim, hodesh); abitub (shaharaim, hushim-wife-of-shaharaim); elpaal (shaharaim, hushim-wife-of-shaharaim); eber-son-of-elpaal (elpaal); misham (elpaal); shemed (elpaal); beriah-head-house-aijalon (elpaal); shema-head-house-aijalon (elpaal); ahio-son-of-beriah (beriah-head-house-aijalon); jeremoth-son-of-beriah (beriah-head-house-aijalon); shashak (beriah-head-house-aijalon); arad (beriah-head-house-aijalon); eder-son-of-beriah (beriah-head-house-aijalon); zebadiah-son-of-beriah (beriah-head-house-aijalon); ishpah (beriah-head-house-aijalon); joha-son-of-beriah (beriah-head-house-aijalon); michael-son-of-beriah (beriah-head-house-aijalon); heber-son-of-elpaal (elpaal); hizki (elpaal); meshullam-son-of-elpaal (elpaal); zebadiah-son-of-elpaal (elpaal); ishmerai (elpaal); izliah (elpaal); jobab-son-of-elpaal (elpaal); jakim-son-of-shimei (shimei-father-of-adaiah); zabdi-son-of-shimei (shimei-father-of-adaiah); zichri-son-of-shimei (shimei-father-of-adaiah); eliel-son-of-shimei (shimei-father-of-adaiah); elienai (shimei-father-of-adaiah); zillethai-son-of-shimei (shimei-father-of-adaiah); adaiah-son-of-shimei (shimei-father-of-adaiah); beraiah (shimei-father-of-adaiah); shimei-father-of-adaiah (none stated); shimrath (shimei-father-of-adaiah); eber-son-of-shashak (shashak); eliel-son-of-shashak (shashak); ishpan (shashak); abdon-son-of-shashak (shashak); hanan-son-of-shashak (shashak); zichri-son-of-shashak (shashak); anthothijah (shashak); elam-son-of-shashak (shashak); hananiah-son-of-shashak (shashak); iphdeiah (shashak); penuel-son-of-shashak (shashak); athaliah-son-of-jeroham (jeroham-benjamite); shamsherai (jeroham-benjamite); shehariah (jeroham-benjamite); elijah-son-of-jeroham (jeroham-benjamite); jaareshiah (jeroham-benjamite); jeroham-benjamite (none stated); zichri-son-of-jeroham (jeroham-benjamite); bezer (zophah)

## Every person added

| id | parents / links | estimated window | verse |
|---|---|---|---|
| beera | zophah | not placed | 1 Chr 7:37 |
| hod | zophah | not placed | 1 Chr 7:37 |
| ithran-son-of-zophah | zophah | not placed | 1 Chr 7:37 |
| shamma | zophah | not placed | 1 Chr 7:37 |
| shilshah | zophah | not placed | 1 Chr 7:37 |
| ara | jether-father-of-jephunneh | not placed | 1 Chr 7:38 |
| jephunneh-son-of-jether | jether-father-of-jephunneh | not placed | 1 Chr 7:38 |
| jether-father-of-jephunneh | none stated | not placed | 1 Chr 7:38 |
| pispah | jether-father-of-jephunneh | not placed | 1 Chr 7:38 |
| arah-son-of-ulla | ulla | not placed | 1 Chr 7:39 |
| hanniel-son-of-ulla | ulla | not placed | 1 Chr 7:39 |
| rizia | ulla | not placed | 1 Chr 7:39 |
| ulla | none stated | not placed | 1 Chr 7:39 |
| nohah | benjamin | 1730 BCE - 1660 BCE | 1 Chr 8:2 |
| rapha | benjamin | 1730 BCE - 1660 BCE | 1 Chr 8:2 |
| abihud | bela-son-of-benjamin | 1700 BCE - 1605 BCE | 1 Chr 8:3 |
| ahoah | bela-son-of-benjamin | 1700 BCE - 1605 BCE | 1 Chr 8:4 |
| gera-son-of-bela-exiler | bela-son-of-benjamin | 1700 BCE - 1605 BCE | 1 Chr 8:5 |
| huram | bela-son-of-benjamin | 1700 BCE - 1605 BCE | 1 Chr 8:5 |
| shephuphan | bela-son-of-benjamin | 1700 BCE - 1605 BCE | 1 Chr 8:5 |
| ahihud-son-of-gera | gera-son-of-bela-exiler | 1685 BCE - 1555 BCE | 1 Chr 8:7 |
| ahijah-son-of-ehud | ehud-son-of-bilhan | 1675 BCE - 1505 BCE | 1 Chr 8:7 |
| uzza-son-of-gera | gera-son-of-bela-exiler | 1685 BCE - 1555 BCE | 1 Chr 8:7 |
| baara | spouse: shaharaim | not placed | 1 Chr 8:8 |
| hushim-wife-of-shaharaim | spouse: shaharaim | not placed | 1 Chr 8:8 |
| shaharaim | none stated | not placed | 1 Chr 8:8 |
| hodesh | spouse: shaharaim | not placed | 1 Chr 8:9 |
| jobab-son-of-shaharaim | shaharaim, hodesh | not placed | 1 Chr 8:9 |
| malcam | shaharaim, hodesh | not placed | 1 Chr 8:9 |
| mesha-son-of-shaharaim | shaharaim, hodesh | not placed | 1 Chr 8:9 |
| zibia | shaharaim, hodesh | not placed | 1 Chr 8:9 |
| jeuz | shaharaim, hodesh | not placed | 1 Chr 8:10 |
| mirmah | shaharaim, hodesh | not placed | 1 Chr 8:10 |
| sachia | shaharaim, hodesh | not placed | 1 Chr 8:10 |
| abitub | shaharaim, hushim-wife-of-shaharaim | not placed | 1 Chr 8:11 |
| elpaal | shaharaim, hushim-wife-of-shaharaim | not placed | 1 Chr 8:11 |
| eber-son-of-elpaal | elpaal | not placed | 1 Chr 8:12 |
| misham | elpaal | not placed | 1 Chr 8:12 |
| shemed | elpaal | not placed | 1 Chr 8:12 |
| beriah-head-house-aijalon | elpaal | not placed | 1 Chr 8:13 |
| shema-head-house-aijalon | elpaal | not placed | 1 Chr 8:13 |
| ahio-son-of-beriah | beriah-head-house-aijalon | not placed | 1 Chr 8:14 |
| jeremoth-son-of-beriah | beriah-head-house-aijalon | not placed | 1 Chr 8:14 |
| shashak | beriah-head-house-aijalon | not placed | 1 Chr 8:14 |
| arad | beriah-head-house-aijalon | not placed | 1 Chr 8:15 |
| eder-son-of-beriah | beriah-head-house-aijalon | not placed | 1 Chr 8:15 |
| zebadiah-son-of-beriah | beriah-head-house-aijalon | not placed | 1 Chr 8:15 |
| ishpah | beriah-head-house-aijalon | not placed | 1 Chr 8:16 |
| joha-son-of-beriah | beriah-head-house-aijalon | not placed | 1 Chr 8:16 |
| michael-son-of-beriah | beriah-head-house-aijalon | not placed | 1 Chr 8:16 |
| heber-son-of-elpaal | elpaal | not placed | 1 Chr 8:17 |
| hizki | elpaal | not placed | 1 Chr 8:17 |
| meshullam-son-of-elpaal | elpaal | not placed | 1 Chr 8:17 |
| zebadiah-son-of-elpaal | elpaal | not placed | 1 Chr 8:17 |
| ishmerai | elpaal | not placed | 1 Chr 8:18 |
| izliah | elpaal | not placed | 1 Chr 8:18 |
| jobab-son-of-elpaal | elpaal | not placed | 1 Chr 8:18 |
| jakim-son-of-shimei | shimei-father-of-adaiah | not placed | 1 Chr 8:19 |
| zabdi-son-of-shimei | shimei-father-of-adaiah | not placed | 1 Chr 8:19 |
| zichri-son-of-shimei | shimei-father-of-adaiah | not placed | 1 Chr 8:19 |
| eliel-son-of-shimei | shimei-father-of-adaiah | not placed | 1 Chr 8:20 |
| elienai | shimei-father-of-adaiah | not placed | 1 Chr 8:20 |
| zillethai-son-of-shimei | shimei-father-of-adaiah | not placed | 1 Chr 8:20 |
| adaiah-son-of-shimei | shimei-father-of-adaiah | not placed | 1 Chr 8:21 |
| beraiah | shimei-father-of-adaiah | not placed | 1 Chr 8:21 |
| shimei-father-of-adaiah | none stated | not placed | 1 Chr 8:21 |
| shimrath | shimei-father-of-adaiah | not placed | 1 Chr 8:21 |
| eber-son-of-shashak | shashak | not placed | 1 Chr 8:22 |
| eliel-son-of-shashak | shashak | not placed | 1 Chr 8:22 |
| ishpan | shashak | not placed | 1 Chr 8:22 |
| abdon-son-of-shashak | shashak | not placed | 1 Chr 8:23 |
| hanan-son-of-shashak | shashak | not placed | 1 Chr 8:23 |
| zichri-son-of-shashak | shashak | not placed | 1 Chr 8:23 |
| anthothijah | shashak | not placed | 1 Chr 8:24 |
| elam-son-of-shashak | shashak | not placed | 1 Chr 8:24 |
| hananiah-son-of-shashak | shashak | not placed | 1 Chr 8:24 |
| iphdeiah | shashak | not placed | 1 Chr 8:25 |
| penuel-son-of-shashak | shashak | not placed | 1 Chr 8:25 |
| athaliah-son-of-jeroham | jeroham-benjamite | not placed | 1 Chr 8:26 |
| shamsherai | jeroham-benjamite | not placed | 1 Chr 8:26 |
| shehariah | jeroham-benjamite | not placed | 1 Chr 8:26 |
| elijah-son-of-jeroham | jeroham-benjamite | not placed | 1 Chr 8:27 |
| jaareshiah | jeroham-benjamite | not placed | 1 Chr 8:27 |
| jeroham-benjamite | none stated | not placed | 1 Chr 8:27 |
| zichri-son-of-jeroham | jeroham-benjamite | not placed | 1 Chr 8:27 |
| abishua-son-of-bela | bela-son-of-benjamin | 1700 BCE - 1605 BCE | 1 Chr 8:4 |
| bezer | zophah | not placed | 1 Chr 7:37 |
