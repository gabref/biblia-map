# People batch 56 (genealogy phase): Luke 3:29 to Rev 20:8

Names and links come from the verse text on disk (`nwtsty`, `nwtsty-i`). File: `data/timeline/people/06-first-century-b56.toml`.

## Counts

- Ids in the batch: 21. Added: 21. Already present: 0.
- Estimated by the script: 8 (mattatha, menna, melea, eliakim-son-of-melea, jonam, joseph-son-of-jonam, cainan, clopas).
- Own period (dated scene or letter): 4 (sceva, aristobulus, antipas, jezebel-woman-called-jezebel).
- Not placed: 9 (see below). Strict check: 0 errors; the only warnings for this file are "cannot be placed" for these 9.
- Ids renamed: `matthat-son-of-jorim -> matthat-son-of-levi` (Luke 3:29 reads "son of Jorim, son of Matthat, son of Levi": Jorim is Matthat's son, Matthat is Levi's son).

## Every person added

| id | parents / links | estimated window or period | verse |
|---|---|---|---|
| mattatha | nathan-son-of-david | 1060-985 BCE | Luke 3:31 |
| menna | mattatha | 1050-935 BCE | Luke 3:31 |
| melea | menna | 1040-885 BCE | Luke 3:31 |
| eliakim-son-of-melea | melea | 1030-835 BCE | Luke 3:30 |
| jonam | eliakim-son-of-melea | 1015-785 BCE | Luke 3:30 |
| joseph-son-of-jonam | jonam | 1005-735 BCE (6 below Nathan, imprecise anchor) | Luke 3:30 |
| judas-son-of-joseph | joseph-son-of-jonam | not placed (beyond 6 generations) | Luke 3:30 |
| symeon-son-of-judas | judas-son-of-joseph | not placed | Luke 3:30 |
| levi-son-of-symeon | symeon-son-of-judas | not placed | Luke 3:29-30 |
| matthat-son-of-levi | levi-son-of-symeon | not placed | Luke 3:29 |
| cainan | arpachshad | born 2340-2275 BCE | Luke 3:36 |
| lazarus-the-beggar | none | none (illustration) | Luke 16:20, 23 |
| simon-father-of-judas-iscariot | none | not placed (link outside) | John 6:71; 13:2 |
| clopas | spouse mary-wife-of-clopas | estimated from the spouse (33 CE) | John 19:25 |
| sceva | none | 52-56 CE (Paul's third tour, Ephesus scene) | Acts 19:14 |
| pyrrhus | none | not placed (link outside) | Acts 20:4 |
| aristobulus | none | c. 56 CE (household greeted in Romans) | Rom 16:10 |
| antipas | none | open start to c. 96 CE (killed before Revelation) | Rev 2:13 |
| jezebel-woman-called-jezebel | none | c. 96 CE | Rev 2:20 |
| abaddon | none | none (angel in a vision) | Rev 9:11 |
| gog-leader-named-magog | none | none (future; "Gog and Magog" are nations in the verse) | Rev 20:8 |

Unreachable (links): judas-son-of-joseph, symeon-son-of-judas, levi-son-of-symeon, matthat-son-of-levi (chain more than 6 generations from Nathan; the estimator's walk stops there; the 14-generation-style chain continues through batch 55's Jorim, Eliezer, Jesus). Others have no links yet.

## Dependencies on batch 55 (not created here)

Luke 3:29 chain: Jorim is "son of Matthat" and Eliezer "son of Jorim"; batch 55 owns them.

## To add outside this file

- jorim (batch 55): `parents = ["matthat-son-of-levi"]` (Luke 3:29).
- shelah (or the person that Luke 3:35 calls son of Cainan): `parents = ["cainan"]` (Luke 3:36 "son of Cainan, son of Arpachshad").
- judas-iscariot: `parents = ["simon-father-of-judas-iscariot"]` (John 6:71; 13:2).
- sopater: `parents = ["pyrrhus"]` (Acts 20:4).
- mary-wife-of-clopas: `spouses = ["clopas"]` (John 19:25).

## Notes and possible same-person pairs

- Luke 3:36 Cainan has no counterpart between Arpachshad and Shelah in Gen 11:12; not harmonised, not merged with `kenan` (son of Enosh).
- Jezebel (Rev 2:20) is a different entry from `jezebel-wife-of-ahab`; Gog (Rev 20:8) from `gog-son-of-shemaiah`; Lazarus the beggar from `lazarus-of-bethany`. The verses do not identify them.
- Periods use `region = "greco-roman-world"` (the schema needs a region or place; the verses name none for these people).

## Project manager, 2026-12-05

- Left out after merge: `lazarus-the-beggar` (a figure in an illustration, Luke 16:19-31), `abaddon` (the angel of the abyss, Rev 9:11, a symbolic title) and `gog-leader-named-magog` (Rev 20:8, symbolic). The timeline places historical people only, as with `immanuel`, `oholah`, `oholibamah` earlier.
- Periods of Sceva, Aristobulus, Antipas and "that woman Jezebel" now use the place the verse names (Ephesus, Rome, Pergamum, Thyatira) instead of `greco-roman-world`.
- Added outside: `judas-iscariot` parents `simon-father-of-judas-iscariot`; `sopater` parents `pyrrhus`; `mary-wife-of-clopas` spouse `clopas`.
