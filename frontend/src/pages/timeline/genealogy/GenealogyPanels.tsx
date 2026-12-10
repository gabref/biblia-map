import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useLocale, useT } from '../../../i18n';
import { cx } from '../../../lib/cx';
import { AppLink } from '../../../routing/AppLink';
import { researchHref, timelineHref, type RouteParams } from '../../../routing/routes';
import type { KinLink, Lineage, Person } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { paletteVar } from '../../../timeline/format/colors';
import { formatDated } from '../../../timeline/format/dates';
import { txt } from '../../../timeline/format/text';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { EntryCard } from '../../../timeline/ui/EntryCard';
import { PassagesPanel } from '../../../timeline/ui/PassagesPanel';
import { ResearchCards } from '../../../timeline/ui/ResearchCards';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { setViewParams } from '../../../timeline/urlState';
import { twinRuns, type Highlight, type Level, type TreePill } from './treeLayout';

type People = ReadonlyMap<string, Person>;

/** The tree's filters: inline from 900px as before; when narrow, the content of the filters sheet (design §5.11). */
export function GenealogyFilters({ narrow, people, level, onLevel, open, onCloseOpened, pills, toggleRun, highlight, onHighlight,
   line, lineages, selected, select, shown }: {
   narrow: boolean; people: People; level: Level; onLevel(level: Level): void; open: ReadonlySet<string>; onCloseOpened(): void;
   pills: TreePill[]; toggleRun(pill: TreePill): void; highlight: Highlight; onHighlight(highlight: Highlight): void;
   line: Lineage | null; lineages: Lineage[]; selected: string; select(id: string): void; shown: number;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const [more, setMore] = useState(false);
   const legal = useMemo(() => [...people.values()].filter(p =>
      [...p.parents, ...p.ancestors].some(link => link.kind === 'legal')), [people]);
   // "Jacob → Achan · 3": the two people a run lies between tell apart runs that start at the same person (review m-8).
   // Twin rows between the same two people say what differs: the kind of descent, else the first person hidden
   // (design re-review m-8).
   const shownRuns = pills.filter(p => p.kind !== 'gap'), twins = twinRuns(shownRuns);
   const runs = shownRuns.map(p => {
      const between = `${txt(people.get(p.parent)!.name, locale)} → ${txt(people.get(p.child)!.name, locale)}`, twin = twins.get(p.id);
      const via = twin && 'via' in twin ? people.get(twin.via) : undefined;
      const which = !twin ? '' : 'kind' in twin ? ' · ' + t(`timeline.genealogy.kind.${twin.kind}`)
         : via ? ' · ' + t('timeline.genealogy.via', { name: txt(via.name, locale) }) : '';
      return { pill: p, text: `${between} · ${p.kind === 'hidden' ? p.run.length : p.label}${which}`, label: `${between} · ${p.title}${which}` };
   });
   const closeOpened = open.size > 0 && <button type="button" onClick={onCloseOpened}>{t('timeline.genealogy.closeOpened')}</button>;
   // Closed by default on every screen (G-1): the list grows with the data and would push the tree down the page.
   const hidden = runs.length > 0 && <Disclosure label={t('timeline.genealogy.hiddenGroup', { count: runs.length })}>
      <HiddenRuns runs={runs} toggleRun={toggleRun} />
   </Disclosure>;
   const levels = <div className="tl-seg">{(['main', 'secondary', 'all'] as const).map((key, i) =>
      <button type="button" key={key} aria-pressed={i === level} onClick={() => onLevel(i as Level)}>
         {t(`timeline.genealogy.level.${key}`)}</button>)}
      {!narrow && closeOpened}
   </div>;
   const lightUp = <div className="tl-seg">{(['anc', 'desc', 'both'] as const).map(h =>
      <button type="button" key={h} aria-pressed={!line && highlight === h} onClick={() => onHighlight(h)}>
         {t(`timeline.genealogy.hl.${h}`)}</button>)}</div>;
   const count = <span className="gen-count">{t('timeline.genealogy.count', { count: shown })}</span>;
   const cases = <Disclosure label={t('timeline.genealogy.cases')}>
      <div className="gen-cases"><div><h3>{t('timeline.genealogy.cases.lines')}</h3>
         <div className="tl-seg">{lineages.map(l => <button type="button" key={l.id} aria-pressed={line?.id === l.id}
            onClick={() => setViewParams({ line: l.id, sel: l.to })}>{txt(l.title, locale)}</button>)}</div></div>
         <div><h3>{t('timeline.genealogy.cases.legal')}</h3><div className="tl-seg">
            {(more ? legal : legal.slice(0, 6)).map(p => <button type="button" key={p.id} aria-pressed={!line && p.id === selected}
               onClick={() => select(p.id)}>{txt(p.name, locale)}</button>)}
            {legal.length > 6 && <button type="button" aria-expanded={more} onClick={() => setMore(!more)}>
               {more ? t('timeline.genealogy.fewer') : t('timeline.genealogy.more', { count: legal.length - 6 })}</button>}
         </div></div>
      </div>
   </Disclosure>;
   if (narrow) return <>
      <FilterGroup title={t('timeline.genealogy.show')}>
         {levels}
         {closeOpened && <div className="tl-seg gen-close-opened">{closeOpened}</div>}
         {hidden}
      </FilterGroup>
      <FilterGroup title={t('timeline.genealogy.lightUp')}>{lightUp}</FilterGroup>
      {cases}
      {count}
   </>;
   return <section className="panel gen-filters">
      <div className="gen-filter-row">
         <Disclosure label={t('timeline.genealogy.show')} defaultOpen>
            {levels}
            {hidden && <div className="gen-hidden">{hidden}</div>}
         </Disclosure>
         <Disclosure label={t('timeline.genealogy.lightUp')} defaultOpen>{lightUp}</Disclosure>
         {count}
      </div>
      {cases}
   </section>;
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }): React.ReactElement {
   const id = useId();
   return <section className="gen-filter-group" aria-labelledby={id}><h3 id={id}>{title}</h3>{children}</section>;
}

/** Folded for comparison: case and accents do not matter in the search. */
function fold(text: string) { return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(); }

/** The buttons that open or close hidden generations, with a search field first when there are more than 12. */
function HiddenRuns({ runs, toggleRun }: {
   runs: Array<{ pill: TreePill; label: string; text: string }>; toggleRun(pill: TreePill): void;
}): React.ReactElement {
   const t = useT();
   const [query, setQuery] = useState('');
   const needle = fold(query.trim());
   const shown = needle ? runs.filter(run => fold(run.label).includes(needle)) : runs;
   // A shown run leaves the list: keep the keyboard where it was, on the next run (or the search, or the list itself).
   const box = useRef<HTMLDivElement>(null), search = useRef<HTMLInputElement>(null), opened = useRef<number | null>(null);
   useLayoutEffect(() => {
      const index = opened.current;
      if (index === null) return;
      opened.current = null;
      const buttons = box.current?.querySelectorAll<HTMLButtonElement>('.gen-run-list button');
      const next = buttons?.length ? buttons[Math.min(index, buttons.length - 1)] : search.current ?? box.current;
      next?.focus();
   });
   return <div className="gen-runs" ref={box} tabIndex={-1}>
      {runs.length > 12 && <input ref={search} type="search" className="ui-input gen-run-search" value={query} placeholder={t('timeline.genealogy.hiddenSearch')}
         aria-label={t('timeline.genealogy.hiddenSearch')} onChange={event => setQuery(event.target.value)} />}
      {/* Always in the page, so screen readers announce what a search found (review m-8). */}
      <p className={shown.length ? 'visually-hidden' : 'gen-run-empty'} role="status">{!needle ? ''
         : shown.length ? t('timeline.genealogy.hiddenMatches', { count: shown.length }) : t('timeline.genealogy.hiddenNoMatch')}</p>
      {shown.length > 0 && <div className="gen-run-list">
         {shown.map(({ pill, label, text }, i) => <button key={pill.id} type="button" aria-label={label}
            onClick={() => { opened.current = i; toggleRun(pill); }}>{text}</button>)}
      </div>}
   </div>;
}
interface Props {
   store: TimelineStore; people: People; person: Person; params: RouteParams;
   counts: { anc: number; desc: number }; select(id: string): void;
}

function KinRows({ direct, distant, people, select, up }: {
   direct: KinLink[]; distant: KinLink[]; people: People; select(id: string): void; up: boolean;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   return <div className="gen-kin">
      <h3>{t(up ? 'timeline.genealogy.up' : 'timeline.genealogy.down')}</h3>
      {!direct.length && !distant.length && <p>{t(up ? 'timeline.genealogy.noUp' : 'timeline.genealogy.noDown')}</p>}
      {[...direct, ...distant].map((link, i) => {
         const person = people.get(link.person);
         if (!person) return null;
         const gap = i >= direct.length;
         return <button type="button" className="gen-kin-row" key={i} onClick={() => select(person.id)}>
            <span aria-hidden="true" className={cx('gen-sample', link.kind === 'legal' && 'gen-legal')}>{gap && <b>⋯</b>}</span>
            <span><strong>{txt(person.name, locale)}</strong> · {t(`timeline.genealogy.kind.${link.kind}`)}
               {gap && <> · {t('timeline.genealogy.gap', { count: 1 })}</>}
               {link.label && <small>{txt(link.label, locale)}</small>}
            </span>
         </button>;
      })}
   </div>;
}

export function GenealogyPanels({ store, people, person, params, counts, select }: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
   const name = txt(person.name, locale);
   const onTimeline = !!(person.born || person.died || person.periods.length);
   const index = store.researchIndex();
   const ties = [...person.parents, ...person.children, ...person.relations].filter(link => link.label && people.has(link.person));
   return <aside className="gen-side">
      <section className="panel gen-card" aria-label={t('timeline.genealogy.selected')}>
         <p className="eyebrow">{t('timeline.genealogy.selected')}</p>
         <h2><i className="gen-dot" style={{ backgroundColor: paletteVar(person.color) }} />{name}</h2>
         <p>{formatDated({ from: person.born, to: person.died }, locale)} · {t(`timeline.genealogy.importance.${person.importance}`)}</p>
         <p>{t('timeline.genealogy.stats', { anc: counts.anc, desc: counts.desc })}</p>
         <ReviewMark review={person.review} /><UnverifiedLinksNote count={person.unverifiedLinks} />
         {!index ? <Skeleton lines={1} /> : index.byEntry[person.id]?.length ?
            <ResearchCards store={store} id={person.id} params={params} /> :
            <div className="tl-no-research"><h3>{t('timeline.genealogy.resTitle')}</h3><p>{t('timeline.genealogy.noRes', { name })}</p></div>}
         <div className="tl-row-links">
            {onTimeline ? <AppLink href={timelineHref('regions', params, [['sel', person.id]])}>{t('timeline.genealogy.seeInTimeline')}</AppLink> :
               <span className="caption">{t('timeline.genealogy.notInTimeline')}</span>}
            <AppLink href={researchHref(undefined, params)}>{t('timeline.genealogy.allResearch')}</AppLink>
         </div>
         <KinRows direct={person.parents} distant={person.ancestors} up {...{ people, select }} />
         {person.spouses.length > 0 && <div><h3>{t('timeline.genealogy.spouse')}</h3><div className="tl-seg">
            {person.spouses.map(id => <button type="button" key={id} onClick={() => select(id)}>{txt(people.get(id)?.name, locale)}</button>)}
         </div></div>}
         <KinRows direct={person.children} distant={person.descendants} up={false} {...{ people, select }} />
         <Disclosure label={t('timeline.entry.sources')}>
            <EntryCard store={store} entry={{ kind: 'person', row: person }} params={params} headingLevel={3} />
         </Disclosure>
      </section>
      {ties.length > 0 && <section className="panel gen-card"><h2>{t('timeline.genealogy.specialTies')}</h2>
         {ties.map((tie, i) => <div className="gen-tie" key={i}><strong>{txt(people.get(tie.person)!.name, locale)}</strong>
            <p>{txt(tie.label, locale)}</p></div>)}
      </section>}
      <div className="panel gen-card"><PassagesPanel store={store} id={person.id} isPerson params={params} cap={4} /></div>
   </aside>;
}
