import { NAVIGATE_EVENT, onLink, parseLocation } from '../routing/routes';
import type { EntryRef, TimelineStore } from './data/store';
import { activityBounds, knownBounds } from './format/bounds';
import { isSpan, whenBounds } from './format/dates';
import { clampWindow, LAST_YEAR, openingYear, SKIPPED_ERA, SKIPPED_YEARS, WINDOW_BOUNDS } from './scale/windows';
import { formatWindow, parseWindow, parseYear } from './urlState';

/**
 * One period for every timeline view (owner 2026-12-23): the years on screen stay on screen in the next view. The
 * address holds them, `win` for the period and `year` for the views with a year of their own, and a link to a view gets
 * them when it is followed (`navigate`), so no link has to know them. Going back and forward stays plain history.
 */
type Years = [ lo: number, hi: number ];
interface Period { win: Years | null; year: number | null }

/** The period a single year stands for, in the views that show a stretch of time. */
const AROUND_A_YEAR = 200;

let store: TimelineStore | null = null;
/** The data on screen, where the dates of eras, journeys and linked entries come from. */
export function showsPeriodOf(shown: TimelineStore): void {
   store = shown;
   remember();
}
/** The address of the view the reader saw last: its period is for the way back from a page that has none. */
let last: URL | null = null;
function remember(): void {
   const here = new URL(window.location.href);
   if (viewOf(here)) last = here;
}
/** The year handed over without a period: while the reader leaves it there, it does not become one. */
let given: number | null = null;

const holds = ([ lo, hi ]: Years, year: number) => lo <= year && year <= hi;
/** As many years around this one: null when that is every year there is. */
const around = (year: number, span: number) => clampWindow(year - span / 2, year + span / 2, [ WINDOW_BOUNDS[0], LAST_YEAR ]);

/**
 * The years an entry is on the charts for, one range per mark: a prophecy has the day it was given and each fulfilment.
 * What stays there (a city, a state, a border) has no end when none is known, and a place of world history has the years
 * the data tells of it.
 */
function datesOf(entry: EntryRef): Years[] {
   const { row } = entry;
   const span = (lo: number | null, hi: number | null): Years[] =>
      lo === null && hi === null ? [] : [ [ lo ?? -Infinity, hi ?? Infinity ] ];
   if (entry.kind === 'place' && entry.row.known) return span(...entry.row.known);
   if ((entry.kind === 'place' || entry.kind === 'group' || entry.kind === 'territory') && entry.row.when && isSpan(entry.row.when)) {
      const { lo, hi } = whenBounds(entry.row.when);
      return span(lo, hi);
   }
   const dates = entry.kind === 'person' ? [ activityBounds(entry.row) ]
      : (entry.kind === 'prophecy' ? [ entry.row.spoken, ...entry.row.fulfilments.map(f => f.when) ]
         : [ 'written' in row ? row.written : 'when' in row ? row.when : null ]).map(knownBounds);
   return dates.flatMap(date => date ? [ [ date.lo, date.hi ] as Years ] : []);
}
function find(id: string | null | undefined): EntryRef | null {
   const entry = id && store?.get(id);
   if (entry || !id) return entry || null;
   // The spiral links to prophecies it has not loaded: their chapter gives the date.
   const row = store?.chapters().find(chapter => chapter.prophecies.includes(id));
   return row ? { kind: 'chapter', row } : null;
}

const viewOf = (url: URL) => {
   const { route } = parseLocation(url);
   return route.name === 'timeline' ? route.view : null;
};

/** What a view shows: its period or, on the map and in a convergence, the year the reader set and the years around it. */
function periodOf(url: URL, view: string): Period {
   const q = url.searchParams;
   let win = parseWindow(q.get('win')), year = parseYear(q.get('year'));
   const own = view === 'map' || q.get('mode') === 'conv';
   const era = view === 'spiral' ? find(q.get('era')) : null;
   const picked = era?.kind === 'event' && era.row.kind === 'era' ? era : own && year === null ? find(q.get('journey')) : null;
   const dates = view === 'spiral' && q.get('era') === SKIPPED_ERA ? [ ...SKIPPED_YEARS ] as Years : picked && datesOf(picked)[0];
   if (dates && view === 'spiral') win = dates;
   else if (dates) [ year ] = dates;
   if (year !== null && !(win && holds(win, year))) {
      if (!own) year = win ? null : year;
      else if (win || year !== given) win = around(year, win ? win[1] - win[0] : AROUND_A_YEAR);
   }
   return { win, year };
}

/** The address of a followed link with the period in it, or null to leave the link as it is. */
function withPeriod(target: URL): string | null {
   remember();
   const from = viewOf(new URL(window.location.href)), to = viewOf(target), q = target.searchParams;
   if (!last || !to || q.has('win') || q.has('era')) return null;
   const id = q.get('sel') ?? q.get('pin')?.split(',').at(-1) ?? q.get('journey') ?? q.get('pick')?.split(':')[1];
   // From another page, a link to one entry opens as it always did; in the same view, a year is the one on screen.
   if (from ? from === to && q.has('year') : id || q.has('year') || q.has('line') || q.has('mode')) return null;
   let { win, year } = periodOf(last, viewOf(last)!);
   if (q.has('year')) {
      year = parseYear(q.get('year'));
      if (!win || year === null || !holds(win, year)) return null;
   } else if (id) {
      const entry = find(id);
      if (!entry) return null;
      const dates = datesOf(entry), inside = dates.find(([ lo, hi ]) => !win || (lo <= win[1] && hi >= win[0]));
      const shown = inside ?? dates[0];
      // The entry the link opens is on screen: the period slides to it, and so does the year. A side with no end is no
      // middle: the other one, when the entry begins or ends, stands for it.
      const known = shown?.filter(Number.isFinite);
      if (win && known && !inside) win = around((known[0] + known.at(-1)!) / 2, win[1] - win[0]);
      // The map opens on a year of its own: it has to be one in which the place is there.
      if (shown && !holds(shown, year ?? (to === 'map' && q.has('pick') ? openingYear(win) : shown[0]))) {
         year = Math.max(shown[0], win?.[0] ?? shown[0]);
         if (!Number.isFinite(year)) year = shown[1];
      }
   }
   given = win ? null : year;
   if (!win && year === null) return null;
   if (win) q.set('win', formatWindow(win)!);
   if (year !== null) q.set('year', String(year));
   return target.pathname + target.search + target.hash;
}
onLink(withPeriod);
// A period chosen, ended or left with the browser's own buttons counts too: none of these follow a link.
window.addEventListener(NAVIGATE_EVENT, remember);
window.addEventListener('popstate', remember);
