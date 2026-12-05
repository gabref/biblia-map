# People batch 55: Jer 26:20 to Luke 3:29 (genealogy phase)

File: `data/timeline/people/05-exile-and-return-b55.toml`. Source of every name and link: the verse text on disk (NWT English and Italian). No Insight page was opened, so no publication is cited. Italian names checked against the Italian verses (0 mismatches).

## Counts

- Batch ids: 85. Added: 81 of them, plus 1 new id (`philip-district-ruler-ituraea`) = 82 people in the file.
- Left out (4): `gabriel`, `michael-archangel-prince-standing` (angels), `beelzebub` (a spirit ruler named in Matt 10:25), `gog-ruler-of-magog` (a prophetic ruler, Ezek 38). None has a family link or a time anchor. They can be added as undated entries if the owner wants them.
- Already present: none of my ids. Existing entries are only used as parents (zerubbabel, simon-of-cyrene, mary-mother-of-james-and-joses) or are children whose links are still to add (below).
- Own period: 1 (`philip-district-ruler-ituraea`, Luke 3:1, 29 CE, medium; same year as herod-antipas and lysanias). Estimated by the script: 16. Unplaced: 65 (their dated child or relative has no link to them yet; see "To add outside this file").
- Strict check: 0 errors; the only b55 warnings are "cannot be placed".

## Ids renamed / added

- New id: `philip-district-ruler-ituraea` (Luke 3:1). The row `philip-brother-of-herod` carries Matt 14:3 and Luke 3:1; the verses do not say the two Philips are one man, so Matt 14:3 keeps the row id (husband of Herodias, `spouses = ["herodias"]`) and Luke 3:1 gets its own dated entry (sibling of herod-antipas).
- Names are plainer than the rows: fathers get "(father of X)" or "(son of X)" in `name.en`; ids kept.
- Batch 56 (merged): `jorim` has `parents = ["matthat-son-of-levi"]` (Luke 3:29). b56's checklist id said the reverse but its entry is right.

## Possible same-person pairs (not merged)

- Matt 1:12-16 vs Luke 3:23-27: Joseph's father is Jacob (Matt) or Heli (Luke); Shealtiel's father is Jeconiah (Matt, 1 Chr 3:17) or Neri (Luke 3:27); Zerubbabel's son is Abiud (Matt) or Rhesa (Luke). Kept as two lines, both linked to Zerubbabel, with notes.
- Repeated names inside Luke 3: Melchi (3:24, 3:28), Mattathias (3:25, 3:26), Joseph (3:23, 3:24, 3:30), Levi (3:24, 3:29), Matthat (3:24, 3:29), Jesus (3:29). Each is its own entry.
- `jehozadak-father-high-priest` (Hag 1:1) and `jehozadak-son-of-seraiah` (1 Chr 6:14-15): probably one man; no verse names Joshua's grandfather, so kept apart.
- Azzur (Jer 28:1) and Azzur (Ezek 11:1); Cushi (Jer 36:14) and Cushi (Zeph 1:1); Shemaiah (Jer 26:20) and Shemaiah (Jer 36:12); Nethaniah (Jer 36:14) and Nethaniah (Jer 41:1); `hezekiah-ancestor-zephaniah-perhaps` and king Hezekiah; `ahasuerus-father-of-darius` (Dan 9:1) and Ahasuerus of Esther.
- `hoshaiah-father-of-jezaniah`: Jezaniah (Jer 42:1) and Azariah (Jer 43:2) are both his son; maybe one man. No Jezaniah son of Hoshaiah entry exists.
- `joses` (Mark 15:40) and `joseph-brother-of-jesus` (Mark 6:3 reads Joseph); `jonah-father-of-peter` (Matt 16:17) vs "John" in John 1:42; `barachiah`'s Zechariah vs zechariah-son-of-jehoiada.
- `zephaniah-father-of-josiah`: Josiah (Zech 6:10) and Hen (Zech 6:14) are both his son; maybe one man.

## Generations over the estimator's 6

- Zerubbabel to Joseph (Mary's husband): Matt has 10 steps (Abiud to Jacob), Luke 19. Reached from Zerubbabel now: Abiud to Eliud (Matt) and Rhesa to Mattathias son of Semein (Luke). Once Joseph gets his parents (below) the whole Matt line is reachable from Joseph. In Luke six men stay more than 6 from both ends: `maath`, `naggai`, `esli`, `nahum-son-of-esli`, `amos-son-of-nahum`, `mattathias-son-of-amos`.
- Luke 3:27-29 from Shealtiel: Neri 1, Melchi 2, Addi 3, Cosam 4, Elmadam 5, Er 6, Jesus 7, Eliezer 8, Jorim 9, then Matthat and Levi of b56. `jesus-son-of-eliezer`, `eliezer-son-of-jorim` and `jorim` are beyond 6 from Shealtiel; the Neri chain is also unplaced until Shealtiel gets Neri as parent.
- Estimates for the Gospel pairs come from the mother's scene: `joses`, `james-the-less`, `alexander-son-of-simon` 40-85 CE; `philip-brother-of-herod` 10-55 CE (via Herodias, 32 CE). These are generation-based floruit windows, not the men's ages in the scene; the PM may widen or drop them.

## To add outside this file (format id|key|other)

- urijah-son-of-shemaiah|parents|shemaiah-father-prophet-urijah (Jer 26:20)
- hananiah-son-of-azzur|parents|azzur-father-prophet-hananiah (Jer 28:1)
- ahab-son-of-kolaiah|parents|kolaiah-father-false-prophet (Jer 29:21)
- baruch-son-of-neriah|parents|neriah (Jer 32:12); seraiah-son-of-neriah|parents|neriah (Jer 51:59)
- jaazaniah-son-of-jeremiah|parents|jeremiah-father-of-jaazaniah (Jer 35:3)
- maaseiah-son-of-shallum|parents|shallum-father-doorkeeper-maaseiah (Jer 35:4)
- delaiah-son-of-shemaiah|parents|shemaiah-father-prince-delaiah (Jer 36:12)
- jehudi|parents|nethaniah-father-of-jehudi (Jer 36:14)
- shelemiah-son-of-abdeel|parents|abdeel; seraiah-son-of-azriel|parents|azriel-father-of-seraiah (Jer 36:26)
- jehucal|parents|shelemiah-father-of-jehucal (Jer 37:3)
- irijah|ancestors|hananiah-grandfather-irijah (Jer 37:13; Irijah's father Shelemiah has no entry)
- shephatiah-son-of-mattan|parents|mattan-father-of-shephatiah; gedaliah-son-of-pashhur|parents|pashhur-father-prince-gedaliah (Jer 38:1)
- nethaniah-father-of-ishmael|parents|elishama-grandfather-ishmael-royal (Jer 41:1)
- azariah-son-of-hoshaiah|parents|hoshaiah-father-of-jezaniah (Jer 43:2)
- ezekiel|parents|buzi (Ezek 1:3)
- jaazaniah-son-of-azzur|parents|azzur-father-prince-jaazaniah; pelatiah-son-of-benaiah|parents|benaiah-father-of-pelatiah (Ezek 11:1)
- darius-mede-king-over|parents|ahasuerus-father-of-darius (Dan 9:1)
- hosea|parents|beeri-father-prophet-hosea (Hos 1:1); gomer-daughter-of-diblaim|parents|diblaim (Hos 1:3); joel|parents|pethuel (Joel 1:1)
- zephaniah|parents|cushi-father-prophet-zephaniah (Zeph 1:1)
- jeshua-son-of-jozadak|parents|jehozadak-father-high-priest (Hag 1:1)
- zechariah|parents|berechiah-father-prophet-zechariah (Zech 1:1); Berechiah's father Iddo has no entry in the data
- josiah-son-of-zephaniah|parents|zephaniah-father-of-josiah (Zech 6:10); hen|parents|zephaniah-father-of-josiah (Zech 6:14)
- zerubbabel|parents|shealtiel (Matt 1:12; Luke 3:27)
- shealtiel|parents|neri (Luke 3:27, besides jehoiachin)
- joseph-husband-of-mary|parents|jacob-father-of-joseph (Matt 1:16) and |heli (Luke 3:23)
- peter|parents|jonah-father-of-peter (Matt 16:17)
- bartimaeus|parents|timaeus (Mark 10:46); rufus|parents|simon-of-cyrene (Mark 15:21)
- anna|parents|phanuel (Luke 2:36)
- herodias|spouses|philip-brother-of-herod (Matt 14:3)
- Luke 3:35-36: no man of this batch is the son of Cainan. The existing `shelah` (Gen 11) is the one Luke 3:35 calls "son of Shelah, son of Cainan" (Cainan is the father of Shelah in the verse order, entry `cainan` of b56); its parents are for the PM to settle against Gen 11.
- Refs to add: zerubbabel `Matt 1:12-13`, `Luke 3:27`; shealtiel `Luke 3:27`; jesus `Luke 3:23-38`.

## People added

| id | parents / spouse | window | verse |
| --- | --- | --- | --- |
| `shemaiah-father-prophet-urijah` | - | unplaced | Jer 26:20 |
| `azzur-father-prophet-hananiah` | - | unplaced | Jer 28:1 |
| `kolaiah-father-false-prophet` | - | unplaced | Jer 29:21 |
| `mahseiah` | - | unplaced | Jer 32:12, Jer 51:59 |
| `neriah` | mahseiah | unplaced | Jer 32:12, Jer 36:4, Jer 51:59 |
| `habazziniah` | - | unplaced | Jer 35:3 |
| `jeremiah-father-of-jaazaniah` | habazziniah | unplaced | Jer 35:3 |
| `igdaliah` | - | unplaced | Jer 35:4 |
| `hanan-son-of-igdaliah` | igdaliah | unplaced | Jer 35:4 |
| `shallum-father-doorkeeper-maaseiah` | - | unplaced | Jer 35:4 |
| `shemaiah-father-prince-delaiah` | - | unplaced | Jer 36:12 |
| `cushi-ancestor-jehudi` | - | unplaced | Jer 36:14 |
| `shelemiah-son-of-cushi` | cushi-ancestor-jehudi | unplaced | Jer 36:14 |
| `nethaniah-father-of-jehudi` | shelemiah-son-of-cushi | unplaced | Jer 36:14 |
| `abdeel` | - | unplaced | Jer 36:26 |
| `azriel-father-of-seraiah` | - | unplaced | Jer 36:26 |
| `shelemiah-father-of-jehucal` | - | unplaced | Jer 37:3, Jer 38:1 |
| `hananiah-grandfather-irijah` | - | unplaced | Jer 37:13 |
| `mattan-father-of-shephatiah` | - | unplaced | Jer 38:1 |
| `pashhur-father-prince-gedaliah` | - | unplaced | Jer 38:1 |
| `ephai` | - | unplaced | Jer 40:8 |
| `elishama-grandfather-ishmael-royal` | - | unplaced | Jer 41:1 |
| `hoshaiah-father-of-jezaniah` | - | unplaced | Jer 42:1, Jer 43:2 |
| `buzi` | - | unplaced | Ezek 1:3 |
| `azzur-father-prince-jaazaniah` | - | unplaced | Ezek 11:1 |
| `benaiah-father-of-pelatiah` | - | unplaced | Ezek 11:1 |
| `ahasuerus-father-of-darius` | - | unplaced | Dan 9:1 |
| `beeri-father-prophet-hosea` | - | unplaced | Hos 1:1 |
| `diblaim` | - | unplaced | Hos 1:3 |
| `pethuel` | - | unplaced | Joel 1:1 |
| `hezekiah-ancestor-zephaniah-perhaps` | - | unplaced | Zeph 1:1 |
| `amariah-ancestor-prophet-zephaniah` | hezekiah-ancestor-zephaniah-perhaps | unplaced | Zeph 1:1 |
| `gedaliah-ancestor-prophet-zephaniah` | amariah-ancestor-prophet-zephaniah | unplaced | Zeph 1:1 |
| `cushi-father-prophet-zephaniah` | gedaliah-ancestor-prophet-zephaniah | unplaced | Zeph 1:1 |
| `jehozadak-father-high-priest` | - | unplaced | Hag 1:1 |
| `berechiah-father-prophet-zechariah` | - | unplaced | Zech 1:1, Zech 1:7 |
| `zephaniah-father-of-josiah` | - | unplaced | Zech 6:10, Zech 6:14 |
| `abiud` | zerubbabel | 530 BCE – 485 BCE (est.) | Matt 1:13 |
| `eliakim-son-of-abiud` | abiud | 515 BCE – 435 BCE (est.) | Matt 1:13 |
| `azor` | eliakim-son-of-abiud | 505 BCE – 385 BCE (est.) | Matt 1:13, Matt 1:14 |
| `zadok-son-of-azor` | azor | 495 BCE – 335 BCE (est.) | Matt 1:14 |
| `achim` | zadok-son-of-azor | 485 BCE – 285 BCE (est.) | Matt 1:14 |
| `eliud` | achim | 475 BCE – 235 BCE (est.) | Matt 1:14, Matt 1:15 |
| `eleazar-son-of-eliud` | eliud | unplaced | Matt 1:15 |
| `matthan` | eleazar-son-of-eliud | unplaced | Matt 1:15 |
| `jacob-father-of-joseph` | matthan | unplaced | Matt 1:15, Matt 1:16 |
| `philip-brother-of-herod` | spouse: herodias | 10 CE – 55 CE (est.) | Matt 14:3 |
| `philip-district-ruler-ituraea` | - | 29 CE (own period) | Luke 3:1 |
| `jonah-father-of-peter` | - | unplaced | Matt 16:17 |
| `barachiah` | - | unplaced | Matt 23:35 |
| `joses` | mary-mother-of-james-and-joses | 40 CE – 85 CE (est.) | Matt 27:56, Mark 15:40 |
| `james-the-less` | mary-mother-of-james-and-joses | 40 CE – 85 CE (est.) | Mark 15:40 |
| `timaeus` | - | unplaced | Mark 10:46 |
| `alexander-son-of-simon` | simon-of-cyrene | 40 CE – 85 CE (est.) | Mark 15:21 |
| `phanuel` | - | unplaced | Luke 2:36 |
| `heli` | matthat-father-of-heli | unplaced | Luke 3:23 |
| `matthat-father-of-heli` | levi-son-of-melchi | unplaced | Luke 3:24 |
| `levi-son-of-melchi` | melchi-son-of-jannai | unplaced | Luke 3:24 |
| `melchi-son-of-jannai` | jannai | unplaced | Luke 3:24 |
| `jannai` | joseph-son-of-mattathias | unplaced | Luke 3:24 |
| `joseph-son-of-mattathias` | mattathias-son-of-amos | unplaced | Luke 3:24, Luke 3:25 |
| `mattathias-son-of-amos` | amos-son-of-nahum | unplaced | Luke 3:25 |
| `amos-son-of-nahum` | nahum-son-of-esli | unplaced | Luke 3:25 |
| `nahum-son-of-esli` | esli | unplaced | Luke 3:25 |
| `esli` | naggai | unplaced | Luke 3:25 |
| `naggai` | maath | unplaced | Luke 3:25 |
| `maath` | mattathias-son-of-semein | unplaced | Luke 3:26 |
| `mattathias-son-of-semein` | semein | 475 BCE – 235 BCE (est.) | Luke 3:26 |
| `semein` | josech | 485 BCE – 285 BCE (est.) | Luke 3:26 |
| `josech` | joda | 495 BCE – 335 BCE (est.) | Luke 3:26 |
| `joda` | joanan | 505 BCE – 385 BCE (est.) | Luke 3:26 |
| `joanan` | rhesa | 515 BCE – 435 BCE (est.) | Luke 3:27 |
| `rhesa` | zerubbabel | 530 BCE – 485 BCE (est.) | Luke 3:27 |
| `neri` | melchi-son-of-addi | unplaced | Luke 3:27 |
| `melchi-son-of-addi` | addi | unplaced | Luke 3:28 |
| `addi` | cosam | unplaced | Luke 3:28 |
| `cosam` | elmadam | unplaced | Luke 3:28 |
| `elmadam` | er-son-of-jesus | unplaced | Luke 3:28 |
| `er-son-of-jesus` | jesus-son-of-eliezer | unplaced | Luke 3:28, Luke 3:29 |
| `jesus-son-of-eliezer` | eliezer-son-of-jorim | unplaced | Luke 3:29 |
| `eliezer-son-of-jorim` | jorim | unplaced | Luke 3:29 |
| `jorim` | matthat-son-of-levi | unplaced | Luke 3:29 |
