import { useMemo, useState } from 'react';
import { useLocale, useT } from '../../../i18n';
import { AppLink } from '../../../routing/AppLink';
import { researchHref, timelineHref, type RouteParams } from '../../../routing/routes';
import type { Person } from '../../../timeline/contract';
import type { EntryRef, TimelineStore } from '../../../timeline/data/store';
import { paletteVar } from '../../../timeline/format/colors';
import { edgeKnown, formatYear, whenBounds } from '../../../timeline/format/dates';
import { txt } from '../../../timeline/format/text';
import { EntryCard } from '../../../timeline/ui/EntryCard';
import { LifeBar } from '../../../timeline/ui/LifeBar';
import { PassagesPanel } from '../../../timeline/ui/PassagesPanel';
import { ResearchCards } from '../../../timeline/ui/ResearchCards';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { VirtualList } from '../../../timeline/ui/VirtualList';
import { regionDate } from './regionDates';
import { EntrySelection } from '../../../timeline/ui/SelectionSheet';
import { contemporaries, regionEras, regionScale, yearX } from './regionsLayout';

import { useRegionYear, type RegionYearSource } from './regionYear';

interface Props {
   store: TimelineStore; params: RouteParams; person: Person | null; message: string; minor: boolean;
   /** A selected event (from 900px a click on an event selects it, R2-24): shown in the first panel instead of a person. */
   event: EntryRef | null;
   yearSource: RegionYearSource; yearKey: string; year: number; pinned: boolean; step(years: number): void; select(id: string | null): void;
   /** A name picked in one of the lists, and its button. */
   pick(id: string, row: HTMLElement): void;
   /** Touch: no pointer to follow, so the header says how to set the year (design review M-5). */
   touch: boolean;
}

function regionNames(ids: string[], store: TimelineStore, locale: ReturnType<typeof useLocale>, join = ', ') {
   return [...new Set(ids)].flatMap(id => {
      const entry = store.get(id);
      return entry?.kind === 'region' ? [ txt(entry.row.name, locale) ] : [];
   }).join(join);
}


function sparklineBounds(person: Person) {
   const dates = person.periods.flatMap(p => {
      const { lo, hi } = whenBounds(p.when);
      return [lo, hi].filter((year): year is number => year !== null);
   });
   return { lo: person.born?.lo ?? person.born?.hi ?? (dates.length ? Math.min(...dates) : null),
      hi: person.died?.hi ?? person.died?.lo ?? (dates.length ? Math.max(...dates) : null) };
}

/**
 * Every dated person, whatever the chart's window (R2-12): the minor people's file is fetched once the page is idle (RegionsView), and
 * the heading counts what is loaded so far. Rows (R2-22): at most two roles (a world figure says "World history"), then
 * "dates · regions" with the regions in the order of the periods, and a sparkline on the era-weighted axis of the chart.
 */
function AllPeople({ store, person, pick }: Pick<Props, 'store' | 'person' | 'pick'>): React.ReactElement {
   const t = useT(), locale = useLocale();
   const [sort, setSort] = useState<'date' | 'name'>('date');
   const people = useMemo(() => store.people().map(p => ({
      p, name: txt(p.name, locale), ...sparklineBounds(p),
      sortYear: p.born?.lo ?? p.born?.hi ?? p.died?.lo ?? p.died?.hi ?? Infinity,
      life: regionDate({ from: p.born, to: p.died }, locale),
      roles: p.scope === 'world' ? t('timeline.regions.lane.world') : p.roles.slice(0, 2).map(role => t(`timeline.personRole.${role}`)).join(', '),
      regions: regionNames(p.periods.flatMap(q => q.regions[0] ?? p.region ?? []), store, locale, ' → '),
   })).sort((a, b) => (sort === 'date' ? a.sortYear - b.sortYear : 0) || a.name.localeCompare(b.name, locale)),
   [store, store.version, locale, sort, t]);
   const scale = useMemo(() => regionScale(store.core().axis, regionEras(store), null, 10, 150), [store, store.version]);
   const x = (year: number) => yearX(scale, year);
   const title = t('timeline.regions.allPeople', { count: people.length });
   return <section className="regions-panel regions-all"><h2>{title}</h2><div className="tl-seg">
      <button type="button" aria-pressed={sort === 'date'} onClick={() => setSort('date')}>{t('timeline.regions.byDate')}</button>
      <button type="button" aria-pressed={sort === 'name'} onClick={() => setSort('name')}>{t('timeline.regions.byName')}</button>
   </div>
      <VirtualList items={people} rowHeight={people.some(({ p }) => p.unverifiedLinks > 0) ? 76 : 52} maxHeight={520} label={title} renderRow={({ p, name, life, lo, hi, roles, regions }) =>
         <div className="regions-person-item">
            <button type="button" className="regions-person-row" aria-pressed={person?.id === p.id} onClick={event => pick(p.id, event.currentTarget)}
               aria-describedby={p.unverifiedLinks ? `regions-links-${p.id}` : undefined}>
               <span><strong>{name}</strong> {roles} <ReviewMark review={p.review} />
                  <small title={life}>{[ life, regions ].filter(Boolean).join(' · ')}</small></span>
               <svg viewBox="0 0 170 16" width={170} height={16} aria-hidden="true">
                  <path d="M0 8H170" stroke="var(--viz-grid)" />
                  {(lo !== null || hi !== null) && <LifeBar x1={x(lo ?? hi!)} x2={Math.max(x(lo ?? hi!) + 1, x(hi ?? lo!))} y={8} height={5}
                     fade={10} color={person?.id === p.id ? 'var(--select)' : paletteVar(p.color)} bornKnown={edgeKnown(p.born)} diedKnown={edgeKnown(p.died)} />}
               </svg>
            </button>
            {p.unverifiedLinks > 0 && <div id={`regions-links-${p.id}`}><UnverifiedLinksNote count={p.unverifiedLinks} /></div>}
         </div>} />
   </section>;
}

function PersonDetail({ person, store, params, select }: Pick<Props, 'store' | 'params' | 'select'> & { person: Person }): React.ReactElement {
   const locale = useLocale(), t = useT();
   const chapters = store.chapters().filter(c => c.writers.includes(person.id));
   const articles = store.researchIndex()?.byEntry[person.id];
   return <EntryCard entry={{ kind: 'person', row: person }} store={store} params={params} onClose={() => select(null)}>
      <div className="tl-seg">{([ 'born', 'died' ] as const).map(edge => <span key={edge} className="tl-badge" data-known={edgeKnown(person[edge])}>
         {t(`timeline.regions.${edge}`, { date: regionDate(person[edge], locale) })}
      </span>)}</div>
      <ol className="regions-periods">{person.periods.map((p, i) => <li key={i}>
         <span>{t(`timeline.periodRole.${p.role}`)}</span>
         <strong>{regionNames(p.regions.length ? p.regions : person.region ? [ person.region ] : [], store, locale)}</strong>
         <span>{regionDate(p.when, locale)}</span>{p.label && <span>{txt(p.label, locale)}</span>}
      </li>)}</ol>
      <dl><dt>{t('timeline.regions.chaptersWritten')}</dt><dd>{chapters.length}</dd></dl>
      <div className="tl-row-links">
         <AppLink href={researchHref(articles?.length === 1 ? articles[0] : undefined, params)}>{t('timeline.research.read')}</AppLink>
         <AppLink href={timelineHref('main', params, [[ 'sel', person.id ]])}>{t('timeline.regions.seeWritings')}</AppLink>
      </div>
   </EntryCard>;
}

function PersonSources({ person, store, params }: Pick<Props, 'store' | 'params'> & { person: Person }): React.ReactElement {
   const t = useT(), locale = useLocale();
   return <div className="regions-panels"><section className="regions-panel" aria-labelledby="regions-passages-person">
      <span className="eyebrow" id="regions-passages-person">{t('timeline.regions.passagesAbout', { name: txt(person.name, locale) })}</span>
      <PassagesPanel store={store} id={person.id} params={params} isPerson />
      <small>{t('timeline.regions.verseNote')}</small>
   </section><section className="regions-panel" aria-label={t('timeline.research.one')}>
      {store.researchIndex() ? <ResearchCards store={store} id={person.id} params={params} /> : <p>{t('timeline.loading')}</p>}
   </section></div>;
}

export function PersonPanels(props: Props): React.ReactElement {
   const t = useT();
   const { person, store, event } = props;
   return <><div className="regions-panels"><section id="regions-selection-details" className="regions-panel tl-card-panel">
      {person ? <PersonDetail {...props} person={person} />
         : event ? <EntrySelection store={store} entry={event} params={props.params} id={event.row.id} onClose={() => props.select(null)} />
         : <><h2>{t('timeline.regions.person')}</h2><p>{props.message}</p></>}
   </section>
      <ContemporariesPanel {...props} />
      <AllPeople {...props} />
   </div>{person && <PersonSources key={person.id} person={person} store={store} params={props.params} />}</>;
}


/**
 * Who lived at the cursor year, by region. The header is one row (R2-21): the eyebrow "Contemporaries in · <pin state>"
 * and the year in serif on the right; the heading's name is the whole sentence. Main people by default; "Minor people
 * too" adds the rest, on by default in a window of 300 years or less (R2-12).
 */
function ContemporariesPanel(props: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
   const { person, store, pick } = props;
   const year = useRegionYear(props.yearSource, props.yearKey, props.year);
   const [ minorChoice, setMinor ] = useState<{ minor: boolean; on: boolean } | null>(null);
   // A choice holds until the window crosses the 300-year line again.
   const withMinor = minorChoice?.minor === props.minor ? minorChoice.on : props.minor;
   const label = formatYear(year, locale);
   const state = props.pinned ? 'timeline.regions.yearPinned' : props.touch ? 'timeline.regions.yearTap' : 'timeline.regions.yearFollows';
   return <section className="regions-panel regions-contemporaries">
         <div className="regions-contemporaries-head">
            <h2 className="eyebrow" aria-label={t('timeline.regions.contemporaries', { year: label })}>
               {t('timeline.regions.contemporariesIn')} <span className="regions-pin-state">{t(state)}</span>
            </h2>
            <span className="regions-year" aria-hidden="true">{label}</span>
         </div>
         <div className="tl-seg"><button type="button" aria-label={t('timeline.regions.back10')} onClick={() => props.step(-10)}>[ −10</button>
            <button type="button" aria-label={t('timeline.regions.forward10')} onClick={() => props.step(10)}>+10 ]</button>
            <button type="button" aria-pressed={withMinor} onClick={() => setMinor({ minor: props.minor, on: !withMinor })}>{t('timeline.regions.minorToo')}</button></div>
         {contemporaries(store, year, withMinor).map(group => <div key={group.region.id}><strong title={group.region.short ? txt(group.region.name, locale) : undefined}>{txt(group.region.short ?? group.region.name, locale)}</strong>
            <div className="tl-seg">{group.people.map(({ person: p, role }) => <button key={p.id} type="button" aria-pressed={person?.id === p.id} onClick={event => pick(p.id, event.currentTarget)}>
               <i className="regions-swatch" style={{ background: paletteVar(p.color) }} />{txt(p.name, locale)} · {t(`timeline.periodRole.${role}`)}
            </button>)}</div></div>)}
      </section>;
}
