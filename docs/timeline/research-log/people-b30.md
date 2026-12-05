# People batch 30: Neh 10, signers of the covenant

Branch work in worktree-agent-a6384d7659926175f. File: `data/timeline/people/05-exile-and-return-b30.toml`. Strict check: 0 errors, 0 warnings.

## Counts

- Added: 48 (checklist rows: 49).
- Left out as genealogy: 1 (`azaniah`).
- Already present: 0 by id or by this scene; same-named men elsewhere are listed under "Identity candidates" and were not merged.
- Could not place: 0.

## Date used for every person

All 48 share one window, `455 BCE`, `confidence = "low"`, notes begin `Window:`. Arithmetic: the wall was finished on the 25th of Elul, the 6th month (Neh 6:15); Neh 8:2 is the 1st day of the 7th month; Neh 9:1 puts the fast and assembly on the 24th of that month; Neh 9:38 (the written agreement) and Neh 10:1 (the sealers) continue the same account with no interval stated. Year: existing event `law-read-at-the-water-gate` stores 455 BCE for that 7th month, derived from `walls-rebuilt` (455 BCE, Nisan of the 20th year of Artaxerxes, it-2 "Nehemiah, Book of", already cited in those entries; I did not open a new page). Elul and the 7th month fall in the same year of the Nisan count, so the signing is in the autumn of 455. The verses give no year; the secular alternative (445) belongs to those events and is not repeated. Place: Jerusalem (as in the existing Neh 8-9 entries). Role: `served` for priests (label says priest), `lived` for the others. No `parents`, `spouses` or `relations` written.

## Reading of house names and names shared with other lists

Neh 10:2-8 (priests) share most of their names with the priestly houses of Neh 12:1-7 and 12:12-21 (there the house name is followed by the head of Joiakim's day, e.g. "for Seraiah, Meraiah"). Neh 10:14-19 (heads of the people) open with the houses of Ezra 2:3-16 / Neh 7:8-21 in their order (Parosh, Pahath-moab, Elam, Zattu, Bani ... Ater, Hezekiah). Policy applied in every note: a name that is also a house name is read as a signer bearing or representing that name, never a new man added beside the house; the verse does not say he is the head, so it is written as named, with no family link, and no two persons are merged. Entries with an explicit house reading: Seraiah, Jeremiah, Amariah, Pashhur, Hattush, Malluch (priest), Shebaniah, Meremoth, Ginnethon (priests); Bani, Hezekiah, Adonijah (head list, the Adonikam place). The house names Parosh, Pahath-moab, Elam, Zattu, Azgad, Bebai, Bigvai, Adin, Ater, Hashum, Bezai, Hariph, Anathoth are not in this checklist batch (b25 covers the houses).

## Ids changed (old checklist id, then my id)

- `zedekiah-leader-sealed-agreement` then `zedekiah-sealed-agreement`: Neh 10:1 gives Zedekiah no office ("leader" is not in the verse); the verse does not say if he is among the priests (10:2-8) or the heads (10:14).
- `baruch-leader-sealed-agreement` then `baruch-priest-sealed-agreement`: Baruch is in Neh 10:6, inside the list closed by "these are the priests" (10:8); "leader" contradicts the verse.
- Kept as is, although they say a little: the other `-leader-sealed-agreement` ids (the verse: "heads of the people", 10:14), `-priest-sealed-agreement`, `-levite-sealed-agreement`, `ginnethon`, `bilgai`, `hanan-2`, `hanan-3`, `beninu`, `nebai`, `magpiash`, `pilha`, `shobek`, `hashabnah`, `anan`, `jeshua-son-of-azaniah` (the verse says "son of Azaniah").
- No new id outside the checklist.

## Left out as genealogy

- `azaniah`: named only as the father of Jeshua (Neh 10:9), not a signer; no verse dates or acts for him. `jeshua-son-of-azaniah` carries no `parents` field because Azaniah has no entry; the tie is in his notes.

## Persons added (all `importance = "minor"`, entry confidence high, period confidence low)

Reading: P = priest (10:2-8, `roles = priest`, period role `served`), L = Levite (10:9-13), H = head of the people (10:14-27), Z = Zedekiah (office not stated). `when` is `455 BCE` for all; basis is Neh 10 verse + Neh 9:1, 9:38, 8:2, 6:15 as above.

| id | group | verse |
| --- | --- | --- |

## Identity candidates (not merged; no verse on disk says they are one man)

Batches 25-29 are being merged at the same time; in my worktree only b25 (first part) and b28 are present, so where a likely match is in another batch I name the verse, not an id, and say which batch it probably belongs to.

- Meremoth (priest, 10:5) and Meremoth son of Uriah (Neh 3:4, 21): probably b29.
- Baruch (10:6) and Baruch son of Zabbai (Neh 3:20): b29.
- Hasshub (10:23) and Hasshub son of Pahath-moab (Neh 3:11), Hasshub of Neh 3:23: b29; Levite Hasshub of Neh 11:15: b31.
- Zaccur (Levite 10:12) and Zaccur son of Imri (Neh 3:2): b29; Zaccur of Neh 13:13: existing `hanan-son-of-zaccur` entry names the father in its notes, no Zaccur entry.
- Rehum (10:25) and Rehum of Neh 3:17 (b29), Rehum priest of Neh 12:3 (b32), Rehum of Ezra 2:2 (`rehum-returned-zerubbabel`, 82 years earlier).
- Baanah (10:27) and `baanah-returned-zerubbabel` (b25, 82 years earlier), Baana father of Zadok (Neh 3:4, b29).
- Malluch (10:4, 10:27) and the Malluchs of Ezra 10:29, 32 (`malluch-son-of-bani`, `malluch-married-foreign-wife`, b28; 13 years earlier).
- Amariah (10:3) and `amariah-married-foreign-wife` (b28).
- Hanan (Levite 10:10) and `hanan-levite-explained-law` (Neh 8:7, existing); Hodiah (10:18) and `hodiah-levite-explained-law`; Bunni (10:15) and `bunni-levite-prayed-fast` (Neh 9:4); Maaseiah, Meshullam, Malchijah, Shemaiah, Jeshua, Azariah of Neh 8:4-7 and 9:4-5 (existing b17 entries).
- Jaddua (10:21) and Jaddua of Neh 12:11, 22 (b32); Hattush (10:4) and Hattush son of Hashabneiah (Neh 3:10, b29), Hattush of Ezra 8:2 (b26).

## Names in Neh 10:1-27 that have no row in this batch (the triage matched them to other ids)

Nehemiah (10:1, existing `nehemiah`); priests Harim, Daniel, Abijah, Mijamin, Maaziah (10:5-8); Levites Binnui, Kadmiel, Shebaniah, Hodiah (twice), Kelita, Pelaiah, Rehob, Sherebiah, Bani (10:9-13); heads Parosh, Pahath-moab, Elam, Zattu, Azgad, Bebai, Bigvai, Adin, Ater, Hashum, Bezai, Hariph, Anathoth (name in the list; man or place not stated), Meshezabel, Zadok, Hananiah, Anaiah, Hallohesh, Harim (10:14-27). I did not add them; the project manager should check that each has an entry from another batch, or decide on a follow-up batch (Harim, Daniel, Abijah, Mijamin, Maaziah, Binnui, Kadmiel, Kelita, Pelaiah, Rehob, Sherebiah, Anaiah and Anathoth have no obvious owner among batches 25-32).

## Disagreements

None. The only tension: the checklist ids call every head "leader" and two people "leader" who are not shown to be (Zedekiah, Baruch); handled above.

## Needs outside this file

- Add `hanan-3`, `hanan-2` etc. nowhere else; no existing entry needs a change.
- Optional: an `Azaniah` entry or a `parents` link for `jeshua-son-of-azaniah` only if the project wants fathers without a period.
- If the owner reads the signer lists as house heads, the b25 house entries (Bani, Ater, Hezekiah) could get a `relations` link to the signers; the verses do not say it, so I did not write it.
- Source note: the year comes from existing entries, whose Insight article (it-2 "Nehemiah, Book of") I did not reopen; all cited facts here are verses.

## Review 2026-12-05

- Important 5: the other half of the lists is added in b33 (option a of the review): priests Harim, Daniel, Abijah, Mijamin, Maaziah (10:5-8); Levites Kadmiel, Shebaniah (twice), Hodiah (twice), Kelita, Pelaiah, Rehob, Sherebiah, Bani (10:9-13); heads Parosh, Pahath-moab, Elam, Zattu, Azgad, Bebai, Bigvai, Adin, Ater, Hashum, Bezai, Hariph, Anathoth, Meshezabel, Zadok, Anaiah, Hananiah, Hallohesh, Harim (10:14-27), same window and wording as here. Binnui of 10:9 is `binnui-son-of-henadad` (b29), not a new entry. Anathoth: "name in the list, man or place not stated".
- Minor 1: `sex = "male"` added to the 25 heads of the people (10:14-27) that lacked it; `zedekiah-sealed-agreement` stays without, because the verse gives nothing about him.
- Minor 4: the `*-leader-sealed-agreement` ids are kept: "heads of the people" (Neh 10:14) are leaders, so the id does not say more than the verse.
