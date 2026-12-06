# Codex review fixes, fixer C (groups g6, g7, g8)

Branch `data/codex-fix-c`. Findings files: codex-people-g6/g7/g8.final.md. Every changed entry keeps `review = "pending"`. Sources cited were opened this session (it-1/it-2 articles on wol.jw.org, NWT study notes on Mark 3, John 12 and Luke 3).

Counts (129 findings): fixed 123, skipped 5, rejected 1.

## Merged (kept id <- retired id)
- seraiah-returned-zerubbabel <- azariah-returned-zerubbabel (it-2 “Seraia”, parallel list)
- reelaiah <- raamiah; mispar <- mispereth; rehum-returned-zerubbabel <- nehum (it-2 “Reelaia”, “Mispar”, “Reum”)
- bani-levite-explained-law <- bani-levite-prayed-fast (it-1 “Bani” entry 8; second Bani of 9:4 stays separate)
- jeshua-levite-explained-law <- jeshua-levite-prayed-fast (it-1 “Iesua” entry 7)
- sherebiah-levite-explained-law <- sherebiah-levite-prayed-fast (it-2 “Serebia” entry 3; sealed-agreement and chief entries cross-noted, not merged)
- hodiah-levite-explained-law <- hodiah-levite-prayed-fast (it-1 “Hodiah”, “evidently”; identity noted as probable)
- kadmiel <- kadmiel-levite-returned-zerubbabel; kadmiel-levite-prayed-fast <- kadmiel-levite-sealed-agreement (it-2 “Kadmiel”: 537/536 man vs later house representative)
- jehozadak-son-of-seraiah <- jehozadak-father-high-priest (it-2 “Iozadac”)
- jaazaniah-son-of-maacathite <- azariah-son-of-hoshaiah (it-1 “Iezania”, “Azaria” entry 20)
- obadiah-son-of-shemaiah <- abda-son-of-shammua (it-1 “Abda” entry 2)
- mary-mother-of-james-and-joses <- mary-wife-of-clopas (it-2 “Maria” entry 4)
- james-son-of-alphaeus <- james-the-less (NWT study note Mark 3:18, “evidently”)
- mahath-son-of-amasai-hezekiah <- mahath-commissioner-hezekiah (it-2 “Maat” entry 2, “evidently”)
- jozacar <- zabad-son-of-shimeath (it-2 “Iozacar”); jehozabad-son-of-shomer <- jehozabad-son-of-shimrith (it-2 “Iozabad” entry 3)

Checklist rows repointed (data/checklists/people.csv): azariah-returned-zerubbabel, mispereth, nehum, raamiah, azariah-son-of-hoshaiah, jehozadak-father-high-priest, abda-son-of-shammua, james-the-less, mary-wife-of-clopas, mahath-commissioner-hezekiah, zabad-son-of-shimeath, jehozabad-son-of-shimrith, plus the 67 renames below.

## Renamed ids (old -> new; all references and checklist rows repointed)
- zechariah-son-of-shecaniah -> zechariah-of-parosh; uthai-son-of-bigvai -> uthai-of-bigvai
- b27/b28 house-based ids: every `X-son-of-<house>` (harim, pashhur, parosh, elam, zattu, bebai, bani, pahath-moab, hashum, nebo, immer, jeshua, binnui) -> `X-of-<house>`; malchijah-son-parosh-married -> malchijah-of-parosh-married; malchijah-another-son-parosh -> malchijah-another-of-parosh; malchijah-son-harim-married -> malchijah-of-harim-married. Genuine patronymics kept (shecaniah-son-of-jehiel, jehohanan-son-of-eliashib, jonathan-son-of-asahel). 65 ids in b27/b28; full list in the commit diff.

## g6
critical: jehohanan-son-of-tobiah fixed (Meshullam of Neh 6:18 is the wall builder; refs added); jaazaniah-son-of-azzur fixed (stale statements removed); ashpenaz fixed (only 1:3 names him); eliezer-leader-sent-iddo fixed (15 copies of the Ahava note corrected: the 3 days are the camp, left on day 12); mordecai fixed (deportation left open); tobiah-ammonite-official-opposed fixed (it-2 “Tobia” entry 2 read; article does not call him Ammonite).
important: sheshbazzar SKIPPED (Insight “appears more likely”: probable, cross-noted on both entries); shethar-bozenai fixed (place Jerusalem, jurisdiction Beyond the River); bani, hodiah, jeshua, azariah/seraiah, raamiah, mispereth, nehum, kadmiel merged (see above); jaazaniah-son-of-shaphan fixed (parent shaphan, noted probable: it-2 “Safan” lists him among the sons without stating it outright); hen SKIPPED (it-1 “Hen”: “probably” Josiah; cross-noted); daniel-sons-ithamar-returned, gershom-sons-phinehas-returned, sherebiah fixed (ancestors links); jehohanan-son-of-eliashib fixed (period removed); cyrus fixed (names “Cyrus (the Great)”, “Ciro (il Grande)”; death year sourced to it-1 “Ciro”); zerubbabel fixed (parent Pedaiah, Shealtiel as probable legal parent, redundant ancestors dropped); jeshua-son-of-jozadak fixed (merged father); seraiah-chief-priest fixed (parent azariah-son-of-hilkiah); tattenai fixed (place Jerusalem).
minor: shebaniah, harbona (Esth 7:9 added), shaashgaz (sex), bigthan (Esth 6:2, aliases), azariah-son-of-hoshaiah, pelatiah, heldai (aliases Helem/Elem, it-1 “Elem”), josiah, zechariah-son-of-shecaniah, shemaiah-of-adonikam, uthai, jonathan-son-of-asahel (4 men: objections anchored to the gathering), eliezer-son-of-jeshua and the b27/b28 `son-of` ids, azarel and 3 sibling notes, binnui-son-of-henadad (qualified), ezekiel, cyrus, zechariah (520 − 2 = 518), esther: all fixed.

## g7
critical: meshullam-priest-sealed-agreement fixed (two houses, two Meshullams); sallai-benjamite-lived-jerusalem fixed (house Sallai, head Kallai); igdaliah fixed (title is Hanan’s; it-1 “Hanan” entry 4); heli fixed (Joseph’s father-in-law per NWT note Luke 3:23; Mary linked to Heli, low confidence; no second father for Joseph); neri fixed (possible son-in-law reading, no biological link).
important/minor: athaiah, maaseiah-son-of-baruch, amashsai, uzzi-son-of-bani, pethahiah-son-of-meshezabel, zechariah-son-of-jonathan, hattush-sons-david-returned (ancestors links); abda merged; sherebiah-levite-explained-law, jeshua-levite-prayed-fast, bani-levite-prayed-fast, kadmiel-levite-prayed-fast, kadmiel-levite-returned-zerubbabel merged; shabbethai-levite-explained-law SKIPPED (it-2 “Shabbethai”: tentative; cross-noted); mijamin-priest-sealed-agreement SKIPPED (it-2 “Miamin”: “pare corrisponda”; cross-noted); zechariah-head-of-iddo SKIPPED (it-2 “Zaccaria” implies, does not state; cross-noted both ways); joiakim, pethahiah-levite-prayed-fast (possible match), anathoth-head-sealed-agreement, seraiah-son-of-hilkiah (1 Chr 9:11, Azariah alias, ancestors meshullam-son-of-zadok, office), sherebiah-levite-returned-zerubbabel (source), hoshaiah-father-of-jezaniah, buzi (priest), jehozadak-father-high-priest (merged), abiud and rhesa (parents replaced by qualified ancestors link to zerubbabel), philip-brother-of-herod (both notes), jonah-father-of-peter (John alias, John 1:42): fixed.

## g8
herodias, bartimaeus, joseph-barsabbas, judas-barsabbas (names “Joseph (called Barsabbas)” etc.), agabus, blastus, bar-jesus, crispus, trophimus, tychicus (both entries, four refs), martha, mary-of-bethany, lazarus-of-bethany (arrival Nisan 8, supper Nisan 9), rufus, narcissus, aristobulus (periods removed), gaius-of-corinth (1 Cor 1:14; it-1 “Gaius” entry 3 “apparently”, not entry 2), hymenaeus, alexander (open start, upper bound 64 CE), lois, onesiphorus, eliakim-son-of-melea, sceva (period removed), jezebel (uncertain), jesus (flight vs return), joseph-husband-of-mary, john-the-baptist, peter, james-son-of-zebedee, apostle-john, judas-iscariot, mark, paul, barnabas (Cyprus), timothy (parent eunice, ancestor lois), titus (Crete), james-brother-of-jesus (two findings), jude, bernice (source and note), mahath, joah (own 745 BCE period), zabad/jozacar, jehozabad, eliphal and naarai (possible parallels cross-noted, not merged), mary-mother-of-james-and-joses, james-son-of-alphaeus: fixed.
REJECTED: drusilla. The parent link to Herod Agrippa I is kept: it-1 “Drusilla” (read) states her father and is cited as source; the note now says the link rests on that article, not on Acts 24:24 (PM ruling 5: follow a read Insight page).

## Notes
- Estimator rerun with `--refresh --only` for every touched person and descendants; the Luke 3 chain from Heli up now takes its window from Mary.
- `check-names.py`: 0 mismatches on touched files except `joseph-of-arimathea` in 06-first-century-b19.toml, which already failed on main (untouched).
- `cargo run ... check --strict`: 0 errors, 0 warnings.
