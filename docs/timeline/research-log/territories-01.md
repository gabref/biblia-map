# Research log: territories, batch 01

Files: `data/timeline/territories/israel.toml` (3), `world-powers.toml` (6), `neighbours.toml` (5): 14 territories, all
rough outlines with `points`. Every one is `confidence = "low"`, `review` unwritten (pending). `check --strict`:
0 errors, 0 warnings (14 territories). A script confirmed that no ring crosses itself.

## Method

- No map image was opened or traced. Each outline is a ring of the limit places that verses and *Insight* articles name,
  with coordinates from `places.toml` or from the Wikipedia coordinates API (accepted for coordinates only; the
  query link is in each entry's `sources`), rounded to two decimals. Where no source gave a line I put my own
  estimate and said so in the `notes` of that territory, stretch by stretch.
- The full border-by-border basis is in each entry's `notes` (their numbered stretches). Below: span and basis per territory.
- `importance`: `major` for the empires and the three Israelite kingdoms, `normal` for the neighbours: my editorial judgment.
- No place, region or group was added or changed.

## Territories

| id | group | span | basis of the span | stretch basis (summary) |
| --- | --- | --- | --- | --- |
| united-kingdom-dominion | united-kingdom-of-israel | 1037-998 BCE | it-2 “Solomon” (reign 1037-998) | 1 Ki 4:21, 24 (River to Philistines and Egypt; Tiphsah to Gaza); it-2 “Tiphsah” (Dibseh, 90 km ESE of Aleppo, my arithmetic); Num 34:3-5 and it-1 “Egypt” (Wadi el-Arish); 1 Ki 9:26 (Elath); 2 Chr 8:4 (Tadmor); north coast and desert edge are my estimates |
| kingdom-of-judah-outline | kingdom-of-judah | 997-607 BCE | group's own span | 2 Ki 23:8 (Geba to Beer-sheba); 1 Ki 12:29 (Bethel); coordinates of En-gedi and Arad (Wikipedia), Beer-sheba, Lachish (places) |
| kingdom-of-israel-outline | kingdom-of-israel | 997-740 BCE | group's own span | 2 Ki 14:25, 28 (Lebo-hamath to the Sea of the Arabah; Damascus); 2 Ki 10:33 (Arnon); Hermel as Lebo-hamath is my assumption |
| assyrian-empire-height | assyrian-empire | 671-631 BCE, secular | Esar-haddon's conquest of Egypt 671 and Ashurbanipal's last year 631, both already in the data from Livius | it-1 “Assyria” (Elam, part of Media, Cilicia, Syria, Egypt, Arabia, Babylonia; not Jerusalem); it-1 “Asenappar”, “Esar-haddon” (Thebes, Memphis, Susa) |
| babylonian-empire-after-607 | babylonian-empire | 607-539 BCE | it-1 “Babylon” (607, 539) | it-1 “Babylon” (lower Mesopotamia, Syria and Palestine to the border of Egypt); Jer 46:2; Ezek 26:7; Jer 27:3 |
| medo-persian-empire-extent | medo-persian-empire | 539-331 BCE | group's own span | Esth 1:1; it-2 “Persia, Persians” (India to Thrace and Macedonia; satrapies); Ezek 29:10 (Syene) |
| greek-empire-alexander | greek-empire | 331-323 BCE | 331 from the group (Gaugamela, derived); 323 it-1 “Alexander” | Livius (Jaxartes frontier, Hydaspes, Indus, Egypt 331); it-1 “Alexander” (route, conquest of Medo-Persia) |
| roman-empire-first-century | roman-empire | 27 BCE-98 CE | group's start; end = year before Trajan (my choice) | it-2 “Rome” (Rhine, Danube, Euphrates, Nile cataracts, desert, Atlantic; given for Trajan) |
| kingdom-of-egypt-extent | kingdom-of-egypt | to 525 BCE | it-1 “Egypt” (Persian rule by 525) | it-1 “Egypt” (Mediterranean, first cataract, Libyan and Red Sea deserts, Wadi el-Arish); Ezek 29:10 |
| aram-damascus-at-its-widest | kingdom-of-aram-damascus | 1037-746 BCE | 1 Ki 11:23-25 (Rezon in Solomon's days); end = Ahaz's last year 746 (it-1 “Damascus”) | it-1 “Damascus” (oasis 16 by 48 km, Hermon); 2 Ki 10:32-33 (Hazael: Gilead, Bashan, Aroer on the Arnon) |
| moab-between-zered-and-arnon | kingdom-of-moab | 1473-607 BCE | my bounds: Num 21:13 (wilderness) to Jer 27:3 | it-2 “Moab” (Zered, Arnon 50 km apart, 40 km across, Dead Sea, desert); Num 21:13 |
| edom-from-zered-to-elath | kingdom-of-edom | 1473-607 BCE | my bounds: Num 20:14 to Jer 27:3 | it-1 “Edom” (160 km Zered to Elath, desert edge, Arabah to Kadesh-barnea) |
| ammon-upper-jabbok | kingdom-of-ammon | 1473-607 BCE | my bounds: Deut 2:19 to Jer 27:3 | it-1 “Ammonites” (upper Jabbok eastward, Rabbah = Amman); box size is my estimate |
| philistia-five-cities | philistines | 1473-607 BCE | my bounds, the article gives no span | it-2 “Philistia” (80 km coast Joppa to Gaza, 24 km inland, five cities) |

## Pages opened

it-2 “Solomon”, “Tiphsah”, “Persia, Persians”, “Syria”, “Tyre” (two articles), “Phoenicia”, “Rezin”, “Moab”,
“Philistia”, “Rome”; it-1 “Damascus”, “Edom”, “Ammonites”, “Assyria”, “Asenappar”, “Esar-haddon”, “Egypt, Egyptian”,
“Babylon”, “Alexander” (No. 1); Livius, Alexander the Great (links in each entry). The page reader summarises, so
each stated fact was asked for specifically, together with what the page does not say.

## Could not support (left out or weak)

- **kingdom-of-tyre: no territory written.** It-2 “Tyre” (both articles) and it-2 “Phoenicia” state no extent and no
  limits; the group excludes Sidon, so the Phoenician strip cannot stand for it. I left it out rather than guess.
- Insight articles “Judah” and “Israel” as kingdoms were not found by the search, so the two Israelite outlines rest on
  verses and coordinates only.
- No eastern or northern limit of the Babylonian empire; Egypt not drawn in it (it-1 “Babylon” says only that its conquest
  is uncertain).
- Roman Britain and the first-century limit in the desert; the article describes Trajan's reach (98-117), not the first century.
- Alexander's northern and southern limits and the year the Indian edge was reached.
- Persian line from the Black Sea to India and the Arabian side; Ethiopia beyond Syene (only its edge lies inside).
- The Zered's own coordinates (the Wikipedia article has none): derived as 50 km south of the Arnon.
- Ekron, Lebo-hamath, Tadmor, Aroer and Geba: no coordinates opened; the outlines use neighbouring places.

## Disagreements and choices to review

- **Assyria:** the span is secular (671-631), the publications give no reign years; JW has Nineveh falling in 632.
  The group has no `when`, so no warning arises.
- **Babylon:** span 607-539 follows the JW date; secular history would start in 587 (Jerusalem's fall). No secular alternative
  was written, because I did not open a source for 587.
- **Neighbour spans** (Moab, Edom, Ammon, Philistines, 1473-607 BCE) are my bounds from verses, not stated spans: please
  confirm or give them better dates. Aram's start (1037) is the start of Solomon's reign, a bound, not Rezon's accession.
- **Kingdom of Israel at its widest** (Jeroboam II) is drawn for the whole 997-740 span, and Aram's widest extent overlaps it.
- **Roman ring has 25 points** (above the 6-20 suggested) because following the Rhine and the Danube needs many towns.
- The dominion polygon of David and Solomon holds Tyre's coast and the neighbours; it shows the claim of 1 Ki 4:21, 24,
  not an area of direct rule.

## Needs outside my files

- A place or region for Lebo-hamath, Geba, Ekron, Tadmor, Aroer, the Zered and the Jabbok, if the owner wants them for later outlines.
- The group `kingdom-of-tyre` needs a source for its extent before it can get a territory.
- `frontend/public/generated/` must be regenerated after merge (the test `committed_compiled_output_is_up_to_date` fails in this worktree).
