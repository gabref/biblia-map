# Review fixes g7, g8, g9 (genealogy batches 40-54)

Fixes for `.superpowers/sdd/timeline-program/review-g7.md`, `review-g8.md` and `review-g9.md`, following the PM rulings in `fix-g7-g9-brief.md`. Sources: verse text on disk (`nwtsty`, `nwtsty-i`) and citations already in the entries. Nothing was marked `checked`.

Checks at the end: `check --strict` 0 errors, the only warnings are "cannot be placed" (410, down from 428). `check-names.py` 0 on every file touched. The 3 mismatches it still finds are in files this fix did not touch (`uzziah-king-of-judah`, `cyrus`, `joseph-of-arimathea`).

## Review g7 (batches 40-44)

| Finding | Result |
|---|---|
| important: Keturah's sons estimated before their mother's marriage | fixed: zimran, jokshan, medan, midian-son-of-abraham, ishbak, shuah lose the estimate and get `born = before 1843 BCE` (Gen 25:1-2, 25:7-8). Their sons were refreshed, but the window did not change (1960-1830 BCE): the estimator counts from Abraham and does not use Keturah's period. See concerns. |
| important: hamul, heber-son-of-beriah, malchiel windows after 1728 BCE | fixed: estimate dropped, `born = before 1728 BCE` (Gen 46:12 or 46:17, 46:26-27). The estimator now reports a conflict for them, so it writes nothing. The old estimates of Heber's and Malchiel's sons, which counted from the dropped windows, were removed: birzaith, japhlet, shomer-son-of-heber, hotham-son-of-heber, shua-sister-of-japhlet, pasach, bimhal, ashvath. These people now cannot be placed. Their father `beriah-son-of-asher` became a conflict too (his son was born before 1728), so he got the same verse bound (Gen 46:17) in place of his estimate. |
| important: Anah and Zibeon in two entries each | fixed: merged (see below). Oholibamah's `ancestors` link to Zibeon removed because her parent chain now reaches him; ref Gen 36:25 added. |
| minor: hobab `parents = ["jethro"]` | kept: `sources` cites it-2 "Jethro" (ruling 10) |
| minor: ahitub-father-of-zadok note | fixed: reworded. This is the Ahitub of 1 Chr 6:7-8, not `ahitub-son-amariah-father` (6:11-12) |
| minor: ahilud serves two children | skipped: the note already flags it, and the review accepts it |
| minor: jobab-king-of-edom stale note | fixed |
| minor: jubal, naamah, serah, links taken from sibling statements | skipped: the review says no change is needed |
| minor: timna pair, basemath/adah | skipped: open questions, no verse decides them |

## Review g8 (batches 45-50)

| Finding | Result |
|---|---|
| important: toah / tohu | merged into `tohu` |
| important: kishi / kushaiah, two fathers for Ethan | merged into `kishi`. `ethan` has one father (`kishi`) and ref 1 Chr 6:44 was added to him |
| important: shema-son-of-joel linked on a guess | fixed: the link was removed and replaced by a note. 1 Chr 5:8 was taken off `joel-father-of-shemaiah`, whose note now says the two Joels are not linked. Joel's old estimate was removed: he is now beyond `--max-gen`. Shema and Azaz are re-estimated from Bela son of Azaz, and Joel's sons from Beerah. |
| important: jahath-son-of-libni joins 6:20 and 6:43 | kept as one man (ruling 8). The new note says that "son of Gershom" in 6:43 means a descendant, with Libni between (6:17, 6:20), and no longer leans on the Insight page |
| minor: regem Italian name | fixed: `Reghem` |
| minor: zedekiah-son-of-jehoiakim | kept separate (ruling 11). The note now cites 1 Chr 3:16 and says the verse does not make him the king. "QUESTION" removed |
| minor: Hur and 1 Chr 2:19 | fixed: `parents = ["caleb-son-of-hezron", "ephrath"]` and refs 1 Chr 2:19, 4:4 added. The `ancestors` link to Caleb is dropped, and Ephrath's note is updated. Hur's line (Shobal, Salma, Hareph, Haroeh, Reaiah, Jahath, Ahumai, Lahad, Penuel, Gedor, Ezer, Hushah) is now estimated. The `ancestors` link to Judah on reaiah-son-of-shobal, penuel-father-of-gedor and ezer-son-of-hur became redundant (the validator warned) and was dropped. |
| minor: born of Jesse's sons not in the log | fixed: a line added to `people-b45.md` |
| minor: tekoa-son-of-ashhur and the other "father of" a town | skipped: accepted, the notes already say so |
| minor: region copied from the child (Amittai, Beerah's forefathers, Ishi, b50 in `canaan`) | skipped: the review asks for an estimator rerun, not hand edits. The refreshed estimates for Joel's sons still read `assyria`, so the estimator has not changed on this point. See concerns. |
| minor: stale notes in b47 | fixed: helah, naarah, ahuzzam, hepher-son-of-ashhur, temeni, haahashtari, zereth, izhar-son-of-helah, ethnan, seraiah-son-of-kenaz, reaiah-son-of-shobal, penuel-father-of-gedor |
| minor: shemer / shomer, helem / hotham, ir / iri | not merged: no verse names the same father or son for both. A cross-note was added on shomer-son-of-heber, hotham-son-of-heber and iri (the other side already had one) |
| minor: abishalom / absalom | skipped: nothing to do |

## Review g9 (batches 51-54)

| Finding | Result |
|---|---|
| important: rehabiah's parent is from Moses' time | fixed: `ancestors = [{ person = "eliezer-son-of-moses", refs = "1 Chr 23:17" }]`, re-estimated to 1135-1055 BCE from Jeshaiah. No other b53 man has a parent from Moses' era |
| important: gera-son-of-bela-exiler joins two men | split: `gera-son-of-bela` (1 Chr 8:3, 8:5; the note says the list names a Gera twice) and `gera-son-of-ehud` (8:6-7, the exiler, with no parent link). uzza-son-of-gera and ahihud-son-of-gera now hang from `gera-son-of-ehud`. Their old estimates were removed and they cannot be placed |
| important: ahijah-son-of-ehud linked to ehud-son-of-bilhan | fixed: the link was removed and replaced by a note, and the stale estimate was removed (he cannot be placed now) |
| important: shelomith / shelomoth | merged into `shelomith-son-of-izhar` |
| important: jeriah / jerijah | merged into `jerijah` |
| important: jehiel-chief-sons-ladan / jehieli | merged into `jehieli` |
| important: galal / shemaiah-father-of-obadiah | fixed. The `galal` entry held both the 9:15 resident (dated 455-443 BCE) and the 9:16 grandfather of a man of the same date, so it could not serve as Shemaiah's father. Split: `galal` (9:15) and the new `galal-son-of-jeduthun` (9:16, parent `jeduthun`). Shemaiah now has `parents = ["galal-son-of-jeduthun"]` and has lost the `ancestors` link. Jeduthun was re-estimated. |
| important: mattaniah-son-of-mica / mattaniah-son-of-micah | merged into `mattaniah-son-of-micah` |
| important: jonathan-davids-nephew-adviser / jonathan-nephew-of-david | merged into `jonathan-nephew-of-david`: same name, same relation to David (1 Chr 27:32; 20:7). The note now gives Shimea for 1 Chr 20:7 |
| minor: zechariah-son-of-jeiel / zecher | merged into `zecher` |
| minor: jedaiah-priest, jehoiarib, jachin-priest-head-st vs Neh 11:10 | not merged: the rule is not met (no shared father; Neh makes Jedaiah son of Joiarib while 1 Chr 9:10 lists Jehoiarib apart). Cross-notes were added on jachin-priest, jedaiah-son-of-joiarib and jedaiah-priest |
| minor: jether / ithran | not merged. A cross-note was added on ithran-son-of-zophah |
| minor: 455-443 BCE window from 1 Chr 9:2 | fixed: one sentence was added to the 16 period notes in b52 (the 17th belonged to the merged Mattaniah) |
| minor: jerahmeel-son-of-kish note | fixed |
| minor: truncated ids | renamed (below) |

## Ids merged, split, renamed (old -> new)

- anah-son-of-zibeon -> anah-parent-of-oholibamah (merged; now male, parent zibeon-the-hivite, refs Gen 36:24-25)
- zibeon-son-of-seir -> zibeon-the-hivite (merged; parent seir; the note says both Hivite and Horite)
- toah -> tohu (aliases Toah, Toa)
- kushaiah -> kishi (aliases Kushaiah, Cusaia)
- jeriah -> jerijah (alias Jeriah; Italian Ieria in both)
- jehiel-chief-sons-ladan -> jehieli (aliases Jehiel, Iehiel)
- shelomoth-izharite-levite -> shelomith-son-of-izhar (aliases Shelomoth, Selomot)
- mattaniah-son-of-mica -> mattaniah-son-of-micah
- jonathan-davids-nephew-adviser -> jonathan-nephew-of-david
- zechariah-son-of-jeiel -> zecher (aliases Zechariah, Zaccaria)
- gera-son-of-bela-exiler -> gera-son-of-bela + gera-son-of-ehud (split)
- galal -> galal + galal-son-of-jeduthun (split; `galal` keeps 1 Chr 9:15)
- jachin-priest-head-st -> jachin-priest-of-1-chr-9
- immer-priest-head-th -> immer-priest-of-1-chr-9

For each pair, the kept id is the one in the older file (lower batch number), or the one written first when both are in the same file. Every reference in `data/timeline/` was repointed.

## Checklist rows changed (`data/checklists/people.csv`, entry column)

zibeon-son-of-seir -> zibeon-the-hivite; toah -> tohu; kushaiah -> kishi; jeriah -> jerijah; jehiel-chief-sons-ladan -> jehieli; mattaniah-son-of-mica -> mattaniah-son-of-micah; jonathan-davids-uncle-counselor -> jonathan-nephew-of-david; zechariah-son-of-jeiel -> zecher; gera-son-bela-led -> gera-son-of-bela; jachin-priest-head-st -> jachin-priest-of-1-chr-9; immer-priest-head-th -> immer-priest-of-1-chr-9. (11 rows.) `link-checklists.py` linked 0 more.

## Estimates

Refreshed only for the people whose links or dates changed, and their relatives. A full `--refresh` would also rewrite about 250 unrelated notes, because the counts of measured pairs have changed since those notes were written. The final plain `--write` added `joses` and `james-the-less` (b55). It left out Keturah's six sons on purpose: the estimator would write 1990-1925 BCE for them again (see concerns).

## Concerns

- Keturah's sons: under ruling 1 they have only the `born` bound. Any later plain `--write` will add back the 1990-1925 BCE window, which the review called impossible. The estimator does not use Keturah's own period (after 1881 BCE), so their sons also stay at 1960-1830 BCE. The fix belongs in the estimator: count from both parents, or honour a parent's period.
- Gen 46 grandsons: with 30 years as the shortest generation, the estimator cannot fit Judah > Perez > Hamul or Asher > Beriah > Heber before 1728 BCE. Hamul, Heber, Malchiel, Beriah son of Asher and Perez now hold only their verse bound, and the eight sons of Heber and Malchiel cannot be placed.
- The region copied from a child (`assyria` for Joel's line) is still written by the current estimator.
- `jeduthun` (1 Chr 9:16) is estimated at about 600-480 BCE, as an ancestor of the resettled Obadiah. If "son of Jeduthun" there means a descendant of David's singer, the window is wrong. That is a possible follow-up: link by `ancestors` instead.
