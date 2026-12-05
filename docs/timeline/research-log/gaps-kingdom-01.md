# Research log: gaps-kingdom-01 (people, events, neighbouring kings and groups of the time of the kings)

Files written: `data/timeline/people/03-united-kingdom.toml`, `data/timeline/people/world/02-neighbours.toml` (new),
`data/timeline/events/02-kingdom.toml`, `data/timeline/groups/groups.toml`. Strict check: 0 errors, 0 warnings.
Everything is `review = pending` (default). `importance` not set anywhere (default).

## Counts

- People added: 9 in the neighbours file (Hiram, Queen of Sheba, Ben-hadad I, II, III, Hazael, Rezin, Mesha, Naaman),
  9 in `03-united-kingdom.toml` (Jonathan, Michal, Abner, Joab, Absalom, Abigail, Uriah, Naboth, Jehoiada the priest).
- Events added: 17. Groups added: 6. Entries changed: none.
- Already present, so skipped: Nathan, Bath-sheba (03), Jezebel, Athaliah (04-divided-kingdom), `shishak-invades-judah`
  (world events), Elijah and Elisha (04-prophets).

## Derived reigns (rules §2, "A king with no dates at all"; all `low`, notes start "Derived reign:")

| Id | Reign drawn | Arithmetic |
| --- | --- | --- |
| hiram-king-of-tyre | c. 1070 - c. 1014 BCE | First attested when David has taken Jerusalem (2 Sam 5:11; 1070), last in Solomon's 20th building year (1 Ki 9:10; 1034 + 20 = 1014). Livius "Tyre" opened: only "10th century BCE", no years. |
| ben-hadad-son-of-tabrimmon (I) | c. 962 - c. 941 BCE | 962 = Insight's year of his attack on Israel (2 Chr 16:1, 36th year from the division, 997 - 35); end where Ben-hadad II is first shown (Ahab from c. 940). |
| ben-hadad-contemporary-of-ahab (II) | c. 941 BCE to a window 917-905 | Start follows Ben-hadad I; end = killed by Hazael, who began within Jehoram of Israel's reign (c. 917-905). |
| ben-hadad-son-of-hazael (III) | window 859-845 to c. 844 BCE | Follows Hazael (died in Jehoash of Israel's reign); last shown at Jehoash's third victory (2 Ki 13:25), end of Jehoash c. 844. Shown beside Hazael under Jehoahaz in 2 Ki 13:3. |
| rezin-king-of-syria | c. 762 - c. 746 BCE | From the end of Jotham (777-762) to the death under Tiglath-pileser during Ahaz (761-746). |
| mesha-king-of-moab | c. 920 - c. 905 BCE | King and tributary under Ahab (c. 940-920), rebels after his death, last shown in Jehoram of Israel's campaign (ends c. 905). |

Hazael is not derived: Insight gives a start inside Jehoram's reign and an end inside Jehoash's, so both ends are windows (medium).
The derived spans are bounds of attestation, not accession or death dates; each note says so.

## Secular reigns

None. No historical page opened gave reign years for these kings (Livius "Tyre" gives none; Livius pages for Hazael and the
Mesha stele returned 404 at the addresses tried). The secular reigns of Hazael, Hiram and the Damascus kings, and the fall of
Damascus (732 BCE), remain to be added from a page that is opened. Needs follow-up.

## Why the dates differ

No JW and secular date are both stored in this batch, so no alternative needed a "why". The only alternative is Ahab's death
(c. 919 vs c. 920), both JW and taken from the stored entry.

## Facts added

Sources: *Insight* (it-) articles opened at the links given in each entry (Hiram 1200002035, Ben-hadad 1200000636,
Hazael 1200001923, Rezin 1200003721, Mesha 1200003006, Naaman 1200003149, Sheba 1200003970, Absalom 1200000063,
Joab 1200002469, Abner 1200000057) and the verse text on disk. Not opened: Insight on Jonathan, Michal, Abigail, Uriah,
Naboth, Jehoiada (their entries rest on verses only).

| Entry | Field | Value | Basis | Confidence |
| --- | --- | --- | --- | --- |
| jonathan-son-of-saul | died | 1078 BCE | 1 Sam 31:2 + stored death of Saul | medium |
| jonathan-son-of-saul | period | between 1117 and 1078 BCE | window = Saul's reign | low |
| michal | period | between 1117 and 1037 BCE | 1 Sam 18:27, 2 Sam 6:16 | low |
| abner | died | between 1077 and 1070 BCE | 2 Sam 3:27 + David at Hebron | medium |
| abner | period | between 1117 and 1070 BCE | 1 Sam 14:50, 2 Sam 2:8 | low |
| joab-son-of-zeruiah | died | between 1037 and 998 BCE | 1 Ki 2:28-34 under Solomon | medium |
| joab-son-of-zeruiah | period | between 1077 and 1037 BCE | 2 Sam 8:16 | low |
| absalom | born | between 1077 and 1070 BCE | it-1 "Absalom" | high |
| absalom | died | between 1070 and 1037 BCE | 2 Sam 18 + David at Jerusalem | low |
| abigail-wife-of-nabal | period | between 1107 and 1077 BCE | 1 Sam 25:42, 2 Sam 2:2 | low |
| uriah-husband-of-bath-sheba | died | between 1070 and 1037 BCE | 2 Sam 11:17 | low |
| naboth | died / period | between 940 and 920 BCE | 1 Ki 21, Ahab's stored reign | medium / medium |
| jehoiada-the-priest | period | between 905 and 859 BCE | 2 Ki 11-12, stored reigns of Athaliah and Jehoash | low |
| queen-of-sheba | period | between 1026 and 998 BCE | after temple dedication; it-2 "Sheba" gives no year | low |
| naaman-syrian-army-chief | period | between 917 and 905 BCE | it-2 "Naaman" (Jehoram of Israel) | low |
| hazael | reign | from 917-905 window, to 859-845 window | it-1 "Hazael" | medium |
| events (17) | when | see each entry; all windows low except ahab-becomes-king (c. 940, medium) and ahab-killed-at-ramoth-gilead (c. 920, alt. c. 919, medium) | stored reigns of Ahab, Jehoram, Solomon, David | see entries |
| groups (6) | no dates | verses only | 1 Ki 5:1, 2 Ki 16:9, 2 Ki 3:4, 2 Ki 8:20, 2 Sam 10:1, 2 Sam 8:1 | medium |

## New ids not in a checklist

- Groups (none are in a checklist): `kingdom-of-tyre`, `kingdom-of-aram-damascus`, `kingdom-of-moab`, `kingdom-of-edom`,
  `kingdom-of-ammon`, `philistines`. (`moab` is a person id, so a plain `moab` group was not possible.)
- All people and events ids come from the checklists.

## Could not place / left out

- Point 2 events: the full list was done except `elijah-*` events beyond three (also left: `elisha-*` miracles other than
  Naaman and the siege). Added `moab-war-under-jehoram` and `elijah-drought-and-widow-of-zarephath` on top.
- Nathan, Bath-sheba, Jezebel, Athaliah: already in the data, untouched. Shishak's invasion exists in `events/world`.
- Event dates are windows because no article opened dates them; the *Insight* articles on David, Solomon, Elijah and Elisha
  were not read for such years in this batch.
- Parents not linked because the parent is not in the data: Joab (Zeruiah), Abner (Ner), Absalom (Maacah), Ben-hadad I (Tabrimmon),
  Jehoiada (wife Jehoshabeath).
- Hiram the craftsman (`hiram-craftsman`, `hiram-abi`) not done.

## Disagreements

- 2 Chr 16:1 "36th year of Asa" vs Baasha's death in Asa's 26th year (Asa 977-937): Insight reads the 36 as counted from the
  division of the kingdom (962 BCE); that reading is used for Ben-hadad I.
- Insight "Hazael" gives Jehoash of Israel as c. 859-845; the stored entry has c. 859-c. 844.

## Needs outside my files

- Places: Gibeon, Horeb, Zarephath, Ramoth-gilead, the forest of Ephraim, Mahanaim (events use regions instead).
- Region for Edom and Philistia (groups have none).
- People not in the data: Ahithophel, Hushai, Zeruiah, Ner, Maacah, Tabrimmon, Chileab, Jehoshabeath, Ethbaal.
- Secular reigns (Livius or another opened page) for Hazael, Ben-hadad and Hiram; the 732 BCE fall of Damascus.
