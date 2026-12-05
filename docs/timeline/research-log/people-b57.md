# People batch 57: cleanup (gap people, final family links, unclear rows)

File: `data/timeline/people/07-cleanup-b57.toml`. Names and links come from the verse text on disk (EN and IT).

## Counts
- Added: 9 people (7 sons and 2 fathers). Parent links added to existing entries: 12, plus alias and ref on Achbor. Already present, skipped: most of the listed gap names (section A).
- Estimator v6 (`--write`): 8 estimates, 3 in this file, 3 in b02 and 2 in b54. Strict check: 0 errors; only "cannot be placed" warnings remain.

## A. Gap people
Added (id, parents, verse):
| id | parents | verse |
|---|---|---|
| ishmael-son-of-jehohanan | jehohanan-father-of-ishmael | 2 Chr 23:1 (own period 899-898 BCE, as the other chiefs of hundreds in the verse) |
| mahath-son-of-amasai-hezekiah | amasai-father-of-mahath-hezekiah (new) | 2 Chr 29:12 |
| joah-son-of-zimmah-hezekiah | zimmah-father-of-joah-hezekiah (new) | 2 Chr 29:12 (Eden's father, linked) |
| zabad-son-of-shimeath | shimeath | 2 Chr 24:26 |
| jehozabad-son-of-shimrith | shimrith | 2 Chr 24:26 |
| eliphal-son-of-ur | ur-father-of-eliphal | 1 Chr 11:35 |
| naarai-son-of-ezbai | ezbai | 1 Chr 11:37 |
(plus the two new fathers Amasai and Zimmah.)

Already in the data, nothing added: Ezra 10:20-23 (all four names), Neh 8:4, 8:7, 9:4-5, Neh 10 (every name of 10:1-27), Neh 11 names (Sallu, Judah son of Hassenuah, Jedaiah, Jachin, Seraiah, Adaiah, Shemaiah, Shabbethai, Jozabad, Akkub, Talmon), Eden, Kish son of Mahli, Mahlah (1 Chr 7:18), Joel brother of Nathan.
Not added: the two "sons of Ariel" (unnamed); the Neh 11 ancestor chains (fathers of Athaiah, Maaseiah, Amashsai, Seraiah, Uzzi and others are not entries; out of scope).
Abdon son of Micah (2 Chr 34:20): not a new entry; it-1 "Achbor" (opened in b15) says Achbor is called Abdon, so `achbor-son-of-micaiah` got alias "Abdon son of Micah", ref 2 Chr 34:20 and parent micah-father-of-abdon.

## B. Links on existing entries (all verified against the verse)
caleb-son-of-jephunneh -> jephunneh-father-of-caleb (Num 13:6); balak -> zippor (Num 22:2); balaam -> beor-father-of-balaam (Num 22:5); shallum-husband-of-huldah -> tikvah-father-of-shallum (2 Ki 22:14); johanan-son-of-kareah -> kareah (Jer 40:13; Jonathan already linked); ishmael-son-of-nethaniah -> nethaniah-father-of-ishmael (Jer 41:1); hamutal -> jeremiah-of-libnah (2 Ki 23:31); zebidah -> pedaiah-father-of-zebidah (2 Ki 23:36); nehushta -> elnathan-father-of-nehushta (2 Ki 24:8); azariah-son-of-oded -> oded-father-prophet-azariah (2 Chr 15:1); joram-son-of-toi -> toi (2 Sam 8:10); eden -> joah-son-of-zimmah-hezekiah (2 Chr 29:12); achbor (above).
Already done: joshua -> nun; jonathan-nephew-of-david already has ref 1 Chr 27:32.
Jehonadab (son of Shimeah, 2 Sam 13:3) vs Jonathan (son of Shimei, 2 Sam 21:21): no verse says they are one man or that Shimeah = Shimei; left separate, no cross-link written.

## C. Unclear rows
- Angels and symbolic figures (satan, gabriel, michael, beelzebub, abaddon, gog): skipped, not people of the timeline.
- Job, his friends, Elihu, his daughters, Agur's addressees Ithiel and Ucal are already entries with their family links. The wol.jw.org search page could not be read (it returned no article); per the brief I did not work around it, so Job stays unplaced (no period for the test added).

## Possible same-person pairs (not merged)
- zabad-son-of-shimeath / jozacar (2 Ki 12:21, 2 Chr 24:26); jehozabad-son-of-shimrith / jehozabad-son-of-shomer.
- mahath-son-of-amasai-hezekiah / mahath-son-of-amasai (1 Chr 6:35); joah-son-of-zimmah-hezekiah / joah-gershonite-levite (1 Chr 6:21); the two new fathers / amasai-son-of-elkanah, zimmah.

## Unplaced
The estimator could not place a number of fathers (see its "unreachable" list); only "cannot be placed" warnings remain in the strict check.
