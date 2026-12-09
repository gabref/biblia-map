# Codex review fixes, letter B (groups g4, g5a, g5b)

Counts: g4 79 findings (fixed 72, skipped 6, rejected 1); g5a 48 (fixed 47, rejected 1); g5b 41 (fixed 36, skipped 5, cross-noted only).
Every fix was checked against the verse text on disk; Insight pages were opened (WebFetch) before they were cited. Estimates were refreshed with the estimator.

## Merged (kept <- deleted)
- jozacar <- zabad-son-of-shimeath (it-2 "Iozacar": also called Zabad)
- jehozabad-son-of-shomer <- jehozabad-son-of-shimrith (it-2 "Iozabad": son of Shimrith and Somer; both parents linked)
- absalom <- abishalom (it-1 "Absalom": apparently called Abishalom, 1 Ki 15:2)
- chileab <- daniel-son-of-david (Watch Tower Index: "also called Chileab")
- shallum-son-of-zadok <- meshullam-son-of-zadok (it-2 "Sallum" no. 7)
- jehozadak-son-of-seraiah <- jehozadak-father-high-priest (it-2 "Iozadac"; 607 BCE exile period added; Jeshua's stale ancestors link dropped)
- abiasaph <- ebiasaph (it-1 "Abiasaf", "apparently"; the 1 Chr 6:23 Elkanah link not carried over)
- tohu <- nahath-son-of-zophai (it-2 "Naat", "seems")
- ner <- ner-son-of-jeiel (it-1 "Chis" nos. 2-3)
- shomer-son-of-heber <- shemer-father-of-ahi (it-2 "Semer" no. 1)
- muppim <- shephuphan (it-2 "Suppim" no. 1; parent Bela, Benjamin ancestor)
- gera-son-of-benjamin takes the Gera of 1 Chr 8:3 (it-1 "Ghera" no. 1); gera-son-of-bela keeps only the 8:5 Gera

## Deleted (not a man; Insight says town, family or household)
tekoa-son-of-ashhur, ziph-son-of-mesha, madmannah (towns, founders noted on ashhur, mesha-son-of-caleb, shaaph-son-of-caleb), menuhoth (family; note on shobal-son-of-hur), rechab-ancestor-house-rechab (household; note on hammath), hushim-sons-of-aher (plural family; note on aher). Checklist cells cleared.

## Renamed (old -> new)
hodiah-husband-of-naham -> hodiah-husband-of-nahams-sister; asaiah-merarite-levite-chief -> asaiah-son-of-haggiah; adaiah-father-of-ethni -> adaiah-father-of-zerah; malchijah-father-of-michael -> malchijah-father-of-baaseiah; michael-father-of-baaseiah -> michael-son-of-baaseiah; abdi-father-of-kish -> abdi-father-of-kishi; ulam-son-of-sheresh -> ulam-father-of-bedan (parent removed); zedekiah-son-of-jehoiakim -> zedekiah-son-of-jeconiah (it-2 "Sedechia" no. 5 makes him Jeconiah's son).
New entries: nergal-sharezer-samgar (split from nergal-sharezer, now the Rabmag), gazez-son-of-ephah.

## Checklist rows changed
people.csv: 21 cells repointed or cleared (see the lists above; python3 remap-checklists.py).

## g4 (04-divided-kingdom b12-b16, 04-divided-kingdom.toml, 04-prophets*)
- Fixed: hiel, abiram-firstborn-hiel, segub-son-of-hiel (period at Jericho); jozacar, jehozabad (merges); arieh; urijah-priest-built-altar (Isa 8:2, Insight groups both); eliakim-son-of-hilkiah, joah-son-of-asaph, shallum-husband-of-huldah (stale notes); tikvah, jeremiah-of-libnah, pedaiah-father-of-zebidah, kareah, nethaniah, tanhumeth, abihail-daughter-of-eliab, jerimoth-son-of-david, uriel, zichri-father-of-amasiah (manual relative-only periods removed, notes fixed); elnathan-father-of-nehushta and elnathan-son-of-achbor (probable identity, cross-noted, not merged); nebuzaradan (Jerusalem place, 602 vs 603 explained); zephaniah-second-priest (Riblah region); jaazaniah-son-of-maacathite, azariah-son-of-hoshaiah (alias Jezaniah, probable identity cross-noted); azariah-son-of-jeroham, azariah-priest-opposed-uzziah (26:20 rank), azariah-chief-of-ephraim, berechiah, jehizkiah, amasa (Samaria), azariah-son-of-jehallelel, joel-son-azariah-kohathite (count), eden, jeuel, shimri, mattaniah, zechariah-son-of-asaph, jehiel, shimei-son-of-heman (ancestors links), azariah-chief-priest-hezekiah, shimei-brother-of-conaniah, kore, joah-son-of-joahaz, elasah, gemariah-son-of-shaphan (parent shaphan, it-2 "Safan"), jaazaniah-son-of-jeremiah (Rechabite ancestor), jehucal (alias), gedaliah-son-of-pashhur and shephatiah (38:4 princes), nergal-sharezer (split), maacah-mother-of-abijam (Uriel father, Absalom ancestor, aliases), absalom, jeroboam (arithmetic 997 - 22 + 1 = 976), shear-jashub, maher-shalal-hash-baz, zechariah-son-of-jeberechiah, pashhur-son-of-malchijah, gomer-daughter-of-diblaim, jezreel-son-of-hosea, lo-ruhamah, lo-ammi (Gomer sole parent of the last two), elijah (Gilead origin; message to Judah as separate period), elisha and gehazi (c. 923 - c. 857), iddo-visionary-wrote-about, azariah-son-of-oded, zechariah-son-of-jehoiada, oded-prophet-jehovah-samaria (761-759), huldah, gedaliah-son-of-ahikam (607 BCE appointment credited to Insight).
- Skipped (chronology chart rows could not be read reliably from the page text): ahaz-king-of-judah, ahaziah-king-of-israel, jehoram-king-of-israel, jehoash-king-of-israel, pekahiah, pekah.
- Rejected: athaliah-queen-of-judah. The mother link to Jezebel is not unsupported: the period note already cites it-1 "Athaliah", which names Jezebel as her mother (verses give only "Ahab's daughter").

## g5a (04-divided-kingdom b45-b49)
All fixed except: gedor-son-of-jered rejected as a removal: it-1 "Ghedor" treats him as a man, son of Jered (entry 3), with the founder reading as one view; kept with both readings in the note. Others: ethan/ethan-son-of-zerah, heman/heman-son-of-zerah (1 Ki 4:31 moved), caleb (Chelubai alias), nethanel/raddai/ozem (2 Sam 5:4 added to the birth basis), segub-son-of-hezron and jair-son-of-manasseh (Segub parent, Manasseh ancestor), gazez, hur/uri, haroeh/reaiah (cross-note), eliphelet (Elpelet alias), zedekiah, shealtiel, pedaiah, zerubbabel (parent Pedaiah; two redundant ancestors links dropped), bithiah children (Mered parent), hodiah, jokim/joash/saraph/jashubi-lehem (ancestors of Shelah), beerah, jeiel/zechariah/bela of Reuben (Gadite period removed), twelve Gadites (two separate windows), amariah/ahitub, abiasaph, ahimoth/amasai, zuph/elkanah, tohu, renames, asaph/berechiah.

## g5b (04-divided-kingdom b50-b54)
- Fixed: hushim (removed), ulam, ahian/likhi/aniam (ordinal), birzaith (ancestor only), shomer/shemer, gera, muppim/shephuphan, maacah/jeiel spouses, ner, abinadab (death at Gilboa 1078), eshek (Saul ancestor), fifteen 455-443 BCE periods removed (uthai, asaiah, jeuel, ibneiah, elah, meshullam-son-of-shephatiah, jehoiarib, jedaiah-priest, jachin-priest-of-1-chr-9, maasai, bakbakkar, heresh, galal, berechiah-son-of-asa, ahiman), jeduthun (Gibeon scene vs later service), meshullam-father-of-sallu, jeroham (ancestor Pashhur), mica-son-of-zichri, zabdiel/josheb-basshebeth, jehohanan, shimrith, micah-father-of-abdon, abihail-father-of-esther, hammedatha.
- Skipped (cross-noted only): obadiah-son-of-shemaiah with abda-son-of-shammua (kept entry in 05-exile-and-return-b31, another fixer's file; it-1 "Abda" no. 2 says Abda must be Obadiah, so the PM may merge into abda); zichri-ancestor-mica-levite with zaccur-son-of-asaph (kept entry in 03-united-kingdom-b09; it-2 "Mica" no. 3 gives Zabdi and Zaccur as names of Zicri; aliases added); malchijah-priest-father-pashhur with malchijah-father-pashhur-sent (Insight groups them without stating it); pashhur-father-of-jeroham with pashhur-son-of-malchijah (Insight leaves open); jeiel-father-of-gibeon with abiel (Insight "reason to believe"; probable, not merged).

## Edits outside my files (minimal)
jair-son-of-manasseh (02-exodus-and-judges-b03), josheb-basshebeth (03-united-kingdom-b06), zaccur-son-of-asaph (03-united-kingdom-b09), ethan/heman/asaph (03-united-kingdom), zerubbabel and jeshua-son-of-jozadak (05-exile-and-return), 05-exile-and-return-b55 (jehozadak-father-high-priest deleted), 07-cleanup-b57 (two duplicates deleted), abiel/zuph/tohu/ahitub (02-exodus-and-judges-b43/b44), gera-son-of-benjamin and muppim (01-patriarchs-b42), azariah-son-of-hoshaiah (05-exile-and-return-b18).
