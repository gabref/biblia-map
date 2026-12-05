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

## Review 2026-12-05

An independent review (2 Critical, 9 Important, 9 Minor) asked for corrections. Territories before: 14; after: 19
(Israel 3 become 5: dominion, Judah, three Israel spans; Aram 1 becomes 3; Medo-Persia 1 becomes 2; the others are
unchanged in number). `check --strict`: 0 errors, 0 warnings. Principle used: an outline is drawn only over the span in
which the land was held; where a larger extent has no date, the smaller extent is drawn for the long span and the larger
one only in a window a source supports; the territories of one group follow each other without overlap.
Every ring was tested with a script kept outside the repo: no ring of the 19 crosses itself (segment test), and known
places were tested with point-in-polygon. Points in the notes are now written [lon, lat] like `points`.
Pages opened in this pass: it-1 “Alexander” (the page does not say the empire kept its extent between 323 and the
division, gives no year for the division, only "by 301 BCE four generals had separate sections", and mentions neither
Cyrene nor an Indian limit); Wikipedia coordinates for Persepolis, Minya, Asyut, Luxor, Sinop (Lebweh gave none); the NWT
verses on disk for 2 Ki 10:32-33, 14:25, 14:28, 23:8, 1 Ki 4:24, 11:23-25, 2 Sam 8:6, Jer 48:2, 49:3, 47:1, Gen 21:32, Josh 13:3.

### What I did, per finding

- **C1 (Assyria and Judah):** notch cut round Judah; the ring passes Gaza, Beer-sheba, Arad, En-gedi, Jericho, Gibeah,
  Lachish, Haifa. Tested: Jerusalem, Hebron, Lachish, Ashdod, Joppa, Gaza outside; Samaria, Shechem, Damascus, Dan inside.
  I kept the reviewer's side effect (Philistine plain outside) and say so in the notes. To close the south without crossing
  the notch the ring goes Dumat al-Jandal, Arish, Gaza (Arish is my estimate of the south-west edge).
- **C2 (Nile):** Egypt ring: points 0.3 degree west of the river beside Minya, Asyut and Luxor (estimate, marked).
  Tested: Memphis, Minya, Asyut, Thebes inside. Assyria gets no Nile points, because of I3 (Egypt is out of that ring).
- **I1 (Israel):** three consecutive spans: `kingdom-of-israel-core` 997 to c. 844 BCE (smaller ring, west of the Jordan),
  `kingdom-of-israel-jeroboam-ii` c. 844 to c. 803 (2 Ki 14:25 extent), `kingdom-of-israel-after-jeroboam-ii` c. 803 to 740.
  The reign is from the people entry `jeroboam-son-of-jehoash` (c. 844 - c. 803 BCE, sources there). Hazael's taking of Gilead
  and Bashan (2 Ki 10:32-33) is not dated by any source in the data; I did not invent a window; the core ring has no
  Transjordan, so the loss changes nothing in the drawing. Tested: Samaria, Bethel inside the core, Jerusalem outside;
  Ramoth-gilead and Bosra inside only the Jeroboam II ring.
- **I2 (Aram):** three consecutive territories: core ring round Damascus (1037 to 917 BCE), `aram-hazael-extent` with
  Gilead and Bashan over Hazael's window as stored in his people entry (between 917 and 905; between 859 and 844), core
  ring again 844 to 746. The checker compares a `between` by its years as written, so the neighbours stop at 917 and resume
  at 844, the extremes of the window: the wide ring is drawn for the maximal window. 1037 is a first attestation (Rezon,
  1 Ki 11:23-25), not a stated start. Tested: Damascus in all three; Ramoth-gilead and Bosra only in the wide ring.
- **I3 (Assyria):** span 671 to 632 BCE, still `chronology = "secular"`; the end is the JW date of the fall of Nineveh (the
  first draft ended in 631). Egypt, Elam and Cilicia are out of the ring: no opened source gives a window in which any of
  them was held inside the span (Esar-haddon and Ashurbanipal appear in it-1 only as events). Tested: Susa and Tarsus
  outside; Nineveh, Babylon, Samaria, Damascus inside. 671 stays as the stored secular start; it no longer rests on Egypt
  being in the ring.
- **I4 (Medo-Persia):** two territories: `medo-persian-empire-early` 539-526 (Babylonian lands plus Media and Persia proper:
  Hamadan, Persepolis, Bushehr) and `medo-persian-empire-extent` 525-331 (Egypt from 525, it-1 “Egypt”; the India limit of
  Esth 1:1). Pella and Istanbul removed (no opened page dates Thrace and Macedonia); Sinop added so that the chord does not
  run through the coast of Bithynia. M9: the label says the Ethiopia limit stops at Aswan. Tested: Memphis, Minya, Asyut,
  Thebes, Persepolis, Izmir inside; Istanbul and Pella outside. In the early ring Susa falls inside (Elam as part of the
  Persian lands is not separately sourced; an estimate).
- **I5 (Greece):** the span is the single year 323 BCE: it-1 “Alexander” does not say the extent was kept until the
  division and gives no year for it. Not drawn from 331. M6: Cyrene not added (no page opened puts it in the empire); the
  Caucasus/Caspian chord and the sea crossing are noted.
- **I6 (dominion):** Damascus cut out by a notch that is the ring of Aram's core; the River and Tiphsah limit (1 Ki 4:21, 24)
  kept; both verses are in the notes. Tested: Damascus outside; Hamath, Samaria, Hebron, Petra, Bozrah, Sidon inside.
  David's extent with Damascus (2 Sam 8:6) is not a separate territory: no source dates the conquest within his reign.
- **I7 (Ammon):** the Israel (Jeroboam II) and Aram (Hazael) rings walk round the Ammon box. Tested: Amman and Heshbon outside
  both rings and inside the Ammon ring. Heshbon (35.81, 31.80) lies 0.01 degree east of the box's west side, so it is on the
  Ammon side, contrary to the reviewer's expectation; Jer 49:3 names it beside Rabbah and Jer 48:2 in the Moab oracle (both
  noted). Dibon is also outside the Israel ring.
- **I8:** Moab, Edom, Ammon: spans kept; the notes call them first and last attestation, not stated spans. Philistia: start
  left open (no verse dates the people on that plain at 1473; Gen 21:32 and Josh 13:3 give no year), end 607 as last attestation.
- **I9:** north limit of Judah is Gibeah [35.23, 31.82] (approximating Geba, 2 Ki 23:8; Geba has no opened coordinates), in the
  Judah ring, the Israel rings and the Assyria notch. Bethel is no longer a Judah vertex (it lies inside Israel, tested).
- **M1:** the Wikipedia page for Lebweh gave no coordinates, so Hermel stays as the assumption; the notes say Lebweh is the usual
  proposal, about 40 km south.
- **M2:** no secular alternative added for 607-539: the stored event has 587 with no source and I opened no page that gives
  it; the notes say so.
- **M3:** `to = { year = "98 CE", chronology = "secular" }`; Britain noted as unsupported although Roman from 43 CE.
- **M4:** Moab and Edom point [35.45, 31.03] moved to [35.52, 31.03]; the 100 km greatest extent is in the notes.
- **M5:** the Ammon north side is described as an estimate (the Zarqa point is the river's meeting with the Jordan valley).
- **M7:** the dominion's south-east corner moved to longitude 36.00 (Edom's east line); Petra and Bozrah now inside. Philistia
  and Sidon inside the line are noted.
- **M8:** all notes now give points as [lon, lat].

### What remains unsupported

- When Hazael took Gilead and Bashan within his reign, when Israel held them before, and any Transjordan window for Israel.
- The year each land was gained or lost in the Assyrian and Persian rings; Egypt, Elam and Cilicia under Assyria.
- The India and north limits of Persia, the dates of Thrace and Macedonia, the Arabian lines, the position of Geba,
  Lebo-hamath (Lebweh), the Zered and the Ammon box.
- A secular alternative for 587 BCE.

## Re-review 2026-12-05 (project manager)

- N1: `assyrian-empire-height` now marks only its start (671 BCE) as secular; the end, 632 BCE, is the JW date of the fall of Nineveh (it-1 “Assyria”).
- N2: verses the notes rely on added to `sources`: 2 Sam 8:6, 8:14, 1 Ki 5:1, 9:10-14 (dominion); 1 Ki 12:29 (Judah, Israel rings); 2 Ki 23:8 (Israel core). Each read on disk.
- N3: `aram-core-after-hazael` keeps the end 746 BCE; the notes already say the year is not supported (2 Ki 16:9 puts the fall of Damascus within Ahaz's reign without a year). Left as flagged.
