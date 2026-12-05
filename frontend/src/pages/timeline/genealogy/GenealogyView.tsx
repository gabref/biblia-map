import { useMemo, useState } from 'react';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useLocale, useT } from '../../../i18n';
import { useRoute } from '../../../routing/routes';
import { useTimeline } from '../../../timeline/data/hooks';
import type { TimelineStore } from '../../../timeline/data/store';
import { txt } from '../../../timeline/format/text';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { TimelineGate } from '../../../timeline/ui/TimelineGate';
import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';
import { setViewParams, useViewParam } from '../../../timeline/urlState';
import { FIRST_FILES, type TimelineViewProps } from '../../../timeline/views';
import { GenealogyPanels } from './GenealogyPanels';
import { TreeCanvas } from './TreeCanvas';
import { relatives, treeLayout, type Highlight, type Level, type TreePill } from './treeLayout';
import './genealogy.css';

export function GenealogyView(_props: TimelineViewProps): React.ReactElement {
   const t = useT();
   const state = useTimeline(FIRST_FILES.genealogy, { idle: [ 'research/index.json' ] });
   return <TimelineLayout view="genealogy" title={t('timeline.view.genealogy.title')} description={t('timeline.view.genealogy.description')}>
      <TimelineGate state={state} isEmpty={s => s.people().length === 0}>
         {store => <FamilyTree key={store.set} store={store} />}
      </TimelineGate>
   </TimelineLayout>;
}

function FamilyTree({ store }: { store: TimelineStore }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const { params } = useRoute();
   const sel = useViewParam('sel'), lineId = useViewParam('line');
   const [level, setLevel] = useState<Level>(1);
   const [highlight, setHighlight] = useState<Highlight>('anc');
   const [open, setOpen] = useState(new Set<string>());
   const [more, setMore] = useState(false);
   const people = useMemo(() => new Map(store.people().map(p => [p.id, p])), [store]);
   const lineages = store.core().lineages;
   const lineEntry = lineId && store.get(lineId);
   const line = lineEntry && lineEntry.kind === 'lineage' ? lineEntry.row : null;
   const selectedEntry = sel ? store.get(sel) : null;
   const person = sel ? (selectedEntry?.kind === 'person' ? selectedEntry.row : null) :
      people.get(line?.to ?? 'jesus') ?? people.values().next().value;
   const selected = person?.id ?? '';
   const layout = useMemo(() => treeLayout(people, { selected, level, highlight, open, line, locale }),
      [people, selected, level, highlight, open, line, locale]);
   const counts = useMemo(() => {
      const anc = relatives(people, selected, 'anc'), desc = relatives(people, selected, 'desc');
      return { anc: anc.size, desc: desc.size, shownAnc: layout.nodes.filter(n => anc.has(n.id)).length,
         shownDesc: layout.nodes.filter(n => desc.has(n.id)).length };
   }, [people, selected, layout]);
   const legal = useMemo(() => [...people.values()].filter(p =>
      [...p.parents, ...p.ancestors].some(link => link.kind === 'legal')), [people]);
   function select(id: string) { setViewParams({ sel: id, line: null }); }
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
   return <div className="gen-page">
      <section className="panel gen-filters">
         <div className="gen-filter-row">
            <Disclosure label={t('timeline.genealogy.show')} defaultOpen>
               <div className="tl-seg">{(['main', 'secondary', 'all'] as const).map((key, i) =>
                  <button type="button" key={key} aria-pressed={i === level} onClick={() => { setLevel(i as Level); setOpen(new Set()); }}>
                     {t(`timeline.genealogy.level.${key}`)}</button>)}
                  {open.size > 0 && <button type="button" onClick={() => setOpen(new Set())}>{t('timeline.genealogy.closeOpened')}</button>}
               </div>
               {layout.pills.some(p => p.kind !== 'gap') && <div className="tl-seg gen-run-controls">
                  {layout.pills.filter(p => p.kind !== 'gap').map(p => <button key={p.id} type="button" onClick={() => toggleRun(p)}>
                     {txt(people.get(p.child)!.name, locale)} · {p.label}
                  </button>)}
               </div>}
            </Disclosure>
            <Disclosure label={t('timeline.genealogy.lightUp')} defaultOpen>
               <div className="tl-seg">{(['anc', 'desc', 'both'] as const).map(h =>
                  <button type="button" key={h} aria-pressed={!line && highlight === h} onClick={() => { setHighlight(h); setViewParams({ line: null }); }}>
                     {t(`timeline.genealogy.hl.${h}`)}</button>)}</div>
            </Disclosure>
            <span className="gen-count">{t('timeline.genealogy.count', { count: layout.nodes.length })}</span>
         </div>
         <Disclosure label={t('timeline.genealogy.cases')}>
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
         </Disclosure>
      </section>
      <div className="gen-columns"><div className="gen-main">
         <div className="gen-strip">
            <select aria-label={t('timeline.genealogy.selected')} value={selected} onChange={event => select(event.target.value)}>
               {layout.nodes.map(n => <option key={n.id} value={n.id}>{txt(n.person.name, locale)}</option>)}
            </select>
            <span>{line ? t('timeline.genealogy.lineNote.line', { title: txt(line.title, locale) }) : t(`timeline.genealogy.lineNote.${highlight}`)}</span>
            {line && <><ReviewMark review={line.review} /><UnverifiedLinksNote count={line.unverifiedLinks} /></>}
         </div>
         <TreeCanvas layout={layout} selected={selected} summary={summary} select={select} toggleRun={toggleRun} />
      </div>
      <GenealogyPanels store={store} people={people} person={person} params={params} counts={counts} select={select} />
      </div>
   </div>;
}
