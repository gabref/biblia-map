import type { Locale } from '../../i18n';
import { labelBox, tickLabel, TICK_FONT, TICK_LABEL_GAP, type Tick } from './ticks';

/**
 * The era distance on a time axis (screen px), the one value for every view (Main imports it): the era is printed again
 * on the first B.C.E. label this far from the last one that has it (where it repeats), and B.C.E. labels this close to a
 * C.E. one carry it.
 */
export const ERA_EVERY_PX = 180;

export interface EraOptions {
   locale: Locale;
   /**
    * Repeat the era on the first B.C.E. label this far past the last one that has it, in the ticks' own units (an SVG
    * drawn at a scale passes ERA_EVERY_PX / its px per unit). Omitted: no repeat, the era is on the first label and next
    * to C.E. only (an axis that does not scroll).
    */
   repeat?: number;
   /** B.C.E. labels this close to a C.E. label carry the era, in the ticks' own units (default ERA_EVERY_PX). */
   nearCe?: number;
   /** The size the labels are drawn at, and the room kept between two of them (for the collision checks). */
   font?: number;
   gap?: number;
}

/**
 * The era on an axis's labels, in the same sequence as the Main view's `placeEra` (design r4-1; Main still has its own,
 * with plates and fill labels): C.E. labels always carry it; B.C.E. labels are bare numbers except the first one, the
 * first one `repeat` or more past the last one that has it (when given), the last one before the first C.E. label, and
 * any within `nearCe` of a C.E. label. Selected years (`kind: 'selected'`) keep their
 * own label and are never the carrier for the plain labels; next to C.E. they take the era too when it fits.
 *
 * Labels must already be spaced (bare B.C.E. or with the era, either). A label that has to carry the era takes the
 * place of plain bare labels its wider text would touch; when a selected or C.E. label or an earlier carrier is in the
 * way, a label that had to carry it is left out (its mark stays) and the next one takes it, one that only could stays
 * bare. Before C.E. the next one is the one before it (Main's review n-7), back to a selected label that names B.C.E.
 * Ticks in, ticks out, in the same order; pure.
 */
export function placeEraLabels(ticks: readonly Tick[], { locale, repeat = Infinity, nearCe = ERA_EVERY_PX, font = TICK_FONT, gap = TICK_LABEL_GAP }: EraOptions): Tick[] {
   const out = ticks.map(tick => tick.label && !tick.minor && tick.year <= 0 && tick.kind !== 'selected'
      ? { ...tick, label: tickLabel(tick.year, locale, false) } : tick);
   const order = out.map((_, i) => i).filter(i => out[i].label && !out[i].minor).sort((a, b) => out[a].x - out[b].x);
   const ce = order.filter(i => out[i].year > 0).map(i => out[i].x);
   const firstCe = ce.length ? Math.min(...ce) : Infinity;
   const plain = (i: number) => out[i].year <= 0 && out[i].kind !== 'selected';
   const near = (x: number) => ce.some(c => Math.abs(c - x) < nearCe);
   const lastBefore = ce.length ? order.filter(i => plain(i) && out[i].x < firstCe).at(-1) : undefined;
   const carriers = new Set<number>();
   const row = (tick: Tick) => tick.row ?? 0;
   /** Put the era on tick i if its wider label has room; bare plain labels in the way are blanked. */
   function dress(i: number): boolean {
      const full = { ...out[i], label: tickLabel(out[i].year, locale, true) };
      const box = labelBox(full, font);
      const hits = order.filter(j => j !== i && out[j].label && row(out[j]) === row(full)
         && overlap(box, labelBox(out[j], font), gap));
      if (hits.some(j => !plain(j) || carriers.has(j))) return false;
      for (const j of hits) out[j] = { ...out[j], label: '', anchor: undefined };
      out[i] = full;
      return true;
   }
   let lastEra = -Infinity;
   for (const i of order) {
      if (!out[i].label || out[i].year > 0) continue;
      const forced = i === lastBefore || near(out[i].x);
      if (!plain(i)) {
         // A selected year next to C.E. names its era where it can; it never stands in for the plain labels.
         if (forced && out[i].label === tickLabel(out[i].year, locale, false)) dress(i);
         continue;
      }
      const first = lastEra === -Infinity;
      if (!first && !forced && out[i].x - lastEra < repeat) continue;
      if (dress(i)) { carriers.add(i); lastEra = out[i].x; }
      else if (first || forced) out[i] = { ...out[i], label: '', anchor: undefined };
   }
   // The B.C.E. label nearest the first C.E. one names its era: when the one that had to was left out, the one before it
   // takes it, and so on (Main's review n-7: "986 · [460] · 61 C.E." read as if 460 could be C.E.). A selected label
   // between it and C.E. that already names B.C.E. says it for them.
   const full = (i: number) => out[i].label === tickLabel(out[i].year, locale, true);
   for (let guard = 0; ce.length && guard < 8; guard++) {
      const i = order.filter(j => out[j].label && plain(j) && out[j].x < firstCe).at(-1);
      if (i === undefined || full(i)) break;
      if (order.some(j => out[j].label && out[j].year <= 0 && !plain(j) && full(j) && out[j].x > out[i].x && out[j].x < firstCe)) break;
      if (dress(i)) { carriers.add(i); break; }
      out[i] = { ...out[i], label: '', anchor: undefined };
   }
   return out;
}

function overlap([ a, b ]: readonly [ number, number ], [ lo, hi ]: readonly [ number, number ], gap: number): boolean {
   return !(b + gap <= lo || a >= hi + gap);
}
