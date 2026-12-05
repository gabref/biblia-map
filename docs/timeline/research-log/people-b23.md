# People batches 23 and 24 (foreign rulers, officials, Rom 16)

File: `data/timeline/people/world/04-neighbours-b23.toml`. The brief named `data/timeline/world/02-neighbours-b23.toml`,
but this tree keeps people of scope world under `people/world/`, where `02-neighbours.toml` already exists, so the file is
`people/world/04-neighbours-b23.toml`. Strict check: 0 errors, 0 warnings.

Counts: 16 ids; added 11; already present 5 (bera, birsha, eglon, neco, tou); left out as genealogy 0; could not place 0.

## Already present
| Triage id | Where | Note |
| --- | --- | --- |
| bera, birsha | people/01-patriarchs-b01.toml | added earlier today |
| eglon | `eglon-king-of-moab`, people/02-exodus-and-judges.toml | Judg 3:12-30 |
| neco | `necho`, people/world/01-rulers.toml | secular reign 610-595 with the JW-dated events outside it |
| tou | merged into `toi` | 2 Sam 8:9-10 and 1 Chr 18:9-10 tell the same event; it-2 “Toi” has one article with Tou as the other spelling (it does not argue it). One entry, alias Tou. |

## Added
| id | period `when` | anchor / basis | confidence |
| --- | --- | --- | --- |
| abimelech-in-isaacs-time | between 1843 and 1738 BCE | after Abraham's death (it-1 “Abimelech”, opened) to Isaac's death | low |
| nahash-king-of-ammon | between 1117 and 1078 BCE | Saul's reign; 1 Sam 11; it-2 “Nahash” | low |
| hanun | between 1070 and 1037 BCE | David's reign over all Israel; 2 Sam 10; it-1 “Hanun” | low |
| toi | between 1070 and 1037 BCE | David's reign; 2 Sam 8:9-10; it-2 “Toi” | low (entry medium) |
| amon-governor-of-samaria | between 940 and 920 BCE | Ahab's reign; it-1 “Amon” (No. 1) gives the same span and Samaria | low |
| joshua-governor | between 648 and 642 BCE | Josiah's 12th-18th year (event josiah-reforms-and-passover); 2 Ki 23:8 | low |
| zebadiah-son-of-ishmael | between 920 and 912 BCE | after Ramoth-gilead (2 Chr 19:1) to end of Jehoshaphat's reign | low |
| artaxerxes-king-persia-halted | 522 BCE | it-1 “Artaxerxes” (No. 1): Bardiya or Gaumata, 522 BCE | high (period), medium (entry) |
| tertius | c. 56 CE, Corinth | writing of Romans in the data; it-2 “Tertius” gives no date or place | medium |
| quartus | c. 56 CE, Corinth | it-2 “Quartus” (Corinth, about 56 CE) | medium |
| quirinius | 2 BCE (JW); alternative 6 CE secular | see below | medium; died 21 CE high (it-2) |

Quirinius: it-2 “Quirinius” gives no year for the registration; it ties it to Jesus' birth (2 BCE, event jesus-born) and says his
governorship must include that year or part of it, so the JW date is derived. The secular alternative is 6 CE, from Josephus
(Ant. 18.1.1 and 18.2.1, Wikisource page opened: Quirinius sent to Syria for the assessment; assessments end in the 37th year
after Actium, which it-2 reads as 6 CE). Reason of the publications, in the notes: Herod's death about 1 BCE and not 4 BCE,
Jesus' birth 2 BCE, a possible joint service with Saturninus or Varus, an inscription showing two terms. No Livius or
encyclopaedia page for Quirinius could be opened (404 and 403), so no end date of a secular term is written.

## Disagreements and cautions
- Nahash and Hanun: the checklist treats Nahash as one man; it-2 “Nahash” says the Nahash friendly to David may be a son or
  successor of the Nahash of 1 Sam 11 and the name may be a title. The entry covers the 1 Sam 11 siege only; Hanun's `parents`
  link is `low` with that caveat.
- Artaxerxes of Ezra 4:7 is Bardiya or Gaumata, not Longimanus; the page does not choose.
- Amon: the verse says "chief of the city"; Samaria and the span come from it-1 “Amon”. Joshua: city not named in the verse nor in it-1 “Gate, Gateway”, so region judah, not Jerusalem.
- Quartus: it-2 does not say whose brother; no relation written. The wording "his brother" in Rom 16:23 follows Erastus.
- Zebadiah: it-2 gives the 934 BCE to a different Zebadiah; not used.

## Needs outside my file
- `joram-son-of-toi` (people/03-united-kingdom-b05.toml): add `parents = ["toi"]` (2 Sam 8:10 "his son"); its note says Toi is not in the data.
- Event `temple-work-banned` (events/03-exile-and-return.toml): could list `artaxerxes-king-persia-halted` among its people.
- Event `jesus-born` or a registration event could link `quirinius`.
- `kingdom-of-ammon` has no dates; the Ammon periods use `of` without warning because of that.
- No region for Hamath: `aram` used.

## Review 2026-12-05
- Scope: `scope = "bible"` on amon-chief-of-the-city, joshua-chief-of-the-city, zebadiah-son-of-ishmael, tertius, quartus, quirinius (not secular-history people; compare Pilate, Felix, Festus). Foreign kings keep the file default `world`.
- Ids renamed to say no more than the verse ("chief of the city", 1 Ki 22:26; 2 Ki 23:8): amon-governor-of-samaria -> amon-chief-of-the-city; joshua-governor -> joshua-chief-of-the-city. The checklist rows still use the old ids (not edited).
- Amon: window `c. 920 BCE` (event ahab-killed-at-ramoth-gilead), confidence low; 1 Ki 22:26-28 is the day before the battle.
- Joshua: window `to 642 BCE`, role `lived`, label "Gate named for him stands in Josiah's day"; the verse names only a gate, no source dates the man.
- Quirinius: notes now say "an inscription that scholars apply to him", and that it-2 puts the revolt of Judas (Acts 5:37) in the 37th year after Actium.
- Kept: Nahash window 1117-1078 (no year derivable, the note says "early part").
- Needs outside my files: `joram-son-of-toi` `parents = ["toi"]` (already listed above); the checklist rows for the two renamed ids.
