# Research log: genesis-01 (people and events of Genesis)

Batch `genesis-01`. Files: `data/timeline/people/01-patriarchs.toml`, `data/timeline/events/01-genesis-to-judges.toml` (Genesis entries only; Exodus-to-Judges entries untouched), `data/timeline/lineages/genesis.toml` (new). No places file was needed.

## Counts

- People: 74 entries in the file; 7 existing entries changed (adam, noah, abraham, sarah, isaac, jacob, joseph: values kept, sources, parents, spouses, sex, roles, notes added), 67 new.
- Events: 43 Genesis entries; 5 existing changed (creation-of-adam, flood, abraham-leaves-ur, abraham-enters-canaan, jacob-enters-egypt: dates kept, sources/people/notes added, confidence raised where the page states the year), 38 new.
- Lineages: 1 new (`adam-to-jacob`, Gen 5:3-32, 11:10-26, 25:19-26; the whole chain in `through`).
- Places: 0 (none needed).

## Method and sources opened

Everything is `review` pending. `importance`: `major` for adam, noah, abraham, jacob, joseph and the creation, Flood, arrival-in-Canaan entries; `minor` for wives, relatives and the like; this is editorial judgment.
Pages opened on wol.jw.org (Insight on the Scriptures; the page reader summarised each, I asked for the stated figures and for what the page does not say):

- it-1 “Chronology” https://wol.jw.org/en/wol/d/r1/lp-e/1200000970 (read the first 100000 characters; the end was not read)
- it-1 “Abraham” .../1200000060, it-1 “Isaac” .../1200002203, it-1 “Jacob” .../1200002279, it-1 “Esau” .../1200001417, it-1 “Ishmael” .../1200002215, it-1 “Babel” .../1200000529
- it-2 “Joseph” .../1200002515, it-2 “Noah” .../1200003266, it-2 “Shem” .../1200003997, it-2 “Peleg” .../1200003421, it-2 “Melchizedek” .../1200002970, it-2 “Laban” .../1200002655, it-2 “Sodom” .../1200004176, it-2 “Lot, II” .../1200002776
Verse text read from `frontend/public/generated/nwtsty/verse-text/` (and the Italian text for names). Every verse cited as the basis of a date, an age or a family tie was read. Broad range references kept from the seed entries or given as the main passage (for example Gen 2:7-5:5, Gen 11:26-25:10, Gen 25:19-50:14) were not read verse by verse.

## Every fact added

Confidence is the entry's or the value's own. Where a year is derived, the arithmetic is in the entry's `notes`.

| Entry | Field | Value | Basis | Confidence |
| --- | --- | --- | --- | --- |
| adam (changed) | born | 4026 BCE | it-1 “Chronology” | high |
| adam (changed) | died | 3096 BCE | Gen 5:5 (arithmetic in notes) | medium |
| adam (changed) | spouses | eve | verses in refs: Gen 2:7-5:5 | medium |
| adam (changed) | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| eve | born | c. 4026 BCE | Gen 2:21-22 (arithmetic in notes) | low |
| eve | spouses | adam | verses in refs: Gen 2:21-22; Gen 3:20; Gen 4:1; Gen 4:25 | medium |
| eve | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| cain | born | after 4026 BCE | Gen 4:1 (arithmetic in notes) | medium |
| cain | parents | adam, eve | verses in refs: Gen 4:1-2; Gen 4:8 | medium |
| cain | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| abel | born | after 4026 BCE | Gen 4:2 (arithmetic in notes) | medium |
| abel | died | before 3896 BCE | Gen 4:8; Gen 4:25; Gen 5:3 (arithmetic in notes) | medium |
| abel | parents | adam, eve | verses in refs: Gen 4:2; Gen 4:8 | medium |
| abel | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| seth | born | 3896 BCE | Gen 5:3; it-1 “Chronology” (arithmetic in notes) | medium |
| seth | died | 2984 BCE | Gen 5:6-8 (arithmetic in notes) | medium |
| seth | parents | adam, eve | verses in refs: Gen 5:3-8 | medium |
| seth | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| enosh | born | 3791 BCE | Gen 5:6; it-1 “Chronology” (arithmetic in notes) | medium |
| enosh | died | 2886 BCE | Gen 5:9-11 (arithmetic in notes) | medium |
| enosh | parents | seth | verses in refs: Gen 5:6-11 | medium |
| enosh | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| kenan | born | 3701 BCE | Gen 5:9; it-1 “Chronology” (arithmetic in notes) | medium |
| kenan | died | 2791 BCE | Gen 5:12-14 (arithmetic in notes) | medium |
| kenan | parents | enosh | verses in refs: Gen 5:9-14 | medium |
| kenan | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| mahalalel | born | 3631 BCE | Gen 5:12; it-1 “Chronology” (arithmetic in notes) | medium |
| mahalalel | died | 2736 BCE | Gen 5:15-17 (arithmetic in notes) | medium |
| mahalalel | parents | kenan | verses in refs: Gen 5:12-17 | medium |
| mahalalel | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| jared | born | 3566 BCE | Gen 5:15; it-1 “Chronology” (arithmetic in notes) | medium |
| jared | died | 2604 BCE | Gen 5:18-20 (arithmetic in notes) | medium |
| jared | parents | mahalalel | verses in refs: Gen 5:15-20 | medium |
| jared | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| enoch-son-of-jared | born | 3404 BCE | Gen 5:18; it-1 “Chronology” (arithmetic in notes) | medium |
| enoch-son-of-jared | died | 3039 BCE | Gen 5:21-24 (arithmetic in notes) | medium |
| enoch-son-of-jared | parents | jared | verses in refs: Gen 5:18-24 | medium |
| enoch-son-of-jared | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| methuselah | born | 3339 BCE | Gen 5:21; it-1 “Chronology” (arithmetic in notes) | medium |
| methuselah | died | 2370 BCE | Gen 5:25-27 (arithmetic in notes) | medium |
| methuselah | parents | enoch-son-of-jared | verses in refs: Gen 5:21-27 | medium |
| methuselah | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| lamech-father-of-noah | born | 3152 BCE | Gen 5:25; it-1 “Chronology” (arithmetic in notes) | medium |
| lamech-father-of-noah | died | 2375 BCE | Gen 5:28-31 (arithmetic in notes) | medium |
| lamech-father-of-noah | parents | methuselah | verses in refs: Gen 5:25-31 | medium |
| lamech-father-of-noah | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| noah (changed) | born | 2970 BCE | it-2 “Noah”; it-1 “Chronology” | high |
| noah (changed) | died | 2020 BCE | Gen 9:28-29 (arithmetic in notes) | medium |
| noah (changed) | parents | lamech-father-of-noah | verses in refs: Gen 5:28-9:29 | medium |
| noah (changed) | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| shem | born | 2468 BCE | it-2 “Shem”; Gen 11:10 | high |
| shem | died | 1868 BCE | Gen 11:10-11 (arithmetic in notes) | medium |
| shem | parents | noah | verses in refs: Gen 5:32; Gen 10:21-22; Gen 11:10-11 | medium |
| shem | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| japheth | born | 2470 BCE | it-2 “Noah”; Gen 5:32; Gen 10:21 (arithmetic in notes) | medium |
| japheth | parents | noah | verses in refs: Gen 5:32; Gen 10:21 | medium |
| japheth | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| ham | born | between 2470 BCE and 2370 BCE |  (arithmetic in notes) | low |
| ham | parents | noah | verses in refs: Gen 5:32; Gen 9:18 | medium |
| ham | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| canaan-son-of-ham | born | after 2369 BCE | Gen 9:18; Gen 10:1 (arithmetic in notes) | medium |
| canaan-son-of-ham | parents | ham | verses in refs: Gen 9:18; Gen 10:6; Gen 10:15 | medium |
| canaan-son-of-ham | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| arpachshad | born | 2368 BCE | it-2 “Shem”; it-1 “Chronology” | high |
| arpachshad | died | 1930 BCE | Gen 11:12-13 (arithmetic in notes) | medium |
| arpachshad | parents | shem | verses in refs: Gen 11:10-13 | medium |
| arpachshad | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| shelah-son-of-arpachshad | born | 2333 BCE | Gen 11:12; it-1 “Chronology” (arithmetic in notes) | medium |
| shelah-son-of-arpachshad | died | 1900 BCE | Gen 11:14-15 (arithmetic in notes) | medium |
| shelah-son-of-arpachshad | parents | arpachshad | verses in refs: Gen 11:12-15 | medium |
| shelah-son-of-arpachshad | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| eber-father-of-peleg | born | 2303 BCE | Gen 11:14; it-1 “Chronology” (arithmetic in notes) | medium |
| eber-father-of-peleg | died | 1839 BCE | Gen 11:16-17 (arithmetic in notes) | medium |
| eber-father-of-peleg | parents | shelah-son-of-arpachshad | verses in refs: Gen 11:14-17 | medium |
| eber-father-of-peleg | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| peleg | born | 2269 BCE | it-2 “Peleg”; Gen 11:16 | high |
| peleg | died | 2030 BCE | it-2 “Peleg”; Gen 11:18-19 | high |
| peleg | parents | eber-father-of-peleg | verses in refs: Gen 11:16-19 | medium |
| peleg | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| reu | born | 2239 BCE | Gen 11:18; it-1 “Chronology” (arithmetic in notes) | medium |
| reu | died | 2000 BCE | Gen 11:20-21 (arithmetic in notes) | medium |
| reu | parents | peleg | verses in refs: Gen 11:18-21 | medium |
| reu | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| serug | born | 2207 BCE | Gen 11:20; it-1 “Chronology” (arithmetic in notes) | medium |
| serug | died | 1977 BCE | Gen 11:22-23 (arithmetic in notes) | medium |
| serug | parents | reu | verses in refs: Gen 11:20-23 | medium |
| serug | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| nahor-son-of-serug | born | 2177 BCE | Gen 11:22; it-1 “Chronology” (arithmetic in notes) | medium |
| nahor-son-of-serug | died | 2029 BCE | Gen 11:24-25 (arithmetic in notes) | medium |
| nahor-son-of-serug | parents | serug | verses in refs: Gen 11:22-25 | medium |
| nahor-son-of-serug | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| terah | born | 2148 BCE | Gen 11:24; it-1 “Chronology” (arithmetic in notes) | medium |
| terah | died | 1943 BCE | Gen 11:32; Gen 12:4; it-1 “Chronology” (arithmetic in notes) | medium |
| terah | period (haran) | 1943 BCE | Gen 11:31-32 | medium |
| terah | parents | nahor-son-of-serug | verses in refs: Gen 11:24-32 | medium |
| terah | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| abraham (changed) | born | 2018 BCE | it-1 “Abraham” | high |
| abraham (changed) | died | 1843 BCE | it-1 “Abraham”; Gen 25:7 | high |
| abraham (changed) | period (haran) | … to 1943 BCE |  | low |
| abraham (changed) | period (egypt) | c. 1943 BCE |  | low |
| abraham (changed) | parents | terah | verses in refs: Gen 11:26-25:10; Acts 7:2-4 | medium |
| abraham (changed) | spouses | sarah, hagar, keturah | verses in refs: Gen 11:26-25:10; Acts 7:2-4 | medium |
| abraham (changed) | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| sarah (changed) | born | 2008 BCE | Gen 17:17; Gen 21:5 (arithmetic in notes) | medium |
| sarah (changed) | died | 1881 BCE | it-1 “Abraham”; Gen 23:1 | high |
| sarah (changed) | spouses | abraham | verses in refs: Gen 11:29-23:20 | medium |
| sarah (changed) | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| isaac (changed) | born | 1918 BCE | it-1 “Isaac”; it-1 “Abraham” | high |
| isaac (changed) | died | 1738 BCE | it-1 “Isaac”; Gen 35:28 | high |
| isaac (changed) | parents | abraham, sarah | verses in refs: Gen 21:1-35:29 | medium |
| isaac (changed) | spouses | rebekah | verses in refs: Gen 21:1-35:29 | medium |
| isaac (changed) | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| jacob (changed) | born | 1858 BCE | it-1 “Esau”; Gen 25:26 | high |
| jacob (changed) | died | 1711 BCE | it-1 “Jacob”; Gen 47:28 | high |
| jacob (changed) | parents | isaac, rebekah | verses in refs: Gen 25:19-50:14 | medium |
| jacob (changed) | spouses | leah, rachel, bilhah, zilpah | verses in refs: Gen 25:19-50:14 | medium |
| jacob (changed) | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| joseph (changed) | born | 1767 BCE | Gen 37:2; it-1 “Jacob” (arithmetic in notes) | medium |
| joseph (changed) | died | 1657 BCE | Gen 50:26 (arithmetic in notes) | medium |
| joseph (changed) | period (egypt, governed) | 1737 BCE to … | Gen 41:45-46 | medium |
| joseph (changed) | parents | jacob, rachel | verses in refs: Gen 30:22-50:26 | medium |
| joseph (changed) | spouses | asenath | verses in refs: Gen 30:22-50:26 | medium |
| joseph (changed) | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| reuben | born | between 1774 BCE and 1767 BCE |  (arithmetic in notes) | low |
| reuben | parents | jacob, leah | verses in refs: Gen 35:23-26 | medium |
| reuben | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| simeon-son-of-jacob | born | between 1774 BCE and 1767 BCE |  (arithmetic in notes) | low |
| simeon-son-of-jacob | parents | jacob, leah | verses in refs: Gen 35:23-26 | medium |
| simeon-son-of-jacob | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| levi-son-of-jacob | born | between 1774 BCE and 1767 BCE |  (arithmetic in notes) | low |
| levi-son-of-jacob | parents | jacob, leah | verses in refs: Gen 35:23-26 | medium |
| levi-son-of-jacob | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| judah-son-of-jacob | born | between 1774 BCE and 1767 BCE |  (arithmetic in notes) | low |
| judah-son-of-jacob | parents | jacob, leah | verses in refs: Gen 35:23-26 | medium |
| judah-son-of-jacob | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| dan-son-of-jacob | born | between 1774 BCE and 1767 BCE |  (arithmetic in notes) | low |
| dan-son-of-jacob | parents | jacob, bilhah | verses in refs: Gen 35:23-26 | medium |
| dan-son-of-jacob | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| naphtali | born | between 1774 BCE and 1767 BCE |  (arithmetic in notes) | low |
| naphtali | parents | jacob, bilhah | verses in refs: Gen 35:23-26 | medium |
| naphtali | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| gad-son-of-jacob | born | between 1774 BCE and 1767 BCE |  (arithmetic in notes) | low |
| gad-son-of-jacob | parents | jacob, zilpah | verses in refs: Gen 35:23-26 | medium |
| gad-son-of-jacob | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| asher | born | between 1774 BCE and 1767 BCE |  (arithmetic in notes) | low |
| asher | parents | jacob, zilpah | verses in refs: Gen 35:23-26 | medium |
| asher | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| issachar | born | between 1774 BCE and 1767 BCE |  (arithmetic in notes) | low |
| issachar | parents | jacob, leah | verses in refs: Gen 35:23-26 | medium |
| issachar | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| zebulun | born | between 1774 BCE and 1767 BCE |  (arithmetic in notes) | low |
| zebulun | parents | jacob, leah | verses in refs: Gen 35:23-26 | medium |
| zebulun | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| benjamin | born | between 1761 BCE and 1751 BCE |  (arithmetic in notes) | low |
| benjamin | parents | jacob, rachel | verses in refs: Gen 35:16-18; Gen 35:24 | medium |
| benjamin | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| dinah | born | between 1774 BCE and 1767 BCE |  (arithmetic in notes) | low |
| dinah | parents | jacob, leah | verses in refs: Gen 30:21; Gen 34:1-2 | medium |
| dinah | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| rebekah | period (canaan) | 1878 BCE to … | Gen 24:67; it-1 “Isaac” | medium |
| rebekah | parents | bethuel | verses in refs: Gen 24:15; Gen 24:67; Gen 25:20; Gen 25:26; Gen 49:31 | medium |
| rebekah | spouses | isaac | verses in refs: Gen 24:15; Gen 24:67; Gen 25:20; Gen 25:26; Gen 49:31 | medium |
| rebekah | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| leah | period (haran) | 1774-1761 BCE | Gen 29:20-30; Gen 31:41 | medium |
| leah | period (canaan) | 1761 BCE to … | Gen 33:18; Gen 49:31 | medium |
| leah | parents | laban | verses in refs: Gen 29:16; Gen 29:23; Gen 29:31-35; Gen 49:31 | medium |
| leah | spouses | jacob | verses in refs: Gen 29:16; Gen 29:23; Gen 29:31-35; Gen 49:31 | medium |
| leah | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| rachel | died | between 1761 BCE and 1751 BCE |  (arithmetic in notes) | low |
| rachel | period (haran) | 1774-1761 BCE | Gen 29:20-30; Gen 31:41 | medium |
| rachel | parents | laban | verses in refs: Gen 29:9-10; Gen 29:28; Gen 30:22-24; Gen 35:16-20 | medium |
| rachel | spouses | jacob | verses in refs: Gen 29:9-10; Gen 29:28; Gen 30:22-24; Gen 35:16-20 | medium |
| rachel | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| zilpah | period (haran) | 1774-1761 BCE | Gen 29:20-30; Gen 31:41 | medium |
| zilpah | period (canaan) | 1761 BCE to … | Gen 37:2 | low |
| zilpah | spouses | jacob | verses in refs: Gen 29:24; Gen 35:26 | medium |
| zilpah | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| bilhah | period (haran) | 1774-1761 BCE | Gen 29:20-30; Gen 31:41 | medium |
| bilhah | period (canaan) | 1761 BCE to … | Gen 37:2 | low |
| bilhah | spouses | jacob | verses in refs: Gen 29:29; Gen 35:25 | medium |
| bilhah | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| laban | period (haran) | 1781-1761 BCE | Gen 31:41; it-2 “Laban” | medium |
| laban | parents | bethuel | verses in refs: Gen 24:29; Gen 28:5; Gen 29:13-16; Gen 31:38-41 | medium |
| laban | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| bethuel | period (aram) | 1878 BCE | Gen 24:50; Gen 25:20 | low |
| bethuel | parents | nahor-son-of-terah, milcah-wife-of-nahor | verses in refs: Gen 22:20-23; Gen 24:50 | medium |
| bethuel | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| nahor-son-of-terah | born | after 2078 BCE | Gen 11:26 (arithmetic in notes) | medium |
| nahor-son-of-terah | parents | terah | verses in refs: Gen 11:26-29; Gen 22:20-23 | medium |
| nahor-son-of-terah | spouses | milcah-wife-of-nahor | verses in refs: Gen 11:26-29; Gen 22:20-23 | medium |
| nahor-son-of-terah | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| haran-son-of-terah | born | after 2078 BCE | Gen 11:26 (arithmetic in notes) | medium |
| haran-son-of-terah | died | before 1943 BCE | Gen 11:28; Gen 11:32 (arithmetic in notes) | medium |
| haran-son-of-terah | parents | terah | verses in refs: Gen 11:26-28 | medium |
| haran-son-of-terah | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| milcah-wife-of-nahor | born | after 2078 BCE | Gen 11:29 (arithmetic in notes) | low |
| milcah-wife-of-nahor | parents | haran-son-of-terah | verses in refs: Gen 11:29; Gen 22:20-23 | medium |
| milcah-wife-of-nahor | spouses | nahor-son-of-terah | verses in refs: Gen 11:29; Gen 22:20-23 | medium |
| milcah-wife-of-nahor | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| lot | period (canaan) | 1943 BCE to … | Gen 12:4-5; Gen 13:12 | medium |
| lot | parents | haran-son-of-terah | verses in refs: Gen 11:27-31; Gen 12:4-5; Gen 13:1-12; Gen 14:12; Gen 19:30-38 | medium |
| lot | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| moab | born | after 1919 BCE | Gen 19:36-38 (arithmetic in notes) | low |
| moab | parents | lot | verses in refs: Gen 19:36-37 | medium |
| moab | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| ben-ammi | born | after 1919 BCE | Gen 19:36-38 (arithmetic in notes) | low |
| ben-ammi | parents | lot | verses in refs: Gen 19:36; Gen 19:38 | medium |
| ben-ammi | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| hagar | period (canaan) | … to 1913 BCE | Gen 16:3; it-1 “Abraham” | medium |
| hagar | period (beer-sheba) | 1913 BCE to … | Gen 21:14; it-1 “Abraham” | low |
| hagar | spouses | abraham | verses in refs: Gen 16:1-4; Gen 16:15-16; Gen 21:14 | medium |
| hagar | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| ishmael-son-of-abraham | born | 1932 BCE | it-1 “Ishmael”; Gen 16:16 | high |
| ishmael-son-of-abraham | died | 1795 BCE | it-1 “Ishmael”; Gen 25:17 | high |
| ishmael-son-of-abraham | parents | abraham, hagar | verses in refs: Gen 16:15-16; Gen 25:12-17 | medium |
| ishmael-son-of-abraham | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| keturah | period (canaan) | after 1881 BCE to before 1843 BCE | Gen 25:1; it-1 “Abraham” | low |
| keturah | spouses | abraham | verses in refs: Gen 25:1-2 | medium |
| keturah | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| melchizedek | period (jerusalem, served) | before 1933 BCE | Gen 14:18; it-2 “Melchizedek” | medium |
| melchizedek | sex / roles | male / priest, ruler | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| abimelech-in-abrahams-time | period (canaan) | c. 1919 BCE | Gen 20:2 | low |
| abimelech-in-abrahams-time | sex / roles | male / ruler | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| esau | born | 1858 BCE | it-1 “Esau”; Gen 25:26 | high |
| esau | parents | isaac, rebekah | verses in refs: Gen 25:25-28; Gen 26:34; Gen 28:9; Gen 33:4; Gen 36:6-8 | medium |
| esau | spouses | judith, basemath-daughter-of-elon, mahalath-daughter-of-ishmael | verses in refs: Gen 25:25-28; Gen 26:34; Gen 28:9; Gen 33:4; Gen 36:6-8 | medium |
| esau | sex / roles | male / patriarch | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| judith | period (canaan) | 1818 BCE to … | Gen 26:34; it-1 “Esau” | medium |
| judith | spouses | esau | verses in refs: Gen 26:34 | medium |
| judith | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| basemath-daughter-of-elon | period (canaan) | 1818 BCE to … | Gen 26:34; it-1 “Esau” | medium |
| basemath-daughter-of-elon | spouses | esau | verses in refs: Gen 26:34 | medium |
| basemath-daughter-of-elon | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| mahalath-daughter-of-ishmael | period (canaan) | c. 1781 BCE to … | Gen 28:9; it-1 “Jacob” | low |
| mahalath-daughter-of-ishmael | parents | ishmael-son-of-abraham | verses in refs: Gen 28:9 | medium |
| mahalath-daughter-of-ishmael | spouses | esau | verses in refs: Gen 28:9 | medium |
| mahalath-daughter-of-ishmael | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| hamor | period (shechem) | between 1761 and 1750 BCE | Gen 33:18-19; Gen 34:1-2; Gen 37:2 | low |
| hamor | sex / roles | male / ruler | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| shechem-son-of-hamor | period (shechem) | between 1761 and 1750 BCE | Gen 34:1-2 | low |
| shechem-son-of-hamor | parents | hamor | verses in refs: Gen 34:1-2 | medium |
| shechem-son-of-hamor | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| potiphar | period (egypt) | 1750 BCE to … | Gen 37:36; it-1 “Jacob” | medium |
| potiphar | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| potiphera | period (egypt, served) | 1737 BCE | Gen 41:45-46 | medium |
| potiphera | sex / roles | male / priest | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| asenath | period (egypt) | 1737 BCE to … | Gen 41:45-46 | medium |
| asenath | parents | potiphera | verses in refs: Gen 41:45; Gen 41:50-52 | medium |
| asenath | spouses | joseph | verses in refs: Gen 41:45; Gen 41:50-52 | medium |
| asenath | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| manasseh-son-of-joseph | born | between 1737 BCE and 1730 BCE |  (arithmetic in notes) | low |
| manasseh-son-of-joseph | parents | joseph, asenath | verses in refs: Gen 41:50-52; Gen 48:1; Gen 48:5 | medium |
| manasseh-son-of-joseph | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| ephraim | born | between 1737 BCE and 1730 BCE |  (arithmetic in notes) | low |
| ephraim | parents | joseph, asenath | verses in refs: Gen 41:50-52; Gen 48:1; Gen 48:5 | medium |
| ephraim | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| tamar-wife-of-er | period (canaan) | … to 1728 BCE | Gen 38:27-30; Gen 46:12 | low |
| tamar-wife-of-er | sex / roles | female /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| perez | born | before 1728 BCE | Gen 46:12 (arithmetic in notes) | low |
| perez | parents | judah-son-of-jacob, tamar-wife-of-er | verses in refs: Gen 38:29; Gen 46:12 | medium |
| perez | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| ephron | period (hebron) | 1881 BCE | Gen 23:16-19; it-1 “Abraham” | medium |
| ephron | sex / roles | male /  | verse text (sex); Acts 7:8-9, Gen 12-50 (patriarch); Gen 14:18, 41:45 (priest) | medium |
| creation-of-adam (changed) | when | 4026 BCE | it-1 “Chronology” | high |
| birth-of-seth | when | 3896 BCE | Gen 5:3; it-1 “Chronology” | medium |
| death-of-adam | when | 3096 BCE | Gen 5:5 | medium |
| enoch-walks-with-god | when | 3039 BCE | Gen 5:21-24 | medium |
| lamech-and-noah-birth | when | 2970 BCE | it-2 “Noah”; Gen 5:28 | high |
| noah-builds-ark | when | c. 2490 BCE - 2370 BCE | Gen 6:3; it-2 “Noah” | low |
| flood (changed) | when | 2370-2369 BCE | it-1 “Chronology”; Gen 7:11 | high |
| noah-sacrifice-and-rainbow | when | 2369 BCE | Gen 8:14-16; it-1 “Chronology” | medium |
| tower-of-babel | when | between 2269 BCE and 2030 BCE | it-1 “Babel”; it-2 “Peleg” | low |
| abraham-leaves-ur (changed) | when | before 1943 BCE | Gen 11:31; Acts 7:2-4 | low |
| abraham-enters-canaan (changed) | when | 1943 BCE | it-1 “Chronology”; it-1 “Abraham” | high |
| abram-in-egypt | when | between 1943 BCE and 1933 BCE | Gen 12:10-20; Gen 13:1 | low |
| abram-and-lot-separate | when | between 1943 BCE and 1933 BCE | Gen 13:1-12 | low |
| war-of-the-kings-melchizedek | when | between 1943 BCE and 1933 BCE | it-2 “Melchizedek” | low |
| abrahamic-covenant-vision | when | between 1943 BCE and 1932 BCE | Gen 15:13-14 | low |
| hagar-and-ishmael-birth | when | 1932 BCE | it-1 “Abraham”; it-1 “Ishmael”; Gen 16:16 | high |
| circumcision-covenant | when | 1919 BCE | it-1 “Abraham”; Gen 17:24 | high |
| three-angels-visit-abraham | when | c. 1919 BCE | Gen 18:10; it-1 “Abraham” | medium |
| destruction-of-sodom | when | c. 1919 BCE | Gen 19:24-25; it-1 “Abraham”; it-2 “Sodom” | medium |
| birth-of-isaac | when | 1918 BCE | it-1 “Isaac”; it-1 “Abraham”; Gen 21:5 | high |
| hagar-sent-away | when | 1913 BCE | it-1 “Abraham”; it-1 “Ishmael” | high |
| death-of-sarah | when | 1881 BCE | it-1 “Abraham”; Gen 23:1 | high |
| isaac-marries-rebekah | when | 1878 BCE | it-1 “Isaac”; Gen 25:20 | high |
| birth-of-esau-and-jacob | when | 1858 BCE | it-1 “Esau”; it-1 “Jacob”; Gen 25:26 | high |
| death-of-abraham | when | 1843 BCE | it-1 “Abraham”; Gen 25:7 | high |
| jacob-dream-at-bethel | when | 1781 BCE | it-1 “Jacob”; Gen 28:5 | medium |
| jacob-in-haran | when | 1781-1761 BCE | Gen 31:41; it-1 “Jacob”; it-2 “Laban” | medium |
| birth-of-jacobs-sons | when | 1774-1767 BCE | Gen 30:25; it-1 “Jacob” | low |
| jacob-leaves-laban | when | 1761 BCE | Gen 31:41; it-1 “Jacob” | medium |
| jacob-wrestles-at-jabbok | when | c. 1761 BCE | Gen 32:22-28; it-1 “Jacob” | medium |
| jacob-meets-esau | when | 1761 BCE | it-1 “Jacob”; it-1 “Esau” | medium |
| dinah-and-shechem | when | between 1761 BCE and 1750 BCE | Gen 34:1-2 | low |
| death-of-rachel-birth-of-benjamin | when | between 1761 BCE and 1751 BCE | Gen 35:16-20 | low |
| death-of-isaac | when | 1738 BCE | it-1 “Isaac”; Gen 35:28 | high |
| joseph-dreams-and-is-sold | when | 1750 BCE | it-1 “Jacob”; Gen 37:2 | high |
| joseph-in-potiphars-house | when | 1750-1737 BCE | Gen 41:46; it-1 “Jacob” | medium |
| joseph-made-ruler-of-egypt | when | 1737 BCE | Gen 41:46; it-1 “Isaac” | medium |
| famine-in-josephs-time | when | c. 1730-1724 BCE | Gen 41:46-50; Gen 45:6 | low |
| joseph-reveals-himself | when | between 1729 BCE and 1728 BCE | Gen 45:6 | low |
| jacob-enters-egypt (changed) | when | 1728 BCE | it-1 “Chronology”; it-1 “Jacob” | high |
| jacob-blesses-twelve-sons | when | c. 1711 BCE | Gen 49:1-33; it-1 “Jacob” | medium |
| death-of-jacob | when | 1711 BCE | it-1 “Jacob”; Gen 47:28 | high |
| death-of-joseph | when | 1657 BCE | Gen 50:26 | medium |

## Could not place

- **Cain's line** (Enoch, Irad, Mehujael, Methushael, Lamech, Adah, Zillah, Jabal, Jubal, Tubal-cain, Naamah): no year is given or derivable; the validator needs a date for a person to be placed, so none was added.
- **Nimrod, the table of nations (Gen 10), Esau's Edomite lines (Gen 36), the 70 who went to Egypt (Gen 46)**: undated; Nimrod and Edom lists are flagged `needs_check` in the checklist. Not added. Kohath, Hezron and Hamul (born before 1728 BCE) were left for the Exodus batch.
- **Eliezer of Damascus, Iscah, Deborah (Rebekah's nurse), Phicol, Abimelech of Isaac's day, Beeri, Elon, Er, Onan, Shelah, Zerah, Hirah, Shua, Machir**: left out for lack of a datable placement. Tamar and Perez were added with only a "before 1728" bound.
- **Birth years of Jacob's sons**: no article gives them; each of the 10 sons born in Paddan-aram (and Dinah) carries the window 1774-1767 BCE (`low`). Benjamin 1761-1751 BCE (`low`), derived from Gen 32:22 and it-1 "Jacob" (at least 22 at the trip to Egypt).
- **Birth year of Ham**: window 2470-2370 BCE (`low`). Terah's sons Haran and Nahor, Milcah: only "after 2078 BCE".
- **Events not dated**: the rebellion in Eden, Cain kills Abel, the sons of God and the Nephilim, Noah's curse on Canaan, Nimrod's kingdom, Abram's oath at Beer-sheba, the binding of Isaac (it-1 "Abraham" gives only the age 25 by Jewish tradition), Esau sells his birthright, Isaac in Gerar, the blessing taken by Jacob, Moab and Ammon born, the brothers' trips to Egypt, Joseph's land policy, the blessing of Ephraim and Manasseh. No basis for a year; not added.
- The last 7,259 characters of it-1 "Chronology" were not read.
- No Portuguese names (no Portuguese page was read).
- No coordinates were needed; Sodom, Gerar, Goshen, Machpelah and the Jabbok were not added as places.

## Disagreements between sources and notes on the sources

- **Flood/post-Flood year**: it-1 "Chronology" gives the Flood as 2370 BCE and the post-Flood era as beginning 2369 BCE without explaining the year; the data keep the existing `2370-2369 BCE` span.
- **Sodom**: it-2 "Sodom" gives no year; it-1 "Abraham" ties it to the year of Isaac's promise (the page's wording was read as an inference). The data use c. 1919 BCE (`medium`).
- **Famine and the move to Egypt**: counting seven years of abundance from Joseph at 30 (1737) puts the famine at 1730-1724 and the "second year" (Gen 45:6) at 1729, while the page dates the move to 1728 BCE (215 years before 1513). The count is inclusive and loose by about a year; the famine entry is `low`.
- **Methuselah** dies in the year of the Flood (2370 BCE) on this count; Lamech dies 5 years earlier (2375 BCE). That follows the Genesis ages.
- **Esau's wives**: Gen 26:34 and 28:9 give Judith, Basemath daughter of Elon, Mahalath; Gen 36:2-3 gives Adah, Oholibamah, Basemath daughter of Ishmael. it-1 "Esau" only suggests links with question marks; the data use the Gen 26 and 28 names and assert no identification.
- **Kenan/Cainan**: Gen 5:9 has Kenan, Luke 3:37 has Cainan; Luke 3:36 also names a Cainan between Arpachshad and Shelah that Genesis does not. The lineage follows Genesis.
- **Insight "Joseph"** gives no BCE year at all; Joseph's years come from it-1 "Jacob" (sold in 1750 BCE) and the ages in Genesis.
- **Melchizedek**: it-2 says "prior to 1933 BCE"; the data use a window 1943-1933 BCE with the lower bound from Abram's arrival.
- **Checklist ids**: `terah-leaves-ur`, `abram-called-enters-canaan` and `jacob-moves-to-egypt` are matched by the checklist to the existing ids `abraham-leaves-ur`, `abraham-enters-canaan` and `jacob-enters-egypt`; the existing ids were kept (never rename).
- **Id clashes with other kinds**: the checklist ids `judah`, `canaan`, `midian`, `dan`, `sidon` are already regions or places. The persons are `judah-son-of-jacob`, `canaan-son-of-ham`, `dan-son-of-jacob`. `midian-son-of-abraham` and `sidon-son-of-canaan` were not written.
- The file `data/timeline/lineages/` did not exist; `lineages/genesis.toml` was created as the batch instructions say (the ingest skill names `lineages/lineages.toml`).

## Needs outside my files

- A person or place `region` for the early patriarchs (Adam to Serug) is left empty on purpose; if the owner wants a lane for them (e.g. `mesopotamia`) it can be added later.
- Groups (tribes of Israel, Edom, Moab, Ammon, Ishmaelites) do not exist in `groups/groups.toml`, so the sons and Esau, Ishmael, Moab, Ben-ammi have no `groups`.
- Places that Genesis events could use (Sodom, Gerar, Mamre/Machpelah, Peniel/Jabbok, Goshen, On) are not in `places/places.toml`.
- The checklists mark `entry` for existing ids; `data/checklists/*.csv` could be updated by the owner.
