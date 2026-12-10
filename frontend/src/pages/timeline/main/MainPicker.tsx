import { useLocale, useT } from '../../../i18n';
import type { TimelineStore } from '../../../timeline/data/store';
import { chapterName, entryName } from '../../../timeline/format/entries';
import { parseTarget, type Target } from './whoSpeaks';

/** Pick a chapter to pin, a target the chapters refer to, or a year on the lower axis, from lists (keyboard, screen readers). */
export function Picker({ store, onPin, onTarget, minor }: {
   store: TimelineStore; onPin(id: string): void; onTarget(target: Target | null): void; minor: boolean;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   return <div className="main-picker main-row">
      <label>{t('timeline.kind.chapter')} <select value="" onChange={e => onPin(e.target.value)}>
         <option value="">—</option>{store.chapters().map(c => <option key={c.id} value={c.id}>{chapterName(c.id,store,locale)}
            {!c.written && ' · ' + t('timeline.main.dateNotVerified')}</option>)}</select></label>
      <label>{t('timeline.main.refersTo')} <select value="" onChange={e => onTarget(parseTarget(e.target.value, store))}>
         <option value="">—</option><option value="future">{t('timeline.zone.future')}</option>
         {[...store.events().filter(e => e.kind === 'event'), ...store.people(), ...store.core().groups.filter(g => g.scope === 'world')]
            .filter(e => minor || e.importance !== 'minor').map(row => <option key={row.id} value={row.id}>{entryName(store.get(row.id)!,store,locale)}</option>)}
      </select></label>
      <form className="main-row" onSubmit={e => {
         e.preventDefault();
         const input = e.currentTarget.elements.namedItem('year') as HTMLInputElement;
         if (Number.isSafeInteger(input.valueAsNumber)) onTarget({ kind: 'years', lo: input.valueAsNumber, hi: input.valueAsNumber });
      }}><label>{t('timeline.main.axisYear')} <input type="number" step={1} required name="year" /></label>
         <button type="submit" className="main-mini">{t('timeline.main.selectYear')}</button></form>
   </div>;
}
