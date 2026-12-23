import { useEffect, useState } from 'react';
import { Sheet } from '../../../components/ui/Sheet';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useLocale, useT } from '../../../i18n';
import type { Person } from '../../../timeline/contract';
import { paletteVar } from '../../../timeline/format/colors';
import { txt } from '../../../timeline/format/text';
import { readStoredValue, writeStoredValue } from '../../../utils/storage';
import { importanceRank } from '../../../timeline/person';
import { formatMapDate } from './mapDates';

type Level = 0 | 1 | 2;
export interface PeopleChoice { level: Level; hidden: ReadonlySet<string>; extra: ReadonlySet<string> }
export const levelChoice = (level: Level): PeopleChoice => ({ level, hidden: new Set(), extra: new Set() });
const storageKey = 'bibliamap-map-people';
export function readPeopleChoice(): PeopleChoice {
   try {
      const value = JSON.parse(readStoredValue(storageKey) ?? 'null');
      if (value && [ 0, 1, 2 ].includes(value.level) && [ value.hidden, value.extra ].every(list =>
         Array.isArray(list) && list.every(v => typeof v === 'string'))) {
         return { level: value.level, hidden: new Set(value.hidden), extra: new Set(value.extra) };
      }
   } catch { /* Older or invalid choices fall back to the initial level. */ }
   return levelChoice(1);
}
export function savePeopleChoice(choice: PeopleChoice): void {
   writeStoredValue(storageKey, JSON.stringify({ level: choice.level, hidden: [...choice.hidden], extra: [...choice.extra] }));
}
export function isVisible(person: Person, choice: PeopleChoice): boolean {
   return choice.extra.has(person.id) || (importanceRank[person.importance] <= choice.level && !choice.hidden.has(person.id));
}
export function LevelButtons({ choice, onChange }: { choice: PeopleChoice; onChange(choice: PeopleChoice): void }): React.ReactElement {
   const t = useT();
   return <div role="group" className="map-chips" aria-label={t('timeline.map.picker.quick')}>
      {([ [ 0, 'main' ], [ 1, 'secondary' ], [ 2, 'all' ] ] as const).map(([ level, key ]) =>
         <button key={key} aria-pressed={choice.level === level && !choice.extra.size && !choice.hidden.size}
            onClick={() => onChange(levelChoice(level))}>{t(`timeline.map.level.${key}`)}</button>)}
   </div>;
}
export function PeoplePicker({ open, onClose, people, level, hidden, extra, onChange }: PeopleChoice & {
   open: boolean; onClose(): void; people: Person[]; onChange(choice: PeopleChoice): void;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   const [ query, setQuery ] = useState('');
   // Phones: a bottom sheet (design 1.7); the search field comes first, so it stays above the keyboard.
   const phone = useMediaQuery('(max-width: 760px)');
   const choice = { level, hidden, extra };
   useEffect(() => {
      if (!open) return;
      function escape(event: KeyboardEvent) { if (event.key === 'Escape') { event.preventDefault(); onClose(); } }
      document.addEventListener('keydown', escape);
      return () => document.removeEventListener('keydown', escape);
   }, [ open, onClose ]);
   function change(rows: Person[], show: boolean) {
      const hide = new Set(hidden), add = new Set(extra);
      for (const p of rows) {
         hide.delete(p.id); add.delete(p.id);
         if (show && importanceRank[p.importance] > level) add.add(p.id);
         if (!show && importanceRank[p.importance] <= level) hide.add(p.id);
      }
      onChange({ level, hidden: hide, extra: add });
   }
   const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(locale);
   const term = normalize(query.trim());
   const found = people.filter(p => normalize(txt(p.name, locale)).includes(term));
   return <Sheet open={open} onClose={onClose} side={phone ? 'bottom' : 'center'} size="lg" className="map-picker" title={t('timeline.map.picker.title')}
      description={t('timeline.map.filterCount', { shown: people.filter(p => isVisible(p, choice)).length, total: people.length })}
      footer={<><span className="caption">{t('timeline.map.picker.note')}</span>
         <button onClick={() => onChange(levelChoice(2))}>{t('timeline.map.picker.reset')}</button>
         <button className="map-primary" onClick={onClose}>{t('timeline.map.picker.done')}</button></>}>
      <input type="search" aria-label={t('timeline.map.picker.search')} placeholder={t('timeline.map.picker.search')}
         value={query} onChange={e => setQuery(e.target.value)} />
      <LevelButtons choice={choice} onChange={onChange} />
      {([ 'major', 'normal', 'minor' ] as const).map(importance => {
         const group = found.filter(p => p.importance === importance);
         if (!group.length) return null;
         const name = t(`timeline.map.picker.${importance}`);
         return <section key={importance} aria-label={name}>
            <div className="map-picker-group"><h3>{name}</h3>
               <span className="caption">{t('timeline.map.picker.count', { shown: group.filter(p => isVisible(p, choice)).length, total: group.length })}</span>
               <button onClick={() => change(group, true)}>{t('timeline.map.picker.all')}</button>
               <button onClick={() => change(group, false)}>{t('timeline.map.picker.none')}</button></div>
            <div className="map-picker-grid">{group.map(p => <label key={p.id}>
               <input type="checkbox" checked={isVisible(p, choice)} onChange={e => change([p], e.target.checked)} />
               <i className="map-dot" style={{ background: paletteVar(p.color) }} /><span>{txt(p.name, locale)}</span>
               <small>{formatMapDate({ from: p.born, to: p.died }, locale)}</small></label>)}</div>
         </section>;
      })}
      {!found.length && <p>{t('timeline.map.picker.empty')}</p>}
   </Sheet>;
}
