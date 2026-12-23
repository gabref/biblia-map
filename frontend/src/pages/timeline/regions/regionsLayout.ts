import { BOOK_ALIASES } from '../../../data/bookAliases';
import { bookName, type Locale } from '../../../i18n';
import { txt } from '../../../timeline/format/text';
import { beeswarm, createLabelBoxes, createRowPacker, textWidth } from '../../../timeline/scale/packing';
import type { Axis, Chapter, Group, Instant, Period, Person, Region, Role, TimelineEvent, When } from '../../../timeline/contract';
import type { EntryRef, TimelineStore } from '../../../timeline/data/store';
import { knownBounds, periodBounds, type Bounds } from '../../../timeline/format/bounds';
import { countYears, edgeKnown, isSpan, singleYear, whenBounds, whenMid } from '../../../timeline/format/dates';
import { importanceRank } from '../../../timeline/person';
import { ERA_EVERY_PX, placeEraLabels } from '../../../timeline/scale/eraLabels';
import { boxesOverlap, labelBox, MAIN_STEPS, notableFromCounts, roundYears, tickAnchor, tickLabel, TICK_FONT, TICK_LABEL_GAP, type NotableYear } from '../../../timeline/scale/ticks';
import { createTimeScale, MAIN_BOUNDS, type EraSpan, type Tick, type TimeScale } from '../../../timeline/scale/timeScale';
import { LAST_YEAR } from '../../../timeline/scale/windows';
import { byWeight } from '../../../timeline/weight';
import { bandDate } from './regionDates';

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

// The years a period's bar covers (R2-1): shared with the Map's scene (Astra finding 1).
export { periodBounds, type Bounds } from '../../../timeline/format/bounds';

/**
 * Group bars (kingdoms, empires) keep the prototype rule: an open start is the axis start, an open end 100 C.E. One that
 * began later is still there today.
 */
export function groupBounds(when: When | null): { lo: number; hi: number } | null {
   const { lo, hi } = whenBounds(when);
   if (lo === null && hi === null) return null;
   return { lo: lo ?? MAIN_BOUNDS[0], hi: hi ?? (lo! > MAIN_BOUNDS[1] ? LAST_YEAR : MAIN_BOUNDS[1]) };
}

/** The years the scale draws in its main zone. */
export function drawnYears(scale: TimeScale): [ number, number ] {
   return [ scale.invert(scale.mainStart)!, scale.invert(scale.mainEnd)! ];
}

/** `lane`: the id of the region it belongs to, drawn or not. */
export interface LanePeriod { lane: string; person: Person; period: Period; index: number; first: boolean; last: boolean; bounds: Bounds }

/** The bar fades on its start: the first period of a person whose birth is not known, or a start that fell back (R2-1). */
export function fadesStart(p: LanePeriod): boolean { return p.bounds.openStart || (p.first && !edgeKnown(p.person.born)); }
export function fadesEnd(p: LanePeriod): boolean { return p.bounds.openEnd || (p.last && !edgeKnown(p.person.died)); }
/** The left and right ends of a bar with its fades. */
function barEnds(p: LanePeriod, { x1, x2 }: { x1: number; x2: number }): [ number, number ] {
   return [ x1 - (fadesStart(p) ? 20 : 0), Math.max(x2, x1 + 3) + (fadesEnd(p) ? 20 : 0) ];
}
/** The names a period can have, longest first: with what it was, alone, short. */
function namesOf({ person, period }: LanePeriod, locale: Locale): string[] {
   const name = txt(person.name, locale), suffix = txt(period.label, locale);
   return [ ...new Set([ suffix ? name + ' · ' + suffix : name, name, txt(person.short, locale) ].filter(Boolean)) ];
}
export interface LaneContent {
   region: Region; children: Region[]; periods: LanePeriod[]; kings: LanePeriod[];
   events: TimelineEvent[]; chapters: Chapter[]; groups: Group[];
}

/** The periods of a person on the years [from, to]. */
function periodsIn(person: Person, [ from, to ]: readonly [ number, number ]): LanePeriod[] {
   return person.periods.flatMap((period, index) => {
      const bounds = periodBounds(person, index);
      return bounds && bounds.lo <= to && bounds.hi >= from ? [ { lane: period.regions[0] ?? person.region ?? '', person, period, index,
         first: !index, last: index === person.periods.length - 1, bounds } ] : [];
   });
}
/** Whether the reader's lane filters let a person through. */
const shows = (lanes: ReadonlySet<LaneType>, person: Person) => lanes.has(person.scope === 'world' ? 'world' : 'people');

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
      if (!shows(options.lanes, person) || (!minor && person.importance === 'minor')) continue;
      for (const item of periodsIn(person, [ from, to ])) {
         const lane = byId.get(item.lane), { period } = item;
         const of = period.of && store.get(period.of);
         const king = period.role === 'reigned' && of && of.kind === 'group' && of.row.kind === 'kingdom' && of.row.scope === 'bible';
         if (lane) (king ? lane.kings : lane.periods).push(item);
      }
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
      if ((group.scope === 'world' ? world : group.kind === 'kingdom' || group.kind === 'empire') && range && range.lo <= to && range.hi >= from) {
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
/**
 * Height of the year strip over the first lane, with or without a selection: the year flag's row, one row kept for the
 * selection's exact years (`selectTicks`), the ordinary labels.
 */
export const HEADER = 58;

/** A label cut with "…" to fit `max` viewBox units (the `textWidth` estimate); '' when not even one letter fits. */
export function fitText(text: string, max: number, px = 11, weight = 400): string {
   if (textWidth(text, px, weight) <= max) return text;
   for (let n = text.length - 1; n > 0; n--) {
      const cut = text.slice(0, n).trimEnd() + '…';
      if (textWidth(cut, px, weight) <= max) return cut;
   }
   return '';
}

/** The eras' known years, for the era-weighted full view. */
export function regionEras(store: TimelineStore): EraSpan[] {
   return store.eras().flatMap(era => knownBounds(era.when) ?? []);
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
 * The ones to label first come first: birth, death, reigns, other periods. Rounded, no duplicates.
 */
export function selectedYears(entry: EntryRef | null | undefined): number[] {
   if (!entry) return [];
   const reign = (p: Period) => Number(p.role === 'reigned');
   const years = entry.kind === 'person' ? [ singleYear(entry.row.born), singleYear(entry.row.died),
      ...[ ...entry.row.periods ].sort((a, b) => reign(b) - reign(a))
         .flatMap(({ when }) => !when ? [] : isSpan(when) ? [ singleYear(when.from), singleYear(when.to) ] : [ singleYear(when) ]) ]
      : entry.kind === 'event' ? [ singleYear(entry.row.when) ]
      : entry.kind === 'chapter' ? [ singleYear(entry.row.written) ] : [];
   return [ ...new Set(years.filter((year): year is number => year !== null)) ];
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
 * How the axis is drawn: `unitsPerPx`, drawing units per screen pixel;
 * `scroll`, the chart scrolls inside a narrower screen (phones), where the holes between labels are filled
 * (`fillAxisHoles`); `repeat`, the era comes back every ERA_EVERY_PX (phones and touch screens, as Main's `every:
 * touch`; a wide mouse screen has it on the first label and next to C.E. only).
 */
export interface RegionAxisDrawing { unitsPerPx?: number; scroll?: boolean; repeat?: boolean }

/**
 * The year axis of the lanes and of the cursor strip (R-1): the shared ticks, busy years first, spaced with the era
 * placed as on the Main view at every width (`placeEraLabels`, design review N-1, R5-2): bare numbers, the era on the
 * first label, next to C.E., and with `repeat` again every ERA_EVERY_PX on screen. A selection does not change it:
 * `selectTicks` lays its years over it.
 */
export function regionTicks(scale: TimeScale, locale: Locale, notable?: readonly NotableYear[], { unitsPerPx = 1, scroll = false, repeat = false }: RegionAxisDrawing = {}): Tick[] {
   const ticks = scale.ticks(TICK_MIN_PX, locale, { notable });
   const era = { locale, nearCe: ERA_EVERY_PX * unitsPerPx, repeat: repeat ? ERA_EVERY_PX * unitsPerPx : undefined };
   const dressed = placeEraLabels(ticks, era);
   // The holes are filled around the labels as they are drawn (with their era), then the era is placed again.
   return scroll ? placeEraLabels(fillAxisHoles(dressed, scale, locale), era) : dressed;
}

/**
 * The axis with the selection's years laid over it, exact ("601", not "600"), the first ones first. A year the axis
 * already names only changes its look. The others go on the row kept for them (row 1), else on the row of the ordinary
 * labels, where those in the way are hidden while the selection lasts. A year with no room beside the others on either row
 * has its line in the lanes and no label. Next to C.E., and where the era repeats (phones, touch: it may be the only
 * label in view), a year also names its era if that takes no other label's room.
 */
export function selectTicks(rest: readonly Tick[], years: readonly number[], scale: TimeScale, locale: Locale, { unitsPerPx = 1, repeat = false }: RegionAxisDrawing = {}): Tick[] {
   let ticks: Tick[] = rest.map(tick => years.includes(tick.year) ? { ...tick, kind: 'selected' } : tick);
   const touch = (a: Tick, b: Tick) => !!a.label && !!b.label && (a.row ?? 0) === (b.row ?? 0) && boxesOverlap(labelBox(a), labelBox(b), TICK_LABEL_GAP);
   /** A year named on a row, and what that would cover: an ordinary label counts 1, a selected one, which stays, 99. */
   const named = (tick: Tick, row: number, era: boolean) => {
      const label = tickLabel(tick.year, locale, era || tick.year > 0);
      const next: Tick = { ...tick, row, label, anchor: tickAnchor(tick.x, textWidth(label, TICK_FONT, 700), scale.mainStart, scale.mainEnd) };
      return { next, under: ticks.reduce((n, other) => n + (other.year === tick.year || !touch(other, next) ? 0 : other.kind === 'selected' ? 99 : 1), 0) };
   };
   for (const year of years) {
      const x = scale.x(year);
      if (x === null || !scale.inMain(x) || ticks.some(tick => tick.year === year)) continue;
      const bare: Tick = { x, year, zone: 'main', kind: 'selected', label: '' };
      const [ best ] = [ 1, 0 ].map(row => named(bare, row, false)).sort((a, b) => a.under - b.under);
      const tick = best.under < 99 ? best.next : bare;
      ticks = [ ...ticks.map(other => touch(other, tick) ? { ...other, label: '' } : other), tick ];
   }
   // The eras after all the numbers (the years added are the last ticks).
   for (let i = rest.length; i < ticks.length; i++) {
      const tick = ticks[i], { next, under } = named(tick, tick.row ?? 0, true);
      if (tick.label && !under && (repeat || !ticks.some(other => other.label && other.label !== tickLabel(other.year, locale, false))
         || ticks.some(other => other.year > 0 && Math.abs(other.x - tick.x) < ERA_EVERY_PX * unitsPerPx))) ticks[i] = next;
   }
   return ticks;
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

/** The x of a year, clamped to the drawn window (an era-weighted full view has no x past 100 C.E.). */
export function yearX(scale: TimeScale, year: number): number {
   const [ from, to ] = drawnYears(scale);
   return scale.x(Math.max(from, Math.min(to, year)))!;
}

/** The pixels of a pair of known bounds, clamped to the window. */
export function pixelRange(scale: TimeScale, range: { lo: number; hi: number }) {
   return { x1: yearX(scale, range.lo), x2: yearX(scale, range.hi) };
}

/** The middle of a name `width` wide centred on x1–x2, kept inside the main zone. */
function centred(scale: TimeScale, { x1, x2 }: { x1: number; x2: number }, width: number): number {
   return Math.max(scale.mainStart + width / 2, Math.min(scale.mainEnd - width / 2, (x1 + x2) / 2));
}

/** A chapter or an event sits on its known year (the middle of its date); laneContents keeps only those inside. */
function markX(scale: TimeScale, when: When | null) {
   return yearX(scale, whenMid(when)!);
}

function summary(members: LaneContent[]) {
   const periods = members.flatMap(m => [ ...m.periods, ...m.kings ]);
   return { people: new Set(periods.map(p => p.person.id)).size, events: members.reduce((n, m) => n + m.events.length, 0) };
}

function compressed(members: LaneContent[], scale: TimeScale) {
   const cells = Array.from({ length: Math.ceil((scale.mainEnd - scale.mainStart) / 8) }, (_, index) => ({
      x: scale.mainStart + index * 8, people: [] as Person[], events: [] as TimelineEvent[], chapters: 0,
   }));
   const bin = (x: number) => Math.min(cells.length - 1, Math.max(0, Math.floor((x - scale.mainStart) / 8)));
   for (const lane of members) {
      for (const { person, bounds } of [ ...lane.kings, ...lane.periods ]) {
         const range = pixelRange(scale, bounds);
         for (let i = bin(range.x1); i <= bin(range.x2); i++) {
            if (!cells[i].people.includes(person)) cells[i].people.push(person);
         }
      }
      for (const event of lane.events) cells[bin(markX(scale, event.when))].events.push(event);
      for (const ch of lane.chapters) cells[bin(markX(scale, ch.written))].chapters++;
   }
   return { cells, ...summary(members) };
}

export interface PeriodMark extends LanePeriod {
   x1: number; x2: number; y: number; label: string; labelX: number; labelY: number; inside?: boolean;
   /** The name was added by a selection: it may lie over other marks, so it is drawn on a plate. */
   added?: boolean;
}
export interface Row {
   lane: LaneContent; y: number; height: number; strip?: ReturnType<typeof compressed>;
   groups: Array<{ group: Group; x1: number; x2: number; y: number; label: string }>;
   chapters: Array<{ chapter: Chapter; x: number; y: number; overflow?: boolean }>;
   books: Array<{ book: number; x: number; y: number; name: string }>;
   periods: PeriodMark[]; kings: PeriodMark[]; events: Array<{ event: TimelineEvent; x: number; y: number; label: string }>;
   /** The end of the kingdoms, the chapters and the kings' bars: a selected name goes under it. */
   top: number;
   /** The selected person's years on a strip (`selectFamily`). */
   underlines?: Array<{ x1: number; x2: number }>;
}
interface Connection { person: Person; index: number; fromX: number; fromY: number; toX: number; toY: number }

/**
 * Where an entry is drawn (viewBox x): the middle of a person's first bar, a king's reign or a selected person's first
 * underline, an event's diamond, a chapter's dot. Null when the entry has no mark in these lanes (outside the window,
 * filtered out, an event or a chapter in a collapsed lane).
 */
export function entryMarkX(families: readonly FamilyLayout[], id: string): number | null {
   for (const family of families) {
      for (const row of family.rows) {
         const bar = [ ...row.kings, ...row.periods ].find(p => p.person.id === id) ?? (family.selected === id && row.underlines?.[0]);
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
   /** The row that stands for each region: its own, else the one of the lane it is in (collapsed, or with nothing at rest). */
   rowOf: Map<string, Row>;
   /** The selected person, in the lanes that hold something of theirs (`selectFamily`). */
   selected?: string;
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
   const clusters: Array<{ book: number; x1: number; x2: number; n: number; overflow: boolean }> = [];
   const open = new Map<number, typeof clusters[number]>();
   for (const { chapter, x, overflow } of [ ...points ].sort((a, b) => a.x - b.x)) {
      const last = open.get(chapter.book);
      if (last && x - last.x2 < CLUSTER_GAP) {
         last.x2 = x;
         last.n++;
         last.overflow ||= !!overflow;
      } else {
         const cluster = { book: chapter.book, x1: x, x2: x, n: 1, overflow: !!overflow };
         clusters.push(cluster);
         open.set(chapter.book, cluster);
      }
   }
   const boxes = createLabelBoxes();
   return clusters.sort((a, b) => b.n - a.n || a.x1 - b.x1).flatMap(c => {
      const full = bookName(c.book, locale) ?? String(c.book), short = BOOK_ALIASES[c.book - 1]?.[locale][1] ?? full;
      const count = c.overflow ? ' · ' + c.n : '';
      for (const name of [ ...new Set(c.n > 5 || dots.r > 3 ? [ full, short ] : [ short ]) ].map(n => n + count)) {
         const width = textWidth(name);
         const x = centred(scale, c, width);
         if (width <= scale.mainEnd - scale.mainStart && boxes.fits(x - width / 2, y, width, 11, 8)) return [ { book: c.book, x, y: y + 10, name } ];
      }
      return [];
   });
}

function openRow(row: Row, scale: TimeScale, locale: Locale, dots: ReturnType<typeof chapterDotSize>, eventRowHeight: number,
   viewWidth: number, touch: boolean) {
   let y = row.y + 8;
   const lane = row.lane;
   const groupRows = createRowPacker();
   let used = 0;
   for (const group of lane.groups) {
      const { x1, x2 } = pixelRange(scale, groupBounds(group.when)!);
      const slot = groupRows.place(x1, x2, lane.groups.length);
      // The full name with its dates, the name, then the short name (design review M-7). A box under 24 units has no
      // label; its hover card names it.
      const name = txt(group.name, locale), date = bandDate(group, locale);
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

   row.top = y - 3;
   const labels = createRowPacker(), insideNames = createRowPacker();
   const kingLabelPitch = 15; // 11px names plus the two sides of the halo, including descenders.
   // The "Kings of …" gutter label sits on the kings row, never on the lane name's line (R2-10).
   if (lane.kings.length && y + 7 - row.y < 24) y += 14;
   if (lane.kings.length) row.top = y + 14;
   used = 0;
   for (const king of [...lane.kings].sort((a, b) => a.bounds.lo - b.bounds.lo)) {
      const { x1, x2 } = pixelRange(scale, king.bounds);
      // In its kingdom's row a king needs no "(king of Judah)": the short name, full in the title (design review M-11).
      const name = txt(king.person.short ?? king.person.name, locale), width = textWidth(name);
      const inside = width + 6 < x2 - x1 && insideNames.place(x1 + 3, x1 + 3 + width, 1, 8) === 0;
      // A name inside its bar starts at the bar; one below is centred under it (labelX is then the centre, R2-16).
      const labelX = inside ? x1 + 3 : centred(scale, { x1, x2 }, width);
      // Keep eight units between king names, including room for their 3px halos.
      const slot = inside ? 0 : labels.place(labelX - width / 2, labelX + width / 2, 3, 8);
      row.kings.push({ ...king, x1, x2, y: y + 7, label: slot < 0 ? '' : name, labelX, labelY: y + (inside ? 11 : 26 + slot * kingLabelPitch), inside });
      if (!inside) used = Math.max(used, slot + 1);
   }
   if (lane.kings.length) y += 22 + used * kingLabelPitch;

   const ordered = [...lane.periods].sort((a, b) => importanceRank[a.person.importance] - importanceRank[b.person.importance] || a.bounds.lo - b.bounds.lo);
   // Only a row that actually places a name above a bar needs the taller pitch.
   const peopleRows = createRowPacker();
   const besidePitch = 13, abovePitch = 26;
   const pitches: number[] = [];
   const besideLabels = new Set<number>();
   // In the touch layout, reserve one row of extra headroom for the highest-priority names.
   // Other names fit beside their bars or are available by tapping them.
   let wrapped: number | undefined;
   const canWrap = (slot: number) => wrapped === undefined || wrapped === slot;
   const placed: Array<{ mark: PeriodMark; slot: number; above: boolean }> = [];
   for (const item of ordered) {
      const range = pixelRange(scale, item.bounds), { x1 } = range, names = namesOf(item, locale);
      const [ left, right ] = barEnds(item, range), after = right + 5;
      const candidates = [
         ...names.map(label => ({ label, labelX: after, above: false })),
         ...names.map(label => ({ label, labelX: x1 + 4, above: true })),
         { label: '', labelX: after, above: false },
      ];
      for (const { label, labelX, above } of candidates) {
         // Every name has the room it needs in bold, so selecting it touches nothing. At the end of the axis the margin of the
         // drawing takes what bold adds.
         const end = labelX + textWidth(label, 11, 700);
         if (label && (labelX + textWidth(label, 11, 500) > scale.mainEnd || end > viewWidth)) continue;
         const slot = peopleRows.place(left, Math.max(after, end), 10, 2, touch && above ? canWrap : undefined);
         if (slot < 0) continue;
         pitches[slot] = Math.max(pitches[slot] ?? besidePitch, above ? abovePitch : besidePitch);
         if (above) wrapped ??= slot;
         else if (label) besideLabels.add(slot);
         placed.push({ mark: { ...item, ...range, y: 0, label, labelX, labelY: 0 }, slot, above });
         break;
      }
   }
   const tops = pitches.map((pitch, i) => {
      // A wrapped row's beside-label baseline is just 11 units from the next ordinary one.
      // Keep that pair distinct without adding height to rows that already have clearance.
      const close = pitch === abovePitch && pitches[i + 1] === besidePitch && besideLabels.has(i) && besideLabels.has(i + 1);
      const top = y;
      y += pitch + (close ? 4 : 0);
      return top;
   });
   for (const { mark, slot, above } of placed) {
      mark.y = tops[slot] + (pitches[slot] === abovePitch ? 20 : 5);
      mark.labelY = mark.y + (above ? -8 : 4);
      row.periods.push(mark);
   }
   if (placed.length) y += 8;

   const eventRows = createRowPacker();
   used = 0;
   for (const event of [...lane.events].sort(byWeight)) {
      const x = markX(scale, event.when);
      // The title, or the short name of a text where the title has no room, or the mark alone.
      let slot = -1, label = '';
      for (const name of new Set([ txt(event.title, locale), txt(event.short, locale) ].filter(Boolean))) {
         const right = x + 7 + textWidth(name);
         if (slot < 0 && right < viewWidth && (slot = eventRows.place(x - 4, right, 3, 2)) >= 0) label = name;
      }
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
   touch: boolean;
}

/** Where everything in the lanes is drawn. It takes no selection: `selectFamily` lays one over it. */
export function chartLayout(contents: LaneContent[], scale: TimeScale, collapsed: ReadonlySet<string>,
   locale: Locale, { chartWidth, viewWidth = VIEW_WIDTH, touch }: ChartGeometry): FamilyLayout[] {
   const byId = new Map(contents.map(lane => [ lane.region.id, lane ]));
   const families: FamilyLayout[] = [];
   const dots = chapterDotSize(scale.invert(scale.mainEnd)! - scale.invert(scale.mainStart)!);
   // Keep the 13-unit event rows at least 13 CSS pixels tall on narrow charts. In scroll mode the host is drawn at
   // VIEW_WIDTH, and a narrower box lays the drawing out at its own width (font-aware layout), so this is 13 there.
   const eventRowHeight = 13 * Math.max(1, viewWidth / chartWidth);
   // 44 CSS px (the shared --tap-min), expressed in viewBox units for a scaled host.
   const collapsedHeight = touch ? 44 * Math.max(1, viewWidth / chartWidth) : 36;
   const marks = new Map<Person, Placed>();
   let top = 0;
   function descendants(lane: LaneContent): LaneContent[] {
      return [ lane, ...lane.children.flatMap(r => descendants(byId.get(r.id)!)) ];
   }
   for (const root of contents.filter(l => !l.region.parent)) {
      const members = descendants(root);
      if (!members.some(hasContent)) continue;
      const header = families.length ? 0 : HEADER;
      const family: FamilyLayout = { region: root.region, rows: [], rowOf: new Map(), connections: [], height: header, header, top, eventRowHeight, ...summary(members) };
      function add(lane: LaneContent, subtree: LaneContent[]) {
         if (!subtree.some(hasContent)) return;
         const row: Row = { lane, y: family.height, height: collapsedHeight, groups: [], events: [], chapters: [], books: [], periods: [], kings: [], top: 0 };
         if (collapsed.has(lane.region.id)) row.strip = compressed(subtree, scale);
         else openRow(row, scale, locale, dots, eventRowHeight, viewWidth, touch);
         family.rows.push(row);
         family.height += row.height;
         // Drawn child lanes come after this one and take their own.
         for (const { region } of subtree) family.rowOf.set(region.id, row);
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
   for (const family of families) for (const [ person, periods ] of marks) family.connections.push(...linesThrough(family, person, periods));
   return families;
}

type Placed = Map<number, { mark: PeriodMark; family: FamilyLayout; region: Region }>;
/** The lines between a person's lanes that cross a family. Each SVG clips the same curve in its own coordinates. */
function linesThrough(family: FamilyLayout, person: Person, periods: Placed): Connection[] {
   return [ ...periods ].flatMap(([ index, end ]) => {
      const start = periods.get(index - 1);
      if (!start || start.region.id === end.region.id) return [];
      const fromY = start.family.top + start.mark.y, toY = end.family.top + end.mark.y;
      if (family.top > Math.max(fromY, toY) || family.top + family.height < Math.min(fromY, toY)) return [];
      // A later period that starts before the earlier one ends still curves forward (R2-17).
      return [ { person, index, fromX: start.mark.x2, toX: Math.max(end.mark.x1, start.mark.x2 + 6), fromY: fromY - family.top, toY: toY - family.top } ];
   });
}

/** [ left, right, top, bottom ] in a lane's drawing. */
type Box = readonly [ number, number, number, number ];
/** What a mark covers: its bar with the fades, or its diamond, and its name (a box nothing touches if it has none). */
function boxesOf(mark: PeriodMark | Row['events'][number]): [ bar: Box, name: Box ] {
   const { y, label } = mark, width = textWidth(label, 11, 700);
   const [ x1, x2 ] = 'event' in mark ? [ mark.x - 4, mark.x + 4 ] : barEnds(mark, mark);
   // Only a king's name under its bar is centred: `labelX` is its middle.
   const [ x, base ] = 'event' in mark ? [ mark.x + 7, y + 4 ] : [ mark.labelX - (mark.inside === false ? width / 2 : 0), mark.labelY ];
   return [ [ x1, x2, y - 4, y + 4 ], [ x, x + width, base - 9, label ? base + 2 : 0 ] ];
}
const cross = (a: Box, b: Box) => a[0] < b[1] + 2 && b[0] < a[1] + 2 && a[2] < b[3] && b[2] < a[3];

/**
 * A lane with a person's periods selected: nothing moves. A bar with a name keeps it. A bar without one gets it beside,
 * above or under it; a period without a bar gets both on a row of the lane with room for them, else anywhere from the
 * lane's bottom up. With no free room the name lies over the fewest marks, on its plate, and the names it touches are
 * hidden meanwhile; never over another mark of the person, and only if they have no name in the lane yet. Someone who has
 * one gets the bar alone where only that has room.
 */
function selectRow(row: Row, items: readonly LanePeriod[], scale: TimeScale, locale: Locale): Row {
   if (row.strip) return { ...row, underlines: items.map(({ bounds }) => pixelRange(scale, bounds)) };
   let { kings, periods, events } = row;
   const bottom = row.y + row.height, rows = new Set(periods.map(p => p.y));
   for (let y = bottom - 8; y > row.top + 4; y--) rows.add(y);
   for (const item of items) {
      const own = [ ...kings, ...periods ].filter(p => p.person === item.person), rest = own.find(p => p.index === item.index);
      if (rest?.label) continue;
      const king = rest?.inside === false, range = pixelRange(scale, item.bounds), [ left, right ] = barEnds(item, range);
      const others = [ ...kings, ...periods, ...events ].filter(mark => mark !== rest).map(mark => ({ mark, boxes: boxesOf(mark) }));
      const named = own.some(p => p.label), names = namesOf(item, locale).slice(king ? -1 : 0);
      let best: { mark: PeriodMark; touches(box: Box): boolean; under: number } | undefined;
      search: for (const labels of named && !rest ? [ names, [ '' ] ] : [ names ]) for (const y of rest ? [ rest.y ] : rows) for (const label of labels) {
         const width = textWidth(label, 11, 700), middle = centred(scale, range, width) - width / 2;
         // A king's name goes on the rows of the kings' names. The last place of the others is on their own bar, if that is
         // long enough: it may fill the window.
         for (const [ x, labelY ] of king ? [ 19, 34, 49 ].map(down => [ middle, y + down ]) : [ [ right + 5, y + 4 ], [ range.x1 + 4, y - 8 ],
            [ left - 5 - width, y + 4 ], [ middle, y + 17 ], [ width + 16 < range.x2 - range.x1 ? range.x1 + 8 : -1, y + 4 ] ]) {
            if (x < scale.mainStart || x + width > scale.mainEnd || labelY - 9 < row.top || labelY + 2 > bottom) continue;
            const name: Box = [ x, x + width, labelY - 9, label ? labelY + 2 : 0 ], bar: Box = rest ? name : [ left, right, y - 4, y + 4 ];
            const touches = (box: Box) => cross(box, name) || cross(box, bar);
            const hit = others.filter(({ boxes }) => boxes.some(touches));
            if (hit.some(({ mark }) => own.includes(mark as PeriodMark)) || best && best.under <= hit.length) continue;
            best = { touches, under: hit.length,
               mark: { ...item, ...rest, ...range, y, label, labelX: king ? x + width / 2 : x, labelY, added: !!label } };
            if (!hit.length) break search;
         }
      }
      if (!best || best.under && named) continue;
      const { mark, touches } = best;
      const settle = <T extends PeriodMark | Row['events'][number]>(marks: T[]) => marks.map(m => touches(boxesOf(m)[1]) ? { ...m, label: '' } : m);
      kings = settle(kings).map(k => k === rest ? mark : k);
      periods = [ ...settle(periods.filter(p => p !== rest)), ...king ? [] : [ mark ] ];
      events = settle(events);
   }
   return { ...row, kings, periods, events };
}

/**
 * A family with a person selected: a new object when it holds something of theirs (a period in the window, a chapter they
 * wrote, a line between two of their lanes), else the same one, which is then not drawn again.
 */
export function selectFamily(family: FamilyLayout, person: Person, scale: TimeScale, locale: Locale, lanes: ReadonlySet<LaneType>): FamilyLayout {
   const periods = shows(lanes, person) ? periodsIn(person, drawnYears(scale)) : [];
   const rows = family.rows.map(row => {
      const items = periods.filter(p => family.rowOf.get(p.lane) === row);
      return items.length ? selectRow(row, items, scale, locale) : row;
   });
   return rows.some((row, i) => row !== family.rows[i] || row.chapters.some(({ chapter }) => chapter.writers.includes(person.id)))
      || family.connections.some(c => c.person === person) ? { ...family, selected: person.id, rows } : family;
}

/** The families with a person selected (`selectFamily`), and the lines to their periods that the lanes leave out at rest. */
export function selectFamilies(families: readonly FamilyLayout[], person: Person, scale: TimeScale, locale: Locale, lanes: ReadonlySet<LaneType>): FamilyLayout[] {
   const lit = families.map(family => selectFamily(family, person, scale, locale, lanes)), placed: Placed = new Map();
   for (const family of lit) for (const row of family.rows) for (const mark of [ ...row.periods, ...row.kings ]) {
      if (mark.person === person) placed.set(mark.index, { mark, family, region: row.lane.region });
   }
   return lit.map(family => {
      const lines = linesThrough(family, person, placed), others = family.connections.filter(c => c.person !== person);
      return others.length + lines.length === family.connections.length ? family : { ...family, selected: person.id, connections: [ ...others, ...lines ] };
   });
}

/** Height budget for the lanes a phone opens by default (PM ruling 2026-12-06), in viewBox units (px in scroll mode). */
export const PHONE_OPEN_BUDGET = 1200;

/**
 * Phones: the lanes that start collapsed when the window or the data changes. Top-level lanes that pass the
 * event-or-chapter rule (`defaultCollapsed`) are ranked by the Bible's events + chapters in the window, then by those of
 * the world, most first, ties in lane order, and opened in that order while the whole chart stays within `budget`; the
 * first-ranked lane always opens.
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
   const open = new Map(chartLayout(contents, scale, rule, locale, geometry).map(f => [ f.region.id, f.height ]));
   const shut = new Map(chartLayout(contents, scale, collapsed, locale, geometry).map(f => [ f.region.id, f.height ]));
   const byId = new Map(contents.map(lane => [ lane.region.id, lane ]));
   const marks = (lane: LaneContent, scope: string): number => lane.events.filter(e => e.scope === scope).length + (scope === 'bible' ? lane.chapters.length : 0)
      + lane.children.reduce((n, child) => n + (byId.has(child.id) ? marks(byId.get(child.id)!, scope) : 0), 0);
   const ranked = roots.map((lane, index) => ({ id: lane.region.id, bible: marks(lane, 'bible'), world: marks(lane, 'world'), index }))
      .filter(lane => !rule.has(lane.id) && open.has(lane.id))
      .sort((a, b) => b.bible - a.bible || b.world - a.world || a.index - b.index);
   let height = [...shut.values()].reduce((sum, h) => sum + h, 0);
   for (const [ i, { id } ] of ranked.entries()) {
      const next = height - shut.get(id)! + open.get(id)!;
      if (i > 0 && next > budget) break;
      collapsed.delete(id);
      height = next;
   }
   return collapsed;
}
