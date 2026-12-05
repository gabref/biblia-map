# Research log: positions, batch 01

Files: `places/exodus-judges.toml`, `places/exile.toml`, `regions/regions.toml` (changed); `places/more-places.toml` (new).
`first-century.toml` unchanged. Every entry is `review = pending`. Strict check: 0 errors, 0 warnings.

## Counts

- Regions added: 5 (edom, land-of-moab, ammon, philistia, media). Regions changed: 3 (cyprus, crete, sicily: lat/lon + source).
- Places added: 14 (more-places.toml). Places changed: 8 (plains-of-moab, mount-hor, gilgal, ophrah, mizpah-in-benjamin, tel-abib, gaza, ecbatana).

## Method

Identification: the *Insight* article of each place (opened; links in the entries). Coordinates: Wikipedia
MediaWiki API (coordinates only, provisional), Wikidata for Forum Appii; where no gazetteer point was found, a point
worked out from the article's distances (arithmetic in `notes`, `confidence = "low"`, note starts "Approximate position:").
`importance` left at the default for all new places (my judgment: none deserves `major`). Names `en`/`it` from the verse text on disk,
stress accents dropped (Gherar, Ghihon, Ziclag, Carchemis, Moria).

## Places that had no coordinates

| id | lat, lon | basis | conf |
| --- | --- | --- | --- |
| mount-hor | 30.83, 35.05 | it-1 “Hor”: prefers Jebel Madurah (~40 km SW of the Dead Sea, ~60 km ENE of Kadesh, on Edom's border); traditional Jebel Harun rejected. No gazetteer point: derived from both distances (Kadesh 30.64, 34.41 from places.toml; south end of Dead Sea ~31.0, 35.45 is my estimate) and averaged. Region now edom. | low |
| gilgal | 31.8825, 35.4596 | it-1 “Gilgal”: ~2 km NE of Tell es-Sultan, prefers Khirbet el-Mafjir; alternative Khirbet en-Nitleh. Wikipedia point of Hisham's Palace (= Khirbet al-Mafjar); that it is the same site as the article's Mafjir rests on the name and the distance. | low |
| ophrah | 32.6064, 35.2881 | it-2 “Ophrah”: Gideon's Ophrah tentatively el-Affuleh (Afula), ~45 km N of Shechem. Wikipedia point of Afula. Region canaan -> samaria. | low |
| plains-of-moab | 31.86, 35.58 | Num 22:1 + it-2 “Moab”: across the Jordan from Jericho. Latitude of Jericho (Wikipedia 31.856), longitude a few km east of the Jordan = my own estimate. Region -> land-of-moab. | low |
| mizpah-in-benjamin | 31.8853, 35.2164 | it-2 “Mizpah” (opened): most favour Tell en-Nasbeh (~12 km N of Jerusalem); alternative Nebi Samwil (Wikipedia 31.833, 35.180). Wikipedia point of Mizpah in Benjamin. Refs add Jer 40:6, 41:1-3 (read); sentence about mizpah-of-gedaliah replaced. Region canaan -> judah. | low |
| tel-abib | 32.13, 45.23 | it-2 “Tel-abib” and it-1 “Chebar”: exact location unknown; Chebar most often linked to the Grand Canal at Nippur. Point = Wikipedia's Nippur, a place on that canal, not Tel-abib. Confidence lowered from high to low (identification by the verse is certain, position is not). | low |

## Regions

| id | basis | position |
| --- | --- | --- |
| cyprus, crete, sicily | existing sources + Wikipedia island points | 35.0, 33.0 / 35.21, 24.91 / 37.5, 14.0 (provisional) |
| edom (child of transjordan) | Gen 36:8; it-1 “Edom”: Zered to Elath, heartland east of the Arabah | Wikipedia Tafilah 30.84, 35.6 (low: a rough centre) |
| land-of-moab (child of transjordan) | Num 21:13; it-2 “Moab”: Zered to Arnon, east of the Dead Sea | Wikipedia Moab 31.5017, 35.7767 |
| ammon (child of transjordan) | Deut 2:19; it-1 “Ammonites”: upper Jabbok, capital Rabbah = Amman | Wikipedia Amman 31.95, 35.93 |
| philistia (child of canaan) | Ex 15:14; it-2 “Philistia”: coast from near Joppa to Gaza, ~24 km inland | derived 31.75, 34.65 (my arithmetic) |
| media (child of persia) | Esth 1:3, Dan 8:20; it-2 “Medes, Media” | Wikipedia “Media (region)” 37, 47 (low, rough) |

Parents and the id `land-of-moab` (the id `moab` is the person) are my editorial choices. Places moved: plains-of-moab -> land-of-moab,
mount-hor -> edom, gaza -> philistia, ecbatana -> media; notes fixed. `zorah` (Danite town, note says "nearest lane", not a
placeholder) and the Eden placeholder in events (not my file) left.

## New places (more-places.toml)

| id | position | basis | conf |
| --- | --- | --- | --- |
| sodom | 31.25, 35.53 | it-2 “Sodom”: SE boundary of Canaan, perhaps under the Dead Sea; no site named. Wikipedia point of Bab edh-Dhra only marks the area | low |
| gerar | 31.3821, 34.6065 | it-1 “Gerar”: Tel Abu Hureirah (Tel Haror) now favoured, old: Tell Jemmeh; Wikipedia Tel Haror | low |
| goshen (area) | 30.87, 31.48 | it-1 “Goshen”: east Nile Delta, exact location uncertain; Wikipedia Land of Goshen | low |
| cave-of-machpelah (site) | 31.5247, 35.1107 | Gen 23:19; it-2 “Machpelah”: generally identified with the cave under the Haram el-Khalil | medium |
| tirzah | 32.2874, 35.3378 | 1 Ki 16:23; it-2 “Tirzah”: archaeology seems to favour Tell el-Farah, ~10 km NNE of Shechem | low |
| gihon (water) | 31.7731, 35.2364 | 1 Ki 1:33; it-1 “Gihon”: Kidron Valley, east of the City of David | medium |
| ramoth-gilead | 32.5, 36.0167 | 1 Ki 22:3; it-2 “Ramoth-gilead”: site uncertain, Tell Ramith named; Wikipedia's point for the town, not for Tell Ramith | low |
| mount-moriah | 31.7781, 35.2358 | 2 Chron 3:1; it-2 “Moriah”: Temple Mount; Gen 22 link only argued | medium |
| gibeon | 31.8514, 35.1844 | Josh 9:3; it-1 “Gibeon”: el-Jib, ~9.5 km NNW of the Temple Mount | medium |
| ziklag | 31.38, 34.68 | 1 Sam 27:6; it-2 “Ziklag”: ~7 km E of Gerar, ~22 km NW of Beer-sheba, Tel Sera favoured by some. Derived from Tel Haror | low |
| carchemish | 36.8294, 38.0164 | Jer 46:2; it-1 “Carchemish”: west bank of the upper Euphrates, by Jerablus/Karkamis | medium |
| appii-forum | 41.4664, 12.9975 | Acts 28:15; it-1 “Appius, Marketplace of”: Appian Way ~64 km SE of Rome, signpost at Foro Appio; Wikidata Q3748871 | medium |
| three-taverns | 41.5619, 12.8739 | Acts 28:15; it-2 “Three Taverns”: ~49 km SE of Rome; Wikipedia Tre Taverne (match by distance) | medium |

Already in the data, skipped: Hebron, Beer-sheba, Jericho, Shechem, Mount Carmel, Mount Nebo, Ur, Haran, Susa (shushan), Ecbatana,
Jezreel, Megiddo, Lachish, Shiloh, Bethel.

## Could not place

- **Persepolis**: there is no *Insight* article for it and no verse names it (the Insight hits only mention it in passing); not added.
- Jebel Madurah, Tel Sera, Tell Ramith: no coordinates found on Wikipedia; positions derived or taken from a general article.

## Disagreements and cautions

- Insight prefers Jebel Madurah for Mount Hor; Wikipedia's Mount Hor article is Jebel Harun (the site Insight rejects).
- Gerar: Insight's current view (Tel Abu Hureirah) vs the older Tell Jemmeh. Ziklag's two distances differ by a few km.
- The east bank strip of the plains of Moab lay north of the Arnon (Insight's Moab north limit), so `land-of-moab` as its region is a lane choice.

## Needs outside your files

- Events or people that mention these places can now point to them (`place = ...`): e.g. Aaron's death -> mount-hor, Samuel/Gedaliah -> mizpah-in-benjamin,
  Sodom, Gerar, Machpelah (patriarch burials), Tirzah (Omri), Ramoth-gilead (Ahab), Carchemish (battle of 625 BCE), Gibeon, Ziklag (David),
  Appii Forum and Three Taverns (Paul's journey, journeys/paul.toml could add stops, no route written).
- `events/01-genesis-to-judges.toml` line 24 (Eden) still says "region is a placeholder".
- Persian-region events at Ecbatana may now use `region = "media"`.
