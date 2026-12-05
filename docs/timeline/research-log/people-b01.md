# People batch 01 (Gen 9-50)

File: `data/timeline/people/01-patriarchs-b01.toml`. Check: 0 errors, 0 warnings.

Counts: added 19; left out as genealogy 4; already present 3; could not place 1 (unnamed).

Source opened: Insight "Abraham" (it-1, https://wol.jw.org/en/wol/d/r1/lp-e/1200000060): it gives no date for the war of Gen 14. All other basis is verses (read on disk, EN and IT). All periods are windows, `low`.

| id | period when | anchor / basis | confidence |
| --- | --- | --- | --- |
| amraphel, arioch-king-of-ellasar, chedorlaomer, tidal, shemeber, shinab | between 1943 and 1933 BCE | Gen 12:4 (Abraham to Canaan 1943) and Gen 16:3 (ten years later); Gen 14 sits between | low |
| aner, eshcol, mamre | same | same; Gen 14:13, 24; siblings per 14:13 | low |
| eliezer-of-damascus | same | Gen 15:2-3 sits between Gen 12:4 and 16:3 | low |
| phicol | 1918-1881 BCE; 1843-1738 BCE | Gen 21:22-32 after Isaac's birth, before Sarah's death (text order); Gen 26:26 after Abraham's death (26:18), before Isaac's death (35:28) | low |
| ahuzzath | 1843-1738 BCE | Gen 26:18, 26:26, 35:28 | low |
| deborah-nurse-of-rebekah | between 1761 and 1738 BCE (also `died`) | Gen 35:8, after Jacob's return (1761, entry jacob), before Isaac's death | low |
| hirah, er-son-of-judah, onan, shelah-son-of-judah, zerah-son-of-judah | between 1774 and 1728 BCE | Judah's birth window to the move to Egypt (Gen 46:12); Gen 38:1 only says "about that time" | low |
| machir-son-of-manasseh | between 1737 and 1657 BCE | Manasseh's birth window to Joseph's death (Gen 50:23, 50:26) | low |

Er and Onan: `died = before 1728 BCE` (Gen 46:12). Zerah and Machir have no `born` (the validator warns on a period before such a bound); the bound is in their notes.

## Left out
- Genealogy (only a name as someone's father, no act or time stated): `zohar` (father of Ephron, Gen 23:8), `beeri-father-of-judith`, `elon-the-hittite` (Gen 26:34), `shua-the-canaanite` (Gen 38:2).
- Could not place: `bela-king-of-zoar`. Gen 14:2 names the city Bela (Zoar); its king is unnamed.
- Already present: `canaan` (as `canaan-son-of-ham`), `judah` (`judah-son-of-jacob`), `dan` (`dan-son-of-jacob`).

## Disagreements and cautions
- Phicol of Gen 21 and Gen 26 may be one man or successive holders of the title; two windows, noted.
- The Isaac-time encounter may fall before Esau's marriage (1818 BCE) by text order; not used.
- Eliezer: it-1 "Abraham" says the servant of Gen 24 was likely Eliezer (about 1878 BCE); not used, the verses do not name him.
- `importance = "minor"` is my editorial choice.

## Needs outside my file
- `tamar-wife-of-er`: add `spouses = ["er-son-of-judah"]`.
- `judith` and `basemath-daughter-of-elon` have no `parents`; Beeri and Elon were left out as genealogy (the owner may want them as people for the family tree).

## Review 2026-12-05

- Important 1 applied: hirah, er-son-of-judah, onan, shelah-son-of-judah, zerah-son-of-judah now start at 1750 BCE (Gen 38:1 comes after Joseph's sale, 1750 BCE, by text order; basis low) and end at 1728 BCE (Gen 46:12). Their start no longer sits at Judah's own birth window.
- Important 1, Machir: `when = { to = "1657 BCE" }`, open start; no source gives the interval after Manasseh's birth (1737-1730 BCE), so none is drawn.
- Minor: `bera` (king of Sodom) and `birsha` (king of Gomorrah), Gen 14:2, added with the same window as the other kings of Gen 14 (1943-1933 BCE, low, it-1 "Abraham" opened as in the rest of the file). Names checked in the Italian text (Bera, Birsa). Counts now: added 21.
- All periods already carried a `role`.
- The "Needs outside my file" list (tamar-wife-of-er spouse link; parents of judith and basemath) stands.
