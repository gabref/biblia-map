# People batch 45: 1 Ki 15:2 to 1 Chr 2:39 (genealogy phase)

File: `data/timeline/people/04-divided-kingdom-b45.toml`. Source: verse texts on disk (`nwtsty` English, `nwtsty-i` Italian names via the checklist). No Insight page or web page was opened: every person is a name in a list or a "son/daughter of" relation, and no identity was decided from outside sources. `importance = "minor"` for all (editorial). No `born`/`died`, no `review`; the estimator wrote one `Estimated:` period each where it could.

## Counts

- Checklist ids in the batch: 85. Added 77, plus 1 new id (`ram-son-of-jerahmeel`): **78 entries**. None of the 85 existed already.
- Left out (8, peoples, see below): rodanim, anamim, lehabim, ludim, naphtuhim, caphtorim, casluhim, pathrusim.
- Estimated (period written): 33. Not estimated: 45 (see "Unreachable").
- `check --strict`: 0 errors; the warnings are all "cannot be placed" (138 in the whole data, mine included).

## Left out: peoples, not persons

- Anamim, Lehabim, Ludim, Naphtuhim, Pathrusim, Casluhim, Caphtorim (1 Chr 1:11-12): plural -im forms; 1 Chr 1:12 says of Casluhim "from whom the Philistines came", and Ludim and Caphtor are already places/regions in the checklist (`places.csv`: `ludim`, `caphtor`). Read as peoples descended from Mizraim, not as persons. `mizraim` (existing, Batch 40) stays without these children.
- Rodanim (1 Chr 1:7): a plural -im form, the 1 Chr 1 spelling of Gen 10:4 Dodanim, which Batch 40 already added as `dodanim` (son of Javan). Left out as a spelling variant of an existing entry (to add outside: alias `Rodanim` / `Rodanim` on `dodanim`). The owner may prefer to treat both as peoples.

## Ids changed (old -> new)

- `zerah-king-of-edom` -> `zerah-father-of-jobab`: 1 Chr 1:44 says only that Jobab, king, is "the son of Zerah"; Zerah is not called a king.
- `ozem-son-of-ram` -> `ozem-son-of-jerahmeel`: 1 Chr 2:25 lists Ozem among the sons of Jerahmeel; the old id contradicted the verse.
- `tekoa` -> `tekoa-son-of-ashhur`: `tekoa` is a city in `places.csv`. The verse says only "Ashhur the father of Tekoa": the name may be the town (needs check, as the checklist says).
- New id not in a checklist: `ram-son-of-jerahmeel` (1 Chr 2:25, 27: Ram the firstborn of Jerahmeel, father of Maaz, Jamin, Eker). Not the existing `ram-son-of-hezron` (his uncle).

## Decisions on links

- Caleb: `caleb-son-of-hezron` has Hezron as parent (1 Chr 2:18). Chelubai (2:9) is read in the checklist as Caleb; no verse read says so, no alias written.
- Jesher, Shobab, Ardon: only Caleb linked. 1 Chr 2:18 says "by his wife Azubah and by Jerioth; and these were her sons": the mother is not clear. Azubah has `spouses = caleb` (2:18 "his wife"), Ephrath too (2:19 "married"). Jerioth has no spouse link: the verse does not say he married her.
- Ahlai (2:31 "the son of Sheshan, Ahlai") against 2:34 (Sheshan had no sons, only daughters): `sex` left empty, parent Sheshan kept.
- Attai: parent Jarha; `ancestors = sheshan` (2:35, through Sheshan's unnamed daughter).
- Segub: parent Hezron only (his mother is "the daughter of Machir", unnamed).
- Kings-chapter fathers (Hezion, Ginath, Nimshi, Shaphat, Imlah, Chenaanah, Shilhi, Rechab, Shimeath, Shomer, Amittai, Zadok, Zechariah, Asaph, Hilkiah, Amoz, Baladan, Haruz, Adaiah, Azaliah, Harhas, Abishalom): the children already exist in other files, so the link lives in the child's entry (list below). Only Meshullam -> Azaliah is inside this file.
- `sex = male` for "son/daughter of X" fathers; no sex for Oholibamah (sheikh) and Ahlai.
- The chain 1 Chr 2:36-39 ends at Azariah, who becomes father to Helez (Batch 46, `helez-son-of-azariah`). `eleasah-son-of-helez` has no parent here: Batch 46 must give `helez-son-of-azariah` `parents = ["azariah-son-of-jehu"]`, and `eleasah-son-of-helez` `parents = ["helez-son-of-azariah"]` must be added after Batch 46 (not possible here without a stub).

## People added

| id | parents / ancestors | estimated window (dry run) | verse |
| --- | --- | --- | --- |
| `abishalom` | none (see below) | unreachable | 1 Ki 15:2 |
| `hezion` | none (see below) | unreachable | 1 Ki 15:18 |
| `ginath` | none (see below) | unreachable | 1 Ki 16:21 |
| `nimshi` | none (see below) | unreachable | 1 Ki 19:16, 2 Ki 9:2 |
| `shaphat-father-of-elisha` | none (see below) | unreachable | 1 Ki 19:16 |
| `imlah` | none (see below) | unreachable | 1 Ki 22:8, 2 Chr 18:7 |
| `chenaanah-father-of-zedekiah` | none (see below) | unreachable | 1 Ki 22:11, 2 Chr 18:10 |
| `shilhi` | none (see below) | unreachable | 1 Ki 22:42, 2 Chr 20:31 |
| `rechab-father-of-jehonadab` | none (see below) | unreachable | 2 Ki 10:15, Jer 35:6 |
| `shimeath` | none (see below) | unreachable | 2 Ki 12:21, 2 Chr 24:26 |
| `shomer-father-of-jehozabad` | none (see below) | unreachable | 2 Ki 12:21 |
| `amittai` | none (see below) | unreachable | 2 Ki 14:25, Jonah 1:1 |
| `zadok-father-of-jerusha` | none (see below) | unreachable | 2 Ki 15:33, 2 Chr 27:1 |
| `zechariah-father-of-abi` | none (see below) | unreachable | 2 Ki 18:2, 2 Chr 29:1 |
| `asaph-father-of-joah` | none (see below) | unreachable | 2 Ki 18:18, 2 Ki 18:37 |
| `hilkiah-father-of-eliakim` | none (see below) | unreachable | 2 Ki 18:18, 2 Ki 18:26 |
| `amoz` | none (see below) | unreachable | 2 Ki 19:2, 2 Ki 19:20 |
| `baladan` | none (see below) | unreachable | 2 Ki 20:12, Isa 39:1 |
| `haruz` | none (see below) | unreachable | 2 Ki 21:19 |
| `adaiah-father-of-jedidah` | none (see below) | unreachable | 2 Ki 22:1 |
| `azaliah` | meshullam-grandfather-shaphan | unreachable | 2 Ki 22:3, 2 Chr 34:8 |
| `meshullam-grandfather-shaphan` | none (see below) | unreachable | 2 Ki 22:3 |
| `harhas` | none (see below) | unreachable | 2 Ki 22:14, 2 Chr 34:22 |
| `zerah-father-of-jobab` | none (see below) | unreachable | 1 Chr 1:44 |
| `oholibamah-sheikh-edom` | none (see below) | unreachable | 1 Chr 1:52 |
| `ethan-son-of-zerah` | zerah-son-of-judah | 1710 BCE – 1585 BCE | 1 Chr 2:6, 1 Chr 2:8 |
| `heman-son-of-zerah` | zerah-son-of-judah | 1710 BCE – 1585 BCE | 1 Chr 2:6 |
| `azariah-son-of-ethan` | ethan-son-of-zerah | 1680 BCE – 1490 BCE | 1 Chr 2:8 |
| `caleb-son-of-hezron` | hezron-son-of-perez | 1695 BCE – 1625 BCE | 1 Chr 2:9, 1 Chr 2:18 |
| `jerahmeel-son-of-hezron` | hezron-son-of-perez | 1695 BCE – 1625 BCE | 1 Chr 2:9, 1 Chr 2:25 |
| `nethanel-son-of-jesse` | jesse | unreachable | 1 Chr 2:14 |
| `raddai` | jesse | unreachable | 1 Chr 2:14 |
| `ozem-son-of-jesse` | jesse | unreachable | 1 Chr 2:15 |
| `ardon` | caleb-son-of-hezron | 1660 BCE – 1530 BCE | 1 Chr 2:18 |
| `azubah-wife-of-caleb` | none (see below) | unreachable | 1 Chr 2:18, 1 Chr 2:19 |
| `jerioth` | none (see below) | unreachable | 1 Chr 2:18 |
| `jesher` | caleb-son-of-hezron | 1660 BCE – 1530 BCE | 1 Chr 2:18 |
| `shobab-son-of-caleb` | caleb-son-of-hezron | 1660 BCE – 1530 BCE | 1 Chr 2:18 |
| `ephrath` | none (see below) | unreachable | 1 Chr 2:19, 1 Chr 2:50 |
| `segub-son-of-hezron` | hezron-son-of-perez | 1695 BCE – 1625 BCE | 1 Chr 2:21, 1 Chr 2:22 |
| `abijah-wife-of-hezron` | none (see below) | unreachable | 1 Chr 2:24 |
| `ashhur` | hezron-son-of-perez, abijah-wife-of-hezron | 1695 BCE – 1625 BCE | 1 Chr 2:24, 1 Chr 4:5 |
| `tekoa-son-of-ashhur` | ashhur | 1660 BCE – 1530 BCE | 1 Chr 2:24, 1 Chr 4:5 |
| `ram-son-of-jerahmeel` | jerahmeel-son-of-hezron | 1660 BCE – 1530 BCE | 1 Chr 2:25, 1 Chr 2:27 |
| `ahijah-son-of-jerahmeel` | jerahmeel-son-of-hezron | 1660 BCE – 1530 BCE | 1 Chr 2:25 |
| `bunah` | jerahmeel-son-of-hezron | 1660 BCE – 1530 BCE | 1 Chr 2:25 |
| `oren` | jerahmeel-son-of-hezron | 1660 BCE – 1530 BCE | 1 Chr 2:25 |
| `ozem-son-of-jerahmeel` | jerahmeel-son-of-hezron | 1660 BCE – 1530 BCE | 1 Chr 2:25 |
| `atarah` | none (see below) | unreachable | 1 Chr 2:26 |
| `onam-son-of-jerahmeel` | jerahmeel-son-of-hezron, atarah | 1660 BCE – 1530 BCE | 1 Chr 2:26, 1 Chr 2:28 |
| `eker` | ram-son-of-jerahmeel | 1620 BCE – 1430 BCE | 1 Chr 2:27 |
| `jamin-son-of-ram` | ram-son-of-jerahmeel | 1620 BCE – 1430 BCE | 1 Chr 2:27 |
| `maaz` | ram-son-of-jerahmeel | 1620 BCE – 1430 BCE | 1 Chr 2:27 |
| `shammai-son-of-onam` | onam-son-of-jerahmeel | 1620 BCE – 1430 BCE | 1 Chr 2:28, 1 Chr 2:32 |
| `jada` | onam-son-of-jerahmeel | 1620 BCE – 1430 BCE | 1 Chr 2:28, 1 Chr 2:32 |
| `nadab-son-of-shammai` | shammai-son-of-onam | 1585 BCE – 1330 BCE | 1 Chr 2:28, 1 Chr 2:30 |
| `abishur` | shammai-son-of-onam | 1585 BCE – 1330 BCE | 1 Chr 2:28, 1 Chr 2:29 |
| `abihail-wife-of-abishur` | none (see below) | unreachable | 1 Chr 2:29 |
| `ahban` | abishur, abihail-wife-of-abishur | 1550 BCE – 1230 BCE | 1 Chr 2:29 |
| `molid` | abishur, abihail-wife-of-abishur | 1550 BCE – 1230 BCE | 1 Chr 2:29 |
| `seled` | nadab-son-of-shammai | 1550 BCE – 1230 BCE | 1 Chr 2:30 |
| `appaim` | nadab-son-of-shammai | 1550 BCE – 1230 BCE | 1 Chr 2:30, 1 Chr 2:31 |
| `ishi-son-of-appaim` | appaim | 1515 BCE – 1130 BCE | 1 Chr 2:31 |
| `sheshan` | ishi-son-of-appaim | unreachable | 1 Chr 2:31, 1 Chr 2:34 |
| `ahlai` | sheshan | unreachable | 1 Chr 2:31 |
| `jether-son-of-jada` | jada | 1585 BCE – 1330 BCE | 1 Chr 2:32 |
| `jonathan-son-of-jada` | jada | 1585 BCE – 1330 BCE | 1 Chr 2:32, 1 Chr 2:33 |
| `peleth-son-of-jonathan` | jonathan-son-of-jada | 1550 BCE – 1230 BCE | 1 Chr 2:33 |
| `zaza` | jonathan-son-of-jada | 1550 BCE – 1230 BCE | 1 Chr 2:33 |
| `jarha` | none (see below) | unreachable | 1 Chr 2:34, 1 Chr 2:35 |
| `attai-son-of-jarha` | jarha; sheshan (anc.) | unreachable | 1 Chr 2:35, 1 Chr 2:36 |
| `nathan-son-of-attai` | attai-son-of-jarha | unreachable | 1 Chr 2:36 |
| `zabad-son-of-nathan` | nathan-son-of-attai | unreachable | 1 Chr 2:36, 1 Chr 2:37 |
| `ephlal` | zabad-son-of-nathan | unreachable | 1 Chr 2:37 |
| `obed-son-of-ephlal` | ephlal | unreachable | 1 Chr 2:37 |
| `jehu-son-of-obed` | obed-son-of-ephlal | unreachable | 1 Chr 2:38 |
| `azariah-son-of-jehu` | jehu-son-of-obed | unreachable | 1 Chr 2:38, 1 Chr 2:39 |
| `eleasah-son-of-helez` | none (see below) | unreachable | 1 Chr 2:39, 1 Chr 2:40 |

Windows are the estimator's, `low` confidence, region as it chose. The three sons of Jesse (`nethanel-son-of-jesse`, `raddai`, `ozem-son-of-jesse`) were estimated by the script at 1460-1255 BCE (region `sinai`) because it counted from Nahshon (5 generations) and ignored David, their brother, born 1107 BCE. I deleted those three periods, so they are unestimated; rerun an improved estimator (anchor on `david`/`jesse`). Eker, Jamin, Maaz etc. and the Hezron line sit at 1730-1130 BCE counted from Hezron's start, which is imprecise but not impossible. The line Ishi (1515-1130) is at the 6-generation limit; Sheshan and Ahlai are beyond `--max-gen`; Attai to Azariah-son-of-jehu only have the ancestors bound ("after 1404 BCE ... after 1188 BCE") and no window.

Later fix (not in the batch run): the three sons of Jesse (`nethanel-son-of-jesse`, `raddai`, `ozem-son-of-jesse`) now carry `born = before 1107 BCE`, `medium`, sources 1 Sam 16:10-11, 1 Sam 17:14, 1 Chr 2:13-15: David was the youngest son of Jesse and was born in 1107 BCE, so his older brothers were born before him. The estimator then placed them inside that bound. (Noted by review g8.)

## Unreachable ("cannot be placed") and why

- Fathers/grandfathers whose only link is a child in another file (to be fixed by the links below): abishalom, hezion, ginath, nimshi, shaphat-father-of-elisha, imlah, chenaanah-father-of-zedekiah, shilhi, rechab-father-of-jehonadab, shimeath, shomer-father-of-jehozabad, amittai, zadok-father-of-jerusha, zechariah-father-of-abi, asaph-father-of-joah, hilkiah-father-of-eliakim, amoz, baladan, haruz, adaiah-father-of-jedidah, azaliah, meshullam-grandfather-shaphan, harhas.
- No verse link to anyone in the data: zerah-father-of-jobab (waits for `jobab-king-of-edom`, Batch 42), oholibamah-sheikh-edom, jerioth.
- Spouses only (the estimator does not date from spouses): azubah-wife-of-caleb, ephrath, abijah-wife-of-hezron, atarah, abihail-wife-of-abishur.
- Descendants with only a bound / beyond limit: jarha (spouse unnamed), attai-son-of-jarha, nathan-son-of-attai, zabad-son-of-nathan, ephlal, obed-son-of-ephlal, jehu-son-of-obed, azariah-son-of-jehu, sheshan, ahlai, ishi-son-of-appaim (at limit).
- eleasah-son-of-helez (waits for Batch 46).

## Possible same-person pairs (not merged)

- `abishalom` (1 Ki 15:2) and `absalom` (2 Chr 11:20): both call Maacah, mother of Abijah, "the granddaughter of" him. Likely David's son; no verse says so.
- `zerah-father-of-jobab` (1 Chr 1:44; Gen 36:33) and `zerah-son-of-reuel` (1 Chr 1:37; Gen 36:13). Batch 41's report suggested linking Jobab to `zerah-son-of-reuel`.
- `oholibamah-sheikh-edom` (1 Chr 1:52) and `oholibamah-wife-of-esau` (Gen 36:2, 14, 18, 41).
- `ethan-son-of-zerah` / `heman-son-of-zerah` (1 Chr 2:6) with `ethan` / `heman` (1 Ki 4:31, where Calcol and Darda follow; 1 Chr 15:17-19 Levite singers). 1 Chr 2:6 and 1 Ki 4:31 list the same four names (Ethan, Heman, Calcol, Dara/Darda).
- `ahlai` (1 Chr 2:31) and the father of `zabad-son-of-ahlai` (1 Chr 11:41): same name, no link.
- `hur-friend-of-moses` and Hur son of Caleb and Ephrath (1 Chr 2:19): the checklist uses one id (needs check); the dates conflict (Hur at the Exodus, 1513 BCE; Caleb son of Hezron estimated 1695-1625 BCE). Not linked.
- `jair-son-of-manasseh` (Num 32:41, Deut 3:14) and Jair son of Segub (1 Chr 2:22): the checklist joins them (1 Chr 2:22 is in its other refs).
- `jehu-son-of-obed` (1 Chr 2:38) is not King Jehu; `jerahmeel-son-of-hezron` is not `jerahmeel-son-king-sent`; `azubah-wife-of-caleb` is not `azubah-daughter-of-shilhi`.

## To add outside this file

- `maacah-mother-of-abijam`: `ancestors = [{ person = "abishalom", refs = "1 Ki 15:2" }]` ("granddaughter of Abishalom").
- `tabrimmon`: `parents = ["hezion"]` (1 Ki 15:18).
- `tibni`: `parents = ["ginath"]` (1 Ki 16:21).
- `jehoshaphat-father-of-jehu`: `parents = ["nimshi"]` (2 Ki 9:2).
- `elisha`: `parents = ["shaphat-father-of-elisha"]` (1 Ki 19:16).
- `micaiah-son-of-imlah`: `parents = ["imlah"]` (1 Ki 22:8).
- `zedekiah-son-of-chenaanah`: `parents = ["chenaanah-father-of-zedekiah"]` (1 Ki 22:11).
- `azubah-daughter-of-shilhi`: `parents = ["shilhi"]` (1 Ki 22:42).
- `jehonadab-son-of-rechab`: `parents = ["rechab-father-of-jehonadab"]` (2 Ki 10:15).
- `jozacar`: `parents = ["shimeath"]` (2 Ki 12:21; 2 Chr 24:26). `jehozabad-son-of-shomer`: `parents = ["shomer-father-of-jehozabad"]` (2 Ki 12:21).
- `jonah`: `parents = ["amittai"]` (2 Ki 14:25). `isaiah`: `parents = ["amoz"]` (2 Ki 19:2).
- `jerusha`: `parents = ["zadok-father-of-jerusha"]` (2 Ki 15:33). `abi`: `parents = ["zechariah-father-of-abi"]` (2 Ki 18:2). `meshullemeth`: `parents = ["haruz"]` (2 Ki 21:19). `jedidah`: `parents = ["adaiah-father-of-jedidah"]` (2 Ki 22:1).
- `joah-son-of-asaph`: `parents = ["asaph-father-of-joah"]` (2 Ki 18:18). `eliakim-son-of-hilkiah`: `parents = ["hilkiah-father-of-eliakim"]` (2 Ki 18:18).
- `berodach-baladan`: `parents = ["baladan"]` (2 Ki 20:12).
- `shaphan`: `parents = ["azaliah"]` (2 Ki 22:3). `tikvah-father-of-shallum`: `parents = ["harhas"]` (2 Ki 22:14).
- `hezron-son-of-perez`: `spouses` add `abijah-wife-of-hezron` (1 Chr 2:24); `caleb-son-of-hezron` already lists spouses in this file.
- `zeruiah`, `abigail-sister-of-zeruiah`: sisters of Jesse's sons (1 Chr 2:16 "Their sisters"): `parents = ["jesse"]` if the owner accepts it.
- `jair-son-of-manasseh`: `ancestors = segub-son-of-hezron` (1 Chr 2:22), only if the identity is accepted.
- `dodanim`: alias Rodanim (1 Chr 1:7).
- `jobab-king-of-edom` (Batch 42): `parents` = `zerah-father-of-jobab` or `zerah-son-of-reuel` (owner decision, see pairs).
- Batch 46: `helez-son-of-azariah` `parents = ["azariah-son-of-jehu"]`; then `eleasah-son-of-helez` `parents = ["helez-son-of-azariah"]`.
- `hur` (Caleb's son, 1 Chr 2:19), `uri-son-of-hur`, `bezalel-son-of-uri` (1 Chr 2:20): decide the Hur identity first.
