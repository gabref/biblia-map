# Estimated dates from genealogies

About a thousand people in the Bible appear only in genealogies (Genesis, Numbers, 1 Chronicles
1–9, Luke 3). The verses say who was whose son, but give no year. To place them on the timeline
anyway, `scripts/timeline/estimate_genealogy.py` estimates when each one lived from the relatives
who are already dated. These estimates are **never presented as a stated date**: they are always
`confidence = "low"`, their `notes` begin with `Estimated:` and say how the window was worked
out, and every one ends with "Not a date stated by any source."

## How the estimate is made

1. **Who is already dated.** A person is dated if the files give a birth, a death or at least one
   period (an earlier estimate does not count). For each dated person the script takes one
   *reference year*: the middle of the birth year if there is one, otherwise the start of the
   earliest period (the *floruit*: the first time the person is seen alive). A birth given only
   as a bound ("before 1107 BCE", "after 900 BCE") is not a reference: the floruit is used
   instead, and a person with neither cannot be counted from. Such a person is estimated like an
   undated one, and the window is kept inside the bound.
2. **How long a generation is.** This is measured on the data, not chosen, in two ways:
   - *birth gaps*: from the parent's birth to the child's birth, where both births are known to
     within ten years;
   - *floruit gaps*: from the start of the parent's first period to the start of the child's,
     where both starts are known to within ten years (a single year, `c.`, or a window of at
     most ten years; a period with an open or wider start is left out). This brings in the
     kings, judges and priests, whose reigns are dated but whose births mostly are not. Two kinds
     of pair are left out, because they do not measure a generation: a child whose first period
     starts in the same year as the parent's (a mother given her son's reign, a wife her
     husband's household), and any gap under ten years.

   A relative dated by birth is counted with birth gaps; one dated by a floruit is counted with
   floruit gaps. The note says which.

   A parent with several dated children counts once, with the middle (median) gap of the
   children, so that Jacob's twelve sons do not outweigh everyone else.

   The gaps are measured separately in three eras, by the parent's reference year: **before the
   Flood** (before 2370 BCE, Genesis 4 and 5), **Flood to the judges** (2370 to 1100 BCE: Genesis
   11, the patriarchs, Egypt, the wilderness and the judges) and **kings and after** (after
   1100 BCE). The second era ends at 1100 BCE, a round year just after Saul's reign began
   (1117 BCE), because generations before the monarchy were long (Levi lived 137 years, Kohath
   133, Amram 137; Salmon, Boaz, Obed and Jesse span about 1470 to 1100 BCE in four generations),
   while the dated pairs of the kings' time are mostly reigns, a son following his father after
   11 to 50 years: that range must not be used before the monarchy. In each era the shortest tenth and the longest
   tenth of the gaps are set aside; what is left is the range of a generation (for example
   30–92 years). When a measure has fewer than five parents in an era, it borrows, in this
   order: the other measure of the same era (the same time is closer than the same kind of
   gap: after 1100 BCE, where no births are dated, birth gaps use the floruit range),
   then the same measure in the nearest era. The note says which range was used. If neither
   has five, the estimates that would need it are listed in the run but not written. Every run
   prints the ranges; `--pairs` also prints the pairs.

   When counting, **each generation uses the range of the era its parent falls in**, the same
   way the pairs are grouped. So the sons of Noah's sons, born after the Flood, are counted to
   their own children with the Flood-to-the-judges range, not with the long gaps before the
   Flood. When a parent's possible years straddle 2370 or 1100 BCE, both eras are tried and the wider
   result is kept.
3. **Counting generations.** For an undated person, the script walks up the parents and down the
   children until it meets the nearest dated relative in each direction. It passes through
   undated people, and through people whose birth is only a bound ("before 1107 BCE") and who
   have no period: they count as a generation, but nothing is counted from them.

   Only a relative whose reference year is known within 20 years is counted from directly (a
   *precise* anchor). A relative dated more loosely, such as Obed, whose only period is "some
   time between 1400 and 1301 BCE", is passed through like a bound birth while the walk looks for
   a precise relative within the generation limit. Only when there is none does the script count
   from the nearest loose relative. It then carries the relative's own uncertainty into the
   window (from the earliest year it allows to the latest), and the note says "imprecise
   anchor". The run counts these estimates. Three generations below a person born in 1000 BCE, with a generation of 20
   to 40 years, gives a window of 940 to 880 BCE. Counting up from a dated descendant works the
   same way in reverse.

   **Side lines.** Besides straight up and straight down, the walk also goes up and then down:
   to a brother (one up, one down), an uncle, a nephew, a cousin. Each step counts as a
   generation, so a brother is two steps away: Jesse's son Nethanel is counted from his brother
   David (born 1107 BCE, two steps) and not from Nahshon five generations up. The anchor above
   is the nearest precise relative, straight up or on a side line, by number of steps; at equal
   distance the straight line wins. The walk never turns back down the line it came up, and
   follows only `parents` links on a side line.

   **A check on the region.** When the region comes from a relative more than three
   generations away while a nearer relative is placed, the run lists the person under "Region
   from far away" so the region can be checked by hand.

   **Birth and first period are kept apart.** Counting from a relative dated by birth gives a
   window for the person's birth; counting from a relative dated by a period (a reign, or a
   scene in adult life such as Korah's rebellion, Num 16) gives a window for the person's first
   period. When there is a dated relative both above and below and both windows are of the same
   kind, only the years both allow are kept; when they allow no common year, nothing is written
   and the person is reported as a conflict with both counts, because two counts of the same kind
   that disagree usually mean a wrong link or date. A birth window and a first-period window are
   different moments of one life, so they are joined instead, from the earliest birth to the
   latest first period (Izhar, son of Kohath: born 1710–1610 BCE counting from Levi, seen
   1560–1485 BCE counting from his son Korah's rebellion, so 1710–1485 BCE). Only a birth
   window that lies wholly after the first-period window is a conflict.
4. **Stated births on the way.** A birth stated for anyone on the counted line is respected:
   a bound ("born after 2370 BCE", Gen 10:1 for the sons of Shem, Ham and Japheth) or a window
   (Ham, "2470–2370 BCE") narrows the count at that person. If the count misses a stated window
   entirely, the stated window is used instead, since a stated date outweighs a measured
   average. A bound also reaches relatives who are not on the counted line: a person cannot be
   born earlier than an ancestor's "born after" bound plus the shortest gap of each generation in
   between, nor later than a descendant's "born before" bound minus the same. The person's own
   bound is applied last, and the rounding to five years never moves the window outside it.

   **Parents first.** A child's window never starts before the birth of any parent or forefather
   on its own line, nor before a period of theirs whose start is open ("after X"): such a period
   is a relationship that begins then. Keturah's period as Abraham's wife starts after Sarah's
   death (1881 BCE), so her sons are not placed before it, although Abraham, the precise anchor,
   would allow earlier. A period with a known start (a scene, such as Korah's rebellion,
   1512–1474 BCE) does not limit the children: it shows the parent alive, not that the children
   came after it (Ex 6:24 already lists Korah's sons before the Exodus). Nor does a child's window
   start before an estimated parent's window when that window starts with a birth (counted from
   a birth, or taken from the stated dates): the parent's estimate of the same run, or the one
   already written when the parent is skipped; a raised parent raises its children in turn. A
   parent's window counted only from first periods does not limit the children.

   **A stated "born before" wins.** A person with a stated "born before X" (Joses and James the
   less, alive at the execution in 33 CE, Mark 15:40) whose window is counted from a first period
   gets a window that starts no later than X; the note says so.

   **When the measured generation cannot fit a stated date.** The measured range is the middle
   80% of the data, not a hard limit. When a stated date leaves the count no room (Hamul, Perez's
   son, entered Egypt in 1728 BCE, Gen 46:12, but Judah, born 1774–1767 BCE, plus two generations
   of at least 30 years comes after it; Keturah's sons, before Abraham's death in 1843 BCE, after
   her period began), the window is taken from the stated dates alone, with no generation length
   counted: not before the latest reference of a parent or forefather, any kind (or the person's
   own "born after"), not after the earliest reference of a child or descendant (or the person's own "born
   before"). So Keturah's sons get 1881–1843 BCE and Hamul 1774–1728 BCE. The note starts "from
   the stated dates alone" and the run lists these people under "Stated dates used instead of the
   count", to be checked by hand. When the stated dates alone leave the window open on one side,
   nothing is written and the person is a conflict. The same is done on the way: where the count
   misses a relative's "born before" bound (Heber, Gen 46:17), that relative is taken between the
   bound and the stated dates above it, and the count goes on from there (Heber's sons). Two
   counts that disagree are never resolved this way: they stay a conflict.
   **Spouses.** A person reachable only through a marriage (Esau's wives Adah and Oholibamah)
   is counted from the spouse, as the same generation: the spouse's window widened by 20 years
   each way. The 20 years are a fixed allowance, not a measurement: only two couples in the data
   (Adam and Eve, Abraham and Sarah) have both births known, too few to measure; the run prints
   the count, and with five or more couples the script would use the measured range instead.
   A spouse is used only when no blood relative is dated within reach, and only as the first
   step of the walk (a wife's own parents are not dated through her husband), because a date
   that already rests on an allowance should not be carried further.
5. **Skipped generations.** An `ancestors` link ("descendant of David") hides an unknown number of
   generations, at least two. It is therefore used only as a limit ("not before" or "not after"),
   never to count generations, and on its own it does not give a window.
6. **Too far.** Beyond six generations (`--max-gen`) the window would be too wide to mean
   anything. Such a person is left undated and listed.
7. **What is written.** One period is added at the end of the person's entry: the window (rounded
   outward to multiples of five years), `role = "lived"`, the label "Estimated lifetime from the
   genealogy", `confidence = "low"`, the person's own verses as `sources`, and the arithmetic in
   `notes`. The region is the person's own; else that of the dated relative counted from (its
   longest period, else its own region); else that of the nearest relative straight up or down,
   within six generations, that has one (Cush takes his son Nimrod's, whose kingdom Gen 10:10-11
   places in Shinar and Assyria). A region is never made up, and never copied from a period whose
   role is `exiled` or `imprisoned`, which says where a relative was taken, not where the family
   lived (Beerah's deportation to Assyria, 1 Chr 5:6, is not a region for the line of the
   Reubenite Joel, 1 Chr 5:4-5); the next
   relative's is taken instead. A relative's scene lends its region only when the years of that
   scene overlap the estimated window; a scene that starts after the window ends (a father
   counted a generation above a son's first scene, which may lie in another country) says nothing
   about where the person was, so it is skipped; a relative with scenes, none of them near the
   window, gives no region at all (its entry-level `region` is used only when it has no scenes). Nun, Uri and Elisheba, whose relatives' scenes at Sinai or in
   Transjordan come after the Egypt years, no longer get those regions (Nun's old period, a
   conflict the estimator cannot refresh, was removed by hand). When there is still none (Cain's
   line, Joktan's sons), a period cannot be written, because a period needs a region, so the
   window goes in the person's `born` instead, as `born = { between = [...] }` with the same
   `confidence = "low"`, `sources` and `Estimated:` notes. This is done only when the window
   is a birth window (counted from births) and the person has no stated birth of its own;
   otherwise nothing is written and the run lists the person. `--refresh` replaces such a birth
   too, and moves it to a period once a region turns up. Nothing else in the file is changed.
   When the two sides leave only one year, the window is kept as that single year; the run
   counts such "collapsed" windows.

A writer of a Bible book (Joel, Agur) is already placed through the writing, so he gets no
estimate. An estimate (a period or a birth marked `Estimated:`) is never counted from: only
stated or derived dates are. The only use of an estimate is the "parents first" limit above, by
which a child's window does not start before its parent's.

## Running it

```sh
python3 scripts/timeline/estimate_genealogy.py                 # dry run: table and counts
python3 scripts/timeline/estimate_genealogy.py --pairs         # also list the pairs measured
python3 scripts/timeline/estimate_genealogy.py --write --only data/timeline/people/01-patriarchs.toml
python3 scripts/timeline/estimate_genealogy.py --write --refresh --only hamul perez   # files or person ids
python3 scripts/timeline/estimate_genealogy.py --write --refresh   # recompute existing estimates
cargo run -q -p bibliamap-timeline --offline -- check --strict  # then validate
```

Running it again does not add a second estimate: people who already have one are skipped unless
`--refresh` is given, which replaces the old period in place. A person that can no longer be
estimated (a conflict, no region) keeps its older estimate, and the run says so: check it by hand.
Like everything an agent writes, the
estimates stay `review = "pending"` until the owner checks them.

## Limits to keep in mind

- A "first period" is not always the same kind of thing: for a king it is the start of his reign,
  for others a residence that starts at birth. The filters above remove the worst pairs, not
  all of them.
- No parent born after 1100 BCE has a child with a dated birth (David, born 1107 BCE, falls in
  the second era), so birth gaps of the kings' era borrow the floruit range of the same era.
- The windows are honest about all this: they are wide.
