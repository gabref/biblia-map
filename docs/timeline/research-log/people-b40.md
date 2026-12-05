# People batch 40: Cain's line (Gen 4) and the table of nations (Gen 10)

File: `data/timeline/people/01-patriarchs-b40.toml`. Names (`en`, `it`) are from the verse text on disk (Gen 4:17-24, Gen 10:1-32); no Insight page was opened (names in lists). No `born`, `died` or periods; no `review`.

## Counts

- Added: 60 (all 60 checklist ids of the batch). Already present under another id: 0. Left out: 0.
- Estimated by the script: 0 written. Not written on purpose: see "Concerns".
- Check: `check --strict` gives 0 errors and 60 warnings, all "cannot be placed" (the 60 people below).

## Why no estimated window was written (concerns)

1. **No region.** The estimator writes nothing for a person without a region of their own or on an anchor's period. Noah, Shem, Japheth, Ham, Cain, Adam have no region, and the verses do not say where the men of Gen 4 and Gen 10 lived (Gen 10:30 only gives Joktan's sons "from Mesha to Sephar"). 51 people are reported "no region". I did not invent regions.
2. **Impossible window when a region is given.** As a test I gave Nimrod (Shinar/Babel, Gen 10:10, region `babylonia`), Heth and Sidon (Gen 10:19, region `canaan`) a region: the script then gave 2775 BCE - 2405 BCE for all three (3 generations below Noah, born 2970 BCE, pre-Flood generation length). Gen 10:1 says these sons were born after the Flood (2370 BCE), so the whole window is before the Flood: wrong, although the links are the verses'. I removed those regions so a later `--write` does not add it. Suggested fix for the project manager: let the estimator use `after 2369 BCE` (as on `canaan-son-of-ham`) as a lower bound for every descendant of Noah's sons, and use post-Flood generation lengths; and decide a region policy for the primeval and Gen 10 people (for example `mesopotamia` for the line of Shem from Gen 11:2, no lane for the rest).
3. **Beyond 6 generations:** `jabal`, `jubal`, `tubal-cain`, `naamah-sister-of-tubal-cain` (nearest dated relative is Adam, 7 generations through Cain's line).
4. **No dated relative:** `adah-wife-of-lamech`, `zillah` (no parents named; they would take a window only from Lamech, who is himself undated).
5. Cain is dated only as "after 4026 BCE" (no reference year), so the whole line of Cain (`enoch-son-of-cain`, `irad`, `mehujael`, `methushael`, `lamech-son-of-methushael`) has nothing to count from except region problems above.

## People added

| id | parents / ancestors | estimated window | verse |
| --- | --- | --- | --- |
| `enoch-son-of-cain` | cain | not placed | Gen 4:17 |
| `irad` | enoch-son-of-cain | not placed | Gen 4:18 |
| `mehujael` | irad | not placed | Gen 4:18 |
| `methushael` | mehujael | not placed | Gen 4:18 |
| `lamech-son-of-methushael` | methushael | not placed | Gen 4:18-24 |
| `adah-wife-of-lamech` | - | not placed | Gen 4:19-20; Gen 4:23 |
| `zillah` | - | not placed | Gen 4:19; Gen 4:22-23 |
| `jabal` | lamech-son-of-methushael, adah-wife-of-lamech | not placed | Gen 4:20 |
| `jubal` | lamech-son-of-methushael | not placed | Gen 4:21 |
| `tubal-cain` | lamech-son-of-methushael, zillah | not placed | Gen 4:22 |
| `naamah-sister-of-tubal-cain` | lamech-son-of-methushael | not placed | Gen 4:22 |
| `gomer-son-of-japheth` | japheth | not placed | Gen 10:2-3 |
| `magog` | japheth | not placed | Gen 10:2 |
| `madai` | japheth | not placed | Gen 10:2 |
| `javan` | japheth | not placed | Gen 10:2; Gen 10:4 |
| `tubal` | japheth | not placed | Gen 10:2 |
| `meshech` | japheth | not placed | Gen 10:2 |
| `tiras` | japheth | not placed | Gen 10:2 |
| `ashkenaz` | gomer-son-of-japheth | not placed | Gen 10:3 |
| `riphath` | gomer-son-of-japheth | not placed | Gen 10:3 |
| `togarmah` | gomer-son-of-japheth | not placed | Gen 10:3 |
| `elishah` | javan | not placed | Gen 10:4 |
| `tarshish-son-of-javan` | javan | not placed | Gen 10:4 |
| `kittim` | javan | not placed | Gen 10:4 |
| `dodanim` | javan | not placed | Gen 10:4 |
| `cush` | ham | not placed | Gen 10:6-8 |
| `mizraim` | ham | not placed | Gen 10:6; Gen 10:13 |
| `put` | ham | not placed | Gen 10:6 |
| `seba` | cush | not placed | Gen 10:7 |
| `havilah-son-of-cush` | cush | not placed | Gen 10:7 |
| `sabtah` | cush | not placed | Gen 10:7 |
| `raamah` | cush | not placed | Gen 10:7 |
| `sabteca` | cush | not placed | Gen 10:7 |
| `sheba-son-of-raamah` | raamah | not placed | Gen 10:7 |
| `dedan-son-of-raamah` | raamah | not placed | Gen 10:7 |
| `nimrod` | cush | not placed | Gen 10:8-12 |
| `heth` | canaan-son-of-ham | not placed | Gen 10:15 |
| `sidon-son-of-canaan` | canaan-son-of-ham | not placed | Gen 10:15 |
| `elam-son-of-shem` | shem | not placed | Gen 10:22 |
| `asshur` | shem | not placed | Gen 10:22 |
| `lud` | shem | not placed | Gen 10:22 |
| `aram-son-of-shem` | shem | not placed | Gen 10:22-23 |
| `uz-son-of-aram` | aram-son-of-shem | not placed | Gen 10:23 |
| `hul` | aram-son-of-shem | not placed | Gen 10:23 |
| `gether` | aram-son-of-shem | not placed | Gen 10:23 |
| `mash` | aram-son-of-shem | not placed | Gen 10:23 |
| `joktan` | eber-father-of-peleg | not placed | Gen 10:25-29 |
| `almodad` | joktan | not placed | Gen 10:26 |
| `sheleph` | joktan | not placed | Gen 10:26 |
| `hazarmaveth` | joktan | not placed | Gen 10:26 |
| `jerah` | joktan | not placed | Gen 10:26 |
| `hadoram` | joktan | not placed | Gen 10:27 |
| `uzal` | joktan | not placed | Gen 10:27 |
| `diklah` | joktan | not placed | Gen 10:27 |
| `obal` | joktan | not placed | Gen 10:28 |
| `abimael` | joktan | not placed | Gen 10:28 |
| `sheba-son-of-joktan` | joktan | not placed | Gen 10:28 |
| `ophir` | joktan | not placed | Gen 10:29 |
| `havilah-son-of-joktan` | joktan | not placed | Gen 10:29 |
| `jobab-son-of-joktan` | joktan | not placed | Gen 10:29 |

All are `sex` as the verse shows ("sons of", "wife", "sister"), `importance = "minor"`, no `groups`. `nimrod` has `roles = ["ruler"]` (Gen 10:10, his kingdom).

## Ids renamed

- `sidon` -> `sidon-son-of-canaan` (`sidon` is a place id). All other ids are the checklist ids.

## Choices on family links

- `lamech-son-of-methushael` has `spouses = [adah-wife-of-lamech, zillah]`; the wives point back to him (Gen 4:19).
- `jabal` and `tubal-cain` have both father and mother (Gen 4:20, 4:22: "Adah gave birth to Jabal", "Zillah gave birth to Tubal-cain", the wives being Lamech's).
- `jubal` ("his brother's name", Gen 4:21) and `naamah-sister-of-tubal-cain` (Gen 4:22) get only `parents = [lamech-son-of-methushael]` plus `relations` sibling to Jabal / Tubal-cain: the verse does not say which wife is their mother. If the owner reads "his brother" as full brother, Adah could be added to Jubal and Zillah to Naamah.
- `joktan` has `parents = [eber-father-of-peleg]` and sibling relation to `peleg` (Gen 10:25). Gen 10:24-25 also makes `arpachshad`, `shelah-son-of-arpachshad`, `eber-father-of-peleg` already in the data; no change needed.
- Table-of-nations names are persons only as the verse writes them ("sons of"); whether some stand for peoples or places is not decided here. Nothing in Gen 10:13-18 beyond Mizraim, Canaan, Sidon and Heth was in the batch.

## Same-name pairs and different men (not merged)

- `havilah-son-of-cush` (Gen 10:7) and `havilah-son-of-joktan` (Gen 10:29): the verses list both; two entries.
- `sheba-son-of-raamah` (Gen 10:7) and `sheba-son-of-joktan` (Gen 10:28): two entries (a third Sheba, son of Jokshan, is in batch 41).
- `tubal` (Gen 10:2) is not `tubal-cain` (Gen 4:22).
- `enoch-son-of-cain` is not `enoch-son-of-jared` (Gen 5:18); `lamech-son-of-methushael` is not `lamech-father-of-noah`; `methushael` is not Methuselah; `naamah-sister-of-tubal-cain` is not `naamah-wife-of-solomon`; `uz-son-of-aram` (Gen 10:23) may be the same name as Uz son of Nahor (batch 41): not merged.
- `aram-son-of-shem`, `elam-son-of-shem`: other men named Aram/Elam exist in the data (`elam-son-of-meshelemiah`, `elam-wall-dedication`) as separate persons.

## Links to add to entries outside my file

- `ham` / `noah`: none needed (children are derived from `parents`).
- `canaan-son-of-ham` is the parent of `sidon-son-of-canaan` and `heth` (done from the child side).
- Possible `groups` (Hittites for Heth, Philistines through Casluhim, Assyria for Asshur, Aram for Aram): the verses of this batch do not state it; add only if the owner accepts the table of nations as that statement.
