# Chart cards: on click, only when useful, with a close button

Owner request, 2026-12-11 (with a screenshot of the Main chart card for Isaiah 30):
the card that appears on hover repeats what the chart already shows, and "Click to pin this
chapter" is not needed. On hover there should be no card. After a click (the chapter is
selected) a card may appear, but only when it says something the chart does not, for example a
link to the details below. A card that appears has an X at the top right that closes it, and the
selection stays.

## Rules (all timeline charts, mouse and pen)

1. **Hover:** no card. Hover keeps its other effects (the mark and its curves light up, the lower
   panel preview where one exists, cursor). Keyboard focus also opens no card.
2. **Click / Enter on a mark:** selects or pins exactly as today. Then a card opens beside the
   mark **only if it has content the chart does not show** (list per chart below). Otherwise no card.
3. **The card:** anchored to the clicked mark (not the pointer), same `.tl-pop` look, an X button
   top right (`aria-label` "Close" / "Chiudi" / "Fechar", 24px visible, 44px on coarse pointers),
   Escape closes it, focus is not moved into it on click. It closes when: X, Escape, a click on
   empty chart, another mark is clicked (that mark's card, if any, replaces it), the selection is
   cleared, zoom/pan changes the view. Closing the card never clears the selection or pin.
4. **No hint lines.** Remove from cards: `timeline.main.chapterHint`, `timeline.main.hoverHint`,
   `timeline.prophecies.hovNote`, `timeline.prophecies.bandHover`, `timeline.regions.stripExpand`
   (drop keys no longer used; `hovNote`/`hovNoteTouch` may stay if a legend still uses them).
   Legends or descriptions that say "hover for details" change to describe click.
5. **Link below:** when the page shows a details panel for the selection (Main `ChapterDetail` /
   `SelectionPanel`, Spiral `ChapterPanel`, Prophecies panel, Regions first panel), the card ends
   with a link "Details below ↓" / "Dettagli sotto ↓" / "Detalhes abaixo ↓" that scrolls the panel
   into view and focuses its heading. The link alone never makes a card appear.
6. **Touch:** unchanged (no card; the selection sheet opens as today).

## What counts as "not on the chart" (card content per chart)

| Chart, mark | Card after click shows | Card when |
|---|---|---|
| Main, chapter | none: the header strip above the chart already shows the pinned chapter, its date and what it refers to; the strip gets the "Details below ↓" link instead (review 2026-12-11) | never |
| Main, event/person/group | the full name when the chart prints a short name or no name (e.g. world-power band) | the drawn label differs from the full name or is not drawn |
| Spiral, chapter | writer, prophecies, review mark, unverified-links note | writer or prophecies exist |
| Spiral, person | name and dates | the person's label is not drawn at this zoom |
| Prophecies, canon band chapter | writers, the chapter's prophecy titles, review mark, unverified note | always has writers or prophecies |
| Prophecies, fan origin/landing | none: the title is the fan's heading (review 2026-12-11) | never |
| Regions, chapter dot | none (the click selects the writer and the panel shows it) | never |
| Regions, unlabelled bar/period | name, role, date | the name is not drawn on the bar |
| Regions, compressed strip cell | none (the click expands the lane) | never |
| Regions, event diamond | the full title when the drawn label is cut or missing, with the review mark and unverified note | label cut or missing |

The review mark and unverified-links note go with a card's other content but never open a card alone.
After X the card comes back only by selecting the mark again (clicking another mark, or clearing and re-selecting).
The link text follows where the panel is: "Details below ↓" or "Details above ↑" (canon band).

## Outside the timeline (looked at, kept)

- Insights tooltips (`useVizTooltip`: heatmap, book profile bars, quotation flows, chords): they
  show counts and names that the chart does not print (heatmap colour only). Kept on hover. PM call.
- Verse-link previews (`components/ui/Tooltip`, `VerseLink`): show verse text not on the page. Kept.
- Native SVG `<title>` on marks (tree, map scrubber, regions bars): kept; they are the browser's
  own and help screen readers.

## Builder notes

- One shared piece: `useHoverCard` becomes a click card (e.g. `useChartCard`) with
  `open(content, anchorRect)`, `close()`, Escape and outside-click handling; `HoverCard` gains the
  X and anchors to a rect. Spiral's own card state moves to it.
- `role="dialog"` with `aria-label` the mark's name (not `tooltip`, it is no longer hover help);
  not modal, no focus trap.
- Update unit and e2e tests that expect a hover card (list in the PM's investigation): they now
  assert no card on hover, a card after click where the table says so, none where it says never,
  and that X/Escape close it with the selection kept.
- Size budget unchanged; i18n in en/it/pt.

## Review round (2026-12-11, PM rulings)

- No new tab stops: chart SVGs keep `role="img"` and main's keyboard model (Regions event buttons, the
  controls); a card opens from Enter only where main's marks were already focusable.
- Touch is recognised from the `pointerdown` pointer type, not the click event.
- The card is placed beside its mark's bounds (flipped to fit), never over the mark, and closes when
  the mark leaves the viewport or unmounts.
- Escape/outside-click listeners exist only while a card is open; Escape is handled in the bubbling
  phase and skips events already handled; X and Escape return focus to the mark when it is focusable,
  otherwise to the chart.
- Unlabelled Regions group bars do not become selectable: their click shows the card only.
- Narrow screens with a mouse open the selection sheet as before.
