# Research checklist

Read the [chronology guide](chronology-guide.md) for the order of work.

The project owner verifies entries in the Research admin at `/api/admin/research` on the production host.
It uses the same sign-in as Submissions and Credits. Only the owner ticks or unticks entries.
A tick is saved on the server and is visible from another device after signing in. It does not
change the source data until the owner applies an export.

## Where the lists come from

The authored lists are in [`data/checklists/*.csv`](../../data/checklists/). The timeline compiler
keeps those rows in order. It adds a row for each person, place, event, prophecy, fulfilment,
region, territory, journey, group, lineage or article not already linked in a CSV. Generated
rows are ordered by ID after the CSV rows in their list. The events, states and places of world history
that the Bible does not tell are a list of their own, **World history**; manuscripts, translations, ancient
writers, inscriptions and finds are another, **Texts**. Prayers are a CSV list. Chapters can
be linked from a CSV, but the compiler does not generate rows for them.

The result is [`frontend/public/generated/timeline/checklists.json`](../../frontend/public/generated/timeline/checklists.json).
Use each item's `entry` as its tick ID, not its CSV row `id`. Article IDs use `article:<id>`.

| In the admin | What it means |
| --- | --- |
| To research | The CSV row has no linked entry (`todo`). It is outside the progress percentage and cannot be ticked. |
| To verify | The entry is `pending` in the data and has no saved tick. |
| Ticked | The owner has saved a tick. The entry still reads `pending` in the data. |
| Checked in data | The entry's effective review is `checked`. The checkbox is locked. |

Progress counts distinct linked entries, so two rows that link the same entry share a tick
and count once. The total also deduplicates entries across lists. The admin shows unlinked
rows separately as “N still to research.”

Each row shows the Italian name first, then the English one. Search finds both, with or without
accents. A row that names no `entry` in the CSV covers the entry with its own `id`, but only one of
the list's kind: the town Debir in the places list does not stand for the man Debir.

**Sources** on a row opens the entry on the site in a new tab, at its card (the address ends in
`#entry`). The card lists the sources by what they back: the entry itself, its dates, each period
of a life, the parents and the other ties. A journey shows its own under **Sources** in the Map, a
line of descent in its card beside the Family tree. An entry without any source shows the verses that
name it; 35 regions have neither and say “No source recorded.”

## Apply ticks to the data

1. Tick entries in the Research admin and choose **Download ticks**. Enter the reviewer name
   you want recorded. The admin remembers it for next time and never substitutes your sign-in
   email. The download is `review-marks.json` and includes only ticks for entries still pending.
   Ticks whose IDs are missing from the data are listed under **Unknown ticks**, where the owner
   can remove them.
2. As the owner, apply the downloaded file at the repository root, then validate and rebuild.

   ```sh
   cargo run -q -p bibliamap-timeline --offline -- mark-checked /path/to/review-marks.json
   cargo run -q -p bibliamap-timeline --offline -- check --strict
   cargo run -q -p bibliamap-timeline --offline -- compile
   ```

3. Review the diff, commit the source and regenerated files, and deploy. On the next visit to
   the Research admin, ticks now checked in the deployed data are cleared from the server.
   Downloading alone never clears ticks.

## End an article ingest with “You can tick”

After compiling, find each entry that the new article supports in `checklists.json`. In your
final ingest report, add a section headed **You can tick**. Give each supported entry once as
`id — name — reference in the article`. Use the current `entry` ID from the compiled file and
give a concrete reference the owner can find (a heading, paragraph or citation in the article).
Do not list an entry on the strength of a name mention alone. If the article only supports
part of an entry, identify that part so the owner can judge what remains. If the article
supports no tickable entries, say so.

Agents never tick, run `mark-checked`, or write `review = "checked"` or `reviewedBy`.
See [the research rules](research-rules.md#4-review-who-has-checked-it).
