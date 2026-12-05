# Research log: world-01 (world powers and their rulers)

Branch: worktree of `feat/timeline-build`. `check --strict`: 0 errors, 0 warnings. Everything is `review = "pending"`.

Method note. Insight articles were read on wol.jw.org (links in each entry). Secular dates come from Livius.org pages that
were opened (king lists, Nabopolassar, Nabonidus, Nebuchadnezzar II, Alexander, Ipsus, Hasmonaeans, ABC 3). Britannica,
World History Encyclopedia and (once, 429) the Met list of Egyptian rulers refused automated reading and were not used.
Wikipedia was not used. A few Livius search summaries (not opened) are not cited.

## Counts

| Kind | Added | Changed |
| --- | --- | --- |
| regions | 3 (cyprus, crete, sicily) | 0 |
| groups | 4 (kingdom-of-egypt, assyrian-empire, greek-empire, roman-empire) | 0 |
| people | 24 | 0 |
| events | 20 | 0 |
| places | 0 (no file written: nothing needed that did not exist) | 0 |

People (24): shishak, so-king-of-egypt, tirhakah, necho, hophra, tiglath-pileser (also Pul), shalmaneser (V), sargon, sennacherib,
esar-haddon, asenappar (Ashurbanipal), berodach-baladan (Merodach-baladan), evil-merodach, nabonidus, belshazzar,
darius-mede-king-over, cambyses-ii, darius-king-of-persia (Darius I), ahasuerus-king-of-persia (Xerxes I),
artaxerxes-king-persia-sent (Artaxerxes I), alexander-the-great, nero, vespasian, domitian.

Events (20): shishak-invades-judah, tiglath-pileser-becomes-king, sennacherib-killed, esar-haddon-conquers-egypt,
ashurbanipal-sacks-thebes, fall-of-nineveh, nabopolassar-becomes-king, jehoiachin-released, merodach-baladan-envoys-to-hezekiah,
persians-conquer-egypt, darius-i-becomes-king, xerxes-invades-greece, artaxerxes-i-becomes-king, alexander-becomes-king,
alexander-destroys-tyre, alexander-takes-egypt, death-of-alexander, alexanders-empire-divided, pompey-takes-jerusalem,
augustus-becomes-emperor.

Ids from the checklists: shishak, tiglath-pileser, shalmaneser, sennacherib, tirhakah, esar-haddon, berodach-baladan, evil-merodach,
necho, hophra, sargon, belshazzar, asenappar, darius-mede-king-over, darius-king-of-persia, ahasuerus-king-of-persia,
artaxerxes-king-persia-sent; events shishak-invades-judah, jehoiachin-released.
**Ids not in a checklist:** so-king-of-egypt, nabonidus, cambyses-ii, alexander-the-great, nero, vespasian, domitian; events
fall-of-nineveh (asked for), tiglath-pileser-becomes-king, sennacherib-killed, esar-haddon-conquers-egypt, ashurbanipal-sacks-thebes,
nabopolassar-becomes-king, merodach-baladan-envoys-to-hezekiah, persians-conquer-egypt, darius-i-becomes-king, xerxes-invades-greece,
artaxerxes-i-becomes-king, alexander-becomes-king, alexander-destroys-tyre, alexander-takes-egypt, death-of-alexander,
alexanders-empire-divided, pompey-takes-jerusalem, augustus-becomes-emperor. Groups and regions are new ids too.

`importance` is my judgement: `major` only for the four groups and Alexander; everything else normal.

## Already existing: not created, not edited (for the project manager to move or link)

- `nebuchadnezzar` (people/04-divided-kingdom.toml): period 625-582 BCE, `confidence = "low"`. it-2 “Nebuchadnezzar” says 43 years, 624-582
  (accession year 625). Secular (Livius): 605-562. Not touched.
- `cyrus` (people/05-exile-and-return.toml): reign 539-530, `of = "medo-persian-empire"`. Livius: 559-November 530 (king of Persia).
- `augustus`, `tiberius`, `claudius` (people/06-first-century.toml): their periods have no `of`; add `of = "roman-empire"` (group created here).
- Events that already existed and were not duplicated: `battle-of-carchemish` (625 BCE, region aram), `fall-of-babylon` (539),
  `fall-of-samaria` (740), `alexander-defeats-persia` (331, still `unverified`: it-1 “Alexander” and Livius fit it but do not state the year of
  Gaugamela, so I left it as is). Places nineveh, babylon, shushan, memphis, thebes, rome, tyre already exist; no new place was needed.
- The groups `medo-persian-empire` and `babylonian-empire` are unchanged; the first still has no end (it should end 331 BCE).

## Every fact added

Source short names: **it-N “X”** = Insight article on wol.jw.org (link in the data entry). **L-kings** = Livius, Assyria (list of kings),
https://www.livius.org/articles/place/assyria/ ; **L-ach** = Livius, Achaemenid kings,
https://www.livius.org/articles/dynasty/achaemenids/achaemenid-kings ; L-25 / L-26 / L-22 = Livius 25th / 26th / 22nd Dynasty pages.
Confidence is that of the entry unless stated.

### People (reigns; names have the verse as basis)

| Id | Field | Value | Basis | Conf. |
| --- | --- | --- | --- | --- |
| shishak | reign | 945-924 BCE (secular) of kingdom-of-egypt | L-22 | high |
| shishak | refs, name it "Sisac" | 1 Ki 11:40; 14:25-26; 2 Chr 12:2-9 | verse (1 Re 14:25), it-2 “Shishak” | high |
| so-king-of-egypt | window | between 758 and 740 BCE (Hoshea's reign) | 2 Ki 17:4; it-2 “Shalmaneser” (Hoshea c. 758-740) | medium |
| tirhakah | reign | c. 690-664 BCE (secular) | L-25 | high |
| tirhakah | name it "Tirhaca" | | 2 Re 19:9 | high |
| necho | reign | 610-595 BCE (secular) | L-26 | high |
| hophra | reign | 589-567 BCE (secular) | L-26 | high |
| tiglath-pileser | reign | 744-727 BCE (secular); same as Pul | L-kings; it-2 “Pul”, it-2 “Tiglath-pileser (III)” | high |
| shalmaneser | reign | 726-722 BCE (secular) | L-kings | high |
| sargon | reign | 721-705 BCE (secular) | L-kings | high |
| sennacherib | reign | 704-681 BCE (secular) | L-kings | high |
| esar-haddon | reign | 680-669 BCE (secular); parent sennacherib | L-kings; 2 Ki 19:37 | high |
| asenappar | reign | 668-631 BCE (secular); parent esar-haddon | L-kings; Livius Aššurbanipal (669/668-631 "or perhaps 627") | high |
| asenappar | name it "Asnappar (Assurbanipal)" | "Asnappar" from Esdra 4:10; "Assurbanipal" is my spelling, unread | | low for the second half |
| berodach-baladan | moment | c. 732 BCE as king of Babylon (envoys to Hezekiah) | it-2 “Merodach-baladan”; Isa 39:1 | medium |
| evil-merodach | reign | JW 581 to c. 579 BCE (end from Berossus's 2 years: low); secular alternatives 562 and c. 559 | it-1 “Evil-merodach”; Livius Nebuchadnezzar II, Babylonian Empire (derived) | start high, end low |
| nabonidus | reign | 556-539 BCE | it-2 “Nabonidus”; Livius Nabonidus (agree) | high |
| belshazzar | died 539 BCE; coregent up to 539 | | Dan 5:30; it-1 “Belshazzar” | high |
| darius-mede-king-over | born c. 601 BCE ("about 62" in 539) | | Dan 5:31 (derived) | medium |
| darius-mede-king-over | reign from 539 BCE (end open) | | Dan 5:30-31; 9:1 | medium |
| cambyses-ii | reign 529-522 BCE; secular alt start 530 | | it-1 “Ahasuerus” (No. 2); it-1 “Darius”; L-ach | high |
| darius-king-of-persia | reign 522-486 BCE | | it-1 “Darius”, it-2 “Persia”, L-ach (agree) | high |
| ahasuerus-king-of-persia | reign JW 496-475 BCE; secular alt 486-465 | | it-2 “Persia”; it-1 “Ahasuerus” (No. 3); L-ach | high |
| artaxerxes-king-persia-sent | reign JW 475-424 BCE; secular alt start 465 (end 424 both) | | it-1 “Artaxerxes”; it-2 “Persia”; L-ach | high (end 424 medium: "51st year") |
| alexander-the-great | born 356, died 323 BCE | | it-1 “Alexander” | high |
| alexander-the-great | reign 336-323 BCE (start secular) | | Livius Alexander the Great | high |
| nero / vespasian / domitian | reigns 54-68 / 69-79 / 81-96 CE | | it-2 “Rome” | high |

### Groups and regions

| Id | Field | Value | Basis | Conf. |
| --- | --- | --- | --- | --- |
| greek-empire | when | 336-301 BCE | Livius Alexander, Livius Ipsus, it-1 “Alexander” (bounds are my choice) | medium |
| roman-empire | when | from 27 BCE | it-2 “Rome” | medium |
| kingdom-of-egypt, assyrian-empire | no dates written | | | medium |
| cyprus, crete, sicily | names (it Cipro, Creta from verses; Sicilia read on an Italian wol page) | | | medium |

### Events

| Id | When | Basis | Conf. |
| --- | --- | --- | --- |
| shishak-invades-judah | 993 BCE | 2 Chr 12:2; it-2 “Shishak” | high |
| tiglath-pileser-becomes-king | 744 BCE (secular) | L-kings (reign start) | medium |
| sennacherib-killed | 681 BCE (secular) | 2 Ki 19:37; it-1 “Esar-haddon”; L-kings (end of reign) | medium |
| esar-haddon-conquers-egypt | 671 BCE (secular) | L-25 (11 July 671) | medium |
| ashurbanipal-sacks-thebes | between 667 and 664 BCE (secular) | L-25 (667/666), Livius Aššurbanipal (664); it-1 “Asenappar” | medium (window low) |
| fall-of-nineveh | 632 BCE; alt 612 secular | it-1 “Assyria” (14th year of Nabopolassar); Livius ABC 3 | high |
| nabopolassar-becomes-king | JW c. 645 BCE (low, my derivation 632 + 13); alt 626 secular | it-1 “Assyria”; Livius Nabopolassar | low |
| jehoiachin-released | 581 BCE; alt 562 secular | 2 Ki 25:27; it-1 “Evil-merodach”; Livius (derived) | high (alt medium) |
| merodach-baladan-envoys-to-hezekiah | c. 732 BCE | it-2 “Merodach-baladan” | medium |
| persians-conquer-egypt | 525 BCE | it-1 “Egypt” | high |
| darius-i-becomes-king | 522 BCE | it-1 “Darius”, it-2 “Persia”, L-ach | high |
| xerxes-invades-greece | 480 BCE | it-2 “Persia”; Dan 11:2 | high |
| artaxerxes-i-becomes-king | 475 BCE; alt 465 secular | it-1 “Artaxerxes”; L-ach | high |
| alexander-becomes-king | 336 BCE (secular) | Livius Alexander | high |
| alexander-destroys-tyre | July 332 BCE | it-1 “Alexander” | high |
| alexander-takes-egypt | 332 BCE; alt 331 secular | it-1 “Egypt”; Livius Alexander | high |
| death-of-alexander | 323 BCE | it-1 “Alexander”; Livius (11 June) | high |
| alexanders-empire-divided | 323-301 BCE | it-1 “Alexander”; Livius Ipsus | medium |
| pompey-takes-jerusalem | 63 BCE | w01 6/15 pp. 27-30 (wol 2001446); Livius Hasmonaeans | high |
| augustus-becomes-emperor | 27 BCE | it-2 “Rome” | high |

## Disagreements between sources (JW against secular)

1. **Assyrian and Egyptian reigns against the JW event years.** Insight dates Shishak's invasion 993, Samaria's fall 740, Sennacherib's
   invasion 732, Nineveh's fall 632, Carchemish 625, but gives no absolute reigns for these kings. I drew the Livius reigns, marked
   `chronology = "secular"`. Result on the timeline: Shishak 945 (vs 993), Shalmaneser V 726-722 (vs 740), Sennacherib 704 (vs 732),
   Ashurbanipal to 631 (vs Nineveh 632), Necho from 610 (vs Josiah's death 629 and Carchemish 625). The owner should decide whether to draw
   these reigns, or leave them undrawn, or derive JW-consistent spans.
2. **Fall of Nineveh:** 632 (JW, 14th year of Nabopolassar) against 612 (Livius, ABC 3).
3. **Artaxerxes I:** accession 475 (JW) against 465 (Livius and reference works); end 424 in both. Xerxes I: 496-475 (JW, with coregency) against
   486-465. Cambyses II: 529 against 530 for the start.
4. **Neo-Babylonian kings:** Evil-merodach 581 (JW) against about 562 (Livius, derived); Jehoiachin's release likewise. Nabonidus 556-539 agrees
   in both. Nebuchadnezzar (existing entry) 625/624-582 against 605-562.
5. **Alexander's conquest of Egypt:** 332 (it-1 “Egypt”) against early 331 (Livius).
6. **Reign lengths:** Hophra 19 years (Insight) against 22 (Livius); Esar-haddon 12 years in both; Ashurbanipal's end 631 or perhaps 627 (Livius).
7. **Sargon II:** Insight doubts the historians' 17 years because Sennacherib's 14th-year invasion (732) is only 8 years after Samaria's fall (740).
8. **Livius' two pages on the sack of Thebes** disagree (667/666 against 664): a window is drawn.
9. **Cambyses and Ahasuerus (Ezra 4:6)**, **Artaxerxes (Ezra 4:7)**: Insight's identifications are JW readings (Cambyses; Bardiya or Gaumata).

## Could not place / left out

- **Ptolemies and Seleucids** (Ptolemy I, Seleucus I, Antiochus IV, Antiochus III and the Daniel 11 kings): the Insight pages I could open
  for them were index pages without dates, and no historical page with reign dates was opened. No groups for the two kingdoms. Also left out:
  Cassander, Lysimachus, Antigonus, Philip II, Darius III.
- **Pompey** as a person; **Julius Caesar**, Caligula, Galba/Otho/Vitellius, Titus as emperor (the id `titus` is Paul's companion; would need
  `titus-emperor`).
- **Neo-Babylonian:** Nabopolassar and Neriglissar as people (Nabopolassar only appears in an event; no JW date for him was found, the c. 645 is
  my derivation and low); Nebuchadnezzar's own entry is not mine.
- **Persian:** Bardiya/Gaumata ("Artaxerxes" of Ezra 4:7 in JW reading; checklist id `artaxerxes-king-persia-halted`), Darius II (Neh 12:22), Darius III;
  Cyrus is existing.
- **Egypt:** Psammetichus I, Necho I, Amasis; Zerah the Ethiopian; Pharaoh of the Exodus (other batches).
- **Events not added:** Sargon's conquest of Ashdod (Isa 20:1), Shishak's reliefs, Ashurbanipal's war with Shamash-shum-ukin (Livius gives 648),
  Marathon, Granicus and Issus (Livius dates: spring 334, November 333), Gaugamela (no year in my sources), Antiochus IV's temple desecration,
  Rome's later events. Sicily/Crete/Cyprus have no centroids (no gazetteer opened).
- **Places:** no `places/world.toml` was written; carchemish and persepolis were not added because no coordinates were checked.
- Rule §2 check: no verse-based date was replaced; the existing `alexander-defeats-persia` stays unverified.

## Needs outside my files

- Add `of = "roman-empire"` to augustus, tiberius, claudius; close `medo-persian-empire` at 331 BCE.
- The existing `nebuchadnezzar` reign has `confidence = "low"` and a note "end year from memory"; Insight (opened here) gives 43 years, 624-582
  (accession 625); and secular 605-562 (Livius): a reviewer could upgrade it and add the secular alternative.
- `jehoiachin-exiled` (02-kingdom.toml) says the release came "about 580 BCE"; here it is 581 BCE (Insight, 37th year of exile).
- Check the Italian spellings flagged in the notes: "Assurbanipal", "Serse".
- Check `domitian`: the Rome article's sentence about John and Patmos was only partly read.

## Merge note 2026-12-05 (project manager)

- `jehoiachin-released` was also written by the exile batch; that entry is kept (in
  `events/03-exile-and-return.toml`, 580 BCE with alternatives 581 and 561 secular) and this
  batch's copy was removed. The Livius-derived 562 BCE alternative is therefore not in the data.

## Review 2026-12-05

Pages opened for this review: it-1 “Jehoiachin”, “Evil-merodach”, “Ahasuerus”, “Darius”, “Asenappar”, “Alexander”; it-2 “Tiglath-pileser (III)”, “Pul”, “Tirhakah”, “Nabonidus”, “Sargon”, “Nebuchadnezzar”; Livius: Achaemenid kings, Aššurbanipal, 25th Dynasty, Nebuchadnezzar II, Babylonian Empire, Alexander the Great; Italian wol searches for Asenappar, Nabonedo, Assuero; Italian verses 2 Re 19:9 and Isaia 37:9 (on disk).

1. evil-merodach / jehoiachin-released: no value changed; note added to `evil-merodach` (it-1 “Jehoiachin” says evidently 580 BCE; it-1 “Evil-merodach” says 581 and gives no date for the release's calendar year); see "For the owner".
2. cambyses-ii, ahasuerus-king-of-persia, tiglath-pileser, asenappar, tirhakah, nabonidus: person `confidence = "medium"`, reign periods untouched; hedges confirmed on the pages (“may have been Cambyses”; “believed to be Xerxes I”, 496 'this would mean'; “most scholars conclude” in Pul and “commonly suggested” in Tiglath-pileser; “evidently a clipped rendering”; “usually identified”; “apparently indicated”) and written in `notes`.
3. tirhakah: `name.it = "Tiraca"` (Italian 2 Re 19:9 and Isaia 37:9 read Tiràca); "Tirhaca" kept as alias.
4. ashurbanipal-sacks-thebes: window cut to 667-666 (secular, medium). The 25th Dynasty page says the fourth campaign of 667/666 took Memphis and sacked Thebes, with no year for the sack. The Aššurbanipal page says he reconquers Egypt up to Thebes in 667-664 and puts the sack of Thebes (by Psammetichus) in the 664 entry on Taharqo's death and Tanwetamani's attack; it does not date a sack by Ashurbanipal to 664. Asked twice with different wording; same answer. 664 removed; not kept as an alternative because the page ties it to another sack.
5. Event links: `sennacherib` and `tirhakah` added to sennacherib-invades-judah (2 Ki 19:9 / Isa 37:9 read: Tirhakah sets out to fight Sennacherib during the campaign); `necho` added to josiah-killed-at-megiddo and battle-of-carchemish. Only `people` lists changed. The checker reported nothing for these links, so none was undone.
6. sargon: note rewritten; the page says 17 years possible only with Sennacherib as coregent and error equally likely; the 8-year gap and 740/732 are marked as derived by the batch.
7. shalmaneser: alias “Salmanèser” removed.
8. cambyses-ii: 530 alternative reworded to what it-1 “Darius” says (evidently took the title King of Babylon on 1 Nisan 530, made coregent with Cyrus; the page text does contain "coregent", checked twice); `chronology = "jw"` because it is a JW figure (the model has only jw and secular); the Livius bounds ('before 31 August 530') are noted separately.
9. augustus: NOT done; tiberius, claudius: `of = "roman-empire"` added. For augustus the checker warns that his reign (from 31 BCE) is outside the group's dates (from 27 BCE); no date changed, link not added. The PM can decide whether the group should start at 31 BCE or Augustus' period at 27.
10. nebuchadnezzar: NOT done. The entry is in `people/04-divided-kingdom.toml`, not 05, which is outside my allowed files (an edit there was refused). Findings from it-2 “Nebuchadnezzar” (opened twice): ruled 43 years (624-582); first official year 624; the accession year is not given as 625 (625 is the year given for Carchemish, Jehoiakim's 4th year); no statement of when he died. Livius, Nebuchadnezzar II: became king August 605, died 562. Proposed edit: period `when = { from = { year = "625 BCE", confidence = "medium" (derived), alternatives = [605 BCE secular, Livius] }, to = { year = "582 BCE", alternatives = [562 BCE secular, Livius] } }`, period `confidence = "high"`, sources it-2 “Nebuchadnezzar”, and a note replacing "from memory".
11. medo-persian-empire: closed at 331 BCE, medium, sources it-1 “Alexander” and Livius. Neither page states the year of Gaugamela: Livius has the Euphrates crossing in summer 331 and the winter at Persepolis in 330, so 331 is derived; note says so. The event alexander-defeats-persia itself stays unverified.
12. berodach-baladan: note and source added: Livius, Babylonian Empire, gives Marduk-apla-iddin 721-710 and 703.
13. "Check it" text removed from asenappar, ahasuerus-king-of-persia, xerxes-invades-greece; nabonidus' Italian name was already Nabonedo (Italian Insight article of that title found); Assurbanipal and Serse seen on Italian wol pages.
14. darius-i-becomes-king: sources and notes now say it-1 “Darius” ties 522 to Cambyses' death without stating Darius' accession year, and the Livius list starts Darius' row at 29 September 522 (unlabelled table).

Check: `check --strict` shows no error or warning from the files of this batch; the remaining errors are in other agents' files (`between 1467 BCE and c. 1173 BCE` in people/02 and events/01).

### For the owner

- evil-merodach / jehoiachin-released: it-1 “Jehoiachin” gives 580 BCE for the release (evidently, in the accession year of Evil-merodach); it-1 “Evil-merodach” gives 581 for his accession. The two JW articles differ by a year. Nothing changed: the event is drawn at 580 with 581 as an alternative, and the reign of Evil-merodach starts in 581.
- Secular reigns that do not contain the same ruler's JW-dated events (basis for deciding how to draw them):

| Ruler | Reign drawn (secular) | JW-dated event | JW year | Gap (years) |
| --- | --- | --- | --- | --- |
| shishak | 945–924 | invades Judah, Rehoboam's 5th year | 993 | 48 |
| tirhakah | c. 690–664 | campaign in Hezekiah's 14th year | 732 | 42 |
| necho | 610–595 | Josiah killed at Megiddo | 629 | 19 |
| necho | 610–595 | defeated at Carchemish | 625 | 15 |
| hophra | 589–567 | Jews flee to Egypt (Jer 44) | 607 | 18 |
| tiglath-pileser | 744–727 | tribute of Menahem (reign ends c. 781) | c. 781 | 37 |
| shalmaneser | 726–722 | fall of Samaria | 740 | 14 |
| sargon | 721–705 | fall of Samaria | 740 | 19 |
| sennacherib | 704–681 | campaign against Judah | 732 | 28 |
| esar-haddon | 680–669 | Sennacherib killed about 20 years after 732 | about 712 | 31 |
