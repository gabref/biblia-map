# Research batch exile-01: kingdom-period prophets, the exile and the return

Files: `data/timeline/people/04-prophets.toml` (new), `people/05-exile-and-return.toml` (extended),
`events/03-exile-and-return.toml` (extended), `places/exile.toml` (new).
`cargo run -q -p bibliamap-timeline --offline -- check --strict`: 0 errors, 0 warnings.
Everything is `review = "pending"` (default). Importance is left at the default everywhere (my choice:
no `major`).

## Counts

- Added: 39 people (26 in 04-prophets, 13 in 05), 23 events, 3 places.
- Changed (ids and original values kept): 10 seed people in 05 (sex, roles, sources, notes, relations,
  periods added; `daniel` keeps `confidence = "low"` and `died`); 3 seed events (`return-from-exile`,
  `temple-rebuilt`, `walls-rebuilt`: sources/people/secular alternative added; only `walls-rebuilt` and
  `temple-rebuilt` had `when` turned from a plain string into the table form with the same year (`return-from-exile` kept its `when` as it was);
  `fall-of-babylon` and `babylonian-exile` untouched).
- Not created because they already exist (another batch's files, not edited): gad, nathan, jonah,
  joel, amos, hosea, isaiah, micah, nahum, zephaniah, habakkuk, jeremiah, obadiah, jehoiachin,
  nebuchadnezzar, zedekiah, ahab, and the events `fall-of-jerusalem`, `jehoiachin-exiled`,
  `jerusalem-siege-begins`, `josiah-finds-the-law-book`, `kingdom-divided`.

## Sources used (all opened in this session)

- Verse text on disk (English and Italian) for every verse cited.
- Insight articles at wol.jw.org: Elijah 1200001307, Elisha 1200001316, Huldah 1200002101, Baruch
  1200000571, Ezekiel 1200001469, Daniel 1200001117, Zerubbabel 1200004716, Jeshua 1200002446, Haggai
  1200001812, Zechariah 1200004681, Esther 1200001430, Esther Book 1200001431, Mordecai 1200003111, Ezra
  1200001475, Ezra Book 1200001476, Nehemiah 1200003212, Nehemiah Book 1200003213, Malachi 1200002860,
  Malachi Book 1200002861, Sanballat 1200003826, Gedaliah
  1200001632, Evil-merodach 1200001453, Jehoiachin 1200002375. Page numbers of the printed volumes
  are not on the pages, so citations carry the article title (`it-1 “Elijah”`) and the link.
  The Geshem article (1200001666) was found in a search but not read, so it is not cited.
- Historical: Jewish Encyclopedia (jewishencyclopedia.com), articles Artaxerxes (1827), Cyrus (4828),
  Jerusalem (8604, first 100,000 characters), Chronology (4373), Ezra, Book of (5968). Wikipedia API for
  the coordinates of Ecbatana only. Britannica, Iranica and Livius refused or did not open (403/404); I did
  not work around that.

## Facts added

Confidence: H = the source states it and I saw it; M = derived (arithmetic in the entry's `notes`);
L = a window or estimate. "Verse" = read on disk.

### People: 04-prophets.toml

| Entry | Field | Value | Basis | Conf |
| --- | --- | --- | --- | --- |
| elijah | name, sex, role | Elijah / Elia, male, prophet | 1 Ki 17:1, 2 Ki 2:11; it-1 “Elijah” | H |
| elijah | period | c. 940 BCE - c. 906 BCE (outer window) | it-1 “Elijah” (began under Ahab; last mention under Jehoram of Judah); 2 Chr 21:12; kings from 04-divided-kingdom | L |
| elijah | relation | opponent of ahab | 1 Ki 18:17; 21:17-19 | H |
| elisha | name, sex, role, relation | Elisha / Eliseo, male, prophet; successor of elijah | 1 Ki 19:16, 19; 2 Ki 3:11; it-1 “Elisha” | H |
| elisha | period | c. 917 BCE - c. 844 BCE | it-1 “Elisha” (c. 917 start; died under Jehoash of Israel); end = close of Jehoash (c. 844), an upper bound | M |
| obadiah-steward-of-ahab | sex, period | male; c. 940 - c. 920 BCE | 1 Ki 18:3; Ahab's reign | H / M |
| ahijah-the-shilonite | sex, role, periods | male, prophet; before 997 BCE (Jeroboam foretold); 997-976 BCE at Shiloh | 1 Ki 11:29-31; 14:1-6; kingdom-divided; Jeroboam's reign | H / M |
| shemaiah-prophet-rehoboams-day | sex, role, period | male, prophet; 997 BCE | 1 Ki 12:22-24; 2 Chr 12:15; event kingdom-divided | H / M |
| iddo-visionary-wrote-about | sex, role, period | male, prophet; 997-978 BCE | 2 Chr 9:29; 12:15; 13:22 (kings he wrote about) | H / L |
| azariah-son-of-oded | sex, role, period | male, prophet; c. 963 BCE | 2 Chr 15:1, 15:10; 977 - 14 = 963 | H / M |
| hanani-father-of-jehu | sex, role, period, tie | male, seer; 942 BCE; father of Jehu | 2 Chr 16:1, 16:7 (977 - 35 = 942); 2 Chr 19:2 | M |
| jehu-son-of-hanani | sex, role, parent, periods | male, prophet; between 975 and 953 BCE (Baasha); between 936 and 912 (Jehoshaphat) | 1 Ki 16:1-4; 2 Chr 19:2 | H / M |
| micaiah-son-of-imlah | sex, role, period, relation | male, prophet; c. 920 BCE; opponent of Ahab | 1 Ki 22:8, 22:34-37 | H / M |
| jahaziel-son-of-zechariah | sex, role, period | male, Levite prophet; between 936 and 912 BCE | 2 Chr 20:14-15 | H / M |
| eliezer-son-of-dodavahu | sex, role, period | male, prophet; between 919 and 917 BCE | 2 Chr 20:35-37 (Ahaziah of Israel's reign) | H / M |
| zechariah-son-of-jehoiada | sex, role, period | male, prophet; between 898 and 859 BCE | 2 Chr 24:20-22 (Jehoash of Judah) | H / M |
| oded-prophet-jehovah-samaria | sex, role, period | male, prophet; between 762 and 746 BCE | 2 Chr 28:5-9 (Ahaz) | H / M |
| urijah-son-of-shemaiah | sex, role, period | male, prophet; between 628 and 618 BCE | Jer 26:20-23 (Jehoiakim) | H / M |
| huldah | sex, role, period | female, prophet; 642 BCE | 2 Ki 22:3, 22:14; it-1 “Huldah”; Josiah's 18th year = 642 as in josiah-finds-the-law-book | H / M |
| hilkiah-high-priest | sex, role, period | male, priest; 642 BCE | 2 Ki 22:3-4 | H / M |
| shaphan | sex, period | male; 642 BCE | 2 Ki 22:3 | H / M |
| ahikam | sex, parent, period | male; son of shaphan; 642 BCE | 2 Ki 22:12-14; Jer 40:5 | H / M |
| baruch-son-of-neriah | sex, relation, periods | male; servant (scribe) of jeremiah; 625 BCE writing the scroll; from 607 BCE at Tahpanhes | Jer 36:1-4; 32:12; 43:5-7; it-1 “Baruch” (625) | H / H / M |
| seraiah-son-of-neriah | sex, relation, period | male; sibling of baruch; 614 BCE to Babylon | Jer 51:59; it-1 “Baruch” (brother); 617 - 3 = 614 | H / M |
| hananiah-son-of-azzur | sex, relation, period | male; opponent of jeremiah; 614 BCE | Jer 28:1 (4th year of Zedekiah) | H / M |
| ebed-melech | sex, period | male; 609-607 BCE | Jer 38:7-13; 39:15-18; siege dates from the events file | H / M |
| gedaliah-son-of-ahikam | sex, parent, period | male; son of ahikam; governor at Mizpah 607 BCE | Jer 40:5; 41:2; it-1 “Gedaliah” (no year) | H / M |
| ishmael-son-of-nethaniah | sex, relation, period | male; opponent of gedaliah; 607 BCE | Jer 41:1-3 | H / M |
| johanan-son-of-kareah | sex, period | male; 607 BCE to Tahpanhes | Jer 40:13; 43:5-7 | H / M |

### People: 05-exile-and-return.toml

| Entry | Field | Value | Basis | Conf |
| --- | --- | --- | --- | --- |
| ezekiel | sex, roles | male; prophet, priest | Ezek 1:3; it-1 “Ezekiel” | H |
| ezekiel | period (new) | 613 BCE - c. 591 BCE at Tel-abib | it-1 “Ezekiel” (613 call; 22 years to about 591); Ezek 1:1-2; 3:15; 29:17 | M |
| daniel | sex, roles, relations | male; prophet; companion of the three | Dan 1:6-7; it-1 “Daniel” | H (entry stays `low`) |
| daniel | period (new) | 536 BCE vision by the Tigris | Dan 10:1-4; it-1 “Daniel” (third year of Cyrus, 536) | H |
| shadrach, meshach, abednego | sex, aliases, period | male; Hananiah, Mishael, Azariah; from 617 BCE in Babylon | Dan 1:6-7; 2:49; 617 from it-1 “Daniel” | H / M |
| cyrus | sex, sources | male | Ezra 1:1-2 (existing values untouched) | H |
| zerubbabel | sex, ancestors, period | male; descent from david and jehoiachin; governed Judah from 537 | Matt 1:6-12; Hag 1:1; Ezra 3:2; 1 Chr 3:16-19; it-2 “Zerubbabel” | H |
| jeshua-son-of-jozadak | sex, role, ancestor, period | male, priest; grandson of seraiah-chief-priest; high priest from 537 | Ezra 3:2; Hag 1:1; 1 Chr 6:14-15; it-2 “Jeshua” | H |
| seraiah-chief-priest | sex, role, died | male, priest; died 607 BCE | 2 Ki 25:18-21; 1 Chr 6:14; it-1 “Ezra” (person) | H |
| haggai | sex, role, sources | male, prophet; 520 BCE period sourced | Hag 1:1; 2:10; it-1 “Haggai” | H |
| zechariah | sex, role, sources, period source | male, prophet; 520-518 BCE | Zech 1:1; 7:1; 520 + 2 = 518 | H / M |
| mordecai | sex, relation | male; relative (cousin, guardian) of esther | Esth 2:5-7; it-2 “Mordecai” | H |
| esther | sex, relation | female; cousin/ward of mordecai | Esth 2:7, 15-17; it-1 “Esther” | H |
| vashti | sex, period | female; 493 BCE banquet | Esth 1:3, 1:9; it-1 “Esther, Book of” | H / M |
| haman | sex, relation, period | male; opponent of mordecai; 489-484 BCE | Esth 3:1, 3:7, 7:10 (bounds) | H / L |
| ezra | sex, role, ancestor, period source | male, priest; ancestor seraiah-chief-priest; 468 BCE | Ezra 7:1-10; it-1 “Ezra” (person) | H; ancestor M |
| nehemiah | sex, relation, period sources | male; sibling of hanani; periods sourced | Neh 1:1-2; 2:1; 13:6; it-2 “Nehemiah” and “Nehemiah, Book of” | H |
| hanani-brother-of-nehemiah | sex, periods | male; 456 BCE at Shushan; after 455 in charge of Jerusalem | Neh 1:1-2; 7:2; it-2 “Nehemiah, Book of” | H / M |
| sanballat | sex, relation, period | male; opponent of nehemiah; 455 BCE | Neh 2:10, 19; 6:2; 13:28; it-2 “Sanballat” | H / M |
| tobiah-ammonite-official-opposed | sex, relation, periods | male; opponent; 455 BCE; after 443 BCE storeroom | Neh 2:10; 13:6-7 | H / M |
| geshem | sex, relation, period | male; opponent; 455 BCE | Neh 2:19; 6:2 | H / M |
| tattenai | sex, role, period | male, ruler; c. 520 BCE | Ezra 5:3; 6:6; it-1 “Ezra, Book of” (520) | H / M |
| malachi | sex, role | male, prophet; no period | Mal 1:1; it-2 “Malachi” (no ancestry, no year) | H |

### Events: 03-exile-and-return.toml

| Entry | Date | Basis | Conf |
| --- | --- | --- | --- |
| daniel-taken-to-babylon | 617 BCE (partOf jehoiachin-exiled) | Dan 1:1-7; it-1 “Daniel” (early 617) | H |
| ezekiel-called-by-the-chebar | 613 BCE | Ezek 1:1-3; it-1 “Ezekiel” | H |
| nebuchadnezzars-dream-of-the-image | c. 606 BCE | Dan 2:1; it-1 “Daniel” (second year, probably counted from 607) | L |
| gedaliah-governor-and-murder | 607 BCE | Jer 40:5; 41:1-3 (seventh month); the same year as the fall | M |
| flight-to-egypt | 607 BCE | Jer 43:4-7; it-1 “Ezra, Book of” (desolation from autumn 607) | M |
| jehoiachin-released | 580 BCE; alternatives 581 (it-1 “Evil-merodach”) and 561 (secular, JE Chronology) | 2 Ki 25:27; it-1 “Jehoiachin”, “Evil-merodach” | M |
| daniel-learns-seventy-years | between 539 and 538 BCE | Dan 9:1-2; 5:30-31 | M |
| cyrus-decree | 537 BCE; alternatives 538 (jw: it-1 “Ezra, Book of”) and 538 (secular, JE) | Ezra 1:1-4 | M |
| altar-rebuilt-at-jerusalem | 537 BCE | Ezra 3:1-2; it-1 “Ezra, Book of” | M |
| temple-foundation-laid | 536 BCE | Ezra 3:8-10; it-2 “Zerubbabel” | H |
| temple-work-banned | 522 BCE | Ezra 4:4-5, 4:24; it-2 “Zerubbabel” | M |
| temple-work-resumed | 520 BCE | Hag 1:1, 14-15; Ezra 5:1-2; it-1 “Ezra, Book of” | H |
| tattenai-inquiry-and-archive-search | between 520 and 515 BCE | Ezra 5:3; 6:1-2 | M |
| ahasuerus-banquet | 493 BCE | Esth 1:3; it-1 “Esther, Book of” | M |
| esther-made-queen | 489 BCE | Esth 2:16; 493 - 4 | M |
| haman-plots-against-the-jews | 484 BCE | Esth 3:7, 3:13; 493 - 9 | M |
| purim-established | 483 BCE | Esth 3:13; 9:20-26; Adar of the 12th year | L |
| ezra-journey-to-jerusalem | 468 BCE; alternative 458 (secular, JE Artaxerxes) | Ezra 7:7-9; it-1 “Ezra” (person) | H |
| ezra-ends-the-foreign-marriages | 468-467 BCE | Ezra 10:9, 10:16-17 | M |
| nehemiah-hears-of-jerusalem | 456 BCE; alternative 446 (secular, JE) | Neh 1:1-2; it-2 “Nehemiah, Book of” | H |
| nehemiah-commissioned | 455 BCE | Neh 2:1; it-2 “Nehemiah, Book of” | H |
| law-read-at-the-water-gate | 455 BCE | Neh 6:15; 8:1-2 | M |
| nehemiah-second-stay | from 443 BCE; alternative 433 (secular, JE) | Neh 13:6-7; it-2 “Nehemiah, Book of” | M |

Seed events extended: `return-from-exile` (people zerubbabel and jeshua, sources); `temple-rebuilt` (people,
sources, secular alternative 516 from JE “Jerusalem”); `walls-rebuilt` (people, sources, secular alternative
445 from JE “Artaxerxes”).

### Places: exile.toml

| Entry | Value | Basis | Conf |
| --- | --- | --- | --- |
| tel-abib | Babylonia, no coordinates | Ezek 3:15; 1:1-3 | H |
| mizpah-in-benjamin | Judah, no coordinates (id new, to keep it apart from other Mizpahs) | Jer 40:6; 41:1-3 | H |
| ecbatana | Persia, 34.81, 48.52, aliases Achmetha | Ezra 6:2; Wikipedia coordinates of “Ecbatana” (provisional) | M |

## Could not place / left out

- Prophets with no entry, because no verse or opened article gives a date or a place that I could
  support: Shaphat (father of Elisha), Gehazi, Naaman, Neriah, Hacaliah, Buzi, Abihail, Jair, Pedaiah,
  Shealtiel, Jehozadak, Pashhur son of Immer, Oded (father of Azariah), the unnamed men of God of
  1 Ki 13 and 20, the sons of the prophets, Shallum (husband of Huldah), Berechiah and Iddo
  (grandfather of Zechariah), Ashpenaz. All are named in the `notes` of their relatives.
  Jehoiada the priest (2 Ki 11-12) is not a prophet and belongs to the kings' batch.
- Dated periods of Isaiah, Hosea, Amos, Micah, Jonah, Joel, Nahum, Habakkuk, Zephaniah, Obadiah: they are
  in 04-divided-kingdom.toml, not mine, and I did not read their Insight articles; see "needs outside".
- Events not written: Daniel in the lions' den (Dan 6) and the fiery furnace (Dan 3), because Insight gives no
  year for either; Belshazzar's feast (same event as fall-of-babylon); the dedication of the temple and the
  Passover of Ezra 6:16-22 (the Nisan after the completion in Adar falls in the next calendar year and I could
  not settle the year); the dedication of the wall (Neh 12:27) and the covenant of Neh 9-10 (no year given);
  the letter of Jeremiah to the exiles (Jer 29); Ezra 4:6-23 (the order of the Persian kings is a
  world-history question for world-01); the deportation of 607 (it is `fall-of-jerusalem`) and of 617
  (`jehoiachin-exiled`).
- Years of Elijah's drought, Ahab's death, the ascension, and Malachi's prophesying: not in the opened articles.
- Esther's mother, Mordecai's parents, ages of anyone: not given.

## Disagreements and cautions

- Jehoiachin's release: it-1 “Jehoiachin” says evidently 580 BCE; it-1 “Evil-merodach” puts the king's
  accession (the year of the release) in 581. Kept 580 as the drawn year, 581 as an alternative.
  JE Chronology gives 561 (secular).
- Cyrus' decree: it-1 “Ezra, Book of” says late 538 or early 537; 537 kept. JE Chronology table: 538;
  its text elsewhere mentions a signing in October 539 (noted, not stored).
- Ezra's journey: JE “Artaxerxes” 458 (Artaxerxes I); JE “Ezra, Book of” reasons from Artaxerxes II to 397
  and JE “Chronology” gives 398: three secular readings, only 458 stored.
- Nehemiah: it-2 “Nehemiah” (person) says 455 BCE is not for Nehemiah son of Hacaliah but for another
  Nehemiah; the 455 for Nehemiah the governor rests on it-2 “Nehemiah, Book of” (Nisan of the 20th year).
  The article on the book does not say the wall was finished in 455; the seed event's 455 is the Nisan of the
  20th year plus 52 days, same year, an inference.
- Daniel taken in 617 (it-1 “Daniel”, "third year of Jehoiakim as tributary, begun spring 618") sits beside
  Jehoiakim's 628-618 in 04-divided-kingdom.toml; both are the stored values, the article does not reconcile
  them with the first year of Jehoiakim's reign.
- Zerubbabel: Shealtiel (Ezra 3:2) or Pedaiah (1 Chr 3:19); both named in notes, no parent link written.
  Sheshbazzar: Insight says "appears" to be the same man, so no separate entry; the checklist row
  `sheshbazzar` is unused.
- Ahasuerus = Xerxes I is "believed" in it-1 “Esther, Book of”; no entry written.
- Regnal years in Esther are counted from the third year = 493 (Insight): the seventh and twelfth years are
  my arithmetic and the month can fall in the following calendar year.

## Ids that are not in a checklist, or that differ from it

- `elijah` (checklist row: `elijah-prophet-be-sent`, which is this man, first ref 1 Ki 17:1; the checklist
  id would read as a prophecy about the Elijah of Mal 4:5).
- `shadrach`, `meshach`, `abednego` (checklist rows carry the Hebrew names: `hananiah-companion-daniel-named`,
  `mishael-companion-daniel-named`, `azariah-companion-daniel-named`).
- `mizpah-in-benjamin` (place) and every event id (events have no checklist rows used here).
- `jeshua-son-of-jozadak`, `seraiah-chief-priest`, `hanani-brother-of-nehemiah`,
  `tobiah-ammonite-official-opposed`, `gedaliah-son-of-ahikam`, `seraiah-son-of-neriah`, `hilkiah-high-priest`
  and the rest follow checklist ids.

## Needs outside my files

- world-01 (`people/world/`): Nebuchadnezzar exists (04-divided-kingdom); still needed: Evil-merodach,
  Belshazzar, Nabonidus, Darius the Mede, Darius I, Ahasuerus (Xerxes I), Artaxerxes (Longimanus),
  Cambyses/Artaxerxes of Ezra 4:7 if they decide so. Cyrus already exists in 05-exile-and-return.toml with
  id `cyrus` and a period `of = "medo-persian-empire"`: world-01 must link to it, not create it again.
  When those rulers exist, link them in `people` of: fall-of-babylon, ahasuerus-banquet, esther-made-queen,
  haman-plots-against-the-jews, purim-established, ezra-journey-to-jerusalem, nehemiah-commissioned,
  tattenai-inquiry-and-archive-search, temple-rebuilt, jehoiachin-released, daniel-learns-seventy-years.
- 04-divided-kingdom.toml (kings batch): the prophets there (jonah, joel, amos, hosea, isaiah, micah, nahum,
  zephaniah, habakkuk, jeremiah, obadiah) have no `sex`, `roles`, `sources`, and most have no period; their
  fathers (Amoz, Amittai, Beeri, Pethuel, Hilkiah of Anathoth, Cushi) are in the checklist but have no entry.
  Jeremiah's relations to baruch-son-of-neriah and the 607 flight could be added there.
  `jehoiachin` could take `parents`-side link from shealtiel only once Shealtiel exists.
- `regions/regions.toml`: Media has no region (Ecbatana sits in `persia`); Cyprus-like gaps are not mine.
- The seed entries of `ezekiel`, `daniel`, `cyrus` in 05 still say "not yet checked against Insight" in the
  file header; the header was updated, the entries' own default confidence stays `medium`.

## Merge note 2026-12-05 (project manager)

- The place this batch called `mizpah-in-benjamin` (Gedaliah's seat, Jer 40:6) is now
  `mizpah-of-gedaliah`: the Exodus–Judges batch had used `mizpah-in-benjamin` for the Mizpah of
  Samuel (1 Sam 7:5-16). Whether the two are one town was not checked in any opened source; they
  stay apart until it is.
- `jehoiachin-released` existed in both this batch and the world-powers batch. This batch's entry
  is kept (580 BCE, alternatives 581 and 561 secular); it now links `evil-merodach` and the two
  groups. The world batch's copy (581 BCE drawn, alternative 562 from Livius) was removed.

## Review 2026-12-05

Applied from the independent review. Opened this session: it-1 Asa (1200000397), it-1 Elisha
(1200001316), it-2 Mizpah, Mizpeh (1200003093), it-2 Malachi, Book of (1200002861), it-1 Esther,
Book of (1200001431), it-2 Zerubbabel (1200004716), it-1 Ezekiel (1200001469), it-2 Zechariah
(1200004681), it-2 Nehemiah, Book of (1200003213), it-1 Artaxerxes (1200000389), it-2 Persia,
Persians (1200003447), it-1 Chronology (1200000970, first 100,000 characters), it-1 Ezra, Book of
(1200001476), Jewish Encyclopedia Artaxerxes (1827); verses from disk. `check --strict`: 0 errors,
0 warnings.

1. `hanani-father-of-jehu`: 942 replaced by c. 962 BCE, `low`; arithmetic 997 - 35, both explanations of it-1 Asa
   (copyist's slip; count from the division), and the statement that the verse's year cannot be placed on Asa's own count. Opened it-1 Asa.
2. `oded-prophet-jehovah-samaria`: window and note now 761-746 (Ahaz in the data).
3. Whole-reign windows set to `low`: obadiah-steward-of-ahab, ahijah-the-shilonite (the 997-976 period; the "before 997" period stays medium), both periods
   of jehu-son-of-hanani, jahaziel, eliezer, zechariah-son-of-jehoiada, oded, urijah, micaiah, ebed-melech.
4. `elisha`: end c. 851 BCE, `medium`; 917 - 6 = 911, 911 - 60 = c. 851; inside Jehoash of Israel (c. 859 to c. 844); c. 844 was
   an upper bound. it-1 Elisha opened: no death year, and it does not say how the 60 was reckoned.
5. `nehemiah-second-stay`: `from` is "after 443 BCE", event `low`; 433 alternative reworded (JE Artaxerxes opened: return to court in 433, second visit undated). Neh 13:6-7 read.
6. Mizpah: it-2 "Mizpah, Mizpeh" (opened) treats 1 Sam 7:5-16 and Jer 40-41 together under the town of Benjamin; most favour Tell en-Nasbeh,
   about 12 km north of Jerusalem, Nebi Samwil (about 8 km north-west) as an alternative; the page gives no reasoning for either and no explicit
   argument for the identity. Ruling applied: one town. `mizpah-of-gedaliah` deleted from places/exile.toml; the event and the three
   periods (gedaliah, ishmael in 04-prophets, the event) point to `mizpah-in-benjamin`.
7. World rulers linked: fall-of-babylon (belshazzar, nabonidus, darius-mede-king-over; Dan 5:30-31 names Belshazzar and Darius, not Nabonidus; he was added as instructed),
   daniel-learns-seventy-years (darius-mede-king-over), the four Darius events, the four Ahasuerus events, the five Artaxerxes events; vashti
   got `spouses = ["ahasuerus-king-of-persia"]`. The "no entry here" sentences and both file headers are gone. The checker reported nothing, so no link was undone.
8. `zechariah`: it-2 Malachi, Book of states Zechariah 520-518 and Haggai 520; added as source, period `high`, note corrected.
9. `esther`: split into "life in Shushan" 493-489 and "queen" 489-c. 475.
10. `mordecai`: period now cites it-1 Esther, Book of (opened).
11. ahasuerus-banquet and vashti reworded as derived: the page gives 493 to about 475 for the book and does not state the third year.
12. `temple-work-banned`: `high` (it-2 Zerubbabel states 522; opened); Darius linked on Ezra 4:5, 24.
13. `nehemiah`: Neh 5:14 added to the 455-443 period (the verse says 20th to 32nd year, 12 years); it-2 Nehemiah, Book of gives 455 and part of 443.
14. `tattenai`: region and period region changed to `persia` (no region exists for Beyond the River; said in `notes`). `tattenai-inquiry-and-archive-search`: no
    `place`; `region = "judah"`; Babylon (Ezra 6:1) and Ecbatana (6:2) named in `notes`. The place `ecbatana` is no longer used by an event; it is still the place of the scroll in the note.
15. `elijah`: label now "from Ahab's reign to Jehoram of Judah's"; window kept (c. 940-c. 906), note says only 2 Chr 21:12 carries it to c. 906; 2 Ki 1-2 reach Ahaziah and the start of Jehoram of Israel; `low`.
16. `zechariah-son-of-jehoiada`: role `priest` added; 2 Chr 24:20 names only his father as priest, it-2 Zechariah (opened) calls him prophet-priest, so the source is Insight.
17. `ezekiel` 613-c. 591: `high` (it-1 Ezekiel states at least 22 years to about 591).
18. This log's counts corrected (see "Counts").
19. See below. 20. See below.

Why the dates differ (new rule), added to the secular alternatives: temple-rebuilt 516 (reasoning not found: it-1 Ezra, Book of gives 515 for Darius' sixth year without
saying how his years are counted; not supplied), walls-rebuilt 445, ezra-journey 458, nehemiah-hears 446, nehemiah-second-stay 433 (all: accession of Artaxerxes in 475, from it-2 Persia, Persians;
it-1 Artaxerxes only asserts "sound reason" and sends there), jehoiachin-released 561 (it-1 Chronology: accession of Nebuchadnezzar 625, fall in his 19th year, doubts about the secular Babylonian
lengths; it does not treat the release), cyrus-decree 538 (it-1 Chronology: seventy years of desolation to 537; it-1 Ezra, Book of: decree late 538 or early 537). The first 100,000 characters of
it-1 Chronology were read; the last 7,000 were not. The Ezra 458/397 alternative (JE Ezra, Book of, Artaxerxes II) is still not stored.

### For the project manager

- Place `mizpah-in-benjamin` (places/exodus-judges.toml, not edited here) still needs `Jer 40:6` (and Jer 41:1-3) in `refs`, the site note (Tell en-Nasbeh about 12 km north of Jerusalem, Nebi Samwil
  an alternative, it-2 "Mizpah, Mizpeh") and coordinates; its note still says it "may be the same town as mizpah-of-gedaliah", an id that no longer exists.
- Checklist ids: `elijah` = row `elijah-prophet-be-sent`; `shadrach` = `hananiah-companion-daniel-named`; `meshach` = `mishael-companion-daniel-named`; `abednego` = `azariah-companion-daniel-named`.
- Out of my files (people/04-divided-kingdom.toml): `jonah` c. 844 BCE and `jeremiah` 647-607 BCE: per the reviewer the Insight pages give no year for Jonah and no end year for Jeremiah. Not checked by me.
- No world-ruler link was undone. The `ecbatana` place has no event any more.
