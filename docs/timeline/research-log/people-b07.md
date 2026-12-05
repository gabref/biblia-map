# People batch 07 (1 Ki 4:3 to 1 Chr 11:45)

File: `data/timeline/people/03-united-kingdom-b07.toml`. Strict check: 0 errors, 0 warnings.

## Counts

- Ids in the batch: 51.
- Added: 29 (11 officials of Solomon, 5 of Solomon's building and resisters, 13 warriors of David).
- Left out as genealogy: 19. Could not place: 3 (Calcol, Darda, Mahol). Already present: 0.
- `importance = "minor"` (editorial judgment) on all except Hadad and Rezon, whose importance is omitted: 1 Ki 11 names them as resisters raised up against Solomon.
- All period confidences are `low` (windows from the anchor); entry confidence `high` where the verse alone states the facts, `medium` where an Insight article was needed.

## Added

All periods are windows; "solomon" = reign 1037-998 BCE, "david" = reign 1077-1037 BCE as stored.

| id | period `when` | anchor / basis | confidence |
| --- | --- | --- | --- |
| azariah-son-of-nathan | 1037-998 BCE | solomon; 1 Ki 4:1-5 | low |
| zabud | 1037-998 BCE | solomon; 1 Ki 4:5 | low |
| ahishar | 1037-998 BCE | solomon; 1 Ki 4:6 | low |
| ahinadab | 1037-998 BCE | solomon; 1 Ki 4:14 | low |
| baana-son-of-ahilud | 1037-998 BCE | solomon; 1 Ki 4:12 | low |
| baana-son-of-hushai | 1037-998 BCE | solomon; 1 Ki 4:16 | low |
| jehoshaphat-son-of-paruah | 1037-998 BCE | solomon; 1 Ki 4:17 | low |
| shimei-son-of-ela | 1037-998 BCE | solomon; 1 Ki 4:18 | low |
| geber | 1037-998 BCE | solomon; 1 Ki 4:19 (not 4:13) | low |
| basemath-daughter-of-solomon (parent solomon) | 1037-998 BCE | solomon; 1 Ki 4:15 | low |
| taphath (parent solomon) | 1037-998 BCE | solomon; 1 Ki 4:11 | low |
| hiram-craftsman | 1034-1027 BCE | event temple-built; 1 Ki 7:13-14, 40; it-1 "Hiram-abi" (opened) | low |
| hadad-the-edomite | 1037-998 BCE | david death, solomon; 1 Ki 11:14-25; it-1 "Hadad" (opened) | low |
| tahpenes | 1077-998 BCE | 1 Ki 11:17-22 (David's reign to Solomon's end) | low |
| genubath (parent hadad-the-edomite) | 1077-998 BCE | 1 Ki 11:20 | low |
| rezon | from between 1077 and 1037 BCE, to "after 1037 BCE" | 1 Ki 11:23-25; 1 Chr 18:3-6; it-2 "Rezon" (opened) | low |
| elhanan-son-of-dodo | 1077-1037 BCE | david; 1 Chr 11:26, 2 Sam 23:24 | low |
| ahijah-pelonite-davids-warrior | 1077-1037 BCE | david; 1 Chr 11:36 | low |
| hepher-mecherathite-davids-warrior | 1077-1037 BCE | david; 1 Chr 11:36 | low |
| joel-brother-of-nathan | 1077-1037 BCE | david; 1 Chr 11:38 | low |
| mibhar | 1077-1037 BCE | david; 1 Chr 11:38 | low |
| zabad-son-of-ahlai | 1077-1037 BCE | david; 1 Chr 11:41 | low |
| adina | 1077-1037 BCE | david; 1 Chr 11:42 | low |
| hanan-son-of-maacah | 1077-1037 BCE | david; 1 Chr 11:43 | low |
| joshaphat-mithnite-davids-warrior | 1077-1037 BCE | david; 1 Chr 11:43 | low |
| uzzia | 1077-1037 BCE | david; 1 Chr 11:44 | low |
| shama | 1077-1037 BCE | david; 1 Chr 11:44 | low |
| jeiel-son-of-hotham | 1077-1037 BCE | david; 1 Chr 11:44 | low |
| jediael-son-of-shimri | 1077-1037 BCE | david; 1 Chr 11:45 | low |

Other facts: Zabud `roles = ["priest"]`; Tahpenes `roles = ["queen"]`; Rezon `roles = ["ruler"]`, period `of = kingdom-of-aram-damascus`, note starts "Derived reign:". Sources opened: it-1 "Hadad" (1200001797), it-2 "Rezon" (1200003722), it-1 "Hiram-abi" (1200002036); verse text on disk (English and Italian). The Insight search for "Hiram" listing was opened but the article on Hiram-abi gives only the meaning of the name and no dates.

## Left out as genealogy (only named as a father or a relation, no act, no anchor)

shisha (father of Elihoreph and Ahijah, 1 Ki 4:3), abda-father-of-adoniram, deker, hesed, abinadab-father-of-an-official, iddo-father-of-ahinadab, paruah, ela, uri-father-of-geber, ariel-moabite-whose-two (the verse says Benaiah killed his two sons), dodo-father-of-elhanan, shagee, ur, ezbai, hagri, nathan-brother-of-joel, shiza, maacah-father-of-hanan, hotham-father-of-shama.

Consequence: the sons carry the patronymic in their names but no `parents` link, because the father is not in the data.

## Could not place

calcol, darda, mahol: 1 Ki 4:31 only says Solomon was wiser than Ethan, Heman, Calcol and Darda, the sons of Mahol. The verse gives no time for them (1 Chr 2:6 lists a Calcol and Dara among the sons of Zerah, and the verses here do not say whether they are the same men), so no window is supported.

## Disagreements and notes

- Hiram-craftsman: mother of Naphtali (1 Ki 7:14) against a Danite woman (2 Chr 2:14); noted in the entry.
- Geber: the triage ref 4:13 is "the son of Geber", an unnamed deputy. The entry uses Geber son of Uri (4:19) only; whether it is the same Geber is not stated.
- Triage ids `deker`, `hesed`, `abinadab-father-of-an-official` stand for fathers of unnamed deputies (1 Ki 4:9-11); those deputies have no name in the verses and are not in this batch.
- The warriors' window is the whole of David's reign: the list in 1 Chr 11:10-47 gives no year for any man. Rezon's reign start is a window inside David's reign; the end is open.

## Needs outside my file

- Ahimaaz (deputy in Naphtali, 1 Ki 4:15) has no entry: a spouse link to basemath-daughter-of-solomon would be possible once he exists (and Elihoreph, Ahijah son of Shisha, Jehoshaphat son of Ahilud, Azariah son of Zadok of the same list).
- Hadad could gain a link to the Pharaoh if one is ever named; none is named in the verses.

## Review 2026-12-05

Applied from the review of batches b07-b10:

- `basemath-daughter-of-solomon`, `taphath`: window `1037-998 BCE` replaced by `to 998 BCE` (open start). A daughter does not marry a deputy at the year Solomon becomes king (1 Ki 3:7 "a youth"); 1 Ki 4:7-19 lies in his reign (ends 998 BCE, entry `solomon`). Notes say so.
- `tahpenes`: `roles = ["queen"]` removed (the role is for a queen of Israel or Judah; the period label already says "Queen at Pharaoh's court").
- `hadad-the-edomite`: period notes now say 1 Ki 11:4, 9-14 put the resister after Solomon's turning away in his old age, so late in the reign; the window is unchanged (no year can be given).
- `shama`: `relations` sibling `jeiel-son-of-hotham` added (1 Chr 11:44 "the sons of Hotham"); note updated.
