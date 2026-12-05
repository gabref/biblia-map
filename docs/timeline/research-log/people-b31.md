# People batch 31: Neh 11, residents of Jerusalem

File: `data/timeline/people/05-exile-and-return-b31.toml`. Strict check: 0 errors, 0 warnings.

## Counts

- Batch ids: 40. Added: 12 (two with a new id). Left out as genealogy: 28. Already present: 0. Could not place: 0.
- Basis: verses (Neh 11:1-24, English and Italian verse text on disk). No Insight article opened: nobody here is more than a name, a list role or an office the verse states.
- `importance = "minor"` for all (my judgment). No `review` written.

## Window used for every period

Neh 11:1-3: the heads lived in Jerusalem after the lots were cast, in the book of Nehemiah. Entry `nehemiah` stores the governorship as 455-443 BCE (Neh 5:14: 20th to 32nd year of Artaxerxes, 455 - 12 = 443); event `walls-rebuilt` puts the wall in 455 BCE. The verses give no year for the lots, so `when = { between = ["455 BCE", "443 BCE"] }`, `confidence = "low"`, notes begin `Window:`. Entry confidence `high` (verse names them).

## Added

| id | period `when` | basis | confidence (period) | note |
| --- | --- | --- | --- | --- |
| athaiah | 455-443 BCE | Neh 11:4 + window | low | head of Judah, line left out |
| maaseiah-son-of-baruch | 455-443 BCE | Neh 11:5 + window | low | line left out |
| gabbai | 455-443 BCE | Neh 11:8 + window | low | Benjamite |
| sallai-benjamite-lived-jerusalem | 455-443 BCE | Neh 11:8 + window | low | Benjamite; not linked to Neh 12:20 Sallai |
| joel-son-of-zichri | 455-443 BCE | Neh 11:9 + window | low | overseer of Gabbai, Sallai and the Benjamites |
| amashsai | 455-443 BCE | Neh 11:13 + window | low | role priest (v10 "Of the priests") |
| zabdiel-overseer-of-the-128 | 455-443 BCE | Neh 11:14 + window | low | NEW ID, see below |
| bakbukiah | 455-443 BCE | Neh 11:17-18 + window | low | second to Mattaniah |
| abda-son-of-shammua | 455-443 BCE | Neh 11:17-18 + window | low | NEW ID, see below |
| gishpa | 455-443 BCE | Neh 11:21 + window | low | with Ziha over the temple servants |
| uzzi-son-of-bani | 455-443 BCE | Neh 11:22 + window | low | overseer of the Levites in Jerusalem |
| pethahiah-son-of-meshezabel | 455-443 BCE | Neh 11:24 + window | low | king's adviser; the king is not named |

No `parents`, `ancestors` or `spouses` written: every father or forefather of these men is a genealogy id that is not entered, and no other entry exists to link to.

## Id changes (old checklist id -> id used)

- `abda-father-of-shammua` -> `abda-son-of-shammua`. Neh 11:17: "Abda son of Shammua son of Galal son of Jeduthun". Abda is the son; the checklist id says the opposite. The row `shammua-son-of-galal` is Abda's father (genealogy).
- `zabdiel-overseer-priests-jerusalem` -> `zabdiel-overseer-of-the-128`. Neh 11:14 says "their overseer" of the 128 mighty brothers just named; it does not say he oversaw the priests.
- Kept as is, checked against the verse: `sallai-benjamite-lived-jerusalem` (Neh 11:7-8, Sallai follows Sallu among the Benjamites), `joel-son-of-zichri`, `maaseiah-son-of-baruch`, `pethahiah-son-of-meshezabel`, `uzzi-son-of-bani`, `athaiah`, `gabbai`, `gishpa`, `bakbukiah`, `amashsai`. The csv note for `amashsai` ("priest") is supported by Neh 11:10-13. Names `Sallai (of Benjamin)` and similar are plain disambiguation from the verse.

## Left out as genealogy (28)

Each is named only as a father or forefather in a "son of … son of" line, never as someone acting:

- Line of Athaiah (v4): amariah-ancestor-athaiah-judah, uzziah-father-of-athaiah, zechariah-ancestor-uzziah-judah.
- Line of Maaseiah (v5): adaiah-ancestor-maaseiah-judah, baruch-father-of-maaseiah, hazaiah, joiarib-ancestor-adaiah-judah, zechariah-ancestor-maaseiah-judah.
- Line of Sallu (v7): ithiel-father-of-jesaiah, jeshaiah-ancestor-ithiel-benjamin, joed, kolaiah-father-of-maaseiah, maaseiah-father-of-kolaiah, pedaiah-ancestor-sallu-benjamin.
- zichri-father-of-joel (v9).
- joiarib-priest (v10, father of Jedaiah; Jedaiah himself is not in this batch).
- Line of Adaiah (v12): amzi-father-of-pelaliah, pelaliah.
- Line of Amashsai (v13): ahzai, azarel-father-of-amashsai, meshillemoth-father-of-ahzai.
- Line of Shemaiah and Abda (v15, v17): bunni-father-of-hashabiah, shammua-son-of-galal, zabdi-father-of-mica.
- Line of Uzzi (v22): bani-father-of-uzzi, hashabiah-son-of-bani, mattaniah-ancestor-uzzi-levite.
- meshezabel-father-of-pethahiah (v24).

## Names that may be someone else's (no guess made)

- Sallai (v8): a Sallai heads a priestly house at Neh 12:20 (batch 32 id `sallai-priestly-house-head`); the verses do not say same man.
- Bakbukiah (v17): also Neh 12:9, 12:25 (batch 32 chapter); not read for a link.
- Mattaniah (v17) and the Mattaniah in Uzzi's line (v22): both "son of Mica", likely the same man, but the verses do not say (v22 has him as Uzzi's forefather); the v17 Mattaniah has no row in this batch.
- Ziha (v21): in batch 25 (Ezra 2:43, `ziha`) as a family name; not added here, and I did not check that the entry exists in the b25 file (no `"ziha"` id found in data now).
- Pethahiah (v24): not the Levite Pethahiah of Ezra 10:23 / Neh 9:5 (`pethahiah-levite-married-foreign`, b27); v24 gives him as of Zerah of Judah.
- Judah son of Hassenuah (v9, second over the city) and the rest of the heads: see below.

## Needs outside my file

- Heads of Neh 11 that are not in batch 31's id list, so not written: Sallu son of Meshullam (v7, csv `sallu-son-of-meshullam`), Judah son of Hassenuah (v9, no row; only `hassenuah` the father, 1 Chr 9:7), Jedaiah son of Joiarib and Jachin (v10, csv `jachin-priest-head-st`), Seraiah son of Hilkiah (v11, no row), Adaiah son of Jeroham (v12, no row), Shemaiah son of Hasshub (v15, no row), Shabbethai and Jozabad of the Levite heads (v16; `shabbethai` exists from Ezra 10:15, b27, same man not stated), Mattaniah son of Mica (v17), Akkub and Talmon the gatekeepers (v19, csv `akkub-gatekeeper`, `talmon`), Mica (v17 in line). They are datable with the same window; the project manager may assign them.
- Ids for them follow the same rule (no checklist id may say more than the verse).
- Tags `jerusalem-resident` and the others are free-form (kebab-case); no new place or group needed.
- Neh 11:25-36 (settlements) has no people.

## Disagreements

None between sources; the only conflicts are the two checklist ids above that say more than, or contradict, the verse.

## Review 2026-12-05

- Minor 3: `bakbukiah` label now "Levite, second among his brothers" (it "Levita, secondo tra i suoi fratelli"), as Neh 11:17.
- Missing men of Neh 11:3-24 added in b33: Sallu son of Meshullam, Judah son of Hassenuah, Jedaiah son of Joiarib, Jachin, Seraiah son of Hilkiah, Adaiah son of Jeroham, Shemaiah son of Hasshub, Shabbethai and Jozabad (heads of the Levites), Mattaniah son of Micah, Akkub, Talmon, Ziha.
