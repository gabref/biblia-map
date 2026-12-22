import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { leadWithVisible } from '../../../lib/accessibleName';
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
import { verseRangeLabel } from '../../../timeline/format/verses';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { EntryCard } from '../../../timeline/ui/EntryCard';
import { useEntryLanding } from '../../../timeline/ui/entryLanding';
import { PassagesPanel } from '../../../timeline/ui/PassagesPanel';
import { ResearchCards } from '../../../timeline/ui/ResearchCards';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { SourceList } from '../../../timeline/ui/SourceList';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { setViewParams } from '../../../timeline/urlState';
import { importanceRank, onTimeline } from '../../../timeline/person';
import type { Highlight, Level, TreePill } from './treeLayout';
import { kinHints, namesakes } from './treeNames';
import { groupBy } from './treeUtils';

const levelKeys = ['main', 'secondary', 'all'] as const;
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
   const closeOpened = open.size > 0 && <button type="button" onClick={onCloseOpened}>{t('timeline.genealogy.closeOpened')}</button>;
   // What the label says (review #5): the people still hidden, each counted once; a run opened from the list stays
   // in it as its "−n" entry but no longer counts.
   const hiddenPeople = new Set(pills.filter(p => p.kind === 'hidden').flatMap(p => p.run)).size;
   // Closed by default on every screen (G-1): the list grows with the data and would push the tree down the page.
   const hidden = pills.length > 0 && <Disclosure label={t('timeline.genealogy.hiddenGroup', { count: hiddenPeople })}>
      <HiddenRuns runs={pills} toggleRun={toggleRun} />
   </Disclosure>;
   const levels = <div className="tl-seg">{levelKeys.map((key, i) =>
      <button type="button" key={key} aria-pressed={i === level} onClick={() => onLevel(i as Level)}>
         {t(`timeline.genealogy.level.${key}`)}</button>)}
      {!narrow && closeOpened}
   </div>;
   const lightUp = <div className="tl-seg">{(['anc', 'desc', 'both'] as const).map(h =>
      <button type="button" key={h} aria-pressed={!line && highlight === h} onClick={() => onHighlight(h)}>
         {t(`timeline.genealogy.hl.${h}`)}</button>)}</div>;
   const count = <span className="gen-count">{t('timeline.genealogy.count', { count: shown })}</span>;
   const caseLists = <div className="gen-cases"><div><h3>{t('timeline.genealogy.cases.lines')}</h3>
         <div className="tl-seg">{lineages.map(l => <button type="button" key={l.id} aria-pressed={line?.id === l.id}
            onClick={() => setViewParams({ line: l.id, sel: l.to })}>{txt(l.title, locale)}</button>)}</div></div>
      <div><h3>{t('timeline.genealogy.cases.legal')}</h3><div className="tl-seg">
         {(more ? legal : legal.slice(0, 6)).map(p => <button type="button" key={p.id} aria-pressed={!line && p.id === selected}
            onClick={() => select(p.id)}>{txt(p.name, locale)}</button>)}
         {legal.length > 6 && <button type="button" aria-expanded={more} onClick={() => setMore(!more)}>
            {more ? t('timeline.genealogy.fewer') : t('timeline.genealogy.more', { count: legal.length - 6 })}</button>}
      </div></div>
   </div>;
   if (narrow) return <>
      <FilterGroup title={t('timeline.genealogy.show')}>
         {levels}
         {closeOpened && <div className="tl-seg gen-close-opened">{closeOpened}</div>}
         {hidden}
      </FilterGroup>
      <FilterGroup title={t('timeline.genealogy.lightUp')}>{lightUp}</FilterGroup>
      <Disclosure label={t('timeline.genealogy.cases')}>{caseLists}</Disclosure>
      {count}
   </>;
   // From 900px (review #15): "Light up" and the count stay in one line; who is shown, the hidden generations and the
   // cases to check fold into one closed "More filters", with the level it is set to beside its label.
   return <section className="panel gen-filters">
      <div className="gen-filter-row">
         <FilterGroup title={t('timeline.genealogy.lightUp')} inline>{lightUp}</FilterGroup>
         {count}
         <Disclosure label={t('timeline.genealogy.moreFilters')}
            summary={<span className="gen-filter-summary"> · {t(`timeline.genealogy.level.${levelKeys[level]}`)}
               {open.size > 0 && <> · {t('timeline.genealogy.openedCount', { count: open.size })}</>}</span>}>
            <div className="gen-more-filters">
               <FilterGroup title={t('timeline.genealogy.show')}>{levels}{hidden && <div className="gen-hidden">{hidden}</div>}</FilterGroup>
               <FilterGroup title={t('timeline.genealogy.cases')}>{caseLists}</FilterGroup>
            </div>
         </Disclosure>
      </div>
   </section>;
}

function FilterGroup({ title, children, inline }: { title: string; children: React.ReactNode; inline?: boolean }): React.ReactElement {
   const id = useId();
   return <section className={cx('gen-filter-group', inline && 'gen-filter-inline')} aria-labelledby={id}><h3 id={id}>{title}</h3>{children}</section>;
}

export interface PersonChoice { id: string; label: string; key: string; rank: number }
/**
 * Everyone loaded, by name, for the person select and search (review #14). A name several people share gets the
 * person's dates, else a recorded relative ("Eber · son of Shelah", "Maacah · wife of David"), else their role,
 * else the first passage that names them, so the list tells them apart.
 */
export function usePersonChoices(people: People): PersonChoice[] {
   const t = useT(), locale = useLocale();
   return useMemo(() => {
      const named = [...people.values()].map(p => ({ p, label: txt(p.name, locale) }));
      const duplicates = (list: { label: string }[]) => {
         const uses = groupBy(list, choice => choice.label);
         return (label: string) => uses.get(label)!.length > 1;
      };
      const shared = duplicates(named);
      const collator = new Intl.Collator(locale, { sensitivity: 'base' });
      const choices = named.map(({ p, label }) => {
         if (shared(label)) {
            const hint = p.born || p.died ? formatDated({ from: p.born, to: p.died }, locale) :
               kinHints(p, people, locale, other => txt(other.name, locale)).find(([rank]) => rank < 4)?.[1] ??
               (p.roles[0] ? t(`timeline.personRole.${p.roles[0]}`) : p.refs[0] ? verseRangeLabel(p.refs[0], locale) : '');
            if (hint) label += ' · ' + hint;
         }
         return { p, label };
      });
      // Two still alike ("Maacah · wife of David" twice is not possible, two kings of one name are): the passage too,
      // unless the label already ends with it; then, still alike (two Jozabads in one verse), which of them: "1st",
      // "2nd" (Codex round 2).
      const twice = duplicates(choices);
      const passages = choices.map(({ p, label }) => {
         const ref = p.refs[0] && verseRangeLabel(p.refs[0], locale);
         return { p, label: twice(label) && ref && !label.endsWith(' · ' + ref) ? label + ' · ' + ref : label };
      });
      const still = duplicates(passages), seen = new Map<string, number>();
      return passages.sort((a, b) => a.p.id.localeCompare(b.p.id)).map(({ p, label }) => {
         if (still(label)) {
            const n = (seen.get(label) ?? 0) + 1;
            seen.set(label, n);
            label += ' · ' + t('timeline.genealogy.pick.nth', { n });
         }
         return { id: p.id, label, key: fold(label), rank: importanceRank[p.importance] };
      }).sort((a, b) => collator.compare(a.label, b.label));
   }, [people, locale, t]);
}

/**
 * A search over everyone loaded (review #14), with the site search's way of working (VerseSearch): a combobox whose
 * list opens under the field while it has focus and text, arrow keys move through the names, Enter takes the active
 * one (the first by default), Escape and a click elsewhere close it, and focus stays in the field. The main people
 * come first, then the others; names that start with the text before the ones that contain it.
 */
export function PersonSearch({ choices, select }: { choices: readonly PersonChoice[]; select(id: string): void }): React.ReactElement {
   const t = useT();
   const [query, setQuery] = useState('');
   const [focused, setFocused] = useState(false);
   const [activeIndex, setActiveIndex] = useState(0);
   function changeQuery(value: string) {
      setQuery(value);
      setActiveIndex(0);
   }
   const inputRef = useRef<HTMLInputElement>(null);
   const listId = useId();
   const needle = fold(query.trim());
   const found = useMemo(() => {
      if (!needle) return [];
      return choices.filter(c => c.key.includes(needle)).sort((a, b) =>
         Number(b.key.startsWith(needle)) - Number(a.key.startsWith(needle)) || a.rank - b.rank);
   }, [choices, needle]);
   const options = found.slice(0, 8);
   const expanded = focused && !!needle;
   const active = options[Math.min(activeIndex, options.length - 1)];
   function pick(id: string) {
      select(id);
      changeQuery('');
      inputRef.current?.focus({ preventScroll: true });
   }
   return <div className="gen-person-search">
      <input ref={inputRef} type="search" className="ui-input" value={query} placeholder={t('timeline.genealogy.findPerson')}
         role="combobox" aria-label={t('timeline.genealogy.findPerson')} aria-controls={listId} aria-expanded={expanded}
         aria-autocomplete="list" aria-activedescendant={expanded && active ? `${listId}-${active.id}` : undefined}
         autoComplete="off" spellCheck={false}
         onChange={event => changeQuery(event.target.value)}
         onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
         onKeyDown={event => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
               if (!options.length) return;
               event.preventDefault();
               const delta = event.key === 'ArrowDown' ? 1 : -1;
               setActiveIndex(index => (Math.min(index, options.length - 1) + delta + options.length) % options.length);
            } else if (event.key === 'Enter' && expanded && active) {
               event.preventDefault();
               pick(active.id);
            } else if (event.key === 'Escape' && query) {
               event.preventDefault();
               changeQuery('');
            }
         }} />
      <p className="visually-hidden" role="status">{!needle ? '' : found.length ?
         t('timeline.genealogy.hiddenMatches', { count: found.length }) : t('timeline.genealogy.hiddenNoMatch')}</p>
      <div className="gen-person-results" hidden={!expanded}>
         <ul id={listId} role="listbox" aria-label={t('timeline.genealogy.findPerson')}>
            {options.map(c => <li key={c.id} id={`${listId}-${c.id}`} role="option" aria-selected={c === active}
               ref={c === active ? (el => el?.scrollIntoView?.({ block: 'nearest' })) : undefined}
               className={cx(c === active && 'is-active')}
               onMouseDown={event => event.preventDefault()} onClick={() => pick(c.id)}>{c.label}</li>)}
         </ul>
         {!found.length && <p className="gen-run-empty">{t('timeline.genealogy.hiddenNoMatch')}</p>}
         {found.length > 8 && <p className="gen-run-empty">{t('timeline.genealogy.moreMatches', { count: found.length - 8 })}</p>}
      </div>
   </div>;
}

/** Folded for comparison: case and accents do not matter in the search. */
function fold(text: string) { return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(); }

/** The buttons that open or close hidden generations, with a search field first when there are more than 12. */
function HiddenRuns({ runs, toggleRun }: {
   runs: TreePill[]; toggleRun(pill: TreePill): void;
}): React.ReactElement {
   const t = useT();
   const [query, setQuery] = useState('');
   const needle = fold(query.trim());
   const shown = needle ? runs.filter(run => fold(run.title).includes(needle)) : runs;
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
         {shown.map((pill, i) => <button key={pill.id} type="button"
            // The title, unless the line shown is not part of it: then that line and how many it hides.
            aria-label={pill.listText && leadWithVisible(pill.listText, pill.title) !== pill.title
               ? `${pill.listText}, ${t('timeline.genealogy.hidden', { count: pill.run.length })}` : pill.title}
            onClick={() => { opened.current = i; toggleRun(pill); }}>{pill.listText ?? pill.title}</button>)}
      </div>}
   </div>;
}
interface Props {
   store: TimelineStore; people: People; person: Person; params: RouteParams;
   counts: { anc: number; desc: number }; select(id: string): void; line: Lineage | null;
}

/** A lit line of descent and what it rests on: beside the tree, because above it the tree would move each time a line is lit or put out. */
function LineCard({ line, params }: { line: Lineage; params: RouteParams }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const card = useRef<HTMLElement>(null);
   useEntryLanding(card);
   return <section className="panel gen-card tl-card-panel" ref={card}>
      <p className="eyebrow">{t('timeline.kind.lineage')}</p>
      <h2>{txt(line.title, locale)}</h2>
      <ReviewMark review={line.review} /><UnverifiedLinksNote count={line.unverifiedLinks} />
      <strong>{t('timeline.entry.sources')}</strong>
      <SourceList sources={line.sources} params={params} />
   </section>;
}

function KinRows({ direct, distant, people, nameOf, select, up }: {
   direct: KinLink[]; distant: KinLink[]; people: People; nameOf(id: string): string; select(id: string): void; up: boolean;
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
            <span><strong>{nameOf(person.id)}</strong> · {t(`timeline.genealogy.kind.${link.kind}`)}
               {gap && <> · {t('timeline.genealogy.gap', { count: 1 })}</>}
               {link.label && <small>{txt(link.label, locale)}</small>}
            </span>
         </button>;
      })}
   </div>;
}

export function GenealogyPanels({ store, people, person, params, counts, select, line }: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
   const name = txt(person.name, locale);
   const index = store.researchIndex();
   const ties = [...person.parents, ...person.children, ...person.relations].filter(link => link.label && people.has(link.person));
   const dates = person.born || person.died ? formatDated({ from: person.born, to: person.died }, locale) : t('timeline.genealogy.noDates');
   const research = index?.byEntry[person.id]?.length;
   // Relatives of one name (two wives of Esau, both Basemath) read as in the tree, with what tells them apart.
   const nameOf = useMemo(() => {
      const links = [ ...person.parents, ...person.ancestors, ...person.children, ...person.descendants, ...person.relations ];
      const kin = new Set([ person.id, ...person.spouses, ...links.map(link => link.person) ]);
      const names = namesakes([ ...kin ].flatMap(id => people.get(id) ?? []), people, locale);
      return (id: string) => names.get(id) ?? txt(people.get(id)?.name, locale);
   }, [ person, people, locale ]);
   // The person's own family first, then our research (one quiet line when there is none), links and sources (review #13).
   return <aside className="gen-side">
      <section className="panel gen-card" aria-label={t('timeline.genealogy.selected')}>
         <p className="eyebrow">{t('timeline.genealogy.selected')}</p>
         <h2><i className="gen-dot" style={{ backgroundColor: paletteVar(person.color) }} />{name}</h2>
         <p>{dates}</p>
         <p>{t('timeline.genealogy.stats', { anc: counts.anc, desc: counts.desc })}</p>
         <ReviewMark review={person.review} /><UnverifiedLinksNote count={person.unverifiedLinks} />
         <KinRows direct={person.parents} distant={person.ancestors} up {...{ people, nameOf, select }} />
         {person.spouses.length > 0 && <div className="gen-kin"><h3>{t('timeline.genealogy.spouse')}</h3><div className="tl-seg">
            {person.spouses.map(id => <button type="button" key={id} onClick={() => select(id)}>{nameOf(id)}</button>)}
         </div></div>}
         <KinRows direct={person.children} distant={person.descendants} up={false} {...{ people, nameOf, select }} />
         {!index ? <Skeleton lines={1} /> : research ? <ResearchCards store={store} id={person.id} params={params} /> :
            <p className="gen-no-research">{t('timeline.genealogy.noResLine', { name })}</p>}
         <div className="tl-row-links">
            {onTimeline(person) ? <AppLink href={timelineHref('regions', params, [['sel', person.id]])}>{t('timeline.genealogy.seeInTimeline')}</AppLink> :
               <span className="caption">{t('timeline.genealogy.notInTimeline')}</span>}
            <AppLink href={researchHref(undefined, params)}>{t('timeline.genealogy.allResearch')}</AppLink>
         </div>
         <Disclosure label={t('timeline.entry.sources')}>
            <EntryCard store={store} entry={{ kind: 'person', row: person }} params={params} headingLevel={3} />
         </Disclosure>
      </section>
      {/* Below the person's card: picking one of their relatives puts the line out, and the card must not jump. */}
      {line && <LineCard key={line.id} {...{ line, params }} />}
      {ties.length > 0 && <section className="panel gen-card"><h2>{t('timeline.genealogy.specialTies')}</h2>
         {ties.map((tie, i) => <div className="gen-tie" key={i}><strong>{nameOf(tie.person)}</strong>
            <p>{txt(tie.label, locale)}</p></div>)}
      </section>}
      <div className="panel gen-card"><PassagesPanel store={store} id={person.id} isPerson params={params} cap={4} /></div>
   </aside>;
}
