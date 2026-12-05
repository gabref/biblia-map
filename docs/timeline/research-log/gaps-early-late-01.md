# Research log: gaps-early-late-01

Strict check at the end: 0 errors, 0 warnings. Everything added is `review = pending`.

## Moved entries (people/06-first-century.toml to people/world/03-roman-rulers.toml)
herod-the-great, herod-antipas, herod-agrippa-i, agrippa-ii, pontius-pilate, felix, porcius-festus, gallio, augustus, tiberius, claudius (11 entries; 42 before = 31 + 11 after). Ids and content kept except the changes below. The new file has `[defaults] confidence = "medium"` only (no file-wide `scope = "world"`, so the Herods and governors keep the scope they had). Nero and Sergius Paulus were not present and were not added.

## Changed in the moved entries
- augustus: reign split in two periods, 31-27 BCE (no `of`) and 27 BCE - 14 CE (`of = "roman-empire"`, the group starts 27 BCE). Both high: it-1 "Caesar" (31 BCE rule, 27 BCE title) and Livius.org "Augustus" (2 Sep 31 BCE sole ruler; title 16 Jan 27 BCE; death 19 Aug 14 CE). The old note that the model has no form was replaced.
- tiberius 14-37 CE and claudius 41-54 CE: medium to high; sources added: it-2 "Tiberius" (accession 15 September 14 CE, death March 37), it-1 "Claudius" (41, 54), Livius.org (19 Aug 14 - 16 Mar 37; 25 Jan 41 - 13 Oct 54). The dates did not change.
- herod-the-great, `died` alternative 4 BCE (secular): now cites Livius.org "Herod the Great" (opened; says 4 BCE, names Josephus, no eclipse) and the why-note from it-1 "Herod": the total eclipse of 8 Jan 1 BCE rather than the partial one of 4 BCE; Josephus' 37 and 34 years counted by accession-year reckoning; his age; fit with Jesus born in autumn 2 BCE.

## Secular reigns
None added as separate secular reigns: for Augustus, Tiberius and Claudius the JW chart and Livius give the same years, so no alternative and no why-note were needed (stated in each note). The Herod 4 BCE alternative is a secular death date.

## Derived reigns
None.

## Why-notes added
- herod-the-great died (above).
- events/01-genesis-to-judges.toml fall-of-jericho (1473 BCE vs c. 1400 BCE Garstang): it-2 "Jericho" rests 1473 on the Bible's chronology and calls the archaeologists' disagreement no cause for concern; the page gives no further reason (the Exodus count is not on it). Said so in the note.
- events/04-first-century.toml holds no value with a secular alternative; nothing to add there.

## New entries
| id | kind | file | basis | confidence |
| --- | --- | --- | --- | --- |
| stephen | person | people/06 | Acts 6:5, 7:58; it-2 "Stephen" (no dates); death between 33 and 34 CE inferred from order of Acts | low |
| philip-evangelizer | person | people/06 | Acts 6:5, 8, 21:8-9; it-2 "Philip": Caesarea about 56 CE high; Samaria window 33-36 CE low | mixed |
| cornelius | person | people/06 | Acts 10:1; it-1 "Cornelius": autumn 36 CE | high |
| lydia | person | people/06 | Acts 16:14-15; it-2 "Lydia": about 50 CE | high |
| stephen-stoned | event | events/04 | between 33 and 34 CE | low |
| philip-in-samaria | event | events/04 | between 33 and 36 CE | low |
| binding-of-isaac | event | events/01 | Gen 21:8 (weaning 1913) to Gen 23:1 (Sarah's death 1881): window; it-1 "Isaac" gives no year | low |
| judah-and-tamar | event | events/01 | Joseph sold 1750 to Egypt 1728 BCE (Gen 38:1, 46:12): window; it-1 "Judah" gives no year | low |
| ark-among-philistines | event | events/01 | 1 Sam 6:1, 7:2: before 1137 BCE, same bound as the capture | low |

Ids not in a checklist: none (all taken from data/checklists). Importance left at default.

## Already present, not duplicated
mark, luke, barnabas, silas, timothy, aquila, priscilla, apollos, james-brother-of-jesus, philip-apostle (a different person), jerusalem-council (Acts 15), paul-missionary-tours and journeys/paul.toml (the data model's Journeys serve, so no tour events), eli, hophni, hannah, elkanah-father-of-samuel, hannah-prays-samuel-born, ark-captured-eli-dies, ark-at-kiriath-jearim-mizpah-victory. Dates of existing entries unchanged.

## Left out
- creation-week: the model has no way to date it honestly (Insight dates only Adam's creation, 4026 BCE, already stored).
- samuel-farewell-speech: no row in the events checklist.
- Nero, Sergius Paulus (not present; Nero's years 54-68 CE are on the it-1 "Caesar" chart).

## Needs outside my files
Places for ark-among-philistines (Ashdod, Beth-shemesh, Kiriath-jearim) and binding-of-isaac (land of Moriah); the events use a region. A Philistia region would also help.

## Disagreements
- Herod's death: 1 BCE (it-1 "Herod") against 4 BCE (Livius.org), recorded as an alternative.
- Augustus' death 17 Aug (it-2 "Tiberius") against 19 Aug 14 CE (Livius.org): same year.
- it-1 "Isaac" says Isaac was 25 at Moriah by Jewish tradition via Josephus; not used as a basis for a year.

## Where I stopped
All three steps done; nothing left in them except the items above.

## Review 2026-12-05

Independent review (read-only, sources re-opened): approved, four minor corrections, applied by the project manager.

- `binding-of-isaac` notes: 1881 BCE for Sarah's death is not in Gen 23:1 (the verse gives her age, 127) nor in it-1 “Isaac”; the note now points to the event `death-of-sarah`.
- `tiberius` notes: it-2 “Tiberius” gives two counts of the 15th year (August 28 to August 29 CE from Augustus' death; September 28 to September 29 CE from the Senate's naming); the note now says 28–29 CE.
- `stephen`, `stephen-stoned`: the window end 34 CE rests on a conversion year that is itself "about 34"; said in the notes. Still `low`.
- This log said "Sept 14" for Tiberius' accession: it is 15 September 14 CE, as the data says.

Verified right by the reviewer: the move of the 11 rulers (parsed files compared, nothing lost or duplicated), the emperors' years against *Insight* and Livius.org, every reason in the Herod note against it-1 “Herod”, the Jericho note, the four new people and five new events with their verses, the Italian names.
