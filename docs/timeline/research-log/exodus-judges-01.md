# Research batch exodus-judges-01: Moses to the end of the Judges

Branch work: worktree brought to `feat/timeline-build`; `check --strict` ends at 0 errors, 0 warnings.
Everything is `review = pending`. `importance` is my editorial judgment (`major` only for Moses, Aaron,
Joshua, Samson, Ruth, Boaz, the Exodus, the wilderness years, the fall of Jericho).

## Counts

| Kind | Added | Changed (seed entries, ids and values kept) |
| --- | --- | --- |
| People | 49 | 5 (moses, joshua, deborah, gideon, samuel: sex, roles, parents, relations, sources, notes added) |
| Events | 42 | 5 (exodus, law-covenant, wilderness-wandering, entry-into-canaan, period-of-judges) |
| Places | 10 (`places/exodus-judges.toml`) | 0 |
| Lineages | 2 (`lineages/exodus-judges.toml`) | 0 |

Where I stopped. People left out: the Levite clan lists of Ex 6 and Num 3 beyond Moses' own line, the other
spies, Korah, Dathan and Abiram, Zelophehad's daughters, Bezalel and Oholiab, Hur, Rahab, Achan, Jabin of
Hazor (Joshua 11), the five kings of Midian, Cushan-rishathaim, Micah, the Levite and his concubine, Peninnah,
Ichabod, the fathers of several judges (Kenaz, Abinoam, Puah, Gilead, Hillel, Anath, Zippor, Beor), and
Pharaoh (unnamed in the text, no entry made). Events left out: the first Passover details, manna, Marah,
Taberah, the camp itinerary, the Jordan altar, Ai, Gibeon and the sun, the northern campaign, Joshua's
farewell and the Shechem covenant, Judg 1-2 (introduction), Judg 17-21 (Micah, Dan, the Levite's
concubine, the war on Benjamin), Samson's marriage, Delilah and Lehi episodes, Jephthah's vow, the
call of Samuel (1 Sam 3), the Ark among the Philistines (1 Sam 5-6).

## Judges chronology: how I bounded it

Opened and read: it-1 "Chronology", it-2 "Judge", it-2 "Judges, Book of", and the article of each judge.
Findings:

* it-1 "Chronology" counts the Judges as one block of 356 years from 1473 to 1117 BCE, "by deduction"
  (479 years from the Exodus to the temple foundation in 1034, minus the known periods). It says the stated
  lengths of the Judges would add to 410 years, so some overlapped. It dates no individual judge.
* The only individual year in any article opened is Jephthah's start, about 1173 BCE (it-2 "Jephthah").
* it-2 "Judge", "Judges, Book of" and the articles on Gideon, Samson, Deborah, Ehud, Othniel, Tola, Jair,
  Abdon, Abimelech, Jabin, Sisera give lengths but no BCE year.

What I wrote: every judge event is a `between` window `1467 BCE - 1117 BCE`, `confidence = "low"`, with the
verse lengths in `notes`. The lower bound 1467 is the land division (Caleb's 45 years, Josh 14:10; it-1
"Chronology" ends the initial conquest about 1467), the judges come after Joshua's death (Judg 1:1); the
upper bound is Saul in 1117 (it-1 "Chronology"). Jephthah is `c. 1173 - c. 1167 BCE`, medium (start stated,
end = start + 6 years of Judg 12:7). Ibzan, Elon, Abdon and Samson are windowed `1167 - 1117 BCE` because the
text puts them after Jephthah ("after him", Judg 12:8, 12:11, 12:13; Samson follows in Judg 13), but this is
text order only, which it-1 "Chronology" warns need not mean strict succession; low. I did not build any
year-by-year chain; the Ruth events use the only phrase an opened page gives (it-1 "Boaz": "about the 14th
century BCE").

## Facts added

Abbreviations: V = verse text on disk; it-1/it-2 = *Insight*, article opened at the link in the entry's
`sources`. H/M/L = high/medium/low.

### People

| Entry | Field | Value | Basis | Conf |
| --- | --- | --- | --- | --- |
| moses | born (seed) | 1593 BCE | it-2 "Moses" states it | M entry |
| moses | died (seed) | 1473 BCE | derived 1593 − 120 (Deut 34:7); the article does not state the death year | M |
| moses | parents, spouses, siblings, sex, roles | Amram, Jochebed; Zipporah; Aaron, Miriam; male, prophet | V Ex 6:20, 2:21; Num 26:59; it-2 "Moses" | M |
| joshua | aliases, relation, sources | Hoshea; successor of Moses | V Num 13:8,16; 27:18-23; Josh 24:29 | M |
| joshua | born c. 1560, died c. 1450 (seed) | unchanged | no source opened supports them (it-2 "Joshua": no birth or death year) | note added |
| deborah | roles, sex, relation | judge, prophet; companion of Barak | V Judg 4:4-6; it-1 "Deborah" | M |
| gideon | aliases, roles | Jerubbaal; judge | V Judg 6:1; 8:28-32; 9:5; it-1 "Gideon" | M |
| samuel | parents, roles, sex | Elkanah, Hannah; judge, prophet | V 1 Sam 1:1-3, 1:20, 7:15-16; it-2 "Samuel" | M |
| samuel | born c. 1180, died before 1078 (seed) | unchanged | it-2 "Samuel" gives no BCE year for either | note added |
| kohath | parents | levi-son-of-jacob | V Gen 46:11; Ex 6:16-18 | H |
| amram-son-of-kohath | parents, spouse | Kohath; Jochebed | V Ex 6:18,20 | H |
| jochebed | parents, spouse | Levi; Amram | V Num 26:59; Ex 6:20 | H |
| aaron | born | 1597 BCE | it-1 "Aaron" (also it-1 "Exodus") | H |
| aaron | died | 1474 BCE | it-1 "Aaron"; V Num 33:38-39 (40th year, aged 123) | H |
| aaron | parents, spouse, roles | Amram, Jochebed; Elisheba; priest | V Ex 6:20,23 | H |
| miriam-sister-of-moses | died | c. 1474 BCE | V Num 20:1 (Kadesh, first month, year not stated); it-2 "Miriam": shortly before Aaron | L |
| miriam-sister-of-moses | parents, role | Amram, Jochebed; prophet | V Num 26:59; Ex 15:20 | H |
| zipporah | parents, spouse | Jethro; Moses | V Ex 2:21; 18:2 | H |
| jethro | role, alias | priest; Reuel | V Ex 2:16,18; 18:1; it-2 "Jethro" | H |
| elisheba | parents, spouse, sibling | Amminadab; Aaron; Nahshon | V Ex 6:23 | H |
| eleazar-son-of-aaron | parents, role, period | Aaron, Elisheba; priest, from 1474 BCE | V Ex 6:23; Num 20:28; Josh 24:33; it-1 "Eleazar" | M; end bound L |
| phinehas-son-of-eleazar | parent, role | Eleazar; priest | V Ex 6:25; Num 25:7-13; Judg 20:28; it-2 "Phinehas" | H; period L |
| caleb-son-of-jephunneh | born | c. 1552 BCE | derived: 40 at spying (Josh 14:7), spying c. 1512 | M |
| caleb-son-of-jephunneh | relation, periods | companion of Joshua; Hebron from c. 1467 | V Num 13:6; Josh 14:6-15; it-1 "Caleb" | M/L |
| balak, balaam, sihon, og | roles, periods | windows 1474-1473 BCE | V Num 21-22, 31:8; Deut 1:3-4, 3:1-3; it-2 "Sihon"; it-1 "Balaam" | L |
| othniel | relation to Caleb | nephew | V Judg 3:9 (younger brother of Caleb); it-2 "Othniel" reads nephew | M |
| ehud-son-of-gera, shamgar, barak, jael, abimelech-son-of-gideon, jotham-son-of-gideon, tola-son-of-puah, jair-the-gileadite, jephthah, ibzan, elon-the-zebulunite, abdon-son-of-hillel, samson, manoah, delilah | judges' lengths in notes; periods | windows (see above), Jephthah c. 1173-c. 1167 | V Judg 3-16; it-1/it-2 articles named in each `sources` | L (Jephthah M) |
| eglon-king-of-moab, jabin-king-of-canaan, sisera-canaanite-army-chief | roles, periods | 18 and 20 years of oppression in notes | V Judg 3:12-14; 4:2-3, 4:17-21; it-1 "Eglon", "Jabin"; it-2 "Sisera" | L |
| eli | died | before 1137 BCE | inferred: 1 Sam 6:1 + 7:2 (20 years) + it-1 "Chronology" Saul 1117; Eli judged 40 yrs, died at 98 (V 1 Sam 4:15-18) | L |
| hophni, phinehas-son-of-eli | parent, died | Eli; before 1137 BCE | V 1 Sam 1:3; 4:11,17 | L |
| elkanah-father-of-samuel, hannah | spouses, periods | before 1137 BCE | V 1 Sam 1:1-3, 1:20, 2:11; it-1 "Hannah"; it-2 "Samuel" | L |
| elimelech, naomi, ruth, boaz, obed-son-of-boaz | ties and windows | 1400-1301 BCE | V Ruth 1:1-4, 4:9-22; it-1 "Boaz" ("about the 14th century BCE"); it-2 "Ruth", "Ruth, Book of" | ties H, dates L |
| hezron-son-of-perez, ram-son-of-hezron, amminadab-father-of-elisheba, nahshon, salmon | parents and windows | see notes | V Ruth 4:18-21; Gen 46:12; Ex 6:23; Num 1:7 | ties H, dates L |

### Events

| Entry | When | Basis | Conf |
| --- | --- | --- | --- |
| birth-of-moses | 1593 BCE | it-2 "Moses" | H |
| moses-flees-to-midian | 1553 BCE | it-2 "Jethro" (1553); it-2 "Moses" (about 40) | H |
| burning-bush | c. 1513 BCE | Acts 7:30 (after 40 years) from 1553 | M |
| ten-plagues | 1514-1513 BCE | window ending at Ex 12:29-31; length not given | L |
| passover-instituted | 1513 BCE | Ex 12; year of the Exodus | M |
| exodus (seed) | 1513 BCE | it-1 "Chronology", it-1 "Exodus", Ex 12:40-41 | H |
| crossing-of-red-sea | 1513 BCE | Ex 14, Exodus year | M |
| amalek-defeated-at-rephidim | 1513 BCE | it-2 "Joshua" | H |
| jethro-visits-moses | 1513 BCE | Ex 18 before Ex 19:1 | M |
| law-covenant (seed) | 1513 BCE | Ex 19:1 third month | M |
| golden-calf | 1513-1512 BCE | between Ex 19:1 and Ex 40:17 | M |
| tabernacle-set-up | 1512 BCE | Ex 40:17 | M |
| aaron-and-sons-installed | 1512 BCE | after Ex 40:17, Lev 9:1, before Num 1:1 | M |
| census-at-sinai | 1512 BCE | Num 1:1 | M |
| departure-from-sinai | 1512 BCE | Num 10:11 | M |
| wilderness-wandering (seed) | 1513-1473 BCE | it-1 "Chronology" (almost exactly 40 years); Num 14:33-34 | H |
| twelve-spies-sent-into-canaan | c. 1512 BCE | derived: Caleb 85 at 1467, 45 years (Josh 14:10) | M |
| korah-rebellion | 1512-1474 BCE | window within the 38 years (Num 14:33-34) | L |
| meribah-moses-aaron-sin | c. 1474 BCE | Num 20:1 year not stated; order of Num 20-33 | L |
| death-of-aaron | 1474 BCE | it-1 "Aaron"; Num 33:38 | H |
| sihon-and-og-defeated | 1474-1473 BCE | Deut 1:3-4 (40th year) | M |
| balaam-and-balak, war-against-midian | 1474-1473 BCE | order of Numbers; Num 31:2 | L |
| moses-farewell-addresses | 1473 BCE | Deut 1:3 (11th month of 40th year) | M |
| death-of-moses | 1473 BCE | 1593 − 120; Deut 34:7-8 | M |
| entry-into-canaan (seed) | 1473 BCE | it-1 "Chronology"; Josh 4:19 | H |
| fall-of-jericho | 1473 BCE; alternative c. 1400 BCE (secular) | it-1 "Exodus", it-2 "Jericho"; the 1400 date is Garstang's as reported in it-2 "Jericho", which says others read the evidence differently | H |
| conquest-of-canaan (new id) | 1473-1467 BCE | it-2 "Joshua" (about six years); it-1 "Chronology" (initial conquest ends about 1467) | M |
| land-divided-caleb-hebron | c. 1467 BCE | Josh 14:10 arithmetic; it-1 "Chronology" | M |
| death-of-joshua | after 1467 BCE | Josh 24:29; no year in any article opened | L |
| period-of-judges (seed) | c. 1450-1117 BCE kept; alternative 1473-1117 BCE (jw) | it-1 "Chronology" 356 years | L |
| othniel-delivers-israel, ehud-kills-eglon, shamgar-strikes-philistines, deborah-and-barak, gideon-defeats-midian, abimelech-king-at-shechem, tola-and-jair | 1467-1117 BCE windows | lengths from V Judg 3:8,11,14,30; 4:3; 5:31; 6:1; 8:28; 9:22; 10:2-3 | L |
| jephthah-defeats-ammon | c. 1173-c. 1167 BCE | it-2 "Jephthah" (start); Judg 12:7 | M |
| ibzan-elon-abdon, birth-of-samson, death-of-samson | 1167-1117 BCE | text order; V Judg 12:9,11,14; 13:1; 15:20; 16:31 | L |
| elimelech-family-to-moab, boaz-marries-ruth | 1400-1301 BCE | it-1 "Boaz" | L |
| hannah-prays-samuel-born, ark-captured-eli-dies | before 1137 BCE | inference described under eli | L |
| ark-at-kiriath-jearim-mizpah-victory | before 1117 BCE | order of 1 Sam 7-8 | L |

### Places (new, `places/exodus-judges.toml`)

hazor, mount-tabor, gaza, zorah, heshbon: coordinates from the Wikipedia coordinates API (opened), `medium`,
site identification is the plain one; hazor and heshbon carry it-1 "Jabin" and it-2 "Sihon" for the verse
facts. plains-of-moab, mount-hor, gilgal, ophrah, mizpah-in-benjamin: verses only, **no coordinates**
(no identification opened), `low` for the last four. Regions are the nearest existing lane (gaza and zorah
in `judah`, gilgal in `judah` as Jericho's lane, mount-hor in `transjordan` as a placeholder for Edom's border).

### Lineages (new)

levi-to-moses (Levi, Kohath, Amram, Moses; V Ex 6:16-20; H) and judah-to-obed (Perez, Hezron, Ram, Amminadab,
Nahshon, Salmon, Boaz, Obed; V Ruth 4:18-22, Gen 46:12; H).

## Could not place

* A BCE year for any judge except Jephthah, and for Shamgar, Ibzan, Elon, Abdon, Samson, Eli and Samuel:
  no opened page states one.
* Samuel's birth and death years (seeds kept, no source), Joshua's birth and death (seeds kept).
* Moses' death year is derived, not stated in it-2 "Moses" (the reader's summary said the article gives
  1473 only for the announcement of Joshua as successor).
* Exact sites of Mount Hor, Gilgal, Ophrah, Mizpah: not identified in any page opened.
* The Insight articles "Balak", "Hazor", "Jochebed" and "Zipporah" were not opened; nothing in the data
  rests on them. No Insight article was found by exact title for Elon, Ibzan, Shamgar, Barak, Delilah, Manoah (not found in
  searches by exact title).
* Verse counts: I read the verses on disk for every verse I cite; two Insight statements I could not
  confirm in the article (the reader said they were absent): Samson's 40 years of Philistine rule (taken
  from Judg 13:1 instead) and Gaza as the place of his death (not stated; no place assigned).

## Disagreements between sources

* Aaron: it-1 "Aaron" says 1597 BCE and about three years older than Moses; it-2 "Moses" says 1593 BCE
  (four years). Ex 7:7 (83 vs 80) gives three. Both articles are quoted as given; not reconciled.
* Judges: seed `period-of-judges` starts c. 1450 BCE, it-1 "Chronology" counts from 1473 BCE; kept both,
  the second as an alternative. Seed person windows for Deborah and Gideon start at 1450 while my new
  windows start at 1467; the seed values were not changed.
* Elkanah: 1 Sam 1:1 calls him an Ephraimite; it-2 "Samuel" and it-1 "Hannah" call him a Levite (Kohathite).
  No ancestry tie is written, both readings are in the notes.
* Jericho: 1473 BCE (it-1 "Exodus", it-2 "Jericho") against c. 1400 BCE (Garstang, as reported in it-2
  "Jericho"); added as alternative.
* The 300 years of Judg 11:26 versus the 356-year block: it-2 "Jephthah" gives 1173; it-1 "Chronology" does
  not discuss Judg 11:26. Not reconciled here.

## Needs outside my files

* `people/03-united-kingdom.toml`: `jesse` has no `parents`; adding `parents = ["obed-son-of-boaz"]` would let
  the `judah-to-obed` line run to Jesse.
* New ids not in a checklist: events `conquest-of-canaan`, `shamgar-strikes-philistines` (the checklist's
  `shamgar` event id collides with the person); person `eglon-king-of-moab` (the checklist's `eglon` is a
  person but I kept the qualified id so it cannot be mistaken for the Canaanite city); places `gilgal`,
  `hazor`, `mount-tabor`, `gaza`, `zorah`, `heshbon`, `plains-of-moab`, `mount-hor`, `ophrah`,
  `mizpah-in-benjamin`.
* A region for Edom or the Philistine coast, which would replace the placeholder lanes above (regions need
  the owner's decision).
* `places/places.toml` has `jericho` in region `judah`; Joshua's Jericho is in the lane of Jericho there,
  so `gilgal` follows it.

## Review 2026-12-05

Independent review applied. Pages opened: it-2 "Judges, Book of", it-1 "Chronology", it-1 "Caleb", it-2 "Jephthah",
it-2 "Moses", it-2 "Miriam", it-1 "Aaron", it-1 "Boaz"; verses read on disk: Josh 18:21-26, Ruth 4:17 and 4:22,
Judg 16:21-30, Ex 2:4-8, Ex 7:7, Num 10:11.

1. joshua: died now `after 1467 BCE`, low (Josh 14, alive at the land division); born c. 1560 kept as `unverified` with a note (loose bound: about 1577); old c. 1450 kept in `notes` as an earlier unsourced value; periods adjusted. Opened: Josh 14, 24:29 on disk, it-2 "Joshua" (earlier).
2. samuel: `born` removed (the data model allows it); the c. 1180 value is in `notes`; period start opened to `{ to = "before 1078 BCE" }`; the event `hannah-prays-samuel-born` note updated.
3. period-of-judges: start is 1473 BCE (it-1 "Chronology", 356 years); the page calls the figure a deduction, so it stays low and says so; c. 1450 moved to `notes`; alternative removed. Deborah and Gideon windows now start at 1467.
4. Judges windows: it-2 "Judges, Book of" says the main account (Judg 3:7-16) is basically in chronological order, so Othniel, Ehud, Shamgar, Deborah, Barak, Gideon, Abimelech, Jotham, Tola, Jair, Jael, Sisera, Eglon, Jabin and their events are now 1467 - 1173 BCE (the end is c. 1173, Jephthah, it-2 "Jephthah"; a `between` window takes no `c.`, so it is written 1173), low, each note says "a bound, not a length". Opened: it-2 "Judges, Book of", it-2 "Jephthah".
5. abimelech `role` is now `reigned`; "this judge" sentences reworded for Jael, Jotham, Sisera, Eglon, Jabin (and Phinehas son of Eleazar).
6. death-of-samson: retitled "Death of Samson"; `delilah` removed from its `people`. Read Judg 16:21-30: the town of the house is not named.
7. mizpah-in-benjamin: Josh 18:21-26 (read) lists Mizpeh among Benjamin's cities; cited, but the identification with Samuel's Mizpah stays low; `mizpah-of-gedaliah` noted as possibly the same town, kept apart. Placeholder-region sentences added to ophrah, mizpah-in-benjamin, plains-of-moab.
8. Obed and the two Ruth events: one sentence each on the 1400-1301 window not fitting David's 1107 by two generations. Opened: it-1 "Boaz" (only "about the 14th century" for Boaz; no date for Obed, Jesse or David).
9. jesse (people/03-united-kingdom.toml): `parents = ["obed-son-of-boaz"]` added and Ruth 4:17, 22 added to its sources (verses read). The lineage note in lineages/exodus-judges.toml now says so.
10. aaron: note now gives Ex 7:7 (83 and 80; 1513 + 83 = 1596), it-1 "Aaron" 1597 and "three years" apart: one year off. Value unchanged.
11. miriam: note corrected. it-2 "Moses" does say "some years older" (comparison unnamed); it-2 "Miriam" states no age relation; Ex 2:4-8 cited and the age relation marked as inferred.
12. moses `born`: table form, `high`, source it-2 "Moses" (page states 1593); death year stays medium.
13. jephthah: period now medium, the whole-period-of-the-Judges sentence removed.
14. twelve-spies / land-divided-caleb-hebron: no longer cite each other. 1467 rests on it-1 "Caleb" (declaration six years after 1473) and it-1 "Chronology" (conquest ends about 1467); 1512 is derived (1467 + 45) and agrees with Num 10:11. Opened both pages. Neither states the year 1467 or 1512 outright.
15. Ibzan, Elon, Abdon, Samson: the "warns" wording removed; the no-overlap succession is called the batch's own inference, with it-2 "Judges, Book of" cited for the order of the main account (Ibzan's period and the event `ibzan-elon-abdon`).
16. jethro: alias "Reuèl" removed.
17. conquest-of-canaan: it-1 "Chronology" does state 1918 BCE (the 450 years "would seem" to start with the birth of Isaac and end about 1467), so the phrase is kept, now hedged and naming Isaac.

### For the owner

* Candidates to leave undated, since the windows are bounds and not lengths: events `othniel-delivers-israel`, `ehud-kills-eglon`, `shamgar-strikes-philistines`, `deborah-and-barak`, `gideon-defeats-midian`, `abimelech-king-at-shechem`, `tola-and-jair`, and the matching periods of Othniel, Ehud, Shamgar, Deborah, Barak, Gideon, Abimelech, Tola, Jair, Jael, Jotham, Sisera, Eglon, Jabin. Also the windows of Ibzan, Elon, Abdon and Samson (1167-1117), which rest on the batch's own inference of strict succession.
* Joshua: born c. 1560 BCE is an old value with no source (`unverified`); his death after 1467 BCE is only a lower bound.
* Samuel: no birth year any more; the old c. 1180 BCE had no source and contradicted the batch's own events.
* Obed, Boaz, Ruth, Naomi, Elimelech: the 1400-1301 BCE window comes from a loose "about the 14th century" for Boaz and does not fit David's 1107 BCE; leaving them undated is an option.
* Aaron: 1597 BCE (it-1 "Aaron") is one year off Ex 7:7 (1596); kept as the page states it.
