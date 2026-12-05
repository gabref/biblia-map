# Research log: kings, batch 01

Files: `people/03-united-kingdom.toml`, `people/04-divided-kingdom.toml`, `events/02-kingdom.toml`.
All entries pending review. `cargo run -q -p bibliamap-timeline --offline -- check --strict`: 0 errors, 0 warnings.
No `places/kings.toml` was needed (no new place).

## Method and sources

- Each king: his own *Insight* article on wol.jw.org (cited `it-N “Name”` with the link opened; the site shows no printed page numbers) and the verse text on disk for age, length of reign, mother, synchronisms.
- Chronology: [it-1 “Chronology”](https://wol.jw.org/en/wol/d/r1/lp-e/1200000970), prose and the chart "Outstanding dates during the period of the kings" (the page says pp. 464-466). The page reader returned the chart flattened (columns lost), and two reads disagreed on several Israelite rows (Baasha, Jehoahaz, Zechariah, Hoshea, Pekahiah). So the chart is cited only where it agrees with a king's own article or with the verses, and the dates of Israelite kings rest on the king's article first. Insight volume: A to Jehovah is it-1 (Ahab ... Jehoshaphat, Chronology), Jehu onward is it-2 (confirmed on the page of "Josiah").
- Reign span convention, as in the stored data: years counted inclusively; where the article gives only the start I derived the end (start - length + 1) or took the successor's start, marked `medium` with the arithmetic in the period `notes`.
- Names: English from the verse text; Italian from the Italian verse text (stress accents removed; every spelling was found in it). No `pt`.
- `importance` not written. Parents without an id in the list were not invented, except `jabesh-father-of-shallum` (see below).

## Counts

- People: 42 rulers (3 united kingdom, 20 Judah including Athaliah, 19 Israel) all with `sex`, `roles`, `parents`, a reigned period with `of`, `when`, label, sources. 10 were existing and were re-based in place (saul, david, solomon, rehoboam, jeroboam, ahab, hezekiah, josiah, jehoiakim, zedekiah); 32 new. 26 new parent entries (fathers and mothers named in the text), each with only `born = before X` (low) so they can be placed.
- Events: 10 existing re-based (saul-anointed, david-king-of-judah, jerusalem-becomes-capital, temple-built, kingdom-divided, fall-of-samaria, sennacherib-invades-judah, jehoiachin-exiled, fall-of-jerusalem; battle-of-carchemish left untouched), 10 new (david-anointed-by-samuel, adonijah-bid-solomon-anointed, temple-dedication, jehu-anointed-and-kills-joram, hezekiah-reforms, hezekiah-great-passover, josiah-finds-the-law-book, josiah-reforms-and-passover, josiah-killed-at-megiddo, jerusalem-siege-begins).

## Facts added: reigns (every row is a `[[people.periods]]` with `role = "reigned"`)

Age at accession and length are from the verses named; "art" is the king's own Insight article.

| id | reign | confidence | basis |
| --- | --- | --- | --- |
| saul | 1117-1078 BCE (stored) | medium | 40 years Acts 13:21; start 1117 from Chronology chart; end derived 1117-40+1. art "Saul" gives no year |
| david | Hebron 1077-1070, Jerusalem 1070-1037 | high | 2 Sam 5:4-5, 1 Ki 2:11; chart (1077 Hebron, 1070 Jerusalem, 1037 Solomon); art says age 30 in 1077. Born 1107 (medium, derived), died 1037 (stored, medium) |
| solomon | 1037-998 BCE | high | 1 Ki 11:42; art "Solomon" 1037 to 998; died 998 (medium, assumed at reign end) |
| rehoboam | 997-980 | high | 1 Ki 14:21 (age 41, 17 y, mother Naamah); art: accession 997, Abijah 980 |
| abijah-son-of-rehoboam | 980-978 | high | 1 Ki 15:1-2 (3 y, Maacah); art 980-978; 2 Chr 13:2 gives Micaiah daughter of Uriel |
| asa-king-of-judah | 977-937 | high | 1 Ki 15:9-10 (41 y); art 977-937 |
| jehoshaphat-king-of-judah | 936-912 | medium | 1 Ki 22:42 (age 35, 25 y, Azubah); art start 936; end derived |
| jehoram-king-of-judah | 913-906 | medium | 2 Ki 8:16-17 (age 32, 8 y); art counts from 913, co-regency with Jehoshaphat; end derived |
| ahaziah-king-of-judah | c. 906 | medium | 2 Ki 8:26 (22, 1 y, mother Athaliah); art c. 906 |
| athaliah-queen-of-judah | c. 905-899 | high | 2 Ki 11:3; art c. 905-899; daughter of Ahab (2 Ki 8:18), mother Jezebel per art |
| jehoash-king-of-judah | 898-859 | high | 2 Ki 11:21, 12:1 (7, 40 y, Zibiah); art 898-859 |
| amaziah-king-of-judah | 858-830 | medium | 2 Ki 14:2 (25, 29 y, Jehoaddin); art accession 858; end derived |
| uzziah-king-of-judah | 829-778 | high | 2 Ki 15:2 (16, 52 y, Jecoliah); art 829-778 |
| jotham-king-of-judah | 777-762 | high | 2 Ki 15:33 (25, 16 y, Jerusha); art 777-762 |
| ahaz-king-of-judah | 762-746 | medium | 2 Ki 16:2 (20, 16 y); art has no BCE; chart (read) 762, first year 761; end derived |
| hezekiah | 745-717 | high | 2 Ki 18:2 (25, 29 y, Abi); art 745-717 |
| manasseh-king-of-judah | 716-662 | high | 2 Ki 21:1 (12, 55 y, Hephzibah); art |
| amon-king-of-judah | 661-660 | high | 2 Ki 21:19 (22, 2 y, Meshullemeth); art |
| josiah | 659-629 | high | 2 Ki 22:1 (8, 31 y, Jedidah); art |
| jehoahaz-son-of-josiah | 628 | high | 2 Ki 23:31 (23, 3 months, Hamutal); art early 628 |
| jehoiakim | 628-618 | high | 2 Ki 23:36 (25, 11 y, Zebidah); art |
| jehoiachin | 618-617 | medium | 2 Ki 24:8, 2 Chr 36:9 (18, 3 months 10 days, Nehushta); art gives 617 end; start from chart/Jehoiakim |
| zedekiah | 617-607 | medium | 2 Ki 24:18 (21, 11 y, Hamutal); art: fall 607; start from chart and Jehoiachin 617 |
| jeroboam | 997-976 (stored) | medium | 1 Ki 14:20 (22 y); art says death about 977 (alternative added) |
| nadab-son-of-jeroboam | c. 976-c. 975 | medium | 1 Ki 15:25; art start c. 976 |
| baasha | c. 975-c. 953 | high | 1 Ki 15:33 (24 y); art |
| elah-king-of-israel | c. 952-c. 951 | medium | 1 Ki 16:8; art start c. 952 |
| zimri-king-of-israel | c. 951 | high | 1 Ki 16:15 (7 days); art |
| omri-king-of-israel | c. 951-c. 940 | medium | 1 Ki 16:23 (12 y); art: rivalry from c. 951, sole rule c. 947; end = Ahab's start |
| ahab | c. 940 - c. 920 (stored) | medium | 1 Ki 16:29 (22 y); art start c. 940; alternative end c. 919 added |
| ahaziah-king-of-israel | c. 919-c. 917 | medium | 1 Ki 22:51; art start c. 919 |
| jehoram-king-of-israel | c. 917-c. 905 | medium | 2 Ki 3:1 (12 y); art start c. 917; end derived |
| jehu-son-of-nimshi | 904-877 | high | 2 Ki 10:36 (28 y); art |
| jehoahaz-son-of-jehu | 876-c. 860 | high | 2 Ki 13:1 (17 y); art |
| jehoash-king-of-israel | c. 859-c. 844 | low | 2 Ki 13:10 (16 y); art gives only "middle of 9th century"; chart read unreliably |
| jeroboam-son-of-jehoash | c. 844-c. 803 | medium | 2 Ki 14:23 (41 y); art start 844; end from art "Zechariah" (father died about 803) |
| zechariah-king-of-israel | c. 792 | high | 2 Ki 15:8 (6 months); art |
| shallum-son-of-jabesh | c. 791 | high | 2 Ki 15:13 (1 month); art |
| menahem | c. 790-c. 781 | high | 2 Ki 15:17 (10 y); art |
| pekahiah | c. 780-c. 779 | high | 2 Ki 15:23 (2 y); art |
| pekah | c. 778-c. 759 | low | 2 Ki 15:27 (20 y); art start c. 778; end derived |
| hoshea-king-of-israel | c. 748-740 | low | 2 Ki 17:1, 18:10 (9 y, ends 740 with Samaria); start derived 740+9-1, consistent with 2 Ki 18:1 |

Parents (all `sex` from the text; each father or mother cited to the verse that names them): jesse, kish-father-of-saul, bath-sheba, naamah-wife-of-solomon, maacah-mother-of-abijam, azubah-daughter-of-shilhi, zibiah, jehoaddin, jecoliah, jerusha, abi, hephzibah, meshullemeth, jedidah, hamutal, zebidah, nehushta, nebat, zeruah, ahijah-father-of-baasha, jezebel-wife-of-ahab, jehoshaphat-father-of-jehu, gadi, jabesh-father-of-shallum, remaliah, elah-father-of-hoshea. Each has `born = before <year>` at `low` (a bound from the child's age or accession, arithmetic in notes) because an entry with no date cannot be placed (validator warning). Aliases: Abijam, Azariah, Shallum (Jehoahaz), Eliakim, Mattaniah, Joash.

## Facts added: events

| id | when | confidence | basis |
| --- | --- | --- | --- |
| saul-anointed | 1117 BCE | medium | chart dates start of reign; anointing assumed same year (art "Saul" has no year) |
| david-anointed-by-samuel | between 1107 and 1077 BCE | low | 1 Sam 16:4, 16:13; art "David" gives no year; window from derived birth to Hebron |
| david-king-of-judah | 1077 | high | 2 Sam 2:4, 5:4; chart; art "David" |
| jerusalem-becomes-capital | 1070 | medium | chart: king over all Israel and capital 1070; capture of Zion has no separate year in art |
| adonijah-bid-solomon-anointed | 1037 | medium | 1 Ki 1:39; art "Solomon" anointing at Gihon, reign from 1037 |
| temple-built | 1034-1027 | high | 1 Ki 6:1, 6:37-38; art "Solomon" |
| temple-dedication | 1026 (Ethanim) | high | 1 Ki 8:2; art "Solomon" (rejects 1014) |
| kingdom-divided | 997 | high | chart; art "Rehoboam" accession 997 |
| jehu-anointed-and-kills-joram | c. 904 | medium | 2 Ki 9:6; art "Jehu" reign from about 904 |
| fall-of-samaria | 740 | high | 2 Ki 17:6, 18:10; chart; art "Hezekiah" (6th year = 740) |
| hezekiah-reforms | 745 (1st month) | medium | 2 Chr 29:3; art "Hezekiah" |
| hezekiah-great-passover | 745 (2nd month) | medium | 2 Chr 30:1; art; sequence inferred |
| sennacherib-invades-judah | 732 | high | 2 Ki 18:13; art "Hezekiah" 14th year 732 |
| josiah-finds-the-law-book | 642 (18th year) | medium | 2 Chr 34:8; derived 659-17 (year 1 = 659) |
| josiah-reforms-and-passover | 648-642 | medium | 2 Chr 34:3, 35:1; derived 12th and 18th years |
| josiah-killed-at-megiddo | 629 | medium | 2 Ki 23:29; end of the reign per art |
| jehoiachin-exiled | 617 | high | 2 Ki 24:12; art "Jehoiachin" |
| jerusalem-siege-begins | 609 | high | 2 Ki 25:1; Chronology text (9th year of Zedekiah) |
| fall-of-jerusalem | 607 (alt. 587 secular, stored) | high | 2 Ki 25:8; art "Zedekiah"; chart |

## Changed (existing entries)

- 10 kings rewritten in place, adding sex, roles, parents, sources; stored names, refs, tags and stored dates kept.
- Stored dates kept, alternative recorded: **jeroboam** end 976 vs 977 (art "Jeroboam", about 977); **ahab** end c. 920 vs c. 919 (derived from 22 years and Ahaziah c. 919).
- Events given sources and raised from the file default `medium`; battle-of-carchemish untouched (not in my batch).

## Disagreements and tensions

1. **Solomon's last year**: art "Solomon" says 1037-998; one read of the Chronology prose said his reign ended 997. I kept 998 (the king's article and the stored value). Worth looking at the printed page.
2. **Asa**: art "Asa" 977-937; the chart (read) shows 978 with "first year counted from 977". Same for Jehoshaphat (937/936) and Ahaz (762/761): the chart gives an accession year and a first regnal year; the articles give one year.
3. **Israelite chart rows**: two page reads differed (Baasha, Jehoahaz c. 876 vs c. 862, Zechariah c. 803 vs c. 791, Pekahiah, Hoshea c. 758 vs c. 748). I followed each king's own article and the verses; a human should check the printed chart pp. 464-466.
4. **Pekah and Hoshea**: Pekah c. 778 plus 20 years ends c. 759, but Hoshea is dated c. 748 (to fit 9 years ending 740 and Hezekiah's accession in Hoshea's 3rd year). 2 Ki 15:30 puts Hoshea's accession in "the 20th year of Jotham" though Jotham reigned 16 years; art "Hoshea" suggests counting from the start of Jotham's kingship. The 11-year gap is unresolved; both periods are `low`.
5. **Zechariah**: dated c. 792 though his father Jeroboam II died about 803; art "Zechariah" explains the 11-year gap (youth or opposition).
6. **Jehoram of Judah**: co-regent with Jehoshaphat (art "Jehoram" and 2 Ki 8:16), counted from 913; the chart (read) has sole rule c. 911. His period 913-906 starts at the co-regency.
7. **Uzziah / Jotham**: 2 Ki 15:1 (27th year of Jeroboam II) vs the dated 829; art "Uzziah" proposes "king in a special sense". Jotham administered the house during Uzziah's leprosy (2 Ki 15:5) but his own 16 years run from 777.
8. **Jehoiachin's age**: NWT text at 2 Kings 24:8 and 2 Chronicles 36:9 both read 18 on disk; the article mentions a footnote about 8 that the page did not show me. Not recorded.
9. **Athaliah's descent**: 2 Ki 8:18 daughter of Ahab, 2 Ki 8:26 "granddaughter of Omri"; art says mother Jezebel. I wrote parents ahab and jezebel.
10. **Abijah's mother**: Maacah (1 Ki 15:2) and Micaiah daughter of Uriel (2 Chr 13:2); art treats them as one woman. Entry maacah-mother-of-abijam.
11. **Asa's parent**: 1 Ki 15:10 names only his grandmother Maacah; art "Asa" says father Abijam. Mother left out.

## Could not place

- Secular dating (`alternatives`, `chronology = "secular"`) for the kings and for the fall of Samaria: no historical source opened (Britannica refused with 403; not worked around). Only the owner's stored 587 for Jerusalem remains.
- Reign dates of Zimri to Omri exact years, Jehoash of Israel exact dates, Pekah's end, Hoshea's start: no source states them; derived or marked low.
- Fathers or mothers the text does not name: Omri's and Zimri's father, Asa's mother, Jehoram of Judah's mother, Ahaz's mother, Amon's father is Manasseh (done). Jehoash of Israel's and Jeroboam II's mothers.
- A date for David's anointing by Samuel and for Saul's anointing: no publication gives it.
- Gihon, Ramoth-gilead, Tirzah: no place entry; events use `jerusalem` or `samaria-city`, and Israelite kings of Tirzah use `region = "samaria"`.

## Needs outside my files

- `jabesh-father-of-shallum` is a new id not in `data/checklists/people.csv`; add it to the list.
- The checklists `people.csv` / `events.csv` still list several of these ids without `entry`; the "entry" column could be filled for the ids above.
- Possible new places: Tirzah, Gihon, Ramoth-gilead (coordinates and sources needed).
- `people/03-united-kingdom.toml` and `04-divided-kingdom.toml` headers still say "typed from general knowledge, not yet checked"; now only partly true.
- The ids `zechariah` (prophet) and the king `zechariah-king-of-israel` coexist; no conflict.

## Review 2026-12-05

Applied the findings of the independent review. Pages opened: it-1 “Chronology” (chart read three times, with different wording; prose on Solomon), it-1 “Hezekiah”, it-1 “Ahaziah”, it-1 “David”, it-2 “Jeroboam”, it-2 “Solomon”; verses from the NWT text on disk. `check --strict`: 0 errors, 0 warnings.

1. **Hoshea/Pekah**: chart row opened: Hoshea killed Pekah and "began to reign" in his place, c. 758 stands just before the row, and c. 748 is inside it (control fully established). Reign now drawn c. 758-740, `low`, notes with both figures, 2 Ki 15:30, 17:1, 18:10, and the 2 Ki 17:1 (12th year of Ahaz) misfit. Pekah's end left `low`: the Pekah row carries no year of its own in the readings I got (c. 759 and c. 758 stand just before the Hoshea row). Father `elah-father-of-hoshea` bound moved to before 758.
2. **hezekiah-great-passover**: now cites 2 Chr 30:2 and 30:13 (read); it-1 Hezekiah opened and does say "a month later", kept; reason from 30:2-3 added.
3. **Ahab** alternative c. 919: now cites 1 Ki 16:29 and it-1 “Ahaziah” (opened: Ahaziah of Israel about 919, two years, no end).
4. **Ahaz/Hezekiah**: conflict 2 Ki 16:2 / 18:2 (Ahaz about 12 at Hezekiah's birth) stated in the notes of both.
5. **Ahaz** drawn 761-746; 762 accession in notes.
6. **Rehoboam** `medium`, "end = Abijah's accession year".
7. **Jeroboam** start 997: it-2 states none; the chart reads disagreed on a year for his row, so not cited. The start is now `low` (per-end confidence), resting on Rehoboam's 997.
8. **David** 1070-1037: `medium`; chart row for 1070 seen (it-1 David states only 1077 and age 30); 1037 derived (1077 - 40, equal to the chart's Solomon row), arithmetic in notes.
9. **jehu-anointed-and-kills-joram**: `place` removed; regions transjordan (Gilead) and samaria; Ramoth-gilead and Jezreel in notes (2 Ki 9:1-6, 9:15-24 read); title en/it names both events.
10. **Solomon**: sentence on Nisan 1037 to Nisan 997 from the prose of it-1 “Chronology” (seen). Reign unchanged.
11. **Jehu** reign now c. 904 BCE - c. 877 BCE.
12. **Zechariah**: chart cited; the row (c. 803 began to reign in some sense, fully his c. 792) was seen on both readings.
13. **Jehoshaphat** end 912: notes say the chart rows for him and Jehoram of Judah could not be read reliably; see the owner list below.
14. Baasha, Ahab, Ahaziah of Israel, Jehoram of Israel, Jeroboam II, Athaliah, Jehoiachin: one line each on span against verse length; years unchanged.
15. Verse synchronisms noted: 1 Ki 22:51 (Ahaziah of Israel, 17th of Jehoshaphat), 2 Ki 3:1 (Jehoram, 18th of Jehoshaphat; 2 Ki 8:16 too), 2 Ki 13:10 (Jehoash of Israel, 37th of Jehoash of Judah). Offsets were computed with the chart's first regnal years and are described as "about"; not reconciled.
16. Josiah/Jehoiakim/Jehoiachin: derived ages at fatherhood (about 14 and about 17) in the notes of the two sons.
17. Headers of both people files updated.
18. `fall-of-samaria` notes made impersonal.
19. **Not done**: `maacah-mother-of-abijam` was not renamed, because `data/checklists/people.csv` already has her under that id (row 780), which the rule says to use. A note on her entry explains the spelling.
20. Row `jabesh-father-of-shallum` added to `people.csv` after `shallum-son-of-jabesh` (2 Ki 15:10), `entry` filled; the "not in people.csv" sentence removed from his notes.
21. Josiah's Passover: now "14th day of the first month, 18th year" (2 Chr 35:1, 19), no "Nisan" claim from an unopened article. Hezekiah's cleansing: 2 Chr 29:17 (1st to 16th of the first month) added, and the article says "by 16 Nisan" (seen). Gihon: 1 Ki 1:33 and it-2 Solomon (David's instructions, seen).

For the owner, at the printed chart (it-1 pp. 464-466): Hoshea row (c. 758, c. 748) and the years around Pekah (c. 759); Jeroboam row (997); Jehoshaphat (937/936) and Jehoram of Judah (c. 919, c. 913/917, c. 911) rows; Jehoash of Israel (c. 859, c. 862); the readings of the page tool disagreed on column alignment for several of these.
