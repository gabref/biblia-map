import { onLink, parseLocation } from '../routing/routes';
import type { EntryRef, TimelineStore } from './data/store';
import { activityBounds, knownBounds } from './format/bounds';
import { clampWindow, LAST_YEAR, WINDOW_BOUNDS } from './scale/windows';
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
export function showsPeriodOf(shown: TimelineStore): void { store = shown; }
/** The period of the view the reader left last: for the way back from a page that has none. */
let last: Period = { win: null, year: null };
/** The year handed over without a period: while the reader leaves it there, it does not become one. */
let given: number | null = null;

const holds = ([ lo, hi ]: Years, year: number) => lo <= year && year <= hi;
/** As many years around this one: null when that is every year there is. */
const around = (year: number, span: number) => clampWindow(year - span / 2, year + span / 2, [ WINDOW_BOUNDS[0], LAST_YEAR ]);

/** The years an entry is on the charts for, one range per mark: a prophecy has the day it was given and each fulfilment. */
function datesOf(entry: EntryRef): Years[] {
   const { row } = entry;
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
   const picked = view === 'spiral' ? find(q.get('era')) : own && year === null ? find(q.get('journey')) : null;
   const dates = picked && datesOf(picked)[0];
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
   const here = new URL(window.location.href), from = viewOf(here), to = viewOf(target), q = target.searchParams;
   if (from) last = periodOf(here, from);
   if (!to || q.has('win') || q.has('era')) return null;
   const id = q.get('sel') ?? q.get('pin')?.split(',').at(-1) ?? q.get('journey') ?? q.get('pick')?.split(':')[1];
   // From another page, a link to one entry opens as it always did; in the same view, a year is the one on screen.
   if (from ? from === to && q.has('year') : id || q.has('year') || q.has('line') || q.has('mode')) return null;
   let { win, year } = last;
   if (q.has('year')) {
      year = parseYear(q.get('year'));
      if (!win || year === null || !holds(win, year)) return null;
   } else if (id) {
      const entry = find(id);
      if (!entry) return null;
      const dates = datesOf(entry), inside = dates.find(([ lo, hi ]) => !win || (lo <= win[1] && hi >= win[0]));
      const shown = inside ?? dates[0];
      // The entry the link opens is on screen: the period slides to it, and so does the year.
      if (win && shown && !inside) win = around((shown[0] + shown[1]) / 2, win[1] - win[0]);
      if (year !== null && shown && !holds(shown, year)) year = Math.max(shown[0], win?.[0] ?? shown[0]);
   }
   given = win ? null : year;
   if (!win && year === null) return null;
   if (win) q.set('win', formatWindow(win)!);
   if (year !== null) q.set('year', String(year));
   return target.pathname + target.search + target.hash;
}
onLink(withPeriod);
