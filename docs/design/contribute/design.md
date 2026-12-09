# Contribute page (`/contribute`)

Owner request, 2026-12-09: "How does the user get to the research submit page? Add a contributions
page somewhere." The form at `/research/submit` had one way in (a button on the Research list), and
on phones Research has no tab.

Screenshots: `contribute-360-light.png` (phone, light), `contribute-1280-dark.png` (desktop, dark).

## The page

A reading page, built with the About page's vocabulary: `PageHeader`, serif section titles,
hairlines, no boxes around running text. Files: `frontend/src/pages/submissions/ContributePage.tsx`,
`contribute.css`. Copy is in `contribute.*` (en + it).

| Part | What it is | Why |
| --- | --- | --- |
| Header | Eyebrow, title, one-sentence lead, the primary button "Send your research" | The one action of the page is visible without scrolling at every width |
| What you can send | Three rows, term + explanation (research, a correction, a source) | A scan list; one column on phones |
| How it works | Four numbered steps on a rail | It is a real sequence, so it is numbered; nothing else on the page is |
| What makes a good submission | Four lines with the site's diamond mark | Same mark as the eyebrow; no new icon |
| Your private link | A note with the gilt edge (same as the About note) | The only thing the reader must remember after sending |
| Related pages | "Privacy", "Read published research" as two rows, 44px | Secondary actions, kept away from the primary button |
| Closing row | A question and the primary button again | On a phone the header button is five screens up by then |

From 1101px the note and the links sit in a sticky right column whose right edge meets the header
button; under that they follow the text in one column as wide as the header, so every hairline ends
where the header's does, and the running text keeps its reading width (`--measure`).
The closing row is as wide as the text column.

Colours: tokens only. The primary button is `--accent`, the note edge `--gilt`, the marks `--select`.
No red. Checked dark and light at 360 and 1280, dark at 900 and 1440, English and Italian.

## What the copy promises

Every sentence repeats something the form or the privacy notice already says
(`submit.instructions.*`, `submit.success.keep`, `submit.notice`):

- one claim per submission, at least one source, a link is optional;
- a person reads every submission; there may be no reply;
- a question from the owner is answered from the private link;
- accepted facts are marked "to be verified", and may be edited or merged;
- a name is shown only if asked for and approved, and can be removed;
- the private link is shown right after sending, and is in the emails only if an address was given.

Not said, on purpose: how long a review takes, and that a reply will come.
The button says "Send your research", the same words as the Research header and the form's title.
This page says "linea del tempo" (the nav name); the form's `submit.instructions.next` and
`submit.notice` still say "cronologia" and should follow when the form is next touched (the notice
is versioned wording, so it was not changed here).
If the form's rules change, change this page with them.

## Ways in

| Where | What | Width |
| --- | --- | --- |
| Main navigation | "Contribute" item after Research | from 761px (sidebar from 1101px, 8 bottom tabs from 761 to 1100px) |
| "Edition and display" sheet | "Contribute" link beside "About" | phones (the sheet opens from the top bar of every page) |
| Page footer | "Contribute" link beside "About" | up to 1100px |
| Research list header | "How to contribute" (quiet button) beside "Send your research" | all |
| About page | A "Contribute" section, last before the technical details, and in its contents list | all |
| Timeline entry card | "Suggest a correction", the last line of everything shown about the entry (after passages and research where a view adds them; `SuggestCorrection`) | all, except the owner's review page |

The "Chapter in focus" panel on `/timeline` has no "Suggest a correction" yet. It lives in
`pages/timeline/main/`, which was being reworked when this page was built: add the same `.tl-suggest`
last line there once that work lands.

The nav item uses the same `--select` accent as Timeline and Research (it belongs to that family).

## Decisions

1. **No phone tab.** The phone bar has six tabs of 57px at 360 (mobile design 2.2); a seventh was
   already removed for that reason. Contribute follows Research: no tab, and on `/contribute` the
   Timeline tab is marked current, so the bar always shows where you are. The phone entry points
   are the settings sheet and the footer (both on every page), plus the Research header and the
   entry cards, which is where the wish to contribute starts.
2. **Tablet bar goes from 7 to 8 tabs.** At 761px each tab is 93px: enough for "Contribuisci".
3. **"Suggest a correction" goes to `/contribute`, not to the form.** A correction needs a source
   like any other claim, and the page says so in one screen. The form cannot be pre-filled with the
   entry yet; when it can, this link should carry the entry and go to the form.
4. **The form and the privacy notice open as new documents** (plain links, not client-side
   navigation), as the Research header already did: the submission flow must not run in a document
   that has started analytics. `/contribute` itself is a public page.
5. **The primary action appears twice** (header and closing row) with the same label and target.
6. **The review page hides "Suggest a correction"** (`EntryCard suggest={false}`): the owner is
   already the one who corrects.
