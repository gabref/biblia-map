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

## Review 2026-12-05

Corrections after the independent review. Pages were opened again in this session (raw text of the Insight pages, not a summary):
Ben-hadad, Hazael, Hiram, Rezin, Mesha, Ahab, Ahaziah, Chronology, Elijah, Elisha, David, Jonathan, Jehoiada, Michal, Sennacherib,
Jehoiachin; Livius pages 25th Dynasty, Assyria and ABC 5. Strict check: 0 errors, 0 warnings.

1. Moab war, Elijah taken up, Mesha. `moab-war-under-jehoram` is now 917-912 BCE: the start is Jehoram's accession (2 Ki 3:1), the end
   is the stored end of Jehoshaphat (912), who takes part (2 Ki 3:7-12). `elijah-taken-up`: it-1 "Elisha" does say Elisha's work as
   successor begins "about 917 B.C.E. or shortly thereafter", so the window is 917-912 (Elisha is already prophet in 2 Ki 3:11).
   `mesha-king-of-moab`: period is now the attested span (start inside Ahab's reign, end 917-912, the campaign), labelled attested.
   DIFFERENCE: the Elisha and Mesha pages do not say "between 917 and 913" for the campaign; there is no 913 there. The window comes
   from the reigns alone (917 to 912).
2. `ahab-killed-at-ramoth-gilead`: it-1 "Ahab" gives only the start (about 940). The end c. 920 rests on it-1 "Ben-hadad" (Ahab "c.
   940-920") and on the chart in it-1 "Chronology" (Ahaziah of Israel "became king" c. 920 while his father was still living, years
   counted from c. 919). Neither page states the year of his death as such. 22 years from 940 give 919 (918 if the accession year is not
   counted): that count supports the alternative c. 919, not 920, and the note says so. Both kept, place `ramoth-gilead` added.
3. Ben-hadad I and II. I: start c. 962 kept (stated by the article, an attestation); end is now "before 925", a bound, not 941. II: start
   is a window 940-925 (first attestation: the article puts the siege of 1 Ki 20 about the fifth year before Ahab's death, c. 920 + 5),
   end 917-905 kept. Both notes give what the article says: opinion is divided whether the Ben-hadad of Ahab's day is the same man or a
   son or grandson; one man would need a reign of some 45 years or more, "not impossible".
4. Ben-hadad III: a first period "named beside his father" 876-860 (2 Ki 13:3, Jehoahaz, `low`), then the reign from a window 859-844 to
   "before 844" (last attestation, 2 Ki 13:25). Windows use the stored end of Jehoash of Israel, 844, not the article's 845.
5. Rezin: start is a window 777-762 (2 Ki 15:37, Jotham), end a window 761-746 (2 Ki 16:9, Ahaz), notes say 746 is only the latest bound.
   Pekah (stored end c. 759) puts the joint siege no later than 759, but the death is not placed more closely.
6. Hiram: the article says "friendly contemporary of David and Solomon in the 11th century B.C.E."; added. The Livius figure (10th
   century) is labelled secular and kept apart in the notes. End is now open ("after 1014"), because 1 Ki 9:26-27 and 10:22 follow the
   twenty building years (label "attested").
7. Jehoiada: it-1 "Jehoiada" (No. 3) says high priest under Jehoram, Ahaziah, Athaliah and Jehoash, as the reviewer read it. The period
   opens with Jehoram of Judah (913, `low`) and ends in a window of Jehoash's reign (898-859). Article cited.
8. `ark-brought-to-jerusalem`: group `philistines` removed.
9. Italian: Joab is "Gioab" in the Italian text (was "Ioab"), fixed. "Sarepta" (1 Re 17:9) replaces "Zarefat". Also corrected "Oreb" to
   "Horeb" (1 Re 19:8 prints Horeb) and "Ramot di Galaad" became "Ramot-Galaad" (1 Re 22:3). Checked Mesa, Ben-Adad, Azael,
   Mical, Gionatan, Ieoiada, Nabot, Uria, Gabaon, Ghihon, Carchemis, Ziclag, Tirza, Palti/Paltiel against the Italian text.
10. Naboth: it-1 "Elijah" says Ahab died "about three years later" after the vineyard (the Ahab page speaks of a three-year interval of
    peace). With Ahab's death c. 920 / 919 the event, `naboth` death and the period are 923-922 (`low`, arithmetic in notes). The Elijah
    events before it (drought, Carmel, Horeb) now end at 922.
11. `jonathan-son-of-saul` death: it-1 "Jonathan" (No. 2) states "about 1078 B.C.E.": cited, `high`, noted as stated.
12. `abner` death: 1077 to about 1075 (David anointed 1077, Ish-bosheth killed about two years later per it-1 "David"; 2 Sam 2:10).
    The page text says "about two years later"; Abner's death before Ish-bosheth's is my inference from 2 Sam 3-4.
13. `michal`: `spouses = ["david"]`; notes mention Paltiel (1 Sam 25:44; 2 Sam 3:15) and it-2 "Michal".
14. `hazael`: windows kept, end 859-844 (was 859-845), note says why.
15. Additions. `sennacherib-invades-judah`: secular alternative 701 BCE (Livius 25th Dynasty: war with Sennacherib in 701; Livius Assyria:
    reign 704-681, Lachish). The address `articles/person/sennacherib/` returned 404; the two pages above do not name Hezekiah. Why-note:
    it-2 "Sennacherib" gives 732 for Hezekiah's 14th year and states no reasoning for the year; the note says it follows from the
    reigns of the chart (745 - 13 = 732, derived) and the 997-607 count. `jehoiachin-exiled`: secular alternative 597 BCE (Livius ABC 5:
    Addaru of year 7, February/March 597, which the page says differs from the 8th year of 2 Ki 24:12), with the why-note from it-1
    "Chronology" (seventy years from 537, fall 607, Nebuchadnezzar's accession year 625). Places added: `ramoth-gilead` (ahab-killed; also
    jehu-anointed, with `jezreel`), `gibeon` (1 Ki 3:4), `carchemish` (Jer 46:2), `gihon` (1 Ki 1:33). No event in this file happens at
    Ziklag, Tirzah or Mount Moriah, so those were not used. Group note on Nebuchadnezzar now says accession 625, first official year 624.

Not done / open: Livius page for Hazael or the Damascus kings still not found; Hiram, Rezin and the Damascus kings have no secular reign.
