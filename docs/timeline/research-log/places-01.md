# Research log: places, batch 01

Files: `data/timeline/places/places.toml` (59 places: 15 existed, 44 added) and
`data/timeline/regions/regions.toml` (2 regions added). Every entry is `review = pending` (default).
`cargo run -q -p bibliamap-timeline --offline -- check --strict`: 0 errors, 0 warnings.

## How each fact was sourced

- Identification, `when`, `ended`, `today`, aliases: the *Insight on the Scriptures* article of the place
  on wol.jw.org, opened in this work (cited `it-N “Title”` with its link in each entry).
- Coordinates: Wikipedia (MediaWiki API query, link opened) or Wikidata for Gibeah. Accepted for
  coordinates only and as provisional; rounded to 2 decimals. No date was taken from Wikipedia.
- Entry `confidence` covers identification and coordinates; a weaker `when` carries its own inline value.
- `region` and `importance` are editorial choices, not sourced facts (importance: `major` jerusalem,
  babylon, nineveh, rome, ephesus, damascus, antioch-syria, athens, sea-of-galilee, mount-sinai, tyre;
  `minor` bethany, cana, troas, iconium, lystra, derbe, beroea).
- Italian names: spelling from the Italian verse text on disk with the in-word stress accents removed (project rule);
  my own Italian wording where the text has no such name ("Salonicco", "Antiochia di Siria",
  "Filadelfia (Asia Minore)", "Samaria (città)" and the Italian `today` names). No `pt`.

## Changes to places that already existed

| id | change | basis |
| --- | --- | --- |
| bethlehem | lon 35.2 to 35.21 | Wikipedia 31.7044, 35.2064 |
| haran | lat 36.86 to 36.87 | Wikipedia 36.8708, 39.025 |
| ur | lon 46.1 to 46.11 | Wikipedia 30.9617, 46.1051 |
| patmos | 37.31, 26.55 to 37.33, 26.54 | Wikipedia 37.325, 26.5417 |
| rome | lon 12.49 to 12.48 | Wikipedia 41.8933, 12.4828 |
| tahpanhes | Italian "Tahpanes" to "Tafnes" | Italian verse text, Jer 44:1 ("Tàfnes", accent removed by the project rule); confidence low, since Insight gives Tell Defneh only as a suggestion |
| all | Italian names and aliases | stress accents removed |

Coordinates confirmed unchanged: jerusalem, hebron, nazareth, caesarea, babylon, nineveh, shushan, ephesus, corinth.

## New regions

| id | after | basis |
| --- | --- | --- |
| phoenicia | transjordan, before aram | [it-2 “Phoenicia”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003475): coastal strip between Syria and Israel, roughly modern Lebanon. Top-level, not under `canaan` (Land of Israel; Tyre and Sidon lay outside it). Centroid: Wikipedia, provisional. |
| central-mediterranean | italy (last) | [it-2 “Malta”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002875): Malta is about 100 km south of Sicily. `italy` is "Italy (Rome)", the mainland; a separate small region under `greco-roman-world` avoids calling Malta Italy. |

## Every fact added (all places)

For the 15 existing places the rows show the fields that were added or checked; `identification, notes` points to the entry's own notes, which carry the figures read in the article.

| entry id | field | value | basis | confidence |
| --- | --- | --- | --- | --- |
| jerusalem | region | judah | editorial placement, guided by [it-2 “Jerusalem”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002436) | high |
| jerusalem | lat, lon | 31.78, 35.23 | [Wikipedia, coordinates of “Jerusalem”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | high |
| jerusalem | identification, notes | see `notes` in the file | [it-2 “Jerusalem”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002436) | high |
| jerusalem | aliases | Salem, Zion, Sion, Jebus | [it-2 “Jerusalem”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002436) or earlier research (kept) | high |
| jerusalem | today | Jerusalem (inhabited) | [it-2 “Jerusalem”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002436) | high |
| jerusalem | importance | major | editorial judgment (centrality to the narrative) | high |
| bethlehem | region | judah | editorial placement, guided by [it-1 “Bethlehem”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000694) | high |
| bethlehem | lat, lon | 31.7, 35.21 | [Wikipedia, coordinates of “Bethlehem”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | high |
| bethlehem | identification, notes | see `notes` in the file | [it-1 “Bethlehem”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000694) | high |
| bethlehem | aliases | Ephrath, Efrat | [it-1 “Bethlehem”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000694) or earlier research (kept) | high |
| bethlehem | today | Bethlehem (Beit Lahm) (inhabited) | [it-1 “Bethlehem”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000694) | high |
| hebron | region | judah | editorial placement, guided by [it-1 “Hebron”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001956) | high |
| hebron | lat, lon | 31.53, 35.1 | [Wikipedia, coordinates of “Hebron”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | high |
| hebron | identification, notes | see `notes` in the file | [it-1 “Hebron”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001956) | high |
| hebron | aliases | Kiriath-arba | [it-1 “Hebron”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001956) or earlier research (kept) | high |
| hebron | today | Hebron (inhabited) | [it-1 “Hebron”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001956) | high |
| nazareth | region | galilee | editorial placement, guided by [it-2 “Nazareth”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003190) | medium |
| nazareth | lat, lon | 32.7, 35.3 | [Wikipedia, coordinates of “Nazareth”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | medium |
| nazareth | identification, notes | see `notes` in the file | [it-2 “Nazareth”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003190) | medium |
| nazareth | today | Nazareth (En Nasira) | [it-2 “Nazareth”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003190) | medium |
| caesarea | region | canaan | editorial placement, guided by [it-1 “Caesarea”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000853) | high |
| caesarea | lat, lon | 32.5, 34.89 | [Wikipedia, coordinates of “Caesarea Maritima”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | high |
| caesarea | identification, notes | see `notes` in the file | [it-1 “Caesarea”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000853) | high |
| caesarea | when | { from = "c. 10 BCE" } | [it-1 “Caesarea”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000853) | low |
| caesarea | today | Horvat Qesari | [it-1 “Caesarea”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000853) | high |
| tahpanhes | region | egypt | editorial placement, guided by [it-2 “Tahpanes”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004305) | low |
| tahpanhes | lat, lon | 30.86, 32.17 | [Wikipedia, coordinates of “Tahpanhes”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Shechem\|Shiloh\|Khirbet_Seilun\|Jezreel_(city)\|Jezreel\|Zer'in\|Kadesh_Barnea\|Tell_Defenneh\|Tahpanhes\|Daphnae\|Tel_Shiloh\|Tell_Dafana\|Giv'at_Sha'ul\|Tell_Balata_(Shechem)\|Nablus) (coordinates only, provisional; rounded to 2 decimals) | low |
| tahpanhes | identification, notes | see `notes` in the file | [it-2 “Tahpanes”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004305) | low |
| tahpanhes | today | Tell Defneh (suggested) | [it-2 “Tahpanes”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004305) | low |
| haran | region | aram | editorial placement, guided by [it-1 “Haran”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001872) | high |
| haran | lat, lon | 36.87, 39.03 | [Wikipedia, coordinates of “Harran”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | high |
| haran | identification, notes | see `notes` in the file | [it-1 “Haran”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001872) | high |
| haran | aliases | Paddan-aram, Paddan-Aram | [it-1 “Haran”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001872) or earlier research (kept) | high |
| haran | today | Harran (inhabited) | [it-1 “Haran”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001872) | high |
| ur | region | babylonia | editorial placement, guided by [it-2 “Ur”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004518) | high |
| ur | lat, lon | 30.96, 46.11 | [Wikipedia, coordinates of “Ur”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | high |
| ur | identification, notes | see `notes` in the file | [it-2 “Ur”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004518) | medium |
| ur | aliases | Ur | [it-2 “Ur”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004518) or earlier research (kept) | high |
| ur | today | Muqaiyir (ruins) | [it-2 “Ur”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004518) | medium |
| babylon | region | babylonia | editorial placement, guided by [it-1 “Babylon”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000530) | high |
| babylon | lat, lon | 32.54, 44.42 | [Wikipedia, coordinates of “Babylon”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | high |
| babylon | identification, notes | see `notes` in the file | [it-1 “Babylon”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000530) | high |
| babylon | ended | Declined after its fall in 539 BCE; in ruins by the 4th century CE | [it-1 “Babylon”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000530) | high |
| babylon | today | Ruins of Babylon (Tell Babil, near Hilla) (ruins) | [it-1 “Babylon”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000530) | high |
| babylon | importance | major | editorial judgment (centrality to the narrative) | high |
| nineveh | region | assyria | editorial placement, guided by [it-2 “Nineveh”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003261) | high |
| nineveh | lat, lon | 36.36, 43.15 | [Wikipedia, coordinates of “Nineveh”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | high |
| nineveh | identification, notes | see `notes` in the file | [it-2 “Nineveh”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003261) | high |
| nineveh | when | { to = "c. 632 BCE" } | [it-2 “Nineveh”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003261) | high |
| nineveh | ended | Captured by Babylon and Media; left desolate | [it-2 “Nineveh”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003261) | high |
| nineveh | today | Ruins opposite Mosul (Kuyunjik and Nebi Yunus) (ruins) | [it-2 “Nineveh”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003261) | high |
| nineveh | importance | major | editorial judgment (centrality to the narrative) | high |
| shushan | region | persia | editorial placement, guided by [it-2 “Shushan”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004102) | high |
| shushan | lat, lon | 32.19, 48.26 | [Wikipedia, coordinates of “Susa”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | high |
| shushan | identification, notes | see `notes` in the file | [it-2 “Shushan”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004102) | high |
| shushan | aliases | Susa, Shushan | [it-2 “Shushan”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004102) or earlier research (kept) | high |
| shushan | today | Shush (ruins) | [it-2 “Shushan”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004102) | high |
| ephesus | region | asia-minor | editorial placement, guided by [it-1 “Ephesus”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001387) | high |
| ephesus | lat, lon | 37.94, 27.34 | [Wikipedia, coordinates of “Ephesus”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | high |
| ephesus | identification, notes | see `notes` in the file | [it-1 “Ephesus”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001387) | high |
| ephesus | today | Ruins of Ephesus (ruins) | [it-1 “Ephesus”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001387) | high |
| ephesus | importance | major | editorial judgment (centrality to the narrative) | high |
| patmos | region | asia-minor | editorial placement, guided by [it-2 “Patmos”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003403) | high |
| patmos | lat, lon | 37.33, 26.54 | [Wikipedia, coordinates of “Patmos”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | high |
| patmos | identification, notes | see `notes` in the file | [it-2 “Patmos”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003403) | high |
| patmos | kind | island | [it-2 “Patmos”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003403) | high |
| patmos | today | Patmos (inhabited) | [it-2 “Patmos”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003403) | high |
| corinth | region | greece | editorial placement, guided by [it-1 “Corinth”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001038) | high |
| corinth | lat, lon | 37.91, 22.88 | [Wikipedia, coordinates of “Ancient Corinth”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | high |
| corinth | identification, notes | see `notes` in the file | [it-1 “Corinth”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001038) | high |
| corinth | today | Ancient Corinth (ruins) | [it-1 “Corinth”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001038) | high |
| rome | region | italy | editorial placement, guided by [it-2 “Rome”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003763) | high |
| rome | lat, lon | 41.89, 12.48 | [Wikipedia, coordinates of “Rome”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&format=json&titles=Jerusalem\|Bethlehem\|Hebron\|Nazareth\|Caesarea_Maritima\|Tell_Defenneh\|Harran\|Ur\|Babylon\|Nineveh\|Susa\|Ephesus\|Patmos\|Ancient_Corinth\|Rome) (coordinates only, provisional; rounded to 2 decimals) | high |
| rome | identification, notes | see `notes` in the file | [it-2 “Rome”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003763) | high |
| rome | when | { from = "753 BCE" } | [it-2 “Rome”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003763) | low |
| rome | today | Rome (inhabited) | [it-2 “Rome”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003763) | high |
| rome | importance | major | editorial judgment (centrality to the narrative) | high |
| shechem | region | samaria | editorial placement, guided by [it-2 “Shechem”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003978) | medium |
| shechem | lat, lon | 32.21, 35.28 | [Wikipedia, coordinates of “Shechem”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Shechem\|Shiloh\|Khirbet_Seilun\|Jezreel_(city)\|Jezreel\|Zer'in\|Kadesh_Barnea\|Tell_Defenneh\|Tahpanhes\|Daphnae\|Tel_Shiloh\|Tell_Dafana\|Giv'at_Sha'ul\|Tell_Balata_(Shechem)\|Nablus) (coordinates only, provisional; rounded to 2 decimals) | medium |
| shechem | identification, notes | see `notes` in the file | [it-2 “Shechem”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003978) | medium |
| shechem | today | Tell Balata, by Nablus | [it-2 “Shechem”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003978) | medium |
| bethel | region | samaria | editorial placement, guided by [it-1 “Bethel”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000682) | medium |
| bethel | lat, lon | 31.93, 35.24 | [Wikipedia, coordinates of “Beitin”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | medium |
| bethel | identification, notes | see `notes` in the file | [it-1 “Bethel”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000682) | medium |
| bethel | aliases | Luz | [it-1 “Bethel”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000682) or earlier research (kept) | medium |
| bethel | today | Beitin | [it-1 “Bethel”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000682) | medium |
| beer-sheba | region | judah | editorial placement, guided by [it-1 “Beer-sheba”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000615) | high |
| beer-sheba | lat, lon | 31.24, 34.84 | [Wikipedia, coordinates of “Tel Be'er Sheva”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| beer-sheba | identification, notes | see `notes` in the file | [it-1 “Beer-sheba”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000615) | high |
| beer-sheba | today | Tel Be'er Sheva, east of modern Beer-sheba | [it-1 “Beer-sheba”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000615) | high |
| jericho | region | judah | editorial placement, guided by [it-2 “Jericho”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002426) | medium |
| jericho | lat, lon | 31.87, 35.44 | [Wikipedia, coordinates of “Tell es-Sultan”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | medium |
| jericho | identification, notes | see `notes` in the file | [it-2 “Jericho”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002426) | medium |
| jericho | today | Tell es-Sultan | [it-2 “Jericho”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002426) | medium |
| shiloh | region | samaria | editorial placement, guided by [it-2 “Shiloh”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004039) | medium |
| shiloh | lat, lon | 32.06, 35.29 | [Wikipedia, coordinates of “Shiloh (biblical city)”](https://en.wikipedia.org/wiki/Shiloh_(biblical_city)) (coordinates only, provisional; rounded to 2 decimals) | medium |
| shiloh | identification, notes | see `notes` in the file | [it-2 “Shiloh”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004039) | medium |
| shiloh | today | Khirbet Seilun (Tel Shiloh) | [it-2 “Shiloh”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004039) | medium |
| gibeah | region | judah | editorial placement, guided by [it-1 “Gibeah”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001679) | low |
| gibeah | lat, lon | 31.82, 35.23 | [Wikidata, coordinates of “Gibeah”](https://www.wikidata.org/w/api.php?action=wbgetentities&sites=enwiki&titles=Gibeah&props=claims&format=json) (coordinates only, provisional; rounded to 2 decimals) | low |
| gibeah | identification, notes | see `notes` in the file | [it-1 “Gibeah”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001679) | low |
| gibeah | today | Tell el-Ful | [it-1 “Gibeah”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001679) | low |
| samaria-city | region | samaria | editorial placement, guided by [it-2 “Samaria”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003816) | high |
| samaria-city | lat, lon | 32.28, 35.2 | [Wikipedia, coordinates of “Samaria (ancient city)”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| samaria-city | identification, notes | see `notes` in the file | [it-2 “Samaria”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003816) | high |
| samaria-city | aliases | Sebaste, Shomeron | [it-2 “Samaria”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003816) or earlier research (kept) | high |
| samaria-city | when | { from = "c. 950 BCE", to = "740 BCE" } | [it-2 “Samaria”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003816) | high |
| samaria-city | ended | fall-of-samaria | [it-2 “Samaria”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003816) | high |
| samaria-city | today | Ruins at Sabastiya (ruins) | [it-2 “Samaria”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003816) | high |
| jezreel | region | samaria | editorial placement, guided by [it-2 “Jezreel”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002467) | medium |
| jezreel | lat, lon | 32.56, 35.33 | [Wikipedia, coordinates of “Zir'in”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Shechem\|Shiloh\|Khirbet_Seilun\|Jezreel_(city)\|Jezreel\|Zer'in\|Kadesh_Barnea\|Tell_Defenneh\|Tahpanhes\|Daphnae\|Tel_Shiloh\|Tell_Dafana\|Giv'at_Sha'ul\|Tell_Balata_(Shechem)\|Nablus) (coordinates only, provisional; rounded to 2 decimals) | medium |
| jezreel | identification, notes | see `notes` in the file | [it-2 “Jezreel”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002467) | medium |
| jezreel | today | Zerin (Tel Jezreel) | [it-2 “Jezreel”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002467) | medium |
| megiddo | region | samaria | editorial placement, guided by [it-2 “Megiddo”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002960) | high |
| megiddo | lat, lon | 32.59, 35.18 | [Wikipedia, coordinates of “Tel Megiddo”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| megiddo | identification, notes | see `notes` in the file | [it-2 “Megiddo”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002960) | high |
| megiddo | today | Tel Megiddo (ruins) | [it-2 “Megiddo”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002960) | high |
| dan | region | galilee | editorial placement, guided by [it-1 “Dan”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001115) | high |
| dan | lat, lon | 33.25, 35.65 | [Wikipedia, coordinates of “Tel Dan”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| dan | identification, notes | see `notes` in the file | [it-1 “Dan”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001115) | high |
| dan | aliases | Laish, Leshem | [it-1 “Dan”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001115) or earlier research (kept) | high |
| dan | today | Tell el-Qadi (Tel Dan) (ruins) | [it-1 “Dan”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001115) | high |
| mount-carmel | region | samaria | editorial placement, guided by [it-1 “Carmel”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000892) | high |
| mount-carmel | lat, lon | 32.73, 35.05 | [Wikipedia, coordinates of “Mount Carmel”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| mount-carmel | identification, notes | see `notes` in the file | [it-1 “Carmel”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000892) | high |
| mount-carmel | kind | mountain | [it-1 “Carmel”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000892) | high |
| mount-carmel | today | Mount Carmel | [it-1 “Carmel”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000892) | high |
| mount-of-olives | region | judah | editorial placement, guided by [it-2 “Olives, Mount of”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003318) | high |
| mount-of-olives | lat, lon | 31.78, 35.24 | [Wikipedia, coordinates of “Mount of Olives”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| mount-of-olives | identification, notes | see `notes` in the file | [it-2 “Olives, Mount of”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003318) | high |
| mount-of-olives | kind | mountain | [it-2 “Olives, Mount of”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003318) | high |
| mount-of-olives | today | Mount of Olives | [it-2 “Olives, Mount of”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003318) | high |
| bethany | region | judah | editorial placement, guided by [it-1 “Bethany”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000670) | medium |
| bethany | lat, lon | 31.77, 35.26 | [Wikipedia, coordinates of “Al-Eizariya”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | medium |
| bethany | identification, notes | see `notes` in the file | [it-1 “Bethany”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000670) | medium |
| bethany | today | el-Azariyeh | [it-1 “Bethany”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000670) | medium |
| bethany | importance | minor | editorial judgment (centrality to the narrative) | medium |
| lachish | region | judah | editorial placement, guided by [it-2 “Lachish”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002659) | high |
| lachish | lat, lon | 31.57, 34.85 | [Wikipedia, coordinates of “Tel Lachish”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| lachish | identification, notes | see `notes` in the file | [it-2 “Lachish”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002659) | high |
| lachish | today | Tell ed-Duweir (Tel Lakhish) (ruins) | [it-2 “Lachish”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002659) | high |
| joppa | region | canaan | editorial placement, guided by [it-2 “Joppa”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002507) | high |
| joppa | lat, lon | 32.05, 34.75 | [Wikipedia, coordinates of “Jaffa”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| joppa | identification, notes | see `notes` in the file | [it-2 “Joppa”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002507) | high |
| joppa | aliases | Jaffa | [it-2 “Joppa”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002507) or earlier research (kept) | high |
| joppa | today | Tel Aviv-Yafo (inhabited) | [it-2 “Joppa”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002507) | high |
| capernaum | region | galilee | editorial placement, guided by [it-1 “Capernaum”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000882) | medium |
| capernaum | lat, lon | 32.88, 35.58 | [Wikipedia, coordinates of “Capernaum”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | medium |
| capernaum | identification, notes | see `notes` in the file | [it-1 “Capernaum”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000882) | medium |
| capernaum | today | Tell Hum (Kefar Nahum) (ruins) | [it-1 “Capernaum”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000882) | medium |
| cana | region | galilee | editorial placement, guided by [it-1 “Cana”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000873) | low |
| cana | lat, lon | 32.82, 35.3 | [Wikipedia, coordinates of “Khirbet Qana”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | low |
| cana | identification, notes | see `notes` in the file | [it-1 “Cana”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000873) | low |
| cana | today | Khirbet Qana | [it-1 “Cana”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000873) | low |
| cana | importance | minor | editorial judgment (centrality to the narrative) | low |
| sea-of-galilee | region | galilee | editorial placement, guided by [it-1 “Galilee”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001598) | high |
| sea-of-galilee | lat, lon | 32.83, 35.58 | [Wikipedia, coordinates of “Sea of Galilee”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| sea-of-galilee | identification, notes | see `notes` in the file | [it-1 “Galilee”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001598) | high |
| sea-of-galilee | kind | water | [it-1 “Galilee”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001598) | high |
| sea-of-galilee | today | Sea of Galilee | [it-1 “Galilee”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001598) | high |
| sea-of-galilee | importance | major | editorial judgment (centrality to the narrative) | high |
| memphis | region | egypt | editorial placement, guided by [it-2 “Memphis”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002976) | high |
| memphis | lat, lon | 29.85, 31.26 | [Wikipedia, coordinates of “Memphis, Egypt”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| memphis | identification, notes | see `notes` in the file | [it-2 “Memphis”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002976) | high |
| memphis | aliases | Noph, Nof | [it-2 “Memphis”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002976) or earlier research (kept) | high |
| memphis | ended | Declined under the Ptolemies; vast ruins by the 7th century CE | [it-2 “Memphis”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002976) | high |
| memphis | today | Ruins at Mit Rahiney (ruins) | [it-2 “Memphis”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002976) | high |
| thebes | region | egypt | editorial placement, guided by [it-2 “No, No-Amon”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003264) | high |
| thebes | lat, lon | 25.72, 32.61 | [Wikipedia, coordinates of “Thebes, Egypt”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| thebes | identification, notes | see `notes` in the file | [it-2 “No, No-Amon”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003264) | high |
| thebes | aliases | No, No-amon, Tebe | [it-2 “No, No-Amon”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003264) or earlier research (kept) | high |
| thebes | today | Karnak and Luxor (ruins) | [it-2 “No, No-Amon”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003264) | high |
| mount-sinai | region | sinai | editorial placement, guided by [it-2 “Sinai”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004135) | low |
| mount-sinai | lat, lon | 28.54, 33.98 | [Wikipedia, coordinates of “Mount Sinai”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | low |
| mount-sinai | identification, notes | see `notes` in the file | [it-2 “Sinai”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004135) | low |
| mount-sinai | kind | mountain | [it-2 “Sinai”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004135) | low |
| mount-sinai | aliases | Horeb | [it-2 “Sinai”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004135) or earlier research (kept) | low |
| mount-sinai | importance | major | editorial judgment (centrality to the narrative) | low |
| kadesh-barnea | region | sinai | editorial placement, guided by [it-2 “Kadesh”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002564) | low |
| kadesh-barnea | lat, lon | 30.64, 34.41 | [Wikipedia, coordinates of “Kadesh (biblical)”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Shechem\|Shiloh\|Khirbet_Seilun\|Jezreel_(city)\|Jezreel\|Zer'in\|Kadesh_Barnea\|Tell_Defenneh\|Tahpanhes\|Daphnae\|Tel_Shiloh\|Tell_Dafana\|Giv'at_Sha'ul\|Tell_Balata_(Shechem)\|Nablus) (coordinates only, provisional; rounded to 2 decimals) | low |
| kadesh-barnea | identification, notes | see `notes` in the file | [it-2 “Kadesh”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002564) | low |
| kadesh-barnea | kind | site | [it-2 “Kadesh”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002564) | low |
| kadesh-barnea | aliases | Kadesh | [it-2 “Kadesh”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002564) or earlier research (kept) | low |
| mount-nebo | region | transjordan | editorial placement, guided by [it-2 “Nebo”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003199) | medium |
| mount-nebo | lat, lon | 31.77, 35.73 | [Wikipedia, coordinates of “Mount Nebo”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | medium |
| mount-nebo | identification, notes | see `notes` in the file | [it-2 “Nebo”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003199) | medium |
| mount-nebo | kind | mountain | [it-2 “Nebo”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003199) | medium |
| mount-nebo | aliases | Pisgah | [it-2 “Nebo”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003199) or earlier research (kept) | medium |
| damascus | region | aram | editorial placement, guided by [it-1 “Damascus”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001114) | high |
| damascus | lat, lon | 33.51, 36.31 | [Wikipedia, coordinates of “Damascus”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| damascus | identification, notes | see `notes` in the file | [it-1 “Damascus”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001114) | high |
| damascus | today | Damascus (inhabited) | [it-1 “Damascus”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001114) | high |
| damascus | importance | major | editorial judgment (centrality to the narrative) | high |
| antioch-syria | region | aram | editorial placement, guided by [it-1 “Antioch”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000292) | high |
| antioch-syria | lat, lon | 36.2, 36.18 | [Wikipedia, coordinates of “Antioch”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| antioch-syria | identification, notes | see `notes` in the file | [it-1 “Antioch”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000292) | high |
| antioch-syria | aliases | Antioch | [it-1 “Antioch”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000292) or earlier research (kept) | high |
| antioch-syria | when | { from = "301 BCE" } | [it-1 “Antioch”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000292) | high |
| antioch-syria | today | Antakya | [it-1 “Antioch”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000292) | high |
| antioch-syria | importance | major | editorial judgment (centrality to the narrative) | high |
| antioch-pisidia | region | asia-minor | editorial placement, guided by [it-1 “Antioch”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000292) | medium |
| antioch-pisidia | lat, lon | 38.31, 31.19 | [Wikipedia, coordinates of “Antioch of Pisidia”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | medium |
| antioch-pisidia | identification, notes | see `notes` in the file | [it-1 “Antioch”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000292) | medium |
| antioch-pisidia | today | Ruins near Yalvac (ruins) | [it-1 “Antioch”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000292) | medium |
| tarsus | region | asia-minor | editorial placement, guided by [it-2 “Tarsus”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004326) | high |
| tarsus | lat, lon | 36.92, 34.9 | [Wikipedia, coordinates of “Tarsus, Mersin”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| tarsus | identification, notes | see `notes` in the file | [it-2 “Tarsus”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004326) | high |
| tarsus | today | Tarsus (inhabited) | [it-2 “Tarsus”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004326) | high |
| troas | region | asia-minor | editorial placement, guided by [it-2 “Troas”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004480) | medium |
| troas | lat, lon | 39.75, 26.16 | [Wikipedia, coordinates of “Alexandria Troas”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | medium |
| troas | identification, notes | see `notes` in the file | [it-2 “Troas”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004480) | medium |
| troas | importance | minor | editorial judgment (centrality to the narrative) | medium |
| smyrna | region | asia-minor | editorial placement, guided by [it-2 “Smyrna”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004166) | high |
| smyrna | lat, lon | 38.42, 27.14 | [Wikipedia, coordinates of “Smyrna”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| smyrna | identification, notes | see `notes` in the file | [it-2 “Smyrna”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004166) | high |
| smyrna | today | Izmir (inhabited) | [it-2 “Smyrna”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004166) | high |
| pergamum | region | asia-minor | editorial placement, guided by [it-2 “Pergamum”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003443) | high |
| pergamum | lat, lon | 39.13, 27.18 | [Wikipedia, coordinates of “Pergamon”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| pergamum | identification, notes | see `notes` in the file | [it-2 “Pergamum”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003443) | high |
| pergamum | today | Bergama | [it-2 “Pergamum”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003443) | high |
| thyatira | region | asia-minor | editorial placement, guided by [it-2 “Thyatira”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004396) | high |
| thyatira | lat, lon | 38.92, 27.84 | [Wikipedia, coordinates of “Akhisar”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| thyatira | identification, notes | see `notes` in the file | [it-2 “Thyatira”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004396) | high |
| thyatira | today | Akhisar | [it-2 “Thyatira”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004396) | high |
| sardis | region | asia-minor | editorial placement, guided by [it-2 “Sardis”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003839) | high |
| sardis | lat, lon | 38.49, 28.04 | [Wikipedia, coordinates of “Sardis”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| sardis | identification, notes | see `notes` in the file | [it-2 “Sardis”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003839) | high |
| sardis | today | Ruins of Sardis (ruins) | [it-2 “Sardis”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003839) | high |
| philadelphia-asia-minor | region | asia-minor | editorial placement, guided by [it-2 “Philadelphia”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003462) | high |
| philadelphia-asia-minor | lat, lon | 38.35, 28.52 | [Wikipedia, coordinates of “Alaşehir”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| philadelphia-asia-minor | identification, notes | see `notes` in the file | [it-2 “Philadelphia”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003462) | high |
| philadelphia-asia-minor | aliases | Philadelphia | [it-2 “Philadelphia”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003462) or earlier research (kept) | high |
| philadelphia-asia-minor | today | Alasehir (inhabited) | [it-2 “Philadelphia”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003462) | high |
| laodicea | region | asia-minor | editorial placement, guided by [it-2 “Laodicea”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002681) | high |
| laodicea | lat, lon | 37.84, 29.11 | [Wikipedia, coordinates of “Laodicea on the Lycus”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| laodicea | identification, notes | see `notes` in the file | [it-2 “Laodicea”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002681) | high |
| laodicea | today | Ruins near Denizli (ruins) | [it-2 “Laodicea”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002681) | high |
| iconium | region | asia-minor | editorial placement, guided by [it-1 “Iconium”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002132) | high |
| iconium | lat, lon | 37.87, 32.49 | [Wikipedia, coordinates of “Konya”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| iconium | identification, notes | see `notes` in the file | [it-1 “Iconium”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002132) | high |
| iconium | today | Konya (inhabited) | [it-1 “Iconium”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002132) | high |
| iconium | importance | minor | editorial judgment (centrality to the narrative) | high |
| lystra | region | asia-minor | editorial placement, guided by [it-2 “Lystra”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002802) | medium |
| lystra | lat, lon | 37.6, 32.34 | [Wikipedia, coordinates of “Lystra”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | medium |
| lystra | identification, notes | see `notes` in the file | [it-2 “Lystra”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002802) | medium |
| lystra | today | Mound north of Hatunsaray | [it-2 “Lystra”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002802) | medium |
| lystra | importance | minor | editorial judgment (centrality to the narrative) | medium |
| derbe | region | asia-minor | editorial placement, guided by [it-1 “Derbe”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001158) | medium |
| derbe | lat, lon | 37.35, 33.36 | [Wikipedia, coordinates of “Derbe”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | medium |
| derbe | identification, notes | see `notes` in the file | [it-1 “Derbe”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001158) | medium |
| derbe | today | Kerti Huyuk | [it-1 “Derbe”](https://wol.jw.org/en/wol/d/r1/lp-e/1200001158) | medium |
| derbe | importance | minor | editorial judgment (centrality to the narrative) | medium |
| philippi | region | greece | editorial placement, guided by [it-2 “Philippi”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003467) | high |
| philippi | lat, lon | 41.01, 24.29 | [Wikipedia, coordinates of “Philippi”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| philippi | identification, notes | see `notes` in the file | [it-2 “Philippi”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003467) | high |
| philippi | aliases | Crenides | [it-2 “Philippi”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003467) or earlier research (kept) | high |
| philippi | when | { from = "c. 350 BCE" } | [it-2 “Philippi”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003467) | medium (start = refounding by Philip II; earlier name Crenides) |
| thessalonica | region | greece | editorial placement, guided by [it-2 “Thessalonica”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004379) | high |
| thessalonica | lat, lon | 40.64, 22.94 | [Wikipedia, coordinates of “Thessaloniki”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| thessalonica | identification, notes | see `notes` in the file | [it-2 “Thessalonica”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004379) | high |
| thessalonica | aliases | Thessaloniki, Salonika | [it-2 “Thessalonica”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004379) or earlier research (kept) | high |
| thessalonica | when | { from = "c. 316 BCE" } | [it-2 “Thessalonica”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004379) | medium |
| thessalonica | today | Thessaloniki (inhabited) | [it-2 “Thessalonica”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004379) | high |
| beroea | region | greece | editorial placement, guided by [it-1 “Beroea”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000657) | high |
| beroea | lat, lon | 40.52, 22.2 | [Wikipedia, coordinates of “Veria”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| beroea | identification, notes | see `notes` in the file | [it-1 “Beroea”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000657) | high |
| beroea | today | Veroia | [it-1 “Beroea”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000657) | high |
| beroea | importance | minor | editorial judgment (centrality to the narrative) | high |
| athens | region | greece | editorial placement, guided by [it-1 “Athens”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000459) | high |
| athens | lat, lon | 37.98, 23.73 | [Wikipedia, coordinates of “Athens”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tell_Balata\|Beitin\|Tel_Be'er_Sheva\|Tell_es-Sultan\|Shiloh_(biblical_city)\|Tell_el-Ful\|Samaria_(ancient_city)\|Tel_Jezreel\|Tel_Megiddo\|Tel_Dan\|Damascus\|Memphis,_Egypt\|Thebes,_Egypt\|Mount_Sinai\|Ein_Qudeirat\|Mount_Nebo\|Mount_of_Olives\|Al-Eizariya\|Capernaum\|Khirbet_Qana\|Sea_of_Galilee\|Jaffa\|Tel_Lachish\|Antioch\|Antioch_of_Pisidia\|Tarsus,_Mersin\|Alexandria_Troas\|Philippi\|Thessaloniki\|Veria\|Athens\|Smyrna\|Pergamon\|Akhisar\|Sardis\|Alaşehir\|Laodicea_on_the_Lycus\|Lystra\|Konya\|Derbe\|Mount_Carmel\|Jabal_Musa\|Ras_Sufsafeh) (coordinates only, provisional; rounded to 2 decimals) | high |
| athens | identification, notes | see `notes` in the file | [it-1 “Athens”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000459) | high |
| athens | today | Athens (inhabited) | [it-1 “Athens”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000459) | high |
| athens | importance | major | editorial judgment (centrality to the narrative) | high |
| tyre | region | phoenicia | editorial placement, guided by [it-2 “Tyre”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003300) | medium |
| tyre | lat, lon | 33.27, 35.2 | [Wikipedia, coordinates of “Tyre, Lebanon”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tyre,_Lebanon\|Sidon\|Malta\|Phoenicia) (coordinates only, provisional; rounded to 2 decimals) | medium |
| tyre | identification, notes | see `notes` in the file (colony of Sidon: from it-2 “Sidon”, [link](https://wol.jw.org/en/wol/d/r1/lp-e/1200004113)) | [it-2 “Tyre”](https://wol.jw.org/en/wol/d/r1/lp-e/1200003300) | medium |
| tyre | importance | major | editorial judgment (centrality to the narrative) | medium |
| sidon | region | phoenicia | editorial placement, guided by [it-2 “Sidon”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004113) | high |
| sidon | lat, lon | 33.56, 35.38 | [Wikipedia, coordinates of “Sidon”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tyre,_Lebanon\|Sidon\|Malta\|Phoenicia) (coordinates only, provisional; rounded to 2 decimals) | high |
| sidon | identification, notes | see `notes` in the file | [it-2 “Sidon”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004113) | high |
| sidon | today | Saida | [it-2 “Sidon”](https://wol.jw.org/en/wol/d/r1/lp-e/1200004113) | high |
| malta | region | central-mediterranean | editorial placement, guided by [it-2 “Malta”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002875) | high |
| malta | lat, lon | 35.9, 14.52 | [Wikipedia, coordinates of “Malta”](https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&colimit=50&redirects=1&format=json&titles=Tyre,_Lebanon\|Sidon\|Malta\|Phoenicia) (coordinates only, provisional; rounded to 2 decimals) | high |
| malta | identification, notes | see `notes` in the file | [it-2 “Malta”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002875) | high |
| malta | kind | island | [it-2 “Malta”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002875) | high |
| malta | aliases | Melita | [it-2 “Malta”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002875) or earlier research (kept) | high |
| malta | today | Malta (inhabited) | [it-2 “Malta”](https://wol.jw.org/en/wol/d/r1/lp-e/1200002875) | high |

## Could not place

- Rameses, Pithom, Succoth (Egypt), Goshen: Insight says no site is positively identified (Pithom: "no positive
  identification"; Rameses: none endorsed, Per-Ramses weak; Succoth: location uncertain). Candidate tells
  were not in the articles, so none was added.
- Jordan River: a river is not a point; no single suitable coordinate.
- Tyre: Insight gives no modern name, no dates and describes a mainland and an island city; only coordinates,
  region and notes were written.
- Habitation spans (`when`/`ended`) for most places: Insight states none, and none were taken from Wikipedia.
- Secular date of Nineveh's fall (612 BCE) is from memory and was not stored.
- Not reached: Ai, Sodom, Gilgal, Mizpah, Colossae, Alexandria, Miletus, Syracuse, Puteoli.

## Disagreements between sources

- Kadesh-barnea: Insight prefers Ain Qedeis; the Wikipedia point may mark the larger spring Ain el-Qudeirat (not confirmed).
- Mount Sinai: Insight says many scholars prefer Ras Safsafa; tradition and the Wikipedia point are Jebel Musa.
- Jericho: Insight 1473 BCE for the fall; it reports archaeologists (Garstang) at about 1400 BCE.
- Gibeah: the Wikidata coordinate statement is deprecated there (reason not read), so confidence low.
- Haran: the existing alias Paddan-aram is not supported by the Haran article; kept.

## Open points for the owner

- `fall-of-nineveh` (632 BCE) does not exist as an event, so Nineveh's `ended` is text.
- `today.state` has no value for "modern town beside an ancient ruin" (Beer-sheba, Jericho); state left out.
- Rivers and seas (Jordan, Red Sea) have no agreed representative point.
- Troas coordinates are those of Alexandria Troas; that pairing is mine, Insight names no modern site.

## Method notes (for briefing later batches)

- WOL opened every time through WebFetch, no refusals. Search `https://wol.jw.org/en/wol/s/r1/lp-e?q=NAME&p=par&r=occ&st=a&k=ins`
  to get the Insight link, then fetch the article; two calls per place, 12-18 in parallel worked.
- WebFetch summarises with a small model: ask for specific facts and for what the page does not say. It
  sometimes picks the wrong article (Megiddo has two; Rameses is a cross-reference to Raamses).
- Pleiades gave no coordinates through its search feed and guessed ids returned 404. The Wikipedia MediaWiki API
  (`action=query&prop=coordinates&titles=A|B|C&redirects=1`) returns up to 50 titles per call; tell articles
  often lack coordinates, and the village article, the page itself or Wikidata filled the gaps.
- The Italian verse text is accented (Sìchem); search it accent-insensitively.

## Review 2026-12-05

An independent reviewer re-opened 18 of the 59 places at the source; the other 41 were checked for coordinates only. Seven corrections followed:

1. `ur`: the article says "usually identified with Muqaiyir" and never "Tell el-Muqayyar"; `confidence` is now medium, `today` is "Muqaiyir" (en, it), notes say the identification is the usual one, not certain.
2. `tyre`: the colony-of-Sidon statement (about 35 km south of Sidon) is in it-2 "Sidon", confirmed there; that article is now a source of Tyre with a note saying so, and the notes attribute it correctly.
3. `nineveh`: end of `when` is "c. 632 BCE" (the article says "about 632", calculated); reasoning kept in notes.
4. `samaria-city`: `today` follows the source ("Sabastiya"); the Italian name keeps its final accent ("Samaria (città)").
5. `philippi`: the note of the `when` start now says it is the refounding by Philip II and that the place was earlier called Crenides.
6. `mount-sinai`: "Jebel Musa" removed from `aliases` (one of two proposed sites; the notes explain both).
7. `gibeah`: the Wikidata coordinate is ranked deprecated, reason "refers to different subject" (Q28091153). The English Wikipedia coordinates API gives none for the Tell el-Ful/Gibeah article, so no other source could be opened; value kept, `low`, reason written in `notes`.

Also checked: no other Italian name had lost a final accent (only "città"; no Noè or similar in the file).
