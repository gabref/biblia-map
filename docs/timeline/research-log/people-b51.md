# People batch 51: 1 Chr 7:37 to 8:40 (genealogy phase)

File: `data/timeline/people/04-divided-kingdom-b51.toml`. Merged `feat/timeline-build` first (batches 49-50 and the improved estimator).

## Counts

- Checklist rows 1 Chr 7:37 to 8:40: 120. Added: 119 (one renamed pair below) plus 3 men with no checklist row (`abishua-son-of-bela` 8:4, `baal-son-of-jeiel` 8:30, `ishmael-son-of-azel` 8:38) = 122 entries.
- Left out: `gibeon` (8:29 "father of Gibeon" is Jeiel; Gibeon is the place, so the row repeats `jeiel-father-of-gibeon`).
- Estimated windows written: 23 (Bela's and Benjamin's sons, Ehud's and Gera's sons, Saul's line from Abinadab and Micah's sons to Raphah, plus Abishua). Strict check: 0 errors; the only warnings are "cannot be placed" for the other 99 (the Zophah, Jether, Ulla, Shaharaim, Elpaal, Beriah, Shimei, Shashak, Jeroham, Jeiel and Eshek lines have no dated relative, and `zophah` itself is unplaced in b50). Azel and his sons are beyond the estimator's generation limit.
- No `groups`, no hand-written periods, no `pt`.

## Ids renamed

`gera-son-bela-led -> gera-son-of-bela-exiler`, `ahijah-son-of-bela -> ahijah-son-of-ehud` (8:6-7), `abdon-son-of-shimei -> abdon-son-of-shashak` (8:22-25).

## Judgement calls

- Bezer, Hod, Shamma, Shilshah, Ithran, Beera: `parents = zophah` (7:37). Beera and Bezer: Bezer has no checklist row; not added.
- Beriah and Shema (8:13): only `ancestors = elpaal` (the verse does not say "son"). Ahio to Joha (8:14-16): sons of Beriah.
- Ahijah: the verses read as a son of Ehud (8:6-7); the checklist had "Bela?". Gera: tie as 8:5 states it (Bela), 8:7 flagged in the note.
- Shaharaim's children: both parents given (Hodesh: seven; Hushim: Abitub and Elpaal); Baara has none.
- Nothing is linked to Kish son of Jeiel or `kish-father-of-saul`, nor `ner`, which already has `parents = abiel` (1 Sam 14:51); 1 Chr 9:36 / 8:30 has a Ner son of Jeiel: unresolved.

## Possible same-person pairs (flagged, not merged)

Ithran (7:37) and Jether (7:38); Aharah (8:1, no row) and `ehi`; Addar (8:3) and `ard`; Gera of 8:3, 8:5, 8:7 and `gera-son-of-benjamin`; Shephuphan and Shephupham (Num 26:39); Naaman of 8:4/8:7 and `naaman-son-of-benjamin`; Hushim wife of Shaharaim and Hushim of 1 Chr 7:12; Jehoaddah (8:36) and Jarah (9:42).

## To add outside this file

- None required; existing parents used: `benjamin`, `bela-son-of-benjamin`, `ehud-son-of-bilhan`, `saul`, `mica-son-of-merib-baal`.
