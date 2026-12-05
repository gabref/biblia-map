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
   earliest period (the first time the person is seen alive). A bound such as "before 1107 BCE"
   counts as 1107 BCE.
2. **How long a generation is.** This is measured on the data, not chosen. The script takes every
   parent and child whose birth years are both known to within ten years and works out the
   parent's age at the child's birth. It does this separately for two eras: parents born before
   2000 BCE (the long lives of Genesis 5 and 11) and parents born later. In each era the shortest
   tenth and the longest tenth of the ages are set aside; what is left is the range of a
   generation (for example 34–88 years). An era with fewer than five such pairs borrows the
   range of the other era, and the note says so. `--pairs` prints the pairs used.
3. **Counting generations.** For an undated person, the script walks up the parents and down the
   children, passing only through other undated people, until it meets the nearest dated relative
   in each direction. Three generations below a person born in 1000 BCE, with a generation of 20
   to 40 years, gives a window of 940 to 880 BCE. Counting up from a dated descendant works the
   same way in reverse. When there is a dated relative both above and below, only the years both
   allow are kept. When they allow no common year, nothing is written and the person is reported
   as a conflict for someone to look at.
4. **Skipped generations.** An `ancestors` link ("descendant of David") hides an unknown number of
   generations, at least two. It is therefore used only as a limit ("not before" or "not after"),
   never to count generations, and on its own it does not give a window.
5. **Too far.** Beyond six generations (`--max-gen`) the window would be too wide to mean
   anything. Such a person is left undated and listed.
6. **What is written.** One period is added at the end of the person's entry: the window (rounded
   outward to multiples of five years), `role = "lived"`, the label "Estimated lifetime from the
   genealogy", `confidence = "low"`, the person's own verses as `sources`, and the arithmetic in
   `notes`. The region is the person's own, or else the region of the dated relative's longest
   period. Nothing else in the file is changed.

A writer of a Bible book (Joel, Agur) is already placed through the writing, so he gets no
estimate. An estimate is never used to estimate someone else: only stated or derived dates are.

## Running it

```sh
python3 scripts/timeline/estimate_genealogy.py                 # dry run: table and counts
python3 scripts/timeline/estimate_genealogy.py --pairs         # also list the pairs measured
python3 scripts/timeline/estimate_genealogy.py --write --only data/timeline/people/01-patriarchs.toml
python3 scripts/timeline/estimate_genealogy.py --write --refresh   # recompute existing estimates
cargo run -q -p bibliamap-timeline --offline -- check --strict  # then validate
```

Running it again does not add a second estimate: people who already have one are skipped unless
`--refresh` is given, which replaces the old period in place. Like everything an agent writes, the
estimates stay `review = "pending"` until the owner checks them.

## Limits to keep in mind

- A reference year taken from a period is when the person is first *seen*, often as an adult, not
  when the person was born. Windows counted from such a relative come out later than they should.
- A birth written as "before X" is counted as X, so it too pulls the window later.
- The measured range of a generation is wide, because the dated pairs are few and mostly from
  Genesis, where people had children late in long lives. The windows are honest about this: they
  are wide.
