# Research rules for timeline data

For anyone, person or agent, who adds facts to `data/timeline/` or writes an article under
`data/research/`. The format of the files is in [data-model.md](data-model.md); this page says what
may be written and on what basis.

## 1. Every fact has a basis

A date, an age, a reign, a place, a family tie, a route: each one is written only when it rests on
at least one of these, in this order of preference.

| Basis | How to cite it |
| --- | --- |
| **Scripture** | The verse: `Gen 5:3`. Read the verse before citing it. |
| **Publications of Jehovah's Witnesses** (jw.org, the Watchtower Online Library at wol.jw.org) | Publication symbol and locator (`it-1 p. 460`, `w15 1/1 p. 12`), with the link to the page you opened. |
| **A historical source** (an ancient text, an academic reference work, a museum or gazetteer record) | Author or work, and locator; the link when it is online. |

No basis, no entry. Put what you could not support in your report under "could not place" instead
of guessing.

**A citation you did not open is not a citation.** Never cite from memory, and never build a link
by hand: write only links you opened and on which you saw the fact. If you remember a fact but
could not check it, leave it out, or write it with `confidence = "unverified"` and no source, and
say so in `notes`.

The verse text of the New World Translation is on disk, so a verse needs no network:
`frontend/public/generated/nwtsty/verse-text/NN.book.json` (English) and
`frontend/public/generated/nwtsty-i/verse-text/` (Italian).

## 2. Which date is drawn

The timeline draws the chronology of the publications of Jehovah's Witnesses (`chronology = "jw"`,
the default). When secular historians give another date, keep both: the JW date as the value and
the secular one under `alternatives` with `chronology = "secular"` and its own source. Never
replace a date already in the files with one you prefer: add yours as an alternative and report
the disagreement.

World history that the Bible does not narrate (`scope = "world"`: empires, their rulers, their
wars) takes its dates from historical sources. Where a JW publication dates the same thing
differently, the rule above applies.

**A foreign ruler without JW reign years.** For many rulers the publications date the events
the Bible tells (Sennacherib's campaign, 732 BCE) but give no years for the reign. Draw the
secular reign, marked `chronology = "secular"`, with its historical source, and say in `notes`
that it is the secular reign and which JW-dated events of the same ruler fall outside it. Never
shift a secular reign to make it fit.

**A king with no dates at all.** When no source, biblical, JW or secular, gives years for a
reign, derive one that is coherent with the dated entries around it (the synchronisms in the
verses, the order of the text, the events that name the king). It is `low`, the arithmetic is in
`notes`, and the note begins with "Derived reign:" so that nobody takes it for a stated one.

**A person known only from a genealogy.** Write the person with the `parents` or `ancestors` the
verses state, and no date. A script then estimates when the person lived by counting generations
from the dated relatives: see [Estimated dates from genealogies](estimates.md). Such a period is
`low` and its note begins with "Estimated:". Never type an estimate by hand, and never use one as
the basis of another date.

**Why the dates differ.** Wherever a JW date and a secular date are both recorded, say why the
publications hold their date: the reasons they give (the seventy years counted back from 537 BCE,
the weight given to the Bible's own synchronisms over king lists, and so on), in your own words,
with the publication and locator you opened, in the `notes` of the alternative. The large cases
(607 against 587 BCE, 475 against 465 BCE, the Assyrian and Egyptian reigns, 632 against 612 BCE)
also get a research article under `data/research/`.

## 3. Confidence

| Level | When |
| --- | --- |
| `high` | The source states it, and you saw it there in this work session. Needs `sources`. |
| `medium` | You derived it from stated data. Show the arithmetic in `notes` ("Gen 5:3: Adam was 130 when Seth was born; 4026 − 130 = 3896 BCE"). |
| `low` | An estimate, one view among several, a supposed route, an uncertain site. Say why in `notes`. |
| `unverified` | Not checked. |

## 4. Review: who has checked it

`review` is a second question, separate from confidence: has the owner of the project checked this
entry?

- `review = "pending"` is the default. Everything an agent adds is pending, however good its
  sources.
- Only the owner ticks entries in the Research admin. Only `mark-checked`, run on the owner's
  export, writes `review = "checked"` or `reviewedBy`. **An agent never ticks or writes either field.**

See the [research checklist](research-checklist.md) for the owner workflow and the **You can tick**
section agents include after ingesting an article.

## 5. Names and languages

**English is the base of the data.** Ids, field names, fixed values (`kind`, `mode`, `role`) and
file names are English, always. Every text has its English form (`en`); Italian (`it`) and
Portuguese (`pt`) are attached to it as translations, and a page falls back to English when one of
them is missing. Nothing is ever keyed by an Italian or Portuguese word.

Names follow the New World Translation in each language. Add the Italian with the English
whenever you can: check its spelling in the Italian verse text on disk. The Italian Bible prints
stress accents inside words as a reading aid (Sìchem, Elcàna): leave them out (Sichem, Elcana)
and keep only an accent on the last letter (Mosè, Noè). Search the Italian text without regard
to accents. Add the Portuguese when
you have read it in a Portuguese page.

Research articles are the one place where Italian usually comes first: the owner writes the body
in Italian (`it.md`), and English and Portuguese follow as translations. The article's id, its
folder name and its `meta.toml` keys are English like everything else.

## 6. Places and routes

Coordinates need a basis like any other fact: a gazetteer or reference work, cited. Wikipedia
and Wikidata are accepted for coordinates only, as provisional values, cited as
`Wikipedia, coordinates of “<article title>”` with the link that was opened; never take a date
from them. When the site
of an ancient place is debated, use the identification the JW publications prefer, with
`confidence = "low"` and the alternative in `notes`.

**A place without known coordinates** still goes on the map, at an approximate position: the
site most often proposed, or a point worked out from what a publication says (near a known town,
between two of them, so many kilometres from a third). Such a place is `confidence = "low"`, and
its `notes` begin with "Approximate position:" followed by the basis and the source opened. The
map draws it as uncertain. Never leave the reader to think an approximate point is the known
site.

A journey leg's `route` is a reconstruction, never a recorded fact: it is `low` by nature, and its
`notes` say what it follows (a known road, a sea lane, a coast).

## 7. Copyright

Store facts: dates, names, places, short labels. Never copy sentences from a publication, a book
or a web page. `notes`, summaries and articles are in your own words, with the source cited.

## 8. Reading web sites

Read the pages you need, one at a time, as a person would. Do not copy a site in bulk. If a site
refuses automated reading, do not work around it: use another source, or report that the fact
could not be checked.

## 9. Report

End every batch of research with: what was added, what was changed, what could not be supported,
and every disagreement found between sources.
