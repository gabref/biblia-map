# People batch 48 (genealogy phase): 1 Chr 4:34 to 5:24

File: `data/timeline/people/04-divided-kingdom-b48.toml`. Branch `worktree-agent-af1a6bbb8183c35b8`.

## Counts

- Triage list: 67 people. Added: 67 from the list plus 1 new person (`baal-son-of-reaiah`, see below) = 68 entries.
- Already present in the data: 0 (searched all of `data/timeline/` by name and verse; the Hanoch, Pallu, Hezron, Carmi sons of Reuben and the 1 Chr 12 Gadite warriors are other men).
- Dated from a scene (period written by me, `low`): 33 (13 Simeonite chieftains of 4:34-37 and the 4 sons of Ishi, Hezekiah's days, 4:41-43; Beerah, exile under Tiglath-pileser, 5:6; 15 Reubenites and Gadites enrolled in the days of Jotham and Jeroboam, 5:7-17).
- Dated by the estimator (`--write`): 26.
- Unplaced ("cannot be placed", the only warnings of this file): 9. `jahdo` and `buz-gadite` (7 and 8 generations from the nearest dated relative, beyond the 6 allowed); the seven heads of the half tribe of Manasseh (5:24: `epher-head-house-half-tribe`, `ishi-head-house-half-tribe`, `eliel-head-house-half-tribe`, `azriel-head-house-half-tribe`, `jeremiah-head-house-half-tribe`, `hodaviah-head-house-half-tribe`, `jahdiel`), linked only by `ancestors` to `manasseh-son-of-joseph` (5:23-24); no scene of their own and no parent named.
- Left out: none.
- `check --strict`: 0 errors; the only warnings of this file are those 9.

## Ids renamed (old -> new)

- `joel-son-of-shemaiah` -> `joel-father-of-shemaiah` (1 Chr 5:4: Shemaiah is Joel's son, not his father).
- `shimei-descendant-joel-reuben` -> `shimei-son-of-gog` (5:4: "Shimei his son" after Gog).
- New id not in the checklist: `baal-son-of-reaiah` (5:5, father of Beerah in 5:6; the checklist has no row for him).

## Dating choices

- 4:41 puts the men "listed by name" in Hezekiah's days (window 745-717 BCE, from the `hezekiah` entry). Applied to the 13 chieftains of 4:34-37; the fathers in their chains are left to the estimator. The 4 sons of Ishi (4:42-43) continue the same account with no date of their own: same window, noted.
- 5:6 Beerah: window = Pekah's reign (778-759 BCE, `pekah` entry) because 2 Ki 15:29 dates Tiglath-pileser's taking of Gilead into exile to Pekah's days. The link to Beerah is a reading. Disagreement: the `tiglath-pileser` entry stores the secular reign (744-727 BCE), which does not overlap Pekah's JW dates.
- 5:17: Jotham (777-762 BCE) and Jeroboam (read as Jeroboam II, c. 844-803 BCE) reigns do not overlap in the stored JW dates, so the window for the enrolment runs 844-762 BCE (low, wide). Applied to the Reubenite heads Jeiel, Zechariah, Bela (5:7-8) and the Gadites of 5:12-15.
- 5:10 (Saul's days, war against the Hagrites) is told of "they", with no named person, so nobody is dated from it.
- No tribal `groups` were written: no tribe group exists in `groups.toml`. Gadite chiefs of 5:11-12 carry `ancestors` to `gad-son-of-jacob`; the half-tribe heads to `manasseh-son-of-joseph`.
- 5:14 "These were the sons of Abihail" is read as the seven brothers of 5:13 (Michael, Meshullam, Sheba, Jorai, Jacan, Zia, Eber): parent link written, flagged in their notes.

## Possible same-person pairs (not merged)

- Joel of 1 Chr 5:4 and Joel of 5:8 ("Shema son of Joel"): kept as one man, as the checklist has them; the verses do not say so. Shema's link rests on it.
- The Reubenite Joel and the Gadite Joel of 5:12 (`joel-chief-of-gad`): two entries.
- Gadite Gilead (5:14) and Gilead son of Machir (`gilead-son-of-machir`); Buz (5:14) and `buz-son-of-nahor`; Guni (5:15) and `guni-son-of-naphtali`; Ishi of 4:42, `ishi-son-of-appaim` (1 Chr 2:31) and Ishi of 5:24: all kept apart.
- Michael of 5:13 and Michael the ancestor of Abihail (5:14): two entries.
- The two Ishis of 4:42 and 5:24 and Eliel/Jeremiah of 5:24 against the 1 Chr 12 Gadite warriors with the same names: kept apart.

## To add outside this file

- `joshah`: parent `amaziah-father-of-joshah` (1 Chr 4:34 "Joshah the son of Amaziah"); Amaziah is in batch 47's list and not yet in the data, so the link is not written here. Add `parents = ["amaziah-father-of-joshah"]` to `joshah` once batch 47 lands.
- Checklist `data/checklists/people.csv`: the Italian names of the rows `janai` (Safam), `joel-chief-of-gad` (Basan), `shapham` (Gioele), `shaphat-chief-of-gad` (Ianai) are shifted; the verse reads Ianai, Gioele, Safam, Safat (5:12). The `asiel` row says "son of Seraiah"; the verse makes him Seraiah's father. Add rows for `baal-son-of-reaiah`; the two renamed ids need their rows updated.
- Possible later links: Simeonite chieftains and Ishi's sons to `simeon-son-of-jacob` (the verses of 4:34-43 do not state a link; the section is the sons of Simeon, 4:24-33).

## People added

| id | parents / ancestors | window (est. = estimator; scene = from the verse) | verses |
| --- | --- | --- | --- |
| `meshobab` | - | scene 745 BCE to 717 BCE | 1 Chr 4:34, 1 Chr 4:38, 1 Chr 4:41 |
| `jamlech` | - | scene 745 BCE to 717 BCE | 1 Chr 4:34, 1 Chr 4:38, 1 Chr 4:41 |
| `joshah` | - | scene 745 BCE to 717 BCE | 1 Chr 4:34, 1 Chr 4:38, 1 Chr 4:41 |
| `joel-prince-of-simeon` | - | scene 745 BCE to 717 BCE | 1 Chr 4:35, 1 Chr 4:38, 1 Chr 4:41 |
| `jehu-son-of-joshibiah` | joshibiah | scene 745 BCE to 717 BCE | 1 Chr 4:35, 1 Chr 4:38, 1 Chr 4:41 |
| `joshibiah` | seraiah-father-of-joshibiah | est. 795 BCE to 725 BCE | 1 Chr 4:35 |
| `seraiah-father-of-joshibiah` | asiel | est. 845 BCE to 735 BCE | 1 Chr 4:35 |
| `asiel` | - | est. 895 BCE to 750 BCE | 1 Chr 4:35 |
| `adiel-prince-of-simeon` | - | scene 745 BCE to 717 BCE | 1 Chr 4:36, 1 Chr 4:38, 1 Chr 4:41 |
| `asaiah-prince-of-simeon` | - | scene 745 BCE to 717 BCE | 1 Chr 4:36, 1 Chr 4:38, 1 Chr 4:41 |
| `benaiah-prince-of-simeon` | - | scene 745 BCE to 717 BCE | 1 Chr 4:36, 1 Chr 4:38, 1 Chr 4:41 |
| `elioenai-prince-of-simeon` | - | scene 745 BCE to 717 BCE | 1 Chr 4:36, 1 Chr 4:38, 1 Chr 4:41 |
| `jaakobah` | - | scene 745 BCE to 717 BCE | 1 Chr 4:36, 1 Chr 4:38, 1 Chr 4:41 |
| `jeshohaiah` | - | scene 745 BCE to 717 BCE | 1 Chr 4:36, 1 Chr 4:38, 1 Chr 4:41 |
| `jesimiel` | - | scene 745 BCE to 717 BCE | 1 Chr 4:36, 1 Chr 4:38, 1 Chr 4:41 |
| `allon` | jedaiah-father-of-allon | est. 845 BCE to 735 BCE | 1 Chr 4:37 |
| `jedaiah-father-of-allon` | shimri-father-of-jedaiah | est. 895 BCE to 750 BCE | 1 Chr 4:37 |
| `shemaiah-father-of-shimri` | - | est. 995 BCE to 770 BCE | 1 Chr 4:37 |
| `shimri-father-of-jedaiah` | shemaiah-father-of-shimri | est. 945 BCE to 760 BCE | 1 Chr 4:37 |
| `shiphi` | allon | est. 795 BCE to 725 BCE | 1 Chr 4:37 |
| `ziza-son-of-shiphi` | shiphi | scene 745 BCE to 717 BCE | 1 Chr 4:37, 1 Chr 4:38, 1 Chr 4:41 |
| `ishi-father-of-simeonite` | - | est. 795 BCE to 725 BCE | 1 Chr 4:42 |
| `neariah-prince-of-simeon` | ishi-father-of-simeonite | scene 745 BCE to 717 BCE | 1 Chr 4:42 |
| `pelatiah-prince-of-simeon` | ishi-father-of-simeonite | scene 745 BCE to 717 BCE | 1 Chr 4:42 |
| `rephaiah-prince-of-simeon` | ishi-father-of-simeonite | scene 745 BCE to 717 BCE | 1 Chr 4:42 |
| `uzziel-son-of-ishi` | ishi-father-of-simeonite | scene 745 BCE to 717 BCE | 1 Chr 4:42 |
| `joel-father-of-shemaiah` | - | est. 995 BCE to 795 BCE | 1 Chr 5:4, 1 Chr 5:8 |
| `shemaiah-son-of-joel` | joel-father-of-shemaiah | est. 1070 BCE to 830 BCE | 1 Chr 5:4 |
| `gog-son-of-shemaiah` | shemaiah-son-of-joel | est. 1020 BCE to 820 BCE | 1 Chr 5:4 |
| `shimei-son-of-gog` | gog-son-of-shemaiah | est. 970 BCE to 810 BCE | 1 Chr 5:4 |
| `micah-father-of-reaiah` | shimei-son-of-gog | est. 920 BCE to 800 BCE | 1 Chr 5:5 |
| `reaiah-son-of-micah` | micah-father-of-reaiah | est. 870 BCE to 790 BCE | 1 Chr 5:5 |
| `baal-son-of-reaiah` | reaiah-son-of-micah | est. 820 BCE to 775 BCE | 1 Chr 5:5 |
| `beerah` | baal-son-of-reaiah | scene 778 BCE to 759 BCE | 1 Chr 5:6, 1 Chr 5:26 |
| `jeiel-chief-of-reuben` | - | scene 844 BCE to 762 BCE | 1 Chr 5:7, 1 Chr 5:17 |
| `zechariah-chief-of-reuben` | - | scene 844 BCE to 762 BCE | 1 Chr 5:7, 1 Chr 5:17 |
| `shema-son-of-joel` | joel-father-of-shemaiah | est. 945 BCE to 780 BCE | 1 Chr 5:8 |
| `azaz` | shema-son-of-joel | est. 895 BCE to 770 BCE | 1 Chr 5:8 |
| `bela-son-of-azaz` | azaz | scene 844 BCE to 762 BCE | 1 Chr 5:7-9, 1 Chr 5:17 |
| `joel-chief-of-gad` | gad-son-of-jacob (ancestor) | scene 844 BCE to 762 BCE | 1 Chr 5:11-12, 1 Chr 5:17 |
| `shapham` | gad-son-of-jacob (ancestor) | scene 844 BCE to 762 BCE | 1 Chr 5:11-12, 1 Chr 5:17 |
| `janai` | gad-son-of-jacob (ancestor) | scene 844 BCE to 762 BCE | 1 Chr 5:11-12, 1 Chr 5:17 |
| `shaphat-chief-of-gad` | gad-son-of-jacob (ancestor) | scene 844 BCE to 762 BCE | 1 Chr 5:11-12, 1 Chr 5:17 |
| `michael-gadite-head-house` | abihail-son-of-huri | scene 844 BCE to 762 BCE | 1 Chr 5:13-14, 1 Chr 5:17 |
| `meshullam-gadite` | abihail-son-of-huri | scene 844 BCE to 762 BCE | 1 Chr 5:13-14, 1 Chr 5:17 |
| `sheba-gadite-head-house` | abihail-son-of-huri | scene 844 BCE to 762 BCE | 1 Chr 5:13-14, 1 Chr 5:17 |
| `jorai` | abihail-son-of-huri | scene 844 BCE to 762 BCE | 1 Chr 5:13-14, 1 Chr 5:17 |
| `jacan` | abihail-son-of-huri | scene 844 BCE to 762 BCE | 1 Chr 5:13-14, 1 Chr 5:17 |
| `zia` | abihail-son-of-huri | scene 844 BCE to 762 BCE | 1 Chr 5:13-14, 1 Chr 5:17 |
| `eber-gadite-head-house` | abihail-son-of-huri | scene 844 BCE to 762 BCE | 1 Chr 5:13-14, 1 Chr 5:17 |
| `abihail-son-of-huri` | huri | est. 895 BCE to 770 BCE | 1 Chr 5:14 |
| `huri` | jaroah | est. 945 BCE to 780 BCE | 1 Chr 5:14 |
| `jaroah` | gilead-father-of-jaroah | est. 995 BCE to 795 BCE | 1 Chr 5:14 |
| `gilead-father-of-jaroah` | michael-gadite-ancestor-abihail | est. 1045 BCE to 805 BCE | 1 Chr 5:14 |
| `michael-gadite-ancestor-abihail` | jeshishai | est. 1095 BCE to 815 BCE | 1 Chr 5:14 |
| `jeshishai` | jahdo | est. 1145 BCE to 825 BCE | 1 Chr 5:14 |
| `jahdo` | buz-gadite | unplaced | 1 Chr 5:14 |
| `buz-gadite` | - | unplaced | 1 Chr 5:14 |
| `guni-father-of-abdiel` | - | est. 945 BCE to 780 BCE | 1 Chr 5:15 |
| `abdiel` | guni-father-of-abdiel | est. 895 BCE to 770 BCE | 1 Chr 5:15 |
| `ahi-son-of-abdiel` | abdiel | scene 844 BCE to 762 BCE | 1 Chr 5:15, 1 Chr 5:17 |
| `epher-head-house-half-tribe` | manasseh-son-of-joseph (ancestor) | unplaced | 1 Chr 5:23-24 |
| `ishi-head-house-half-tribe` | manasseh-son-of-joseph (ancestor) | unplaced | 1 Chr 5:23-24 |
| `eliel-head-house-half-tribe` | manasseh-son-of-joseph (ancestor) | unplaced | 1 Chr 5:23-24 |
| `azriel-head-house-half-tribe` | manasseh-son-of-joseph (ancestor) | unplaced | 1 Chr 5:23-24 |
| `jeremiah-head-house-half-tribe` | manasseh-son-of-joseph (ancestor) | unplaced | 1 Chr 5:23-24 |
| `hodaviah-head-house-half-tribe` | manasseh-son-of-joseph (ancestor) | unplaced | 1 Chr 5:23-24 |
| `jahdiel` | manasseh-son-of-joseph (ancestor) | unplaced | 1 Chr 5:23-24 |
