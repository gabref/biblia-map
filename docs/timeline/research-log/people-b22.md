# People batch 22: people around the prophets

File: `data/timeline/people/04-prophets-b22.toml`. Sources: verse text on disk (English and Italian); no Insight article was opened (every person is a name plus a verse scene, and the dating rests on the prophet's stored period).

## Counts

- Added: 11
- Left out as genealogy: 14 (listed below)
- Already present: 1 (shebna)
- Could not place: 2 (immanuel, shalman)

Total ids in the batch: 28 = 11 added + 14 genealogy + 1 present + 2 not placed.

## People added

| id | period `when` | anchor / basis | confidence |
| --- | --- | --- | --- |
| gehazi | between 917 and 851 BCE | Elisha's stored period; 2 Ki 4:12, 5:20, 8:4 | low |
| shear-jashub | between 761 and 746 BCE | Ahaz's reign as stored; Isa 7:1, 7:3 | low |
| maher-shalal-hash-baz | to 740 BCE | Isa 8:3-4; fall of Samaria 740 (event fall-of-samaria) | low |
| zechariah-son-of-jeberechiah | to 740 BCE | Isa 8:1-2, tablet written before the birth of Isa 8:3 | low |
| pashhur-son-of-immer | between 647 and 607 BCE | Jeremiah's stored period; Jer 20:1-6 names no king | low |
| pashhur-son-of-malchijah | between 617 and 607 BCE | Zedekiah's reign as stored; Jer 21:1, 38:1 | low |
| gomer-daughter-of-diblaim | to 745 BCE | Hosea's stored period (before 804 to after 745); Hos 1:1-3 | low |
| jezreel-son-of-hosea | to 745 BCE | birth scene Hos 1:3-4 | low |
| lo-ruhamah | to 745 BCE | birth scene Hos 1:6 | low |
| lo-ammi | to 745 BCE | birth scene Hos 1:8-9 | low |
| amaziah-priest-of-bethel | between 829 and 804 BCE | Amos's stored period; Amos 7:10, 1:1 | low |

Entry confidence is `high` (verses). Family links written, each stated by a verse: Shear-jashub and Maher-shalal-hash-baz to `isaiah` (Isa 7:3 "your son"; Isa 8:3); Gomer `spouses = ["hosea"]` (Hos 1:3); the three children to `hosea` and Gomer (Hos 1:3, 6, 8). Relations: Gehazi servant of elisha; Pashhur son of Immer and Amaziah opponents of jeremiah and amos; Pashhur son of Malchijah servant of zedekiah (sent by him, Jer 21:1).

Open starts (`to ...`) are used where the scene is earlier than the passage that reports it or where the verses give no earlier bound: Maher-shalal-hash-baz and Zechariah to 740 (Isa 8:4 foretells Samaria's spoil while the boy is small), Hosea's family to 745 (the stored end of Hosea's period, the reign of Hezekiah named in Hos 1:1). The Hosea children's window could be tighter if the owner reads Hos 1:2 as the very start of his ministry, but the verses give no year.

Ids not in the checklist: `jezreel-son-of-hosea` (the checklist's `jezreel` is already a place).

## Left out as genealogy

Named only as a father or ancestor, in a heading line or as a relation, with no scene of their own:
- nimshi (grandfather of Jehu, 1 Ki 19:16; existing entry jehu-son-of-nimshi)
- shaphat-father-of-elisha (1 Ki 19:16, 19; he is not in the scene)
- tabeel-father-man-syria (Isa 7:6: father of an unnamed man whom Syria and Israel meant to make king; the verse does not say he was Syrian)
- jeberechiah (Isa 8:2, father of the witness)
- hilkiah-priest-of-anathoth (Jer 1:1, father of Jeremiah; the verse does not identify him with any other Hilkiah)
- maaseiah-father-of-zephaniah (Jer 21:1, 29:25, 37:3)
- malchijah-father-pashhur-sent (Jer 21:1)
- beeri-father-prophet-hosea (Hos 1:1)
- diblaim (Hos 1:3)
- pethuel (Joel 1:1)
- amariah-ancestor-prophet-zephaniah, cushi-father-prophet-zephaniah, gedaliah-ancestor-prophet-zephaniah, hezekiah-ancestor-zephaniah-perhaps (Zeph 1:1, a chain in the heading; the verse does not say which Hezekiah, and no link to King Hezekiah is written)

## Already present

- shebna: exists as `shebnah` (`data/timeline/people/04-divided-kingdom-b12.toml`), where it rests on 2 Ki 18:18 and 19:2 only. Isa 22:15 (steward, in charge of the house), 36:3 and 37:2 (secretary) name him too; see needs below.

## Could not place

- immanuel: left out. Isa 7:14 gives a sign, a young woman who will become pregnant and name a son Immanuel; the verse names no mother or father, no birth scene and no date, and Isa 8:8, 10 only use the name. Any identity (a son of Isaiah, Hezekiah, or the one quoted at Matt 1:23) is interpretation, and I did not open a publication page to base one on.
- shalman: Hos 10:14 mentions "the devastation by Shalman of the house of Arbel" as a past event. No verse gives a time, an anchor or any other fact about him; the verse does not say whether he was a king or what land he ruled.

## Disagreements

None found between sources; the Insight articles were not needed. Two judgment calls to check: Pashhur son of Malchijah is given the whole reign of Zedekiah, not the siege from 609 (Jer 21:2 says Nebuchadnezzar is making war but does not name the siege); Gehazi's window is all of Elisha's stored period, since 2 Ki 8:4-5 does not name the king.

## Needs outside my file

- `shebnah` (04-divided-kingdom-b12.toml): add refs `Isa 22:15`, `Isa 36:3`, `Isa 37:2`. The note there says Isa 22:15 speaks of a Shebna as steward; Isa 36:3 and 37:2 call him secretary, so one man is likely, but check whether the steward and the secretary are the same.
- `zephaniah-second-priest` (04-divided-kingdom-b13.toml): `parents` could point to Maaseiah only if a Maaseiah entry is made; I left Maaseiah out as genealogy.
- `hosea` (04-divided-kingdom.toml): `spouses` could name `gomer-daughter-of-diblaim`; the tie is written on Gomer's side in my file.
- `isaiah` (04-divided-kingdom.toml): the children are linked from their own entries (`parents`); nothing to change.
