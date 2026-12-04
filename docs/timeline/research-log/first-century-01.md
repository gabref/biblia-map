# Research log: first century, batch 01

Files: `data/timeline/people/06-first-century.toml`, `data/timeline/events/04-first-century.toml`,
`data/timeline/journeys/paul.toml` (new), `data/timeline/places/first-century.toml` (new).
Every entry is `review = pending` (default). `cargo run -q -p bibliamap-timeline --offline -- check --strict`:
0 errors, 0 warnings.

Abbreviations of the opened pages (all on wol.jw.org, `https://wol.jw.org/en/wol/d/r1/lp-e/<id>`; each entry carries its own link):
**Paul** 1200003406, **JC** = “Jesus Christ” 1200002451 (includes the dated chart “Main Events of Jesus’ Earthly Life”),
Herod 1200002000, Pilate 1200003485, Barnabas 1200000566, Silas 1200004118, Timothy 1200004416, Felix 1200001502,
Festus 1200001512, Luke 1200002790, Aquila 1200000320, Apollos 1200000307, Titus 1200004431, Apostle 1200000310,
John 1200002489, Mark 1200002902, Mary 1200002918, James 1200002313, Gallio 1200001603, Caesar 1200000852,
Chronology 1200000970, Jerusalem 1200002436, Cornelius 1200001041, Pentecost 1200003431.
Insight is cited as `it-1`/`it-2` with the title; pages carry no printed page numbers in the web reader, so none is given.
Verse text was read on disk for every Acts verse used in the journeys and for the other verses spot-checked
(Luke 1-2, Matt 13:55, 27:3-5, Acts 1, 4, 12, Gal 2:1-3, 2 Cor 8:6, Titus 1:5, John 7:5, Phlm 23-24).

## Counts

| Kind | Added | Changed |
| --- | --- | --- |
| journeys | 4 (47 legs: 14 + 13 + 12 + 8) | 0 |
| people | 33 | 9 (jesus, peter, apostle-john, matthew, mark, luke, paul, james-brother-of-jesus, jude-brother-of-jesus) |
| events | 23 | 9 (jesus-born, jesus-baptized, jesus-ministry, jesus-death, pentecost-33, cornelius-baptized, paul-missionary-tours, jerusalem-destroyed-70, john-on-patmos) |
| places | 25 | 0 |

Total people in the first-century file: 42 (target ~40). Events in the file: 32 (target ~25).

## How each fact was sourced

- Dates and offices: the *Insight* article of the person or event, opened in this work; the dated chart in “Jesus Christ”
  for the life of Jesus. Where the article gives only a derived or hedged year, the entry is `medium` or `low` with the arithmetic in `notes`.
- Verses: read on disk. Journey legs rest on the Acts verses; `via` lists only places the verse names as passed.
- Places: identification by the verse where the name occurs; coordinates are provisional Wikipedia points (MediaWiki API, links opened), 2 decimals, accepted for coordinates only. `confidence = "medium"` for all new places because no Insight article was opened for them (the `high` of the existing places came from their Insight article).
- Names: English as in the NWT verse text, Italian spelling read in the Italian verse text with in-word accents removed (Gallione, Salamina, Apollo, Sila). No `pt`.
- `importance` is my editorial judgment: `major` jesus and paul only; `minor` agrippa-ii and 24 of the new places; `miletus` normal.
- Sex, roles and `tags`: `roles` from the text (apostle, prophet, priest, king/ruler, disciple); Jesus gets `["prophet"]` because the vocabulary has no better fit (Insight has a heading “Outstanding Prophet”). Herod the Great, Agrippa I and II are `["king","ruler"]`; the governors `["ruler"]`. Gallio and the three emperors carry `scope = "world"` (not Israel or Judah, known mainly from secular history); Herods, Pilate, Felix and Festus stay in the Bible lane because the Bible narrates them.

## Facts added or changed

### Journeys (`journeys/paul.toml`)

| id | field | value | basis | conf. |
| --- | --- | --- | --- | --- |
| paul-first-journey | when | c. 47-c. 48 CE | Insight “Paul” | high |
| paul-first-journey | 14 legs | Antioch, Seleucia, Salamis, Paphos, Perga, Pisidian Antioch, Iconium, Lystra, Derbe, then back through Lystra, Iconium, Pisidian Antioch, Perga, Attalia to Antioch | Acts 13:1-14:28 | high (Perga to Attalia leg: medium, mode of travel is my reading) |
| paul-first-journey | companions | Paul and Barnabas; John Mark from Salamis to Perga | Acts 13:5, 13 | high |
| paul-second-journey | when | c. 49-c. 52 CE | Insight “Paul” | high |
| paul-second-journey | 13 legs | Antioch, Derbe, Lystra, Troas, (via Samothrace) Neapolis, Philippi, (via Amphipolis, Apollonia) Thessalonica, Beroea, Athens, Corinth, (via Cenchreae) Ephesus, Caesarea, Jerusalem, Antioch | Acts 15:40-18:22 | high; Caesarea-Jerusalem-Antioch medium (Acts 18:22 does not name Jerusalem; Insight “Paul” lists it) |
| paul-second-journey | companions | Silas; Timothy from Lystra (Acts 16:1-3); Luke from Troas to Philippi (the “we”, Acts 16:10-17; Insight “Luke”); Aquila and Priscilla Corinth-Ephesus (Acts 18:18) | verses | high |
| paul-third-journey | when | c. 52-c. 56 CE | Insight “Paul” | high |
| paul-third-journey | 12 legs | Antioch, Ephesus, Corinth, Philippi, Troas, Assos, Mitylene, (via Chios, Samos) Miletus, (via Cos, Rhodes) Patara, Tyre, Ptolemais, Caesarea, Jerusalem | Acts 18:23-21:17 | high; Ephesus-Corinth low (Acts says “Greece”, Insight says Corinth possibly); Corinth-Philippi medium; Ptolemais-Caesarea mode `unknown` |
| paul-third-journey | Philippi-Troas | days = 5 | Acts 20:6 (“within five days”) | high |
| paul-voyage-to-rome | when | c. 58-c. 59 CE | derived: sent to Rome c. 58, in Rome c. 59-61 (Insight “Paul”, “Chronology”) | medium |
| paul-voyage-to-rome | 8 legs | Caesarea, Sidon, Myra, (via Cnidus) Fair Havens, Malta, Syracuse, Rhegium, Puteoli, Rome | Acts 27:1-28:16 | high |
| all | `route` | none written | no source opened describes a road or sea lane | - |

### People (`people/06-first-century.toml`)

| id | field | value | basis | conf. |
| --- | --- | --- | --- | --- |
| jesus | born | 2 BCE, autumn, about 1 Oct | JC (Ethanim, chart “c. Oct. 1”) | high |
| jesus | died | 33 CE, Nisan 14 | JC | high |
| jesus | parents | mary-mother-of-jesus; joseph-husband-of-mary (legal) | Matt 1:18-25, JC (“adoptive father”) | medium |
| jesus | sex, roles | male; prophet | JC heading | medium |
| jesus | period Bethlehem | 2 BCE | Luke 2:4-7, JC | high |
| jesus | period Egypt | changed from “c. 1 BCE” to between 1 BCE and 1 CE | JC (“1 B.C.E. or 1 C.E.” in the chart) | low |
| jesus | period Nazareth | c. 1 BCE - 29 CE kept; source added | Mary | medium |
| jesus | period ministry | 29-33 CE | JC | high |
| mary-mother-of-jesus | Bethlehem 2 BCE; Jerusalem upper room 33 CE | Luke 2:4-7; Acts 1:13-14; Mary | high |
| mary-mother-of-jesus | relation | relative of Elizabeth | Luke 1:36 | high |
| joseph-husband-of-mary | Bethlehem 2 BCE; spouse | Luke 2:4-7 | high |
| john-the-baptist | born | 2 BCE (spring) | JC, John | high |
| john-the-baptist | parents; roles | zechariah-father-of-john, elizabeth; prophet | Luke 1:5-25; the role is mine from Luke 1:76 (not re-read) | medium |
| john-the-baptist | period | ministry 29 CE (spring) | Luke 3:1-3, JC, John | high |
| zechariah-father-of-john | period Jerusalem temple | 3 BCE | Luke 1:5-13, JC chart | high |
| elizabeth | period Judea hill country | 2 BCE | Luke 1:57-58, JC | high |
| peter | sex, roles, relation | male; apostle; sibling of andrew | Matt 4:18 | medium |
| andrew | apostle; sibling of Peter; period 29-33 CE | Matt 10:2, John 1:40-42, Acts 1:13; span of the ministry as an outer bound | low |
| james-son-of-zebedee | died | 44 CE | Acts 12:1-2; James (“evidently 44 CE”) | medium |
| apostle-john | sex, roles, sibling of James | Matt 10:2 | medium |
| apostle-john | died c. 100 CE | unchanged; source noted: tradition (John article) | low |
| apostle-john | Patmos c. 96 CE | unchanged; John article (“about 96 C.E.”) | medium |
| matthew, philip-apostle, bartholomew, thomas, james-son-of-alphaeus, thaddaeus, simon-the-cananaean | sex, apostle, refs; period 29-33 CE | Matt 10:2-4, Acts 1:13 (names read in NWT, Italian read too); span is an outer bound | low |
| judas-iscariot | died | 33 CE | derived: Matt 27:3-5 after Jesus’ condemnation (33 CE) | medium |
| matthias | period | chosen 33 CE (between ascension and Pentecost) | Acts 1:23-26, Apostle | high |
| mark | roles; relation | disciple; cousin of Barnabas | Col 4:10, Mark article | high |
| mark | period Rome | c. 59-c. 61 CE | Col 4:10, Phlm 23-24; dates of Paul’s stay | medium |
| luke | period Rome | c. 59-c. 61 CE | Acts 28:16, Luke article | high |
| paul | sex, roles, importance | male; apostle; major | Apostle article | - |
| paul | conversion period | c. 34 CE kept; source added | Apostle (“probably about 34 C.E.”) | medium |
| paul | tours | c. 47-48, c. 49-52, c. 52-56 CE kept; sources added | Paul | high |
| paul | Caesarea imprisonment | c. 56-c. 58 CE (new) | Acts 24:27, Luke, Felix | medium |
| paul | Rome 1st imprisonment | c. 59-c. 61 CE; role changed from exiled to imprisoned | Acts 28:16-31, Paul | high |
| paul | Rome 2nd imprisonment | c. 65 CE (new) | 2 Tim 4:6-8, Paul | medium |
| paul | died | c. 65 CE kept; sources added | Paul (“likely” martyred shortly after c. 65), Chronology (after the July 64 fire) | low |
| barnabas | apostle; relatives; periods | Antioch c. 47-c. 49 CE; first tour c. 47-48 | Barnabas, Acts 13-14 | medium / high |
| silas | prophet; period | c. 49-c. 52 CE with Paul | derived from Paul’s second tour; Silas article | medium |
| timothy | periods | Lystra c. 49-50; third tour c. 52-56; Ephesus c. 61-64 | Timothy, Acts 16:1-3, 20:4, 1 Tim 1:3 | medium / high |
| titus | periods | Jerusalem c. 49; Corinth c. 55; Crete c. 61-64 | Titus, Gal 2:1-3, 2 Cor 8:6, Titus 1:5 | high / high / medium |
| aquila, priscilla | periods | Corinth c. 50-52; Ephesus c. 52-c. 55; Rome c. 56 (Aquila); Ephesus c. 65 (Aquila); spouses | Aquila, Acts 18, Rom 16:3-5, 2 Tim 4:19 | medium |
| apollos | periods | Ephesus c. 52; Corinth between 52 and 55 | Apollos, Acts 18:24-19:1 | high / low |
| james-brother-of-jesus | died | c. 62 CE (Josephus, via Insight “James”; not in Scripture) | James | low |
| james-brother-of-jesus | parents, relation, period | Mary and Joseph; half brother of Jesus; Jerusalem c. 49 CE | Mark 6:3, Gal 1:19, James; Acts 15:13-21 | medium |
| jude-brother-of-jesus | parents, sex, relations | as James | Matt 13:55, James | medium |
| herod-the-great | died | 1 BCE; alternative 4 BCE (secular) | Herod; JC | low |
| herod-the-great | reign | c. 37 BCE - 1 BCE (“King of Judea”) | Herod (took Jerusalem c. 37 or 36; named king c. 40/39) | medium |
| herod-antipas | period | 29 CE district ruler of Galilee; parent herod-the-great | Luke 3:1; Herod | high |
| herod-agrippa-i | died | 44 CE | Acts 12:20-23; Herod | high |
| herod-agrippa-i | reign | c. 41-44 CE | Herod | medium |
| agrippa-ii | died | c. 100 CE; period c. 58 CE | Herod; derived from Festus 58 CE and Acts 25:13 | low / medium |
| pontius-pilate | governed | 26-36 CE | Pilate: appointed 26, ten years; 36 is the sum | medium |
| felix | governed | c. 52-c. 58 CE | Felix (c. 52 per Josephus; successor perhaps 58) | low |
| porcius-festus | governed | from c. 58 CE | Festus (“most likely” 58) | medium |
| gallio | proconsul of Achaia | c. 51-c. 52 CE | Gallio (summer 51 to summer 52; some 52-53) | high |
| augustus / tiberius / claudius | reign | 31 BCE - 14 CE / 14-37 CE / 41-54 CE | Caesar | high |

### Events (`events/04-first-century.toml`)

| id | when | basis | conf. |
| --- | --- | --- | --- |
| luke-announcement-to-zechariah | 3 BCE | JC chart | high |
| luke-annunciation-to-mary | c. 2 BCE | JC chart; Mary (“beginning of 2 BCE”) | medium |
| birth-of-john-the-baptist | 2 BCE (spring) | JC | high |
| jesus-born | 2 BCE, c. 1 Oct (was plain “2 BCE”, medium) | JC, Mary | high |
| astrologers-visit-jesus; flight-to-egypt-and-herods-massacre | between 1 BCE and 1 CE | JC chart | low |
| jesus-at-twelve-in-the-temple | 12 CE | JC chart, Mary | high |
| john-the-baptist-preaches | 29 CE (spring) | Luke 3:1-3, JC, John | high |
| jesus-baptized | 29 CE (autumn), anchor kept | JC, John | high |
| first-temple-cleansing | 30 CE (Passover) | JC chart | high |
| jesus-ministry | 29-33 CE | JC | high |
| festival-of-booths-teaching | 32 CE | JC chart | high |
| last-passover-and-lords-evening-meal | 33 CE, Nisan 14 | JC chart | high |
| jesus-death | 33 CE, Nisan 14; resurrection Nisan 16 (chart) | JC | high |
| jesus-ascends | 33 CE, Iyyar 25 | JC chart gives the day, not the year; year derived | medium |
| matthias-chosen | 33 CE | Acts 1:15-26, Apostle | high |
| pentecost-33 | 33 CE, Sivan 6 | Pentecost | high |
| saul-conversion | c. 34 CE | Apostle (“probably”) | medium |
| cornelius-baptized | 36 CE (fall); region canaan replaced by place caesarea | Cornelius | high |
| herod-agrippa-kills-james-peter-freed | 44 CE | Herod, James, Chronology | medium |
| antioch-congregation-and-famine-relief | c. 46 CE | Paul (relief visit), Chronology (famine) | medium |
| paul-missionary-tours | c. 47-c. 56 CE kept, sourced | Paul | high |
| jerusalem-council | c. 49 CE | Paul, Barnabas | medium |
| paul-in-corinth | autumn 50 - spring 52 CE | Chronology, Aquila, Acts 18:11 (18 months) | high |
| paul-arrested-in-temple | c. 56 CE | derived (tour end c. 56; Felix two years; Festus 58) | medium |
| paul-before-felix | c. 56-c. 58 CE | Acts 24:27, Luke, Felix | medium |
| paul-before-festus-and-agrippa | c. 58 CE | Festus, Paul | medium |
| paul-voyage-and-shipwreck | c. 58-c. 59 CE | Paul, Chronology (derived window) | medium |
| paul-in-rome | c. 59-c. 61 CE | Acts 28:30-31, Paul, Chronology | high |
| paul-final-imprisonment | c. 65 CE | Paul, Chronology | low |
| jerusalem-destroyed-70 | 70 CE; siege 3 April - 30 August | Jerusalem | high |
| john-on-patmos | c. 96 CE kept, sourced | John (“about 96 C.E.”) | medium |

### Places (`places/first-century.toml`, 25)

seleucia, salamis, paphos, perga, attalia, neapolis, samothrace, amphipolis, apollonia, cenchreae, assos, mitylene,
chios, samos, miletus, cos, rhodes, patara, ptolemais, myra, cnidus, fair-havens, syracuse, rhegium, puteoli.
Each: the verse where it is named; lat/lon from Wikipedia (title in each `sources`), `medium`; `apollonia` `low` (site uncertain).
Pairings of ancient name to modern town (Attalia-Antalya, Neapolis-Kavala, Ptolemais-Acre, Myra-Demre, Fair Havens-Kaloi Limenes, Rhegium-Reggio, Puteoli-Pozzuoli) are mine, flagged in `notes`.
Region choices are mine: Cyprus, Crete and Syracuse go in the top-level `greco-roman-world` (no region exists); Aegean islands and Lycia in `asia-minor`; Ptolemais in `phoenicia`; Rhegium and Puteoli in `italy`.

## Could not place

- Paul’s conversion year: Insight “Paul” gives none; only Insight “Apostle” (“probably about 34”) was found.
- Year of the arrest in Jerusalem, of the shipwreck and of the 2nd Rome imprisonment’s start: only derived windows.
- Death dates of John the Baptizer, Barnabas, Silas, Timothy, Titus, Luke, Mark, Mary, Joseph, Matthias, most apostles; date of the apostles’ appointment (Insight “Jesus Christ” gives no year; see disagreements).
- Sergius Paulus, Quirinius, Archelaus, Philip the tetrarch, Herodias, Nero, Gaius, Stephen, Philip the evangelizer: not researched or no dates in the pages opened; not added (Nero and Gaius have no checklist id).
- Appii Forum and Three Taverns (Acts 28:15): no usable coordinates found; named in a leg `notes` instead of `via`.
- Dated events of the ministry beyond the chart’s own: the chart dates only the rows listed; the Samaritan woman, Sermon on the Mount, the beheading of John and the triumphal entry are undated there and were not added.
- Study Bible appendix and Paul’s journey chart: the wol search found no appendix page; the Insight “Paul” article and the dated chart in “Jesus Christ” were used instead.

## Disagreements between sources

- Apostles’ appointment: Insight “James” says James son of Zebedee was appointed an apostle in 31 CE; Insight “Jesus Christ” gives no year. Not dated in the data.
- Herod the Great’s death: Insight prefers 1 BCE (possibly early 1 CE) and lists 4/5 and 2 BCE as other proposals; 4 BCE is stored as `alternatives` (secular) with that note.
- Pilate’s years: Insight says appointed 26 CE, ten years; the end year 36 is my sum.
- Paul’s second imprisonment: Insight “Paul” c. 65 CE, “Chronology” shortly after the July 64 CE fire; kept c. 65, noted.
- Paul’s arrival in Rome: “Paul” has him sent c. 58 and in Rome for two years c. 59-61; “Chronology” says arrival “59 to 61”. I used c. 59-c. 61 for the stay.
- Gallio: Insight prefers summer 51 to summer 52; some scholars 52-53 (noted, not an alternative date: both are Insight’s wording).
- John’s death/exile: both tradition-based in Insight (c. 96 Patmos, c. 100 death).

## Needs outside my files

- Regions for Cyprus, Crete (and Sicily) would remove three top-level uses of `greco-roman-world`.
- A group for the Roman Empire (an `of` for the emperors’ reigns); none exists, so the emperors’ periods have no `of`.
- `people/world/` folder does not exist; Gallio and the emperors sit in the first-century file with `scope = "world"`; the owner may want them moved.
- `writings` files (Acts, Gospels, letters) could now `refersTo` events such as `jerusalem-council` or `paul-in-corinth`: not touched.
- Checklist `entry` column: mark jesus, mary-mother-of-jesus, joseph-husband-of-mary, etc. and the new events as filed.
- The checklist id `zechariah-father-of-john` and `philip-brother-of-herod` (needs_check) were used/not used as shown; `mary-mother-of-john-mark` was not added.
- To check (my own wording, not from a page): Italian names “Erode il Grande”, “Erode Agrippa I”, “Agrippa II”, “Giovanni Battista” (from the Italian text), “fratellastro”, “parente”, “Salamina”, “Buoni Porti” (the last two read in the Italian text).
- Review 2026-12-05: `gallio` and the three emperors (`augustus`, `tiberius`, `claudius`) rest on Insight only (“Gallio”; “Caesar” chart): no historical source for the reign years could be opened. The 4 BCE alternative for Herod the Great is cited only as reported by Insight “Herod”.

## Review 2026-12-05

Pages opened in this pass (wol.jw.org, same ids as above): Caesar, Gallio, Felix, Silas, Timothy, Mark, Herod, Titus, Cornelius, Pentecost, Festus, Luke, Barnabas. Verses read on disk: Luke 1:24-36, Acts 10, 14:26-28, 17:14-15, 20:4-6, 24:27.

1. Emperors: `augustus`, `tiberius`, `claudius` lowered to `medium`; notes say the years are from the Insight “Caesar” chart only and that 31 BCE is the start of Octavian’s sole rule (the page names the year, not Actium) and the title Augustus is from 27 BCE. Opened: Insight “Caesar” (no source for reign years; cites Tacitus only for the fire of 64), Suetonius at LacusCurtius (Claudius, Augustus, Tiberius: consuls and ages, no calendar years). Not done: no historical source citable for the years (Britannica refused automated reading, not worked around); 27 BCE not added as an alternative because the model has no form for a title date inside a period. No Nero entry exists.
2. `gallio` `medium`, 52-53 CE under `alternatives` with Insight “Gallio” as source (page: “appears”, “some scholars favor 52-53”). `paul-in-corinth` `medium`; the Corinth periods of `aquila`, `priscilla`, `silas` were already `medium` and now say they depend on it.
3. `paul` “Held at Caesarea” and `paul-before-felix`: it-2 “Luke” removed; cite Acts 24:27 and it-1 “Felix” (about 56; Festus perhaps 58); notes say c. 56-58 is derived. Note: Insight “Luke” does date the Gospel c. 56-58 at Caesarea during the imprisonment, but states no imprisonment years, so it is not used.
4. `luke` Rome period `medium`; notes: Insight “Luke” gives c. 60-61 for the letters and about 61 for Acts, no 59; the span is Paul’s stay.
5. `titus` Jerusalem c. 49 `medium` (page: “it appears”).
6. `john-the-baptist` `born` and `birth-of-john-the-baptist`: 2 BCE kept; “Spring” kept as derived (Luke 1:26, 36 plus Jesus about 1 October gives about 1 April), confidence `medium`, arithmetic in notes; it-2 “John” removed from the birth sources (opened: gives no birth year).
7. `felix` notes reworded after opening it-1 “Felix”: the page cites Josephus beside “most scholars … 52” without saying he gives the year, Tacitus for the joint office with Cumanus, and no source for about 56 or perhaps 58.
8. `herod-the-great` `died`, 4 BCE alternative: Britannica refused automated reading; the Jewish Virtual Library page returned no text; Josephus gives no BCE year. Kept, with its own `notes` saying it is cited indirectly, as reported by Insight “Herod” (some chronologers, largely on Josephus; the March 4 BCE eclipse).
9. `cornelius-baptized` notes: fall 36 CE for the vision (Insight), baptism followed at once, within days (Acts 10:1-48, read).
10. `pentecost-33` notes: 33 CE stated for the outpouring; Sivan 6 is the general date of the festival, derived for this year (the page does not join them).
11. `paul` `died` stays c. 65 CE, `low`; notes give both statements and that no opened page states a death year.
12. `barnabas`: Antioch period split into Antioch to c. 47, tour c. 47-48 (unchanged), Antioch c. 48-c. 49 (derived, `medium`); opened Insight “Barnabas” (returned to Antioch by about 47; Jerusalem about 49; no tour dates).
13. `porcius-festus` notes: Insight credits Young’s Analytical Concordance (p. 342) with 58 as most likely; year not definitely known.
14. Second-to-third journey: leg corinth→philippi: `luke` removed (the “we” returns at Philippi, Acts 20:5-6).
15. Third journey: `timothy` removed from the legs assos→mitylene through caesarea→jerusalem (Acts 20:4-5 has him go ahead; the legs have no way to mark an inference per person). Kept on corinth→philippi with the existing note that it is inferred.
16. Second journey, beroea→athens: `by = "unknown"` (the data model has this value); note says the verses do not state a sea passage.
17. First journey, antioch-syria→seleucia: `medium`, note says the overland mode is inferred from Acts 13:4.
18. `samos`, `chios`, `cos` notes: the point is the island, not the harbour town. Checked in the Wikipedia API (Chios 38.3775, 26.065; Samos 37.75, 26.8333; Kos 36.85, 27.2333 are the island articles’ points); no point changed.
19. `patara`: the source now has its own URL naming only `Patara_(Lycia)`, which returns the page “Patara (Lycia)”, the cited title. The shared URL stays for the other places.
20. Counts corrected: 14 + 13 + 12 + 8 = 47 (second journey 13, third 12); “needs outside my files” note added above.
- Silas, Timothy, Mark pages opened. `silas`: the page states no years; period stays `medium`, note says so. `timothy`: Lystra “perhaps late in 49 or early in 50”, third tour c. 52-56, Ephesus c. 61-64 all stated; confidences stand. `mark`: the page says about 60-61 in Rome, so the period is now c. 60-c. 61 CE, `high`.
