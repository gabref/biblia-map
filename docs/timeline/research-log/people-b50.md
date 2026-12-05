# People batch 50: 1 Chr 7:2 to 7:36 (genealogy phase)

File: `data/timeline/people/04-divided-kingdom-b50.toml`.

## Counts

- Batch list: 85 people. Added: 85. Already present under another entry: 0 of the 85 (the fathers and tribal heads they link to were already there).
- Estimated window written: 51. Not placed (the estimator reached no dated relative): 34, listed below. Strict check: 0 errors, the only warnings of this file are the 34 "cannot be placed".
- Left out: none of the batch. Not in the batch and not added: Benjamin son of Bilhan (7:10), Rekem (7:16), Shechem son of Shemida (7:19; `shechem-son-of-gilead` is a Num 26:31 entry) and Bezer, Hod, Shamma, Shilshah, Ithran, Beera (7:37, batch 51); the Naphtali sons (7:13), Asriel and Zelophehad (already in data).
- No person gets a dated period of their own: 7:2 "in the days of David" counts the warriors of Tola's houses, no named man acts in it; 7:21-22 (Ezer and Elead killed by the men of Gath) and 7:24 (Sheerah built Beth-horon) tell undated scenes of the Ephraim of Gen 41, so they are estimated from the genealogy. Joshua (7:27) is already dated in `joshua`.
- No `groups`: `data/timeline/groups` has no tribe entries.
- Sex left out where the verse does not show it: `ishhod`, `mahlah-child-hammolecheth` (7:18 "she gave birth to").

## Ids renamed (checklist id -> id used)

- `hushim-descendant-aher-benjamin -> hushim-sons-of-aher` (7:12 states neither "descendant" nor Benjamin)
- `zabad-descendant-ephraim -> zabad-son-of-tahath`
- `shuthelah-descendant-ephraim -> shuthelah-son-of-zabad`
- `tahan-descendant-ephraim -> tahan-son-of-telah`
- `ladan-descendant-ephraim -> ladan-son-of-tahan`

## Links to existing entries

Tola, Bela, Becher (Benjamin), Benjamin, Machir, Gilead, Shemida, Ephraim, Shuthelah son of Ephraim, Heber (son of Beriah) and Malchiel are linked, not duplicated: `tola-son-of-issachar`, `bela-son-of-benjamin`, `becher-son-of-benjamin`, `benjamin`, `machir-son-of-manasseh`, `gilead-son-of-machir`, `shemida`, `ephraim`, `shuthelah-son-of-ephraim`, `heber-son-of-beriah`, `malchiel`. The 1 Chr 7:20 "Shuthelah" (first in "the sons of Ephraim were Shuthelah") is taken as the Num 26:35 entry: same name, same stated tie to Ephraim.

## Judgement calls

- Izrahiah (7:3) is "descendants of Uzzi", so `ancestors`, not `parents`.
- Ulam (7:16): "his sons were Ulam and Rekem" after "his brother Sheresh"; kept as son of Sheresh (the checklist and the nearest man named), but the verse could mean Peresh.
- Peresh and Sheresh: parents Maacah and Machir (the verse says "Maacah, Machir's wife, bore a son"). 7:15 "his sister was Maacah" is unclear and only the marriage is linked (`spouses` on `maacah-wife-of-machir`).
- Sheerah, Rephah, Resheph (7:24-25): the verses do not say whose daughter or son, so only `ancestors = ephraim`. Telah, Tahan and Ladan follow the "his son" chain.
- Hammolecheth: sibling of `gilead-son-of-machir` (7:17-18), no parent stated. Helem: sibling of `shemer-father-of-ahi` (7:34-35).
- Ezer and Elead: parents `ephraim` ("Ephraim their father", 7:22).

## Possible same-person pairs (flagged, not merged)

- Bered (1 Chr 7:20) and Becher son of Ephraim (Num 26:35, `becher-son-of-ephraim`).
- Tahath (7:20) and Tahan (Num 26:35, `tahan-son-of-ephraim`); Tahan son of Telah (7:25) is a different place in the line.
- Eleadah (7:20) and Eran son of Shuthelah (Num 26:36, `eran`).
- Shomer son of Heber (7:32) and Shemer (7:34); Hotham (7:32) and Helem (7:35, "his brother" of Shemer). Because of this neither Shemer nor Helem has a parent here, which is why the Shemer and Helem branches are unplaced.
- Jediael (7:6) and Ashbel of Gen 46:21 / 1 Chr 8:1 (Gen 46 lists no Jediael).
- Ir (7:12) and Iri (7:7).
- Hushim (7:12, `hushim-sons-of-aher`) and Hushim son of Dan (Gen 46:23, `hushim-son-of-dan`).
- Abi-ezer son of Hammolecheth (7:18) and `abi-ezer-son-of-gilead` (Num 26:30; Gilead's sister's son versus Gilead's son).
- Huppim and Shuppim sons of Ir (7:12) and `huppim` son of Benjamin (Gen 46:21).
- Different men with the same name: Mahlah (7:18) and `mahlah-daughter-of-zelophehad`; Uzzi son of Tola, Uzzi son of Bela and Uzzi son of Bani; Beriah son of Ephraim (7:23) and `beriah-son-of-asher`; Ehud son of Bilhan and Ehud of 1 Chr 8:6.

## To add outside this file

- `ammihud-father-of-elishama`: `parents` ladan-son-of-tahan (1 Chr 7:26 "Ladan his son, Ammihud his son"), if the Ammihud and Elishama of 7:26 are those of Num 1:10 (the verses do not say so; the chain Ammihud, Elishama, Nun, Joshua is in the data without links).
- `elishama-son-of-ammihud`: already `parents` ammihud-father-of-elishama (Num 1:10).
- `nun`: `parents` elishama-son-of-ammihud (1 Chr 7:26-27 "Elishama his son, Nun his son").
- `joshua`: `parents` nun (1 Chr 7:27 "Nun his son, and Joshua his son"; Ex 33:11).
- `shechem-son-of-gilead`: 1 Chr 7:19 lists Shechem among the sons of Shemida; `parents` shemida (Num 26:32 has Shemida as Gilead's son).
- Batch 51 people who are sons of Zophah (1 Chr 7:37 Bezer, Hod, Shamma, Shilshah, Ithran, Beera): `parents` `zophah` (this file). Dependency on this file.
- `huppim` (Gen 46:21): if the 7:12 Huppim is the same, `parents` would add `ir`; not stated, not added.

## People not placed by the estimator (34)

Links shown after each id.

- Descent only (ancestors bound, no parent chain to a dated person): izrahiah (anc uzzi-son-of-tola), michael-son-of-izrahiah, obadiah-son-of-izrahiah, joel-son-of-izrahiah, isshiah-son-of-izrahiah (parents izrahiah), sheerah, rephah, resheph (anc ephraim), telah (resheph), tahan-son-of-telah (telah), ladan-son-of-tahan (tahan-son-of-telah). shuthelah-son-of-zabad (zabad-son-of-tahath): seven generations below Ephraim, beyond the estimator's limit.
- No parent stated: ir, aher, hushim-sons-of-aher (aher), maacah-wife-of-machir (spouse machir-son-of-manasseh), hammolecheth (sibling gilead-son-of-machir), ishhod and mahlah-child-hammolecheth (hammolecheth), shemer-father-of-ahi and its sons ahi-son-of-shemer, rohgah, jehubbah, aram-son-of-shemer, helem (sibling shemer-father-of-ahi) and its sons zophah, imna, shelesh, amal, and zophah's sons suah, harnepher, shual, beri, imrah.

## Every person added

Window = the estimator's `Estimated:` period (generations counted from the nearest dated relative; not a source date). Verse = first verse.

| id | parents / links | estimated window | verse |
|---|---|---|---|
| uzzi-son-of-tola | tola-son-of-issachar | 1710 BCE - 1585 BCE | 1 Chr 7:2 |
| rephaiah-son-of-tola | tola-son-of-issachar | 1710 BCE - 1585 BCE | 1 Chr 7:2 |
| jeriel | tola-son-of-issachar | 1710 BCE - 1585 BCE | 1 Chr 7:2 |
| jahmai | tola-son-of-issachar | 1710 BCE - 1585 BCE | 1 Chr 7:2 |
| ibsam | tola-son-of-issachar | 1710 BCE - 1585 BCE | 1 Chr 7:2 |
| shemuel-son-of-tola | tola-son-of-issachar | 1710 BCE - 1585 BCE | 1 Chr 7:2 |
| izrahiah | anc: uzzi-son-of-tola | not placed | 1 Chr 7:3 |
| michael-son-of-izrahiah | izrahiah | not placed | 1 Chr 7:3 |
| obadiah-son-of-izrahiah | izrahiah | not placed | 1 Chr 7:3 |
| joel-son-of-izrahiah | izrahiah | not placed | 1 Chr 7:3 |
| isshiah-son-of-izrahiah | izrahiah | not placed | 1 Chr 7:3 |
| jediael-son-of-benjamin | benjamin | 1730 BCE - 1660 BCE | 1 Chr 7:6 |
| ezbon-son-of-bela | bela-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:7 |
| uzzi-son-of-bela | bela-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:7 |
| uzziel-son-of-bela | bela-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:7 |
| jerimoth-son-of-bela | bela-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:7 |
| iri | bela-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:7 |
| zemirah | becher-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:8 |
| joash-son-of-becher | becher-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:8 |
| eliezer-son-of-becher | becher-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:8 |
| elioenai-son-of-becher | becher-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:8 |
| omri-son-of-becher | becher-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:8 |
| jeremoth-son-of-becher | becher-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:8 |
| abijah-son-of-becher | becher-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:8 |
| anathoth | becher-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:8 |
| alemeth-son-of-becher | becher-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:8 |
| bilhan-son-of-jediael | jediael-son-of-benjamin | 1700 BCE - 1570 BCE | 1 Chr 7:10 |
| jeush-son-of-bilhan | bilhan-son-of-jediael | 1670 BCE - 1480 BCE | 1 Chr 7:10 |
| ehud-son-of-bilhan | bilhan-son-of-jediael | 1670 BCE - 1480 BCE | 1 Chr 7:10 |
| chenaanah-son-of-bilhan | bilhan-son-of-jediael | 1670 BCE - 1480 BCE | 1 Chr 7:10 |
| zethan | bilhan-son-of-jediael | 1670 BCE - 1480 BCE | 1 Chr 7:10 |
| tarshish-son-of-bilhan | bilhan-son-of-jediael | 1670 BCE - 1480 BCE | 1 Chr 7:10 |
| ahishahar | bilhan-son-of-jediael | 1670 BCE - 1480 BCE | 1 Chr 7:10 |
| ir | - | not placed | 1 Chr 7:12 |
| aher | - | not placed | 1 Chr 7:12 |
| hushim-sons-of-aher | aher | not placed | 1 Chr 7:12 |
| maacah-wife-of-machir | spouse: machir-son-of-manasseh | not placed | 1 Chr 7:15 |
| peresh | maacah-wife-of-machir, machir-son-of-manasseh | 1675 BCE - 1545 BCE | 1 Chr 7:16 |
| sheresh | maacah-wife-of-machir, machir-son-of-manasseh | 1675 BCE - 1545 BCE | 1 Chr 7:16 |
| ulam-son-of-sheresh | sheresh | 1645 BCE - 1455 BCE | 1 Chr 7:16 |
| bedan-son-of-ulam | ulam-son-of-sheresh | 1615 BCE - 1365 BCE | 1 Chr 7:17 |
| hammolecheth | sibling: gilead-son-of-machir | not placed | 1 Chr 7:18 |
| ishhod | hammolecheth | not placed | 1 Chr 7:18 |
| mahlah-child-hammolecheth | hammolecheth | not placed | 1 Chr 7:18 |
| ahian | shemida | 1615 BCE - 1365 BCE | 1 Chr 7:19 |
| likhi | shemida | 1615 BCE - 1365 BCE | 1 Chr 7:19 |
| aniam | shemida | 1615 BCE - 1365 BCE | 1 Chr 7:19 |
| bered | shuthelah-son-of-ephraim | 1675 BCE - 1545 BCE | 1 Chr 7:20 |
| tahath-son-of-bered | bered | 1645 BCE - 1455 BCE | 1 Chr 7:20 |
| eleadah | tahath-son-of-bered | 1615 BCE - 1365 BCE | 1 Chr 7:20 |
| tahath-son-of-eleadah | eleadah | 1585 BCE - 1270 BCE | 1 Chr 7:20 |
| zabad-son-of-tahath | tahath-son-of-eleadah | 1555 BCE - 1180 BCE | 1 Chr 7:21 |
| shuthelah-son-of-zabad | zabad-son-of-tahath | not placed | 1 Chr 7:21 |
| ezer-son-of-ephraim | ephraim | 1705 BCE - 1640 BCE | 1 Chr 7:21 |
| elead | ephraim | 1705 BCE - 1640 BCE | 1 Chr 7:21 |
| beriah-son-of-ephraim | ephraim | 1705 BCE - 1640 BCE | 1 Chr 7:23 |
| sheerah | anc: ephraim | not placed | 1 Chr 7:24 |
| rephah | anc: ephraim | not placed | 1 Chr 7:25 |
| resheph | anc: ephraim | not placed | 1 Chr 7:25 |
| telah | resheph | not placed | 1 Chr 7:25 |
| tahan-son-of-telah | telah | not placed | 1 Chr 7:25 |
| ladan-son-of-tahan | tahan-son-of-telah | not placed | 1 Chr 7:26 |
| birzaith | malchiel | 1680 BCE - 1490 BCE | 1 Chr 7:31 |
| japhlet | heber-son-of-beriah | 1680 BCE - 1490 BCE | 1 Chr 7:32 |
| shomer-son-of-heber | heber-son-of-beriah | 1680 BCE - 1490 BCE | 1 Chr 7:32 |
| hotham-son-of-heber | heber-son-of-beriah | 1680 BCE - 1490 BCE | 1 Chr 7:32 |
| shua-sister-of-japhlet | heber-son-of-beriah | 1680 BCE - 1490 BCE | 1 Chr 7:32 |
| pasach | japhlet | 1650 BCE - 1400 BCE | 1 Chr 7:33 |
| bimhal | japhlet | 1650 BCE - 1400 BCE | 1 Chr 7:33 |
| ashvath | japhlet | 1650 BCE - 1400 BCE | 1 Chr 7:33 |
| ahi-son-of-shemer | shemer-father-of-ahi | not placed | 1 Chr 7:34 |
| rohgah | shemer-father-of-ahi | not placed | 1 Chr 7:34 |
| jehubbah | shemer-father-of-ahi | not placed | 1 Chr 7:34 |
| aram-son-of-shemer | shemer-father-of-ahi | not placed | 1 Chr 7:34 |
| shemer-father-of-ahi | - | not placed | 1 Chr 7:34 |
| helem | sibling: shemer-father-of-ahi | not placed | 1 Chr 7:35 |
| zophah | helem | not placed | 1 Chr 7:35 |
| imna | helem | not placed | 1 Chr 7:35 |
| shelesh | helem | not placed | 1 Chr 7:35 |
| amal | helem | not placed | 1 Chr 7:35 |
| suah | zophah | not placed | 1 Chr 7:36 |
| harnepher | zophah | not placed | 1 Chr 7:36 |
| shual | zophah | not placed | 1 Chr 7:36 |
| beri | zophah | not placed | 1 Chr 7:36 |
| imrah | zophah | not placed | 1 Chr 7:36 |
