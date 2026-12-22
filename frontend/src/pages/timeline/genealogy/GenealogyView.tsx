import { useMemo, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useLocale, useT } from '../../../i18n';
import { useRoute } from '../../../routing/routes';
import { useTimeline } from '../../../timeline/data/hooks';
import type { TimelineStore } from '../../../timeline/data/store';
import { txt } from '../../../timeline/format/text';
import { EntrySources } from '../../../timeline/ui/EntrySources';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { EntrySelection, SelectionSheet } from '../../../timeline/ui/SelectionSheet';
import { TimelineFilters, useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { setViewParams, useViewParam } from '../../../timeline/urlState';
import { FIRST_FILES, type TimelineViewProps } from '../../../timeline/views';
import { GenealogyFilters, GenealogyPanels, PersonSearch, usePersonChoices } from './GenealogyPanels';
import { PHONE, TreeCanvas } from './TreeCanvas';
import { filterCount, relatives, startHighlight, treeLayout, type Highlight, type Level, type TreePill } from './treeLayout';
import './genealogy.css';

export function GenealogyView(_props: TimelineViewProps): React.ReactElement {
   const t = useT();
   const coarse = useMediaQuery('(pointer: coarse)');
   const state = useTimeline(FIRST_FILES.genealogy, { idle: [ 'research/index.json' ] });
   return <TimelineLayout view="genealogy" title={t('timeline.view.genealogy.title')} description={t('timeline.view.genealogy.description')}
      about={t(coarse ? 'timeline.genealogy.hintTouch' : 'timeline.genealogy.hint')}>
      <TimelineGate state={state} isEmpty={s => s.people().length === 0}>
         {store => <FamilyTree key={store.set} store={store} />}
      </TimelineGate>
   </TimelineLayout>;
}

function FamilyTree({ store }: { store: TimelineStore }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const { params } = useRoute('shell');
   const narrow = useTimelineNarrow();
   const sel = useViewParam('sel'), lineId = useViewParam('line');
   const [level, setLevel] = useState<Level>(1);
   // null: the student has not chosen a direction, so it follows the person (`startHighlight`, review #3).
   const [chosen, setHighlight] = useState<Highlight | null>(null);
   const [open, setOpen] = useState(new Set<string>());
   const [sheet, setSheet] = useState(false);
   const viewport = useRef<HTMLDivElement | null>(null);
   const people = useMemo(() => new Map(store.people().map(p => [p.id, p])), [store]);
   const lineages = store.core().lineages;
   const lineEntry = lineId && store.get(lineId);
   const line = lineEntry && lineEntry.kind === 'lineage' ? lineEntry.row : null;
   const selectedEntry = sel ? store.get(sel) : null;
   const person = sel ? (selectedEntry?.kind === 'person' ? selectedEntry.row : null) :
      people.get(line?.to ?? 'jesus') ?? people.values().next().value;
   const selected = person?.id ?? '';
   const start = useMemo(() => startHighlight(people, selected), [people, selected]);
   const highlight = chosen ?? start;
   const choices = usePersonChoices(people);
   // treeLayout translates its labels: `t` renews when a dictionary part arrives late, so those labels refresh too
   // (final review m-7).
   const phone = useMediaQuery(PHONE);
   const layout = useMemo(() => treeLayout(people, { selected, level, highlight, open, line, locale, phone }),
      // eslint-disable-next-line react-hooks/exhaustive-deps -- `t` only marks the messages version
      [people, selected, level, highlight, open, line, locale, phone, t]);
   const counts = useMemo(() => {
      const anc = relatives(people, selected, 'anc'), desc = relatives(people, selected, 'desc');
      return { anc: anc.size, desc: desc.size, shownAnc: layout.nodes.filter(n => anc.has(n.id)).length,
         shownDesc: layout.nodes.filter(n => desc.has(n.id)).length };
   }, [people, selected, layout]);
   function select(id: string) { setViewParams({ sel: id, line: null }); }
   /** A tap on a person in the tree: when narrow it also opens the selection sheet (design §4.5). */
   function pick(id: string, source?: 'stub') {
      select(id);
      if (narrow && source !== 'stub') setSheet(true);
   }
   function toggleRun(pill: TreePill) {
      setOpen(previous => {
         const next = new Set(previous);
         for (const id of pill.run) {
            if (pill.kind === 'close') next.delete(id);
            else next.add(id);
         }
         return next;
      });
   }

   if (!person || (lineId !== null && !line)) return <EmptyState title={t('timeline.notShown')} />;
   const name = txt(person.name, locale);
   const summary = t('timeline.genealogy.takeaway', { name, anc: counts.shownAnc, desc: counts.shownDesc });
   // On touch there is no double click on the name: the sheet closes the generations opened below this person.
   const closeRuns = layout.runs.filter(p => p.kind === 'close' && p.child === person.id);
   return <div className="gen-page">
      <TimelineFilters count={filterCount({ level, highlight, open, checked: store.set === 'checked', start })}>
         <GenealogyFilters narrow={narrow} people={people} level={level} onLevel={next => { setLevel(next); setOpen(new Set()); }}
            open={open} onCloseOpened={() => setOpen(new Set())} pills={layout.runs} toggleRun={toggleRun}
            highlight={highlight} onHighlight={next => { setHighlight(next); setViewParams({ line: null }); }}
            line={line} lineages={lineages} selected={selected} select={select} shown={layout.nodes.length} />
      </TimelineFilters>
      <div className="gen-columns"><div className="gen-main">
         <div className="gen-strip tl-card-panel">
            {/* Everyone loaded, not only the people shown (review #14): a person filtered out by the level still opens. */}
            <select aria-label={t('timeline.genealogy.selected')} value={selected} onChange={event => select(event.target.value)}>
               {choices.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <PersonSearch choices={choices} select={select} />
            <span>{line ? t('timeline.genealogy.lineNote.line', { title: txt(line.title, locale) }) : t(`timeline.genealogy.lineNote.${highlight}`)}</span>
            {line && <><ReviewMark review={line.review} /><UnverifiedLinksNote count={line.unverifiedLinks} />
               <EntrySources key={line.id} sources={line.sources} params={params} /></>}
         </div>
         <TreeCanvas layout={layout} selected={selected} name={name} summary={summary} select={pick} toggleRun={toggleRun} viewportRef={viewport}
            highlight={line ? 'both' : highlight} />
      </div>
      <GenealogyPanels store={store} people={people} person={person} params={params} counts={counts} select={select} />
      </div>
      <SelectionSheet open={narrow && sheet} onClose={() => setSheet(false)} title={name} returnFocus={viewport}>
         <EntrySelection store={store} entry={{ kind: 'person', row: person }} params={params}
            extra={closeRuns.length > 0 && <Button onClick={() => closeRuns.forEach(toggleRun)}>{t('timeline.genealogy.closeGenerations')}</Button>} />
      </SelectionSheet>
   </div>;
}
