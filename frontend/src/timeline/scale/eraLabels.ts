import { textWidth } from './packing';
import type { Locale } from '../../i18n';
import { boxesOverlap, labelBox, tickAnchor, tickLabel, TICK_FONT, TICK_LABEL_GAP, type Tick } from './ticks';

/**
 * The era distance on a time axis (screen px), the one value for every view: the era is printed again on the first
 * B.C.E. label this far from the last one that has it (where it repeats), and B.C.E. labels this close to a C.E. one
 * carry it.
 */
export const ERA_EVERY_PX = 180;

export interface EraOptions<T extends Tick = Tick> {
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
   /**
    * Scroll mode: a selected single year always names its era ("625 B.C.E."), since it may be the only label in view;
    * the plain labels in its way give way, as they do to any era label.
    */
   selectedEra?: boolean;
   /** Compact non-scrolling axes: keep notable years and era boundaries and try a different carrier if a suffix will not fit. */
   preserveNotable?: boolean;
   /** Main's mouse axis picks one additional carrier nearest C.E., unless a selected plate already says B.C.E. */
   preferLate?: boolean;
   /** Fan range labels need more clearance than two ordinary ticks. */
   obstacleGap?: number;
   /**
    * Labels drawn elsewhere on the label row (the Main view's plates): an era label may not touch one, and they never
    * carry the era for the plain labels.
    */
   obstacles?: ReadonlyArray<readonly [ number, number ]>;
   /** Where labels drawn elsewhere name C.E.: they count as C.E. labels (a plate "2 B.C.E.–33 C.E.", from its left edge). */
   ceAt?: readonly number[];
   /** Where labels drawn elsewhere name B.C.E.: one between the last B.C.E. label and the first C.E. one says it for them. */
   bceAt?: readonly number[];
   /**
    * Hooks for an axis whose labels the rule shares with others (only the Main view's, whose fill labels and plates
    * come from elsewhere). Every other axis leaves this out.
    */
   host?: EraHost<T>;
}

/** See `EraOptions.host`: how the rule shares a label row with a host's own labels. */
export interface EraHost<T extends Tick = Tick> {
   /** The ticks this rule places the era on (default: all). The others keep their text, stand in the way and are not C.E. */
   scope?: (tick: T) => boolean;
   /**
    * Which labels give way to a label that takes the era (default: plain B.C.E. labels that do not carry it). The Main view
    * moves only the years it added (`fill`).
    */
   yields?: (tick: T, carrier: boolean) => boolean;
   /** How a label gives way (default: its text goes, its mark stays); null removes the tick. */
   giveWay?: (tick: T) => T | null;
   /**
    * A B.C.E. label that already names the era keeps it, and its room, until its turn (it is the carrier there, or goes
    * bare). Default: every plain label starts bare and the era is placed afresh. The Main view keeps the era `ticks()`
    * placed, whose neighbours were spaced for it.
    */
   keepNamed?: boolean;
}

/** A label that gives way: its text goes, its mark stays. */
function blank<T extends Tick>(tick: T): T { return { ...tick, label: '', anchor: undefined }; }

/**
 * The era on an axis's labels, the one rule of every view (design r4-1, final review I-2): C.E. labels always carry it;
 * B.C.E. labels are bare numbers except the first one, the first one `repeat` or more past the last one that has it (when
 * given), the last one before the first C.E. label, and any within `nearCe` of a C.E. label. Selected years
 * (`kind: 'selected'`) keep their own label and are never the carrier for the plain labels; next to C.E. (or always, with
 * `selectedEra`) they take the era too when it fits.
 *
 * Labels must already be spaced (bare B.C.E. or with the era, either). A label that has to carry the era takes the
 * place of the labels its wider text would touch that `yields` lets go; when another label or an obstacle is in the way,
 * a label that had to carry it is left out (`giveWay`: its mark stays) and the next one takes it, one that only could
 * stays bare. Before C.E. the next one is the one before it (Main's review n-7: "986 · [460] · 61 C.E." read as if 460
 * could be C.E.), back to a selected label or an obstacle that names B.C.E. Ticks in, ticks out, in the same order (less
 * the ticks `giveWay` removes); pure.
 */
export function placeEraLabels<T extends Tick>(ticks: readonly T[], options: EraOptions<T>): T[] {
   const { locale, repeat = Infinity, nearCe = ERA_EVERY_PX, preserveNotable = false, font = TICK_FONT, gap = TICK_LABEL_GAP, selectedEra = false,
      obstacles = [], obstacleGap = gap, ceAt = [], bceAt = [], preferLate = false, host = {} } = options;
   const { scope = () => true, giveWay = blank } = host;
   const bare = (tick: Tick) => tickLabel(tick.year, locale, false), full = (tick: Tick) => tickLabel(tick.year, locale, true);
   /** A plain B.C.E. label: in scope, not selected, its text the year bare or with the era (not a range or a word). */
   const isPlain = (tick: T) => scope(tick) && tick.year <= 0 && tick.kind !== 'selected'
      && (!tick.label || tick.label === bare(tick) || tick.label === full(tick));
   const out: Array<T | null> = host.keepNamed ? [ ...ticks ]
      : ticks.map(tick => tick.label && isPlain(tick) ? { ...tick, label: bare(tick) } : tick);
   const order = out.map((_, i) => i).filter(i => out[i]!.label).sort((a, b) => out[a]!.x - out[b]!.x);
   const ce = [ ...order.filter(i => scope(out[i]!) && out[i]!.year > 0).map(i => out[i]!.x), ...ceAt ];
   const firstCe = ce.length ? Math.min(...ce) : Infinity;
   const shown = (i: number) => !!out[i]?.label;
   const plain = (i: number) => shown(i) && isPlain(out[i]!);
   const selected = (i: number) => shown(i) && scope(out[i]!) && out[i]!.year <= 0 && out[i]!.kind === 'selected';
   const named = (i: number) => out[i]!.label === full(out[i]!);
   const near = (x: number) => ce.some(c => Math.abs(c - x) < nearCe);
   const lastBefore = ce.length ? order.filter(i => plain(i) && out[i]!.x < firstCe).at(-1) : undefined;
   const carriers = new Set<number>();
   const yields = host.yields ?? ((tick: T, carrier: boolean) => isPlain(tick) && !carrier);
   const protectedYear = (i: number) => preserveNotable && (out[i]?.kind === 'notable' || out[i]?.kind === 'era');
   const mayDrop = (i: number) => !protectedYear(i) && (!preserveNotable || carriers.size > 0);
   const row = (tick: Tick) => tick.row ?? 0;
   const leave = (i: number) => { out[i] = giveWay(out[i]!); };
   /** Put the era on label i if its wider text has room; the labels in the way that may give way do. */
   function dress(i: number, fallback = false): boolean {
      const dressed = { ...out[i]!, label: full(out[i]!) };
      const box = labelBox(dressed, font);
      if (obstacles.some(o => boxesOverlap(box, o, obstacleGap))) return false;
      const hits = order.filter(j => j !== i && shown(j) && row(out[j]!) === row(dressed) && boxesOverlap(box, labelBox(out[j]!, font), gap));
      if (!hits.every(j => fallback ? plain(j) && !protectedYear(j) && !carriers.has(j) : !protectedYear(j) && yields(out[j]!, carriers.has(j)))) return false;
      for (const j of hits) leave(j);
      out[i] = dressed;
      return true;
   }
   // Scroll mode: every selected single year names its era first; the plain labels then make room around it.
   if (selectedEra) for (const i of order) if (selected(i) && out[i]!.label === bare(out[i]!)) dress(i);
   let lastEra = -Infinity;
   for (const i of order) {
      if (!shown(i) || !scope(out[i]!) || out[i]!.year > 0) continue;
      const forced = i === lastBefore || near(out[i]!.x);
      if (!plain(i)) {
         // A selected year next to C.E. names its era where it can; it never stands in for the plain labels.
         if (forced && out[i]!.label === bare(out[i]!)) dress(i);
         continue;
      }
      const first = lastEra === -Infinity;
      if (!first && (preferLate || (!forced && out[i]!.x - lastEra < repeat))) {
         if (named(i)) out[i] = { ...out[i]!, label: bare(out[i]!) };
         continue;
      }
      // A label that already names the era (as `ticks()` or an earlier pass placed it) keeps it where it is.
      if (named(i) || dress(i)) { carriers.add(i); lastEra = out[i]!.x; }
      else if ((first || forced) && mayDrop(i)) leave(i);
   }
   // The B.C.E. label nearest the first C.E. one names its era: when the one that had to was left out, the one before it
   // takes it, and so on (review n-7). A selected label or an obstacle between it and C.E. that names B.C.E. says it for
   // them.
   const beforeCe = order.filter(i => plain(i) && out[i]!.x < firstCe);
   const covered = (x: number) => bceAt.some(at => at > x && at < firstCe)
      || order.some(j => selected(j) && named(j) && out[j]!.x > x && out[j]!.x < firstCe);
   if (ce.length && (!preferLate || !covered(out[beforeCe[0]]?.x ?? -Infinity))) {
      for (let k = beforeCe.length - 1; k >= 0; k--) {
         const i = beforeCe[k];
         if (named(i) || covered(out[i]!.x)) break;
         // An extra suffix on the immediate neighbour of the opening carrier adds no context.
         if (preferLate && k === 1 && named(beforeCe[0])) break;
         if (dress(i)) { carriers.add(i); break; }
         if (mayDrop(i)) leave(i);
      }
   }
   // Where C.E. is also visible, keep ordinary B.C.E. candidates until we know a carrier fits. A final
   // attempt can trade ordinary labels for a suffix, but never a notable, era, selected or C.E. label.
   if (preserveNotable && ce.length && !order.some(i => (plain(i) || selected(i)) && named(i)) && !bceAt.length) {
      const remaining = order.filter(plain).reverse();
      if (!remaining.some(i => dress(i, true))) for (const i of remaining) if (!protectedYear(i)) leave(i);
   }
   return out.filter((tick): tick is T => tick !== null);
}

/**
 * Where a label added after `placeEraLabels` must name the era too (the Main view's holes, filled after it): before the
 * first B.C.E. label that has it, within `nearCe` of C.E., and between the last B.C.E. label and the first C.E. one.
 * `labels`: the labels as placed (only the B.C.E. ones count); `ce`: where C.E. is named.
 */
export function eraNeeded(labels: readonly Tick[], { locale, ce, bceAt = [], nearCe = ERA_EVERY_PX }: {
   locale: Locale; ce: readonly number[]; bceAt?: readonly number[]; nearCe?: number;
}): (x: number) => boolean {
   const bce = labels.filter(tick => tick.year <= 0 && tick.label);
   const carriers = bce.filter(tick => tick.label === tickLabel(tick.year, locale, true)).map(tick => tick.x);
   const firstCe = Math.min(...ce), lastBce = Math.max(-Infinity, ...bce.map(tick => tick.x));
   const firstBce = Math.min(...carriers), plateBeforeCe = bceAt.some(x => x > firstBce && x < firstCe);
   return x => x < firstBce || (!plateBeforeCe
      && (ce.some(c => Math.abs(c - x) < nearCe) || (ce.length > 0 && x > lastBce && x < firstCe)));
}

/** Which eras a label's text names ("607–537 B.C.E.", "2 B.C.E.–33 C.E."); Italian "a.E.V." is not read as "E.V.". */
export function namedEras(text: string, locale: Locale): { bce: boolean; ce: boolean } {
   const word = (year: number) => tickLabel(year, locale, true).replace(/^1\s*/, '');
   const bce = word(0), ce = word(1);
   return { bce: text.includes(bce), ce: text.split(bce).join('').includes(ce) };
}

/** When two axes label the same year, make the suffix agree without moving plates or tick marks. */
export function sharedEraLabels<T extends Tick>(axes: readonly [readonly T[], readonly T[]], { locale, start, end, gap, obstacles, obstacleGap }: {
   locale: Locale; start: number; end: number; gap: number; obstacles: readonly (readonly [number, number][])[]; obstacleGap: number;
}): [T[], T[]] {
   const labels: [T[], T[]] = [[...axes[0]], [...axes[1]]];
   for (const axis of [0, 1] as const) {
      const own = labels[axis], other = labels[1 - axis];
      const byYear = new Map(own.map((tick, i) => [tick.year, i]));
      for (const [j, source] of other.entries()) {
         if (source.zone !== 'main' || source.year > 0 || !source.label || source.label !== tickLabel(source.year, locale, true)) continue;
         const i = byYear.get(source.year);
         if (i === undefined || own[i].label !== tickLabel(source.year, locale, false)) continue;
         const anchor = tickAnchor(own[i].x, textWidth(source.label, TICK_FONT, 500), start, end);
         const named = { ...own[i], label: source.label, anchor };
         const box = labelBox(named, TICK_FONT, 500);
         const clear = !own.some((t, j) => i !== j && t.label && boxesOverlap(box, labelBox(t, TICK_FONT, 500), gap))
            && !obstacles[axis].some(p => boxesOverlap(box, p, obstacleGap));
         if (clear) own[i] = named;
         // An optional mid-axis suffix can go bare on both. Never remove the opening or the boundary's era cue.
         else if (other.some(t => t.zone === 'main' && t.year < source.year && namedEras(t.label, locale).bce)
            && other.some(t => t.zone === 'main' && t.year > source.year && t.year <= 0 && t.label)
            && !other.some(t => t.zone === 'main' && t.year > 0 && t.label && t.x - source.x < ERA_EVERY_PX)) {
            other[j] = { ...source, label: own[i].label };
         } else own[i] = { ...own[i], label: '', anchor: undefined };
      }
   }
   return labels;
}
