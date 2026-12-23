import { Fragment, useState } from 'react';
import { ErrorState } from '../../../components/ErrorState';
import { useFormat, useLocale, useT, type Locale } from '../../../i18n';
import { AppLink } from '../../../routing/AppLink';
import type { RouteParams } from '../../../routing/routes';
import type { Journey, Leg, Person, Territory, TravelBy } from '../../../timeline/contract';
import type { EntryRef, TimelineStore } from '../../../timeline/data/store';
import { paletteVar } from '../../../timeline/format/colors';
import { formatRange, formatYear, whenBounds, whenSources } from '../../../timeline/format/dates';
import { entryName } from '../../../timeline/format/entries';
import { newSources } from '../../../timeline/format/sources';
import { txt } from '../../../timeline/format/text';
import { verseRangeHref, verseRangeJwHref, verseRangeLabel } from '../../../timeline/format/verses';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { opensOnEntry } from '../../../timeline/ui/entryLanding';
import { EntryCard } from '../../../timeline/ui/EntryCard';
import { EntrySources } from '../../../timeline/ui/EntrySources';
import { SuggestCorrection } from '../../../timeline/ui/SuggestCorrection';
import { PassagesPanel } from '../../../timeline/ui/PassagesPanel';
import { ResearchCards } from '../../../timeline/ui/ResearchCards';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { countPeriodMoves, covers, eventsNear, happens, isUncertain, legStyle, placeState, whereIs, type sceneAt, type MapPick } from './mapData';
import { formatMapDate } from './mapDates';
import { useResolvedEntry } from '../../../timeline/data/hooks';

interface Context { year: number; store: TimelineStore; params: RouteParams }
type Picked = Extract<EntryRef, { kind: MapPick['kind'] }>;
function nameOf(id: string, store: TimelineStore, locale: Locale): string {
   const entry = store.get(id);
   return entry ? entryName(entry, store, locale) : '';
}

export function ScenePanels({ year, store, scene, selected, onSelect, onPick, showPeople, detailed, onShowAll, allShown }: Context & {
   scene: ReturnType<typeof sceneAt>; selected: Person | null; onSelect(id: string): void; onPick(p: MapPick): void;
   showPeople: boolean; detailed: boolean;
   /** Narrow pages: the empty scene says so in one sentence, with this way out when the people filter is not "All" (design 1.10). */
   onShowAll?: (() => void) | null;
   /** Everyone is shown already: the empty scene does not suggest "All" (design r1 m-4). */
   allShown?: boolean;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const events = eventsNear(store.events().filter(e => detailed || e.importance !== 'minor'), year);
   const regions = store.core().regions;
   return <div className="map-scene-panels">
      {showPeople && <section className="map-panel"><h2>{t('timeline.map.onScene', { year: formatYear(year, locale) })}</h2>
         {/* An empty scene says so once, in the sentence below (design r1 m-4). */}
         {scene.length > 0 && <small>{t('timeline.map.hereCount', { count: scene.length })}</small>}
         {regions.filter(r => r.parent === null).map(top => {
            const local = scene.filter(p => regions.find(r => r.id === p.region)?.top === top.id);
            return local.length > 0 && <div key={top.id}><button className="map-region-name" onClick={() => onPick({ kind: 'region', id: top.id })}>{txt(top.name, locale)}</button>
               <div className="map-chips">{local.map(({ person, location }) => <button key={person.id} aria-pressed={selected?.id === person.id}
                  onClick={() => onSelect(person.id)}><i className="map-dot" style={{ background: paletteVar(person.color) }} />{txt(person.name, locale)}
                  {location.id !== top.id && <small>{txt(location.name, locale)}</small>}</button>)}</div></div>;
         })}
         {!scene.length && (onShowAll === undefined ? <p>{t(allShown ? 'timeline.map.sceneEmpty' : 'timeline.map.hereEmpty')}</p> : <div className="map-empty">
            <p>{t('timeline.map.sceneEmpty')}</p>
            {onShowAll && <button onClick={onShowAll}>{t('timeline.map.picker.reset')}</button>}
         </div>)}
      </section>}
      <section className="map-panel"><h2>{t('timeline.map.events')}</h2>
         {events.map(e => <div className="map-row" key={e.id}><strong>{txt(e.title, locale)}</strong> {formatMapDate(e.when, locale)}
            <small>{e.regions.map(id => nameOf(id, store, locale)).join(', ')} {happens(e.when, year) && <b>{t('timeline.map.now')}</b>}</small>
            <ReviewMark review={e.review} /><UnverifiedLinksNote count={e.unverifiedLinks} /></div>)}
         {!events.length && <p>{t('timeline.map.noEvents')}</p>}
      </section>
   </div>;
}
/** What the picked entry is in the year. A place of world history the data tells nothing of in those years says so. */
function pickStatus(entry: Picked, year: number) {
   return entry.kind === 'place' ? placeState(entry.row, year) ?? 'untold'
      : entry.kind === 'territory' ? covers(entry.row.when, year) ? 'active' : 'inactive' : null;
}
export function PickPanel({ entry, year, params, store, divisions, onDivisions, onClose }: Context & {
   entry: Picked; divisions: Territory | null; onDivisions(territory: Territory): void; onClose(): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const { row } = entry;
   const place = entry.kind === 'place' ? entry.row : null, territory = entry.kind === 'territory' ? entry.row : null;
   const status = pickStatus(entry, year), told = place?.known;
   const color = 'color' in row ? paletteVar(row.color) : 'var(--ink-2)';
   const uncertain = (place || territory) && isUncertain(row.confidence);
   const region = place?.region ?? (entry.kind === 'region' ? entry.row.parent : null);
   const ended = place?.ended;
   const endEvent = useResolvedEntry(store, ended && 'event' in ended ? ended.event : null);
   return <section className="map-panel tl-card-panel">
      <header><span className="eyebrow">{t(`timeline.map.pick.${entry.kind}`)}</span><button onClick={onClose}>{t('timeline.entry.close')}</button></header>
      <h2><i className="map-swatch" style={{ color, background: status === 'gone' ? 'transparent' : `color-mix(in oklab, ${color} 35%, transparent)`, borderStyle: uncertain ? 'dashed' : 'solid' }} />
         {txt(row.name, locale)}</h2><ReviewMark review={row.review} /><UnverifiedLinksNote count={row.unverifiedLinks} />
      {status && <p className="map-status">{t(`timeline.map.status.${status}`, { year: formatYear(year, locale) })}</p>}
      {place && uncertain && <p>{t('timeline.map.positionUncertain')}</p>}
      <dl>{told ? <><dt>{t('timeline.map.told')}</dt><dd>{told[0] !== null && told[1] === null
         ? t('timeline.main.from', { date: formatYear(told[0], locale) }) : formatRange(...told, locale)}</dd></>
         : 'when' in row && <><dt>{t('timeline.entry.when')}</dt><dd>{formatMapDate(row.when, locale)}</dd></>}
         {region && <><dt>{t('timeline.kind.region')}</dt><dd>{nameOf(region, store, locale)}</dd></>}
         {territory && <><dt>{t('timeline.kind.group')}</dt><dd>{nameOf(territory.group, store, locale)}</dd></>}
         {place?.today && <><dt>{t('timeline.entry.today')}</dt><dd>{[ txt(place.today.name, locale), place.today.state && t(`timeline.map.today.${place.today.state}`) ].filter(Boolean).join(' · ') || t('timeline.map.unknown')}</dd></>}
         {ended && <><dt>{t('timeline.map.ended')}</dt><dd>{endEvent.status === 'error'
            ? <ErrorState title={t('timeline.error.title')} error={endEvent.error} onRetry={endEvent.retry} /> : 'text' in ended ? txt(ended.text, locale)
            : endEvent.entry ? entryName(endEvent.entry, store, locale) : t(endEvent.status === 'loading' ? 'timeline.loading' : 'timeline.notShown')}</dd></>}
      </dl>
      {territory && territory.divisions.length > 0 && <><h3>{t('timeline.map.divisions')}</h3>
         <div className="map-chips">{territory.divisions.map(id => <span className="tl-badge" key={id}>{nameOf(id, store, locale)}</span>)}</div>
         <button onClick={() => onDivisions(territory)}>{t(divisions?.id === row.id ? 'timeline.map.backToMap' : 'timeline.map.showDivisions')}</button></>}
      <Disclosure label={t('timeline.entry.sources')} defaultOpen={opensOnEntry()}><EntryCard entry={entry} store={store} params={params} headingLevel={3} suggest={false} /></Disclosure>
      {territory && <PassagesPanel store={store} params={params} id={territory.group} isPerson={false} />}
      {store.researchIndex() && <ResearchCards store={store} params={params} id={row.id} />}
      <SuggestCorrection params={params} />
   </section>;
}
export function TerritoryPanel({ year, store, pick, onPick }: Context & { pick: MapPick | null; onPick(p: MapPick): void }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const [ all, setAll ] = useState(false);
   const territories = store.territories();
   return <section className="map-panel"><h2>{t('timeline.map.powers')}</h2>
      {territories.filter(row => all || covers(row.when, year)).map(row => <button className="map-row" key={row.id}
         aria-current={row.id === pick?.id ? 'true' : undefined} onClick={() => onPick({ kind: 'territory', id: row.id })}>
         <i className="map-dot" style={{ background: paletteVar(row.color) }} /><strong>{txt(row.name, locale)}</strong>
         {row.divisions.length > 0 && <small>{t('timeline.map.crumb.count', { count: row.divisions.length })}</small>}
         <small>{formatMapDate(row.when, locale)}</small></button>)}
      <button aria-expanded={all} onClick={() => setAll(!all)}>{all ? '▾ ' : '▸ '}{t(all ? 'timeline.map.powersYear' : 'timeline.map.powersAll', { count: territories.length })}</button>
   </section>;
}

export const journeyColors = [ 'letters', 'history', 'revelation', 'law', 'poetry', 'ink' ] as const;
export type JourneyColor = typeof journeyColors[number];
export function journeyColor(color: JourneyColor): string { return color === 'ink' ? 'var(--ink)' : `var(--canon-${color})`; }

function LegDetails({ leg, store, params }: { leg: Leg; store: TimelineStore; params: RouteParams }): React.ReactElement {
   const t = useT(), locale = useLocale(), { formatNumber } = useFormat();
   return <div className="map-leg-details"><strong>{t('timeline.map.leg', { from: nameOf(leg.from, store, locale), to: nameOf(leg.to, store, locale) })}</strong>
      <dl><dt>{t('timeline.map.travel')}</dt><dd>{t(`timeline.map.by.${leg.by}`)}</dd>
         <dt>{t('timeline.map.length')}</dt><dd>{leg.distanceKm === null ? t('timeline.map.unknown') : t('timeline.map.distance', { km: formatNumber(leg.distanceKm) })}</dd>
         <dt>{t('timeline.map.duration')}</dt><dd>{leg.days === null ? t('timeline.map.unknown') : t('timeline.map.days', { count: leg.days })}</dd>
      </dl>{leg.label && <p>{txt(leg.label, locale)}</p>}
      {leg.refs.map((ref, i) => {
         const jw = verseRangeJwHref(ref, params.lang ?? locale);
         return <p key={i}>{verseRangeLabel(ref, locale)} · <AppLink href={verseRangeHref(ref, params)}>{t('timeline.map.readHere')}</AppLink>
            {jw && <> · <a href={jw} target="_blank" rel="noreferrer">{t('timeline.passages.jw')}</a></>}</p>;
      })}
   </div>;
}
type RouteProps = Context & {
   person: Person; journey: Journey | null; onJourney(j: Journey | null): void;
   leg: number | null; onLeg(i: number | null): void; all: boolean; onAll(): void;
   stops: boolean; onStops(value: boolean): void; colorOf(id: string): string; onColor(id: string, color: JourneyColor): void;
   onClose(): void; onYear(y: number): void;
};
type JourneyProps = Pick<RouteProps, 'store' | 'params' | 'journey' | 'leg' | 'onJourney' | 'onLeg' | 'colorOf' | 'onColor'>;
export function JourneyRow({ route, ...props }: JourneyProps & { route: Journey }): React.ReactElement {
   const t = useT(), locale = useLocale(), { formatNumber } = useFormat();
   const [ palette, setPalette ] = useState(false);
   const { store, journey, onJourney, leg, onLeg, colorOf, onColor, params } = props;
   const name = txt(route.title, locale), color = colorOf(route.id), open = journey?.id === route.id;
   const days = route.legs.every(l => l.days !== null) ? route.legs.reduce((n, l) => n + l.days!, 0) : null;
   const distance = (km: number | null) => km === null ? t('timeline.map.unknown') : t('timeline.map.distance', { km: formatNumber(km) });
   const ways = new Map<TravelBy, number | null>();
   for (const l of route.legs) {
      const current = ways.get(l.by);
      ways.set(l.by, current === null || l.distanceKm === null ? null : (current ?? 0) + l.distanceKm);
   }
   return <div className="map-journey tl-card-panel">
      <div className="map-journey-head"><button aria-label={t('timeline.map.changeColor', { name })} aria-expanded={palette}
         onClick={() => setPalette(!palette)}><i className="map-dot" style={{ background: color }} /></button>
         <button className="map-row" aria-expanded={open} onClick={() => onJourney(open ? null : route)}><strong>{name}</strong>
            <small>{formatMapDate(route.when, locale)} · {distance(route.distanceKm)} · {days === null ? t('timeline.map.duration') + ' ' + t('timeline.map.unknown') : t('timeline.map.days', { count: days })}</small>
            <small>{Array.from(ways, ([ by, km ]) => t(`timeline.map.by.${by}`) + ' ' + distance(km)).join(' · ')}</small></button></div>
      {palette && <div className="map-chips">{journeyColors.map(c => <button key={c} aria-label={t(`timeline.map.color.${c}`)} aria-pressed={color === journeyColor(c)}
         onClick={() => { onColor(route.id, c); setPalette(false); }}><i className="map-dot" style={{ background: journeyColor(c) }} /></button>)}</div>}
      {open && <><ReviewMark review={route.review} /><UnverifiedLinksNote count={route.unverifiedLinks} />
         {route.legs.map((l, i) => {
            const style = legStyle(l);
            return <Fragment key={i}><button className="map-leg" aria-pressed={leg === i} onClick={() => onLeg(leg === i ? null : i)}>
               {i + 1} · {t('timeline.map.leg', { from: nameOf(l.from, store, locale), to: nameOf(l.to, store, locale) })}
               <svg width={20} height={6} aria-hidden="true"><path d="M0 3H20" stroke={color} strokeWidth={2} strokeDasharray={style.dash} opacity={style.opacity} /></svg>
               {distance(l.distanceKm)}</button>{leg === i && <LegDetails leg={l} store={store} params={params} />}</Fragment>;
         })}
         <EntrySources sources={newSources([ ...route.sources, ...whenSources(route.when) ])} params={params} /></>}
   </div>;
}
/** Life, recorded moves and where the person is in the year: the route summary of the panel and of the phone's selection sheet. */
/** A person's recorded moves: the journey legs they travel, else the region changes between their periods. */
export function personMoves(store: Context['store'], person: Person): number {
   const journeyMoves = store.journeys().reduce((total, route) => total + route.legs.filter(leg => leg.people.includes(person.id)).length, 0);
   return journeyMoves || countPeriodMoves(person.periods, store.core().regions);
}
export function RouteSummary({ store, year, person }: Pick<Context, 'store' | 'year'> & { person: Person }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const at = whereIs(person, year, store.core());
   const moves = personMoves(store, person);
   // An unknown life is left out rather than shown as "?" (final phone audit M-8).
   const life = person.born || person.died ? formatMapDate({ from: person.born, to: person.died }, locale) : null;
   return <>
      <p>{[ life, t('timeline.map.moves', { count: moves }) ].filter(Boolean).join(' · ')}</p>
      <p className="map-status">{t('timeline.map.status.person', { year: formatYear(year, locale),
         status: at ? t(`timeline.periodRole.${at.period.role}`) + ' · ' + txt(at.location.name, locale) : t('timeline.map.status.unknown') })}</p>
   </>;
}
/** What a place, region or territory is in the year: the summary under the entry in the phone's selection sheet. */
export function PickSummary({ entry, year, divisions, onDivisions }: Pick<Context, 'year'> & {
   entry: Picked; divisions: Territory | null; onDivisions(territory: Territory): void;
}): React.ReactElement | null {
   const t = useT(), locale = useLocale();
   const place = entry.kind === 'place' ? entry.row : null, territory = entry.kind === 'territory' ? entry.row : null;
   const status = pickStatus(entry, year);
   if (!status) return null;
   return <div className="map-pick-summary">
      <p className="map-status">{t(`timeline.map.status.${status}`, { year: formatYear(year, locale) })}</p>
      {place && isUncertain(place.confidence) && <p>{t('timeline.map.positionUncertain')}</p>}
      {territory && territory.divisions.length > 0 && <button onClick={() => onDivisions(territory)}>
         {t(divisions?.id === territory.id ? 'timeline.map.backToMap' : 'timeline.map.showDivisions')}</button>}
   </div>;
}
export function RoutePanel(props: RouteProps): React.ReactElement {
   const { store, year, params, person, onClose, all, onAll, stops, onStops, onYear } = props;
   const t = useT(), locale = useLocale();
   const journeys = store.journeys().filter(j => j.people[0] === person.id);
   return <section className="map-panel"><header><span className="eyebrow">{t('timeline.map.routeOf')}</span>
      <button onClick={onClose}>{t('timeline.entry.close')}</button></header><h2>{txt(person.name, locale)}</h2>
      <ReviewMark review={person.review} /><UnverifiedLinksNote count={person.unverifiedLinks} />
      <RouteSummary store={store} year={year} person={person} />
      {journeys.length > 0 && <div className="tl-seg">{([ 'journeys', 'stops' ] as const).map(tab => <button key={tab} aria-pressed={stops === (tab === 'stops')}
         onClick={() => onStops(tab === 'stops')}>{t(`timeline.map.tab.${tab}`)}</button>)}</div>}
      {!stops && journeys.length ? <><button aria-pressed={all} onClick={onAll}>{t('timeline.map.allJourneys')}</button>
         {journeys.map(route => <JourneyRow key={route.id} route={route} {...props} />)}<p className="caption">{t('timeline.map.routeHint')}</p></>
         : <ol>{person.periods.map((period, i) => {
            const { lo } = whenBounds(period.when);
            return <li key={i}><button className="map-row" disabled={lo === null} onClick={() => { if (lo !== null) onYear(lo); }}>
               {period.regions.map(id => nameOf(id, store, locale)).join(', ') || t('timeline.map.status.unknown')} · {formatMapDate(period.when, locale)}
               <small>{t(`timeline.periodRole.${period.role}`)} {txt(period.label, locale)}</small></button></li>;
         })}</ol>}
      <PassagesPanel store={store} params={params} id={person.id} isPerson />
      {store.researchIndex() && <ResearchCards store={store} params={params} id={person.id} />}
   </section>;
}
