import { BOOK_ALIASES } from '../../../data/bookAliases';
import { bookName, type Locale } from '../../../i18n';
import { txt } from '../../../timeline/format/text';
import { beeswarm, createLabelBoxes, createRowPacker, textWidth } from '../../../timeline/scale/packing';
import type { Axis, Chapter, Group, Instant, Period, Person, Region, Role, TimelineEvent, When } from '../../../timeline/contract';
import type { EntryRef, TimelineStore } from '../../../timeline/data/store';
import { countYears, edgeKnown, isSpan, singleYear, whenBounds, whenMid } from '../../../timeline/format/dates';
import { ERA_EVERY_PX, placeEraLabels } from '../../../timeline/scale/eraLabels';
import { labelBox, MAIN_STEPS, notableFromCounts, roundYears, tickAnchor, tickLabel, TICK_FONT, TICK_LABEL_GAP, type NotableYear } from '../../../timeline/scale/ticks';
import { createTimeScale, MAIN_BOUNDS, type EraSpan, type Tick, type TimeScale } from '../../../timeline/scale/timeScale';
import { regionDate } from './regionDates';

export const LANE_TYPES = [ 'people', 'writing', 'events', 'world' ] as const;
export type LaneType = typeof LANE_TYPES[number];
export type BarShape = 'solid' | 'hollow' | 'line';

export function chapterDotSize(span: number) {
   if (span > 900) return { r: 1.8, cell: 4, cap: 2, numbered: false };
   if (span > 300) return { r: 2.5, cell: 5.6, cap: 2, numbered: false };
   if (span > 100) return { r: 3.4, cell: 7.4, cap: 3, numbered: false };
   if (span > 45) return { r: 4.6, cell: 10, cap: 3, numbered: false };
   return { r: 7.5, cell: 16, cap: 3, numbered: true };
}

export function barShape(role: Role): BarShape {
   switch (role) {
      case 'reigned': case 'governed': case 'judged': case 'led': return 'solid';
      case 'prophesied': case 'served': case 'ministered': return 'hollow';
      default: return 'line';
   }
}

export function stripIntensity(people: number, events: number, chapters: number): number | null {
   const value = people + 1.5 * events + 0.25 * chapters;
   return value <= 0 ? null : 0.1 + 0.82 * Math.min(1, (value / 9) ** 0.75);
}

/**
 * The years a period's bar covers (R2-1): only known years, never "for ever". `openStart` / `openEnd` say the side fell
 * back to the known bound itself (a zero-length bar that fades toward the unknown side).
 */
export interface Bounds { lo: number; hi: number; openStart: boolean; openEnd: boolean }

/** The known start of a date: a span's `from` (its earliest bound), or an instant's bound. */
function startOf(when: When | null): number | null {
   if (!when) return null;
   if (isSpan(when)) return when.from ? when.from.lo ?? when.from.hi : null;
   return when.lo ?? when.hi;
}
/** The known end of a date: a span's `to` (its latest bound), or an instant's bound (one bound serves both sides). */
function endOf(when: When | null): number | null {
   if (!when) return null;
   if (isSpan(when)) return when.to ? when.to.hi ?? when.to.lo : null;
   return when.hi ?? when.lo;
}

/**
 * The bounds of one period of a person (R2-1). A known side is the date's own bound. An open end takes the person's
 * death or the start of the next period, whichever is nearer (each only when it lies after the known start); an open
 * start the birth or the end of the previous period, the nearer one; else the known bound itself. Both sides unknown:
 * null (not drawn).
 * Only numbers already in the data are compared; nothing is invented.
 */
export function periodBounds(person: Person, index: number): Bounds | null {
   const when = person.periods[index]?.when ?? null;
   let lo = startOf(when), hi = endOf(when);
   if (lo === null && hi === null) return null;
   let openStart = false, openEnd = false;
   if (hi === null) {
      const from = lo!;
      const died = person.died ? person.died.hi ?? person.died.lo : null;
      const next = startOf(person.periods[index + 1]?.when ?? null);
      // The nearer of the two wins: a period does not run on past the start of the next one.
      const ends = [ died, next ].filter((year): year is number => year !== null && year >= from);
      if (ends.length) hi = Math.min(...ends);
      else { hi = from; openEnd = true; }
   }
   if (lo === null) {
      const to = hi;
      const born = person.born ? person.born.lo ?? person.born.hi : null;
      const previous = endOf(person.periods[index - 1]?.when ?? null);
      const starts = [ born, previous ].filter((year): year is number => year !== null && year <= to);
      if (starts.length) lo = Math.max(...starts);
      else { lo = to; openStart = true; }
   }
   return { lo, hi, openStart, openEnd };
}

/** Group bars (kingdoms, empires) keep the prototype rule: an open start is the axis start, an open end 100 C.E. */
export function groupBounds(when: When | null): { lo: number; hi: number } | null {
   const { lo, hi } = whenBounds(when);
   if (lo === null && hi === null) return null;
   return { lo: lo ?? MAIN_BOUNDS[0], hi: hi ?? MAIN_BOUNDS[1] };
}

/** The years the scale draws in its main zone. */
export function drawnYears(scale: TimeScale): [ number, number ] {
   return [ scale.invert(scale.mainStart)!, scale.invert(scale.mainEnd)! ];
}

export interface LanePeriod { person: Person; period: Period; index: number; first: boolean; last: boolean; bounds: Bounds }

/** The bar fades on its start: the first period of a person whose birth is not known, or a start that fell back (R2-1). */
export function fadesStart(p: LanePeriod): boolean { return p.bounds.openStart || (p.first && !edgeKnown(p.person.born)); }
export function fadesEnd(p: LanePeriod): boolean { return p.bounds.openEnd || (p.last && !edgeKnown(p.person.died)); }
export interface LaneContent {
   region: Region; children: Region[]; periods: LanePeriod[]; kings: LanePeriod[];
   events: TimelineEvent[]; chapters: Chapter[]; groups: Group[];
}

export function laneContents(store: TimelineStore, scale: TimeScale, options: {
   lanes: ReadonlySet<LaneType>; regions: ReadonlySet<string> | null;
}): LaneContent[] {
   const { regions, groups } = store.core();
   const byId = new Map<string, LaneContent>();
   for (const region of regions) {
      if (!options.regions || options.regions.has(region.top)) {
         byId.set(region.id, { region, children: [], periods: [], kings: [], events: [], chapters: [], groups: [] });
      }
   }
   for (const { region } of byId.values()) {
      if (region.parent) byId.get(region.parent)?.children.push(region);
   }
   const [ from, to ] = drawnYears(scale);
   /** Chapters and events: only when their known year (the middle of the date) is inside the window (R2-1). */
   const inside = (when: When | null) => { const mid = whenMid(when); return mid !== null && mid >= from && mid <= to; };
   const minor = to - from <= 300;
   const world = options.lanes.has('world');
   for (const person of store.people()) {
      if ((person.scope === 'world' ? !world : !options.lanes.has('people')) || (!minor && person.importance === 'minor')) continue;
      person.periods.forEach((period, index) => {
         const lane = byId.get(period.regions[0] ?? person.region ?? '');
         const bounds = lane ? periodBounds(person, index) : null;
         if (!lane || !bounds || !(bounds.lo <= to && bounds.hi >= from)) return;
         const of = period.of && store.get(period.of);
         const king = period.role === 'reigned' && of && of.kind === 'group' && of.row.kind === 'kingdom' && of.row.scope === 'bible';
         (king ? lane.kings : lane.periods).push({ person, period, index, first: index === 0, last: index === person.periods.length - 1, bounds });
      });
   }
   if (options.lanes.has('events')) {
      for (const event of store.events()) {
         if (event.kind === 'event' && (world || event.scope === 'bible') && (minor || event.importance !== 'minor') && inside(event.when)) {
            byId.get(event.regions[0])?.events.push(event);
         }
      }
   }
   if (options.lanes.has('writing')) {
      for (const chapter of store.chapters()) {
         if (inside(chapter.written)) byId.get(chapter.regions[0])?.chapters.push(chapter);
      }
   }
   for (const group of groups) {
      const range = groupBounds(group.when);
      if ((group.kind === 'kingdom' || group.kind === 'empire') && (world || group.scope === 'bible') && range && range.lo <= to && range.hi >= from) {
         const seat = group.places.length ? store.get(group.places[0]) : null;
         byId.get(seat?.kind === 'place' ? seat.row.region : group.regions[0])?.groups.push(group);
      }
   }
   function ordered(lane: LaneContent): LaneContent[] {
      return [ lane, ...lane.children.flatMap(child => ordered(byId.get(child.id)!)) ];
   }
   return Array.from(byId.values()).filter(l => !l.region.parent).flatMap(ordered);
}

export function hasContent(lane: LaneContent): boolean {
   return !!(lane.periods.length || lane.kings.length || lane.chapters.length || lane.groups.length || lane.events.length);
}

export function emptyLanes(contents: readonly LaneContent[]): string[] {
   const occupied = new Set(contents.filter(hasContent).map(lane => lane.region.top));
   return contents.filter(l => !l.region.parent && !occupied.has(l.region.id)).map(l => l.region.id);
}

/**
 * Phones (design 5.9, 8.6, PM ruling 2026-12-06): the lanes that start collapsed. A lane is open when it, or a lane
 * under it, has an event or a written chapter in the window; people alone and world powers alone leave it collapsed
 * (people with open-ended dates are in almost every lane, so they would open them all).
 */
export function defaultCollapsed(contents: readonly LaneContent[]): Set<string> {
   const byId = new Map(contents.map(lane => [ lane.region.id, lane ]));
   const busy = (lane: LaneContent): boolean => !!(lane.events.length || lane.chapters.length)
      || lane.children.some(child => { const sub = byId.get(child.id); return !!sub && busy(sub); });
   return new Set(contents.filter(lane => !busy(lane)).map(lane => lane.region.id));
}

/** Every drawn period with its bounds and top region, in people order: built once per store version (review M-7). */
interface PeriodSpan { person: Person; role: Role; lo: number; hi: number; top: string; minor: boolean }
const periodSpans = new WeakMap<TimelineStore, { version: number; spans: PeriodSpan[] }>();
function spansOf(store: TimelineStore): PeriodSpan[] {
   const cached = periodSpans.get(store);
   if (cached?.version === store.version) return cached.spans;
   const spans: PeriodSpan[] = [];
   for (const person of store.people()) {
      for (const [ index, period ] of person.periods.entries()) {
         const bounds = periodBounds(person, index);
         const region = bounds && store.get(period.regions[0] ?? person.region ?? '');
         if (!bounds || region?.kind !== 'region') continue;
         spans.push({ person, role: period.role, lo: bounds.lo, hi: bounds.hi, top: region.row.top, minor: person.importance === 'minor' });
      }
   }
   periodSpans.set(store, { version: store.version, spans });
   return spans;
}

/** Who lives in each top region at `year`; the pointer year changes it every frame, so it only filters a cached list. */
export function contemporaries(store: TimelineStore, year: number, includeMinor = true) {
   const groups = new Map<string, Map<string, { person: Person; role: Role }>>();
   for (const span of spansOf(store)) {
      if ((!includeMinor && span.minor) || year < span.lo || year > span.hi) continue;
      const group = groups.get(span.top) ?? new Map();
      if (!group.has(span.person.id)) group.set(span.person.id, { person: span.person, role: span.role });
      groups.set(span.top, group);
   }
   return store.core().regions.filter(r => groups.has(r.id)).map(region => ({ region, people: Array.from(groups.get(region.id)!.values()) }));
}

/** The drawing's natural width (viewBox units): phones scroll it at this width, wide screens scale it up. */
export const VIEW_WIDTH = 1110;
export const GUTTER = 150;
/** The time axis runs from GUTTER to 14 units before the drawing's right edge. */
export const AXIS_WIDTH = VIEW_WIDTH - GUTTER - 14;
/** Height of the year strip over the first lane; selected years' extra label rows add to it. */
export const HEADER = 32;

/** A label cut with "…" to fit `max` viewBox units (the `textWidth` estimate); '' when not even one letter fits. */
export function fitText(text: string, max: number, px = 11): string {
   if (textWidth(text, px) <= max) return text;
   for (let n = text.length - 1; n > 0; n--) {
      const cut = text.slice(0, n).trimEnd() + '…';
      if (textWidth(cut, px) <= max) return cut;
   }
   return '';
}

/** The eras with both bounds, for the era-weighted full view. */
export function regionEras(store: TimelineStore): EraSpan[] {
   return store.eras().flatMap(era => {
      const { lo, hi } = whenBounds(era.when);
      return lo === null || hi === null ? [] : [ { lo, hi } ];
   });
}

/**
 * The Regions time scale (R2-5, Decision 5): era-weighted (width ∝ √years) in the full view, linear inside a zoom window,
 * which may run past 100 C.E. (extended). No gap, modern or future zones.
 */
export function regionScale(axis: Axis, eras: readonly EraSpan[], window: [ number, number ] | null, x0 = GUTTER, width = AXIS_WIDTH): TimeScale {
   // `width`: the axis of a drawing narrower than VIEW_WIDTH is `viewWidth − GUTTER − 14` (font-aware layout).
   return createTimeScale({ axis, x0, width, widths: { gap: 0, modern: 0, future: 0 }, extended: window !== null,
      eras: window ? [] : eras, window });
}

/** Years per viewBox unit at x: the local scale, which varies in the era-weighted full view. */
export function yearsPerUnit(scale: TimeScale, x: number): number {
   const a = scale.invert(Math.max(scale.mainStart, Math.min(scale.mainEnd - 1, x)))!;
   return scale.invert(Math.max(scale.mainStart, Math.min(scale.mainEnd - 1, x)) + 1)! - a;
}

/**
 * The exact years of what is selected, for the axis ("601", not "600"): a person's birth and death and the start and end
 * of each period (a king's reign), an event's date, the year a chapter was written; each only when that date is one year
 * (exact or circa). A side the bar only borrows (R2-1 fallback) is not a date of the period, so it is never one of them.
 * Rounded, ascending, no duplicates.
 */
export function selectedYears(entry: EntryRef | null | undefined): number[] {
   if (!entry) return [];
   const years = entry.kind === 'person' ? [ singleYear(entry.row.born), singleYear(entry.row.died),
      ...entry.row.periods.flatMap(({ when }) => !when ? [] : isSpan(when) ? [ singleYear(when.from), singleYear(when.to) ] : [ singleYear(when) ]) ]
      : entry.kind === 'event' ? [ singleYear(entry.row.when) ]
      : entry.kind === 'chapter' ? [ singleYear(entry.row.written) ] : [];
   return [ ...new Set(years.filter((year): year is number => year !== null)) ].sort((a, b) => a - b);
}

/**
 * How many things sit on each year in the lanes (`countYears`): births, deaths, events, chapters written, each at the
 * middle of its date, as on the other views (a "between" birth weighs on its middle year, not its first).
 */
export function yearCounts(contents: readonly LaneContent[]): Map<number, number> {
   const years: Array<number | null> = [];
   const people = new Set<Person>();
   for (const lane of contents) {
      for (const { person } of [ ...lane.kings, ...lane.periods ]) {
         if (people.has(person)) continue;
         people.add(person);
         years.push(whenMid(person.born), whenMid(person.died));
      }
      lane.events.forEach(event => years.push(whenMid(event.when)));
      lane.chapters.forEach(chapter => years.push(whenMid(chapter.written)));
   }
   return countYears(years);
}

export function notableYears(contents: readonly LaneContent[]): NotableYear[] {
   return notableFromCounts(yearCounts(contents));
}

/**
 * The labelled ticks the cursor strip draws. Labels under the year flag (and its caption) give way, except the
 * selected years: those are never hidden (owner rule), so `clash` says the caption must give way instead.
 * With `era` (the flag's year): when the flag names a C.E. year and the nearest label left of it is a bare B.C.E.
 * number (the label that carried the era is under the flag), that label takes the era if its wider text fits, else it
 * gives way too (design review P-1). Nothing changes while the flag is on a B.C.E. year.
 */
export function stripLabels(ticks: readonly Tick[], avoid: { start: number; end: number } | null, font = TICK_FONT,
   era?: { year: number; locale: Locale }): { labels: Tick[]; clash: boolean } {
   const labelled = ticks.filter(tick => tick.label && !tick.minor);
   if (!avoid) return { labels: labelled, clash: false };
   const under = (tick: Tick) => { const [ from, to ] = labelBox(tick, font); return !(to < avoid.start || from > avoid.end); };
   const labels = labelled.filter(tick => tick.kind === 'selected' || !under(tick)).sort((a, b) => a.x - b.x);
   const clash = labelled.some(tick => tick.kind === 'selected' && under(tick));
   if (!era || era.year <= 0) return { labels, clash };
   const i = labels.map((tick, j) => (tick.row ?? 0) === 0 && labelBox(tick, font)[1] < avoid.start ? j : -1).reduce((a, b) => Math.max(a, b), -1);
   const near = labels[i];
   if (!near || near.year > 0 || near.kind === 'selected' || near.label !== tickLabel(near.year, era.locale, false)) return { labels, clash };
   const dressed = { ...near, label: tickLabel(near.year, era.locale, true) }, box = labelBox(dressed, font);
   const fits = box[1] + TICK_LABEL_GAP <= avoid.start && labels.every((tick, j) => j === i || (tick.row ?? 0) !== 0
      || box[1] + TICK_LABEL_GAP <= labelBox(tick, font)[0] || box[0] >= labelBox(tick, font)[1] + TICK_LABEL_GAP);
   return { labels: fits ? labels.map((tick, j) => j === i ? dressed : tick) : labels.filter((_, j) => j !== i), clash };
}

export interface RegionAxis { selected: readonly number[]; notable: readonly NotableYear[] }
/**
 * How the axis is drawn: `font`, the label size in drawing units; `unitsPerPx`, drawing units per screen pixel;
 * `scroll`, the chart scrolls inside a narrower screen (phones), where the holes between labels are filled
 * (`fillAxisHoles`); `repeat`, the era comes back every ERA_EVERY_PX (phones and touch screens, as Main's `every:
 * touch`; a wide mouse screen has it on the first label and next to C.E. only).
 */
export interface RegionAxisDrawing { font?: number; unitsPerPx?: number; scroll?: boolean; repeat?: boolean }

/**
 * The year axis of the lanes and of the cursor strip (R-1): the shared ticks, selected and busy years first, spaced
 * again at `font` when it is not the default (`respaceTicks`), with the era placed as on the Main view at every width
 * (`placeEraLabels`, design review N-1, R5-2): bare numbers, the era on the first label, next to C.E., and with `repeat`
 * again every ERA_EVERY_PX on screen.
 */
export function regionTicks(scale: TimeScale, locale: Locale, axis?: RegionAxis, { font = TICK_FONT, unitsPerPx = 1, scroll = false, repeat = false }: RegionAxisDrawing = {}): Tick[] {
   const ticks = scale.ticks(TICK_MIN_PX, locale, axis);
   const spaced = font === TICK_FONT ? ticks : respaceTicks(ticks, font);
   // Where the era repeats (phones, touch), a selected year names it too: it may be the only label in view (final review I-2).
   const era = { locale, font, nearCe: ERA_EVERY_PX * unitsPerPx, repeat: repeat ? ERA_EVERY_PX * unitsPerPx : undefined, selectedEra: repeat };
   const dressed = placeEraLabels(spaced, era);
   // The holes are filled around the labels as they are drawn (with their era), then the era is placed again.
   return scroll ? placeEraLabels(fillAxisHoles(dressed, scale, locale, { font }), era) : dressed;
}

/** Tick marks of the region axis are at least this far apart (drawing units). */
const TICK_MIN_PX = 36;
/** Phones: no stretch of the scrolled axis wider than this without a label, so a 390 px screen holds four or more. */
export const SCROLL_HOLE = 64;
/**
 * Round years in the holes of an axis (design review M-2): between two labels (or a label and an end of the main zone)
 * more than `hole` apart, round years go in, coarse steps first, wherever their labels fit, until the hole is closed;
 * each keeps TICK_MIN_PX from every tick mark of the main zone (the lanes draw a gridline for each, labelled or not) and
 * TICK_LABEL_GAP from the labels beside it. A blanked tick on such a year gets its label back. Labels are bare B.C.E. numbers (`placeEraLabels` dresses them after) and C.E. years with the era.
 */
export function fillAxisHoles(ticks: readonly Tick[], scale: TimeScale, locale: Locale,
   { hole = SCROLL_HOLE, font = TICK_FONT }: { hole?: number; font?: number } = {}): Tick[] {
   const out = [ ...ticks ];
   const at = new Map(out.map((tick, i) => [ tick.year, i ]));
   const labelled = out.filter(tick => tick.label && !tick.minor && tick.zone === 'main' && !tick.row).sort((a, b) => a.x - b.x);
   const start = scale.mainStart, end = scale.mainEnd;
   const first = scale.invert(start), last = scale.invert(end);
   if (first === null || last === null) return out;
   // The ends of the main zone are edges too: a hole there is filled, with no spacing asked against them.
   type Edge = { x: number; year: number; box: [ number, number ]; end?: boolean };
   const edges: Edge[] = [ { x: start, year: first, box: [ start, start ], end: true },
      ...labelled.map(tick => ({ x: tick.x, year: tick.year, box: labelBox(tick, font) })), { x: end, year: last, box: [ end, end ], end: true } ];
   const apart = (a: Edge, b: Edge) => !!(a.end || b.end) || (b.x - a.x >= TICK_MIN_PX && b.box[0] - a.box[1] >= TICK_LABEL_GAP);
   // Unlabelled marks count too (review R5-3); a blanked tick on the same year is the one that gets its label back.
   const marks = out.filter(tick => tick.zone === 'main' && !tick.minor && !tick.label);
   const clearOfMarks = (year: number, x: number) => marks.every(m => m.year === year || Math.abs(m.x - x) >= TICK_MIN_PX);
   const make = (year: number): Tick | null => {
      const x = scale.x(year);
      if (x === null || !Number.isFinite(x) || x < start || x > end) return null;
      const label = tickLabel(year, locale, year > 0);
      return { x, year, zone: 'main', kind: 'round', label, anchor: tickAnchor(x, textWidth(label, font), start, end) };
   };
   for (let e = 1; e < edges.length; e++) {
      const left = edges[e - 1], right = edges[e];
      if (right.x - left.x <= hole) continue;
      // Coarse steps first; each year goes in where it keeps its room from both neighbours, until no gap is left wider
      // than `hole`.
      const chain: Edge[] = [ left, right ], added: Tick[] = [];
      // Only steps whose years could stand side by side here: no stray 266 between 300 and 250.
      const perYear = (right.x - left.x) / (right.year - left.year);
      for (const step of MAIN_STEPS.filter(step => step < right.year - left.year && step * perYear >= TICK_MIN_PX / 2).reverse()) {
         for (const year of roundYears(Math.ceil(left.year) + 1, Math.floor(right.year) - 1, step)) {
            const tick = make(year);
            if (!tick || !clearOfMarks(year, tick.x)) continue;
            const edge = { x: tick.x, year, box: labelBox(tick, font) };
            const after = chain.findIndex(c => c.x > tick.x);
            if (after <= 0 || chain[after - 1].x === tick.x || !apart(chain[after - 1], edge) || !apart(edge, chain[after])) continue;
            chain.splice(after, 0, edge);
            added.push(tick);
         }
         if (chain.every((edge, i) => !i || edge.x - chain[i - 1].x <= hole)) break;
      }
      for (const tick of added) {
         const i = at.get(tick.year);
         if (i === undefined) out.push(tick);
         else if (!out[i].label) out[i] = { ...out[i], label: tick.label, anchor: tick.anchor };
      }
   }
   return out.sort((a, b) => a.x - b.x);
}

/**
 * Tick labels drawn at a larger size than the one they were spaced for (a `font` other than TICK_FONT): place them again
 * at `font`, selected first (never blanked), then the era label, notable years, the rest by x; a label that now collides
 * loses its text, its mark stays.
 */
export function respaceTicks(ticks: readonly Tick[], font: number): Tick[] {
   const rank = (tick: Tick) => tick.kind === 'selected' ? 3 : tick.kind === 'era' ? 2 : tick.kind === 'notable' ? 1 : 0;
   const order = ticks.map((_, i) => i).filter(i => ticks[i].label && !ticks[i].minor)
      .sort((a, b) => rank(ticks[b]) - rank(ticks[a]) || ticks[a].x - ticks[b].x);
   const kept: Array<[ number, number ]> = [], keep = new Set<number>();
   for (const i of order) {
      const [ a, b ] = labelBox(ticks[i], font);
      if (rank(ticks[i]) === 3 || kept.every(([ lo, hi ]) => b + TICK_LABEL_GAP <= lo || a >= hi + TICK_LABEL_GAP)) {
         kept.push([ a, b ]);
         keep.add(i);
      }
   }
   return ticks.map((tick, i) => keep.has(i) || !tick.label || tick.minor ? tick : { ...tick, label: '' });
}

/** The x of a year, clamped to the drawn window (an era-weighted full view has no x past 100 C.E.). */
export function yearX(scale: TimeScale, year: number): number {
   const [ from, to ] = drawnYears(scale);
   return scale.x(Math.max(from, Math.min(to, year)))!;
}

/** The pixels of a pair of known bounds, clamped to the window. */
export function pixelRange(scale: TimeScale, range: { lo: number; hi: number }) {
   return { x1: yearX(scale, range.lo), x2: yearX(scale, range.hi) };
}

/** A chapter or an event sits on its known year (the middle of its date); laneContents keeps only those inside. */
function markX(scale: TimeScale, when: When | null) {
   return yearX(scale, whenMid(when)!);
}

function summary(members: LaneContent[]) {
   const periods = members.flatMap(m => [ ...m.periods, ...m.kings ]);
   return { people: new Set(periods.map(p => p.person.id)).size, events: members.reduce((n, m) => n + m.events.length, 0) };
}

function compressed(members: LaneContent[], scale: TimeScale, selected: string | null) {
   const cells = Array.from({ length: Math.ceil((scale.mainEnd - scale.mainStart) / 8) }, (_, index) => ({
      x: scale.mainStart + index * 8, people: [] as Person[], events: [] as TimelineEvent[], chapters: 0,
   }));
   const bin = (x: number) => Math.min(cells.length - 1, Math.max(0, Math.floor((x - scale.mainStart) / 8)));
   const underlines: Array<{ x1: number; x2: number }> = [];
   for (const lane of members) {
      for (const { person, bounds } of [ ...lane.kings, ...lane.periods ]) {
         const range = pixelRange(scale, bounds);
         if (person.id === selected) underlines.push(range);
         for (let i = bin(range.x1); i <= bin(range.x2); i++) {
            if (!cells[i].people.includes(person)) cells[i].people.push(person);
         }
      }
      for (const event of lane.events) cells[bin(markX(scale, event.when))].events.push(event);
      for (const ch of lane.chapters) cells[bin(markX(scale, ch.written))].chapters++;
   }
   return { cells, underlines, ...summary(members) };
}

export interface PeriodMark extends LanePeriod {
   x1: number; x2: number; y: number; label: string; labelX: number; labelY: number; inside?: boolean;
}
export interface Row {
   lane: LaneContent; y: number; height: number; strip?: ReturnType<typeof compressed>;
   groups: Array<{ group: Group; x1: number; x2: number; y: number; label: string }>;
   chapters: Array<{ chapter: Chapter; x: number; y: number; overflow?: boolean }>;
   books: Array<{ book: number; x: number; y: number; name: string }>;
   periods: PeriodMark[]; kings: PeriodMark[]; events: Array<{ event: TimelineEvent; x: number; y: number; label: string }>;
}
interface Connection { person: Person; fromX: number; fromY: number; toX: number; toY: number }

/**
 * Where an entry is drawn (viewBox x): the middle of a person's first bar or a king's reign, an event's diamond, a
 * chapter's dot. Null when the entry has no mark in these lanes (collapsed, outside the window, filtered out).
 */
export function entryMarkX(families: readonly FamilyLayout[], id: string): number | null {
   for (const family of families) {
      for (const row of family.rows) {
         const bar = row.kings.find(k => k.person.id === id) ?? row.periods.find(p => p.person.id === id);
         if (bar) return (bar.x1 + bar.x2) / 2;
         const event = row.events.find(e => e.event.id === id);
         if (event) return event.x;
         const chapter = row.chapters.find(c => c.chapter.id === id);
         if (chapter) return chapter.x;
      }
   }
   return null;
}
export interface FamilyLayout {
   region: Region; rows: Row[]; top: number; height: number; connections: Connection[];
   people: number; events: number; eventRowHeight: number;
   /** Strip over the lane's top (the first lane only, else 0), where the year labels sit. */
   header: number;
}

/** How many columns a chapter dot may move away from the year it was written (R2-2, auditor call). */
export const CHAPTER_DRIFT = 3;
/** Dots of one book closer than this (viewBox units) share a label. */
const CLUSTER_GAP = 30;

/**
 * Book labels (R2-9, prototype): consecutive dots of one book closer than 30 units form a cluster; the largest clusters
 * are labelled first, then left to right. The full book name when the cluster has more than 5 chapters or the dots are
 * big (r > 3), else the short form; " · n" when some of its dots overflowed (stacked on each other). A label that does
 * not fit is dropped.
 */
export function bookLabels(points: ReadonlyArray<{ chapter: Chapter; x: number; overflow?: boolean }>, scale: TimeScale,
   dots: ReturnType<typeof chapterDotSize>, y: number, locale: Locale): Row['books'] {
   const clusters: Array<{ book: number; left: number; right: number; n: number; overflow: boolean }> = [];
   const open = new Map<number, typeof clusters[number]>();
   for (const { chapter, x, overflow } of [ ...points ].sort((a, b) => a.x - b.x)) {
      const last = open.get(chapter.book);
      if (last && x - last.right < CLUSTER_GAP) {
         last.right = x;
         last.n++;
         last.overflow ||= !!overflow;
      } else {
         const cluster = { book: chapter.book, left: x, right: x, n: 1, overflow: !!overflow };
         clusters.push(cluster);
         open.set(chapter.book, cluster);
      }
   }
   const boxes = createLabelBoxes();
   return clusters.sort((a, b) => b.n - a.n || a.left - b.left).flatMap(c => {
      const full = bookName(c.book, locale) ?? String(c.book), short = BOOK_ALIASES[c.book - 1]?.[locale][1] ?? full;
      const count = c.overflow ? ' · ' + c.n : '';
      for (const name of [ ...new Set(c.n > 5 || dots.r > 3 ? [ full, short ] : [ short ]) ].map(n => n + count)) {
         const width = textWidth(name);
         const x = Math.max(scale.mainStart + width / 2, Math.min(scale.mainEnd - width / 2, (c.left + c.right) / 2));
         if (boxes.fits(x - width / 2, y, width, 11, 3)) return [ { book: c.book, x, y: y + 10, name } ];
      }
      return [];
   });
}

const priority = { major: 0, normal: 1, minor: 2 };
function openRow(row: Row, scale: TimeScale, selected: string | null, locale: Locale, dots: ReturnType<typeof chapterDotSize>, eventRowHeight: number,
   viewWidth: number) {
   let y = row.y + 8;
   const lane = row.lane;
   const groupRows = createRowPacker();
   let used = 0;
   for (const group of lane.groups) {
      const { x1, x2 } = pixelRange(scale, groupBounds(group.when)!);
      const slot = groupRows.place(x1, x2, lane.groups.length);
      // The full name with its dates, the name, then the short name (design review M-7). A box under 24 units has no
      // label; its hover card names it.
      const name = txt(group.name, locale), date = regionDate(group.when, locale);
      const short = group.short ? txt(group.short, locale) : null;
      const candidates = [ name + ' · ' + date, name, ...short ? [ short + ' · ' + date, short ] : [] ];
      row.groups.push({ group, x1, x2, y: y + slot * 18,
         label: x2 - x1 < 24 ? '' : candidates.find(label => textWidth(label) + 8 <= x2 - x1) ?? '' });
      used = Math.max(used, slot + 1);
   }
   y += used * 18;
   if (lane.chapters.length) {
      // In date order, then book and chapter, so the numbers read in order (R2-2). A dot drifts at most 3 columns from
      // the year it was written; the rest stack on the last row (overflow) and are drawn first, under the others.
      const chapters = [ ...lane.chapters ].sort((a, b) => whenMid(a.written)! - whenMid(b.written)! || a.book - b.book || a.chapter - b.chapter);
      const swarm = beeswarm(chapters.map(ch => markX(scale, ch.written)), dots.cell, dots.cap, CHAPTER_DRIFT);
      const dotsOf = chapters.map((chapter, i) => {
         const point = swarm[i], x = Math.max(scale.mainStart + dots.r, Math.min(scale.mainEnd - dots.r, point.x));
         return { chapter, x, y: y + 13 + dots.r + point.row * dots.cell, ...(point.overflow ? { overflow: true } : {}) };
      });
      row.chapters.push(...dotsOf.filter(d => d.overflow), ...dotsOf.filter(d => !d.overflow));
      row.books.push(...bookLabels(dotsOf, scale, dots, y, locale));
      y += 19 + 2 * dots.r + Math.max(...swarm.map(p => p.row)) * dots.cell;
   }

   const labels = createRowPacker();
   // The "Kings of …" gutter label sits on the kings row, never on the lane name's line (R2-10).
   if (lane.kings.length && y + 7 - row.y < 24) y += 14;
   used = 0;
   for (const king of [...lane.kings].sort((a, b) => a.bounds.lo - b.bounds.lo)) {
      const { x1, x2 } = pixelRange(scale, king.bounds);
      // In its kingdom's row a king needs no "(king of Judah)": the short name, full in the title (design review M-11).
      const name = txt(king.person.short ?? king.person.name, locale), width = textWidth(name);
      const inside = width + 6 < x2 - x1;
      // A name inside its bar starts at the bar; one below is centred under it (labelX is then the centre, R2-16).
      const labelX = inside ? x1 + 3 : Math.max(scale.mainStart + width / 2, Math.min(scale.mainEnd - width / 2, (x1 + x2) / 2));
      // 8 units apart: the estimate runs short on short names with wide capitals ("Menahem" prints about 10 wider),
      // and centred names give up half of that on each side (drawn at 1:1, chart text size pass).
      const slot = inside ? 0 : labels.place(labelX - width / 2, labelX + width / 2, 3, 8);
      row.kings.push({ ...king, x1, x2, y: y + 7, label: slot < 0 ? '' : name, labelX, labelY: y + (inside ? 11 : 26 + slot * 12), inside });
      if (!inside) used = Math.max(used, slot + 1);
   }
   if (lane.kings.length) y += 22 + used * 12;

   const rank = (p: Person) => p.id === selected ? -1 : priority[p.importance];
   const ordered = [...lane.periods].sort((a, b) => rank(a.person) - rank(b.person) || a.bounds.lo - b.bounds.lo);
   // A bar that runs past the window has no room for its name after the end: the name sits on its visible start, above
   // the bar (R-2). Such a row is 24 units tall instead of 13 (R2-13: 12 units between two baselines); the lane takes
   // the taller pitch when any bar needs it.
   let pitch = 13;
   const WRAPPED_PITCH = 24;
   for (let pass = 0; pass < 2; pass++) {
      const peopleRows = createRowPacker();
      const placed: PeriodMark[] = [];
      let wrapped = false;
      used = 0;
      for (const item of ordered) {
         const { x1, x2 } = pixelRange(scale, item.bounds);
         const name = txt(item.person.name, locale), suffix = txt(item.period.label, locale);
         const full = suffix ? name + ' · ' + suffix : name;
         const left = x1 - (fadesStart(item) ? 20 : 0);
         const after = Math.max(x2, x1 + 3) + (fadesEnd(item) ? 25 : 5);
         const [ off, above ] = pitch === WRAPPED_PITCH ? [ 18, true ] : [ 5, false ];
         const candidates = [ ...[ full, name ].map(label => ({ label, labelX: after, atStart: false })),
            ...(above ? [ full, name ].map(label => ({ label, labelX: x1 + 4, atStart: true })) : []) ];
         let mark: PeriodMark | null = null;
         if (![ full, name ].some(label => after + textWidth(label) <= scale.mainEnd)) wrapped = true;
         for (const { label, labelX, atStart } of [ ...candidates, { label: '', labelX: after, atStart: false } ]) {
            const end = labelX + textWidth(label);
            // The name of a start-anchored bar sits over the bar: the row holds the bar as well as the name.
            const right = atStart ? Math.max(x2, end) : Math.max(labelX, x2) + textWidth(label);
            if (label && end > scale.mainEnd) continue;
            const slot = peopleRows.place(atStart ? Math.min(left, x1) : left, label ? right : labelX, 10, 2);
            if (slot < 0) continue;
            mark = { ...item, x1, x2, y: y + off + slot * pitch, label, labelX,
               labelY: y + off + slot * pitch + (atStart ? -8 : 4) };
            used = Math.max(used, slot + 1);
            break;
         }
         if (mark) placed.push(mark);
      }
      if (pass === 0 && wrapped) { pitch = WRAPPED_PITCH; continue; }
      row.periods.push(...placed);
      break;
   }
   if (used) y += 8 + used * pitch;

   const eventRows = createRowPacker();
   used = 0;
   for (const event of [...lane.events].sort((a, b) => priority[a.importance] - priority[b.importance])) {
      const x = markX(scale, event.when), name = txt(event.title, locale);
      const right = x + 7 + textWidth(name);
      let slot = right < viewWidth ? eventRows.place(x - 4, right, 3, 2) : -1;
      const label = slot >= 0 ? name : '';
      if (slot < 0) slot = eventRows.place(x - 4, x + 4, 3, 2);
      if (slot < 0) continue;
      row.events.push({ event, x, y: y + (slot + 0.5) * eventRowHeight, label });
      used = Math.max(used, slot + 1);
   }
   row.height = Math.max(28, y - row.y + used * eventRowHeight + 10);
}

interface ChartGeometry {
   /** The drawing's width on screen (CSS px). */
   chartWidth: number;
   /** Its width in viewBox units (default VIEW_WIDTH): the box's own width where that is narrower (font-aware layout). */
   viewWidth?: number;
   header?: number;
   touch: boolean;
}

export function chartLayout(contents: LaneContent[], scale: TimeScale, collapsed: ReadonlySet<string>, selected: string | null,
   locale: Locale, { chartWidth, viewWidth = VIEW_WIDTH, touch, base, header = HEADER }: ChartGeometry & { base?: readonly FamilyLayout[] }): FamilyLayout[] {
   // A selected person gets first pick of the packed rows. Reuse geometry that cannot change.
   // The optional base is the unselected layout for the same data, window, collapse set, width and touch geometry.
   const baseFamilies = new Map(base?.map(family => [family.region.id, family]));
   const baseRows = new Map(base?.flatMap(family => family.rows.map(row => [row.lane.region.id, row] as const)));
   const byId = new Map(contents.map(lane => [ lane.region.id, lane ]));
   const families: FamilyLayout[] = [];
   const dots = chapterDotSize(scale.invert(scale.mainEnd)! - scale.invert(scale.mainStart)!);
   // Keep the 13-unit event rows at least 13 CSS pixels tall on narrow charts. In scroll mode the host is drawn at
   // VIEW_WIDTH, and a narrower box lays the drawing out at its own width (font-aware layout), so this is 13 there.
   const eventRowHeight = 13 * Math.max(1, viewWidth / chartWidth);
   // 44 CSS px (the shared --tap-min), expressed in viewBox units for a scaled host.
   const collapsedHeight = touch ? 44 * Math.max(1, viewWidth / chartWidth) : 36;
   const marks = new Map<Person, Map<number, { mark: PeriodMark; family: FamilyLayout; region: Region }>>();
   let top = 0;
   function descendants(lane: LaneContent): LaneContent[] {
      return [ lane, ...lane.children.flatMap(r => descendants(byId.get(r.id)!)) ];
   }
   for (const root of contents.filter(l => !l.region.parent)) {
      const members = descendants(root);
      if (!members.some(hasContent)) continue;
      const family: FamilyLayout = { region: root.region, rows: [], connections: [], height: families.length ? 0 : header, header: families.length ? 0 : header, top, eventRowHeight, ...summary(members) };
      function add(lane: LaneContent, subtree: LaneContent[]) {
         if (!subtree.some(hasContent)) return;
         const isCollapsed = collapsed.has(lane.region.id);
         const previous = baseRows.get(lane.region.id);
         const repack = previous && (isCollapsed ? subtree.some(member => member.periods.some(p => p.person.id === selected)
            || member.kings.some(p => p.person.id === selected)) : lane.periods.some(p => p.person.id === selected));
         let row: Row;
         if (previous?.y === family.height && !repack) row = previous;
         else {
            row = { lane, y: family.height, height: isCollapsed ? collapsedHeight : 36, groups: [], events: [], chapters: [], books: [], periods: [], kings: [] };
            if (isCollapsed) row.strip = compressed(subtree, scale, selected);
            else openRow(row, scale, selected, locale, dots, eventRowHeight, viewWidth);
         }
         family.rows.push(row);
         family.height += row.height;
         for (const mark of [ ...row.periods, ...row.kings ]) {
            const periods = marks.get(mark.person) ?? new Map();
            periods.set(mark.index, { mark, family, region: lane.region });
            marks.set(mark.person, periods);
         }
         if (!row.strip) for (const child of lane.children) {
            const childLane = byId.get(child.id)!;
            add(childLane, descendants(childLane));
         }
      }
      add(root, members);
      families.push(family);
      top += family.height;
   }
   // Each SVG clips the same curve in its own coordinates, including intervening lanes.
   for (const [ person, periods ] of marks) {
      for (const [ index, end ] of periods) {
         const start = periods.get(index - 1);
         if (!start || start.region.id === end.region.id) continue;
         const fromY = start.family.top + start.mark.y, toY = end.family.top + end.mark.y;
         for (const family of families) {
            if (family.top > Math.max(fromY, toY) || family.top + family.height < Math.min(fromY, toY)) continue;
            // A later period that starts before the earlier one ends still curves forward (R2-17).
            family.connections.push({ person, fromX: start.mark.x2, toX: Math.max(end.mark.x1, start.mark.x2 + 6), fromY: fromY - family.top, toY: toY - family.top });
         }
      }
   }
   if (!base) return families;
   return families.map(family => {
      const previous = baseFamilies.get(family.region.id);
      if (!previous || previous.top !== family.top || previous.rows.length !== family.rows.length
         || family.rows.some((row, i) => row !== previous.rows[i]) || previous.connections.length !== family.connections.length) return family;
      return family.connections.every((c, i) => {
         const old = previous.connections[i];
         return c.person === old.person && c.fromX === old.fromX && c.toX === old.toX && c.fromY === old.fromY && c.toY === old.toY;
      }) ? previous : family;
   });
}

/** Height budget for the lanes a phone opens by default (PM ruling 2026-12-06), in viewBox units (px in scroll mode). */
export const PHONE_OPEN_BUDGET = 1200;

/**
 * Phones: the lanes that start collapsed when the window or the data changes. Top-level lanes that pass the
 * event-or-chapter rule (`defaultCollapsed`) are ranked by events + chapters in the window, most first, ties in lane
 * order, and opened in that order while the whole chart stays within `budget`; the first-ranked lane always opens.
 * Inside an opened lane, child lanes follow the event-or-chapter rule. Lane order on screen does not change.
 *
 * A family's height depends only on its own lanes, so two layouts (opened as the rule says, and fully collapsed)
 * give each family's two possible heights.
 */
export function budgetCollapsed(contents: LaneContent[], scale: TimeScale, locale: Locale,
   { budget = PHONE_OPEN_BUDGET, ...geometry }: ChartGeometry & { budget?: number }): Set<string> {
   const rule = defaultCollapsed(contents);
   const roots = contents.filter(lane => !lane.region.parent);
   const collapsed = new Set([ ...rule, ...roots.map(lane => lane.region.id) ]);
   const open = new Map(chartLayout(contents, scale, rule, null, locale, geometry).map(f => [ f.region.id, f.height ]));
   const shut = new Map(chartLayout(contents, scale, collapsed, null, locale, geometry).map(f => [ f.region.id, f.height ]));
   const byId = new Map(contents.map(lane => [ lane.region.id, lane ]));
   const marks = (lane: LaneContent): number => lane.events.length + lane.chapters.length
      + lane.children.reduce((n, child) => n + (byId.has(child.id) ? marks(byId.get(child.id)!) : 0), 0);
   const ranked = roots.map((lane, index) => ({ id: lane.region.id, marks: marks(lane), index }))
      .filter(lane => !rule.has(lane.id) && open.has(lane.id))
      .sort((a, b) => b.marks - a.marks || a.index - b.index);
   let height = [...shut.values()].reduce((sum, h) => sum + h, 0);
   for (const [ i, { id } ] of ranked.entries()) {
      const next = height - shut.get(id)! + open.get(id)!;
      if (i > 0 && next > budget) break;
      collapsed.delete(id);
      height = next;
   }
   return collapsed;
}
