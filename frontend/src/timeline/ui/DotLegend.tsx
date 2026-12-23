import { translate, useT, type Locale, type TranslateFn } from '../../i18n';
import { CANON_SECTIONS } from '../../pages/insights/canon';
import type { TimelineCore } from '../contract';
import { chapterColor, paletteVar, ROLE_GROUPS } from '../format/colors';
import { txt } from '../format/text';
import { Disclosure } from './Disclosure';
import { useTimelineNarrow } from './TimelineFilters';

/** One item per colour: neighbouring lands can share theirs (Egypt and the rest of Africa). */
export function landLegend(core: TimelineCore, locale: Locale) {
   const lands = core.regions.filter(r => !r.parent);
   return [ ...new Set(lands.map(r => r.color)) ].map(color => ({
      label: lands.filter(r => r.color === color).map(r => txt(r.name, locale)).join(' · '), color: paletteVar(color), shape: 'diamond' as const,
   })).concat({ label: translate(locale, 'timeline.legend.otherLands'), color: paletteVar(null), shape: 'diamond' as const });
}
export function roleLegend(t: TranslateFn) {
   return ROLE_GROUPS.map(group => ({ label: t(group.label), color: paletteVar(group.key), shape: 'bar' as const }));
}
export function sectionLegend(t: TranslateFn) {
   return CANON_SECTIONS.map(s => ({ label: t(s.labelKey), color: chapterColor(s.first), shape: 'square' as const }));
}
export function DotLegend({ title, items }: { title: string; items: ReadonlyArray<{
   label: string; color: string; shape?: 'dot' | 'diamond' | 'square' | 'bar';
}> }): React.ReactElement {
   return <div className="tl-legend"><strong>{title}</strong>{items.map(item => <span key={item.label}>
      <i aria-hidden="true" data-shape={item.shape ?? 'dot'} style={{ background: item.color }} />{item.label}
   </span>)}</div>;
}
/**
 * Wraps a view's legends (one or several `DotLegend`s and its own keys). When narrow they sit
 * closed in one "Legend" disclosure under the chart (design §4.1); from 900px they render in place.
 */
export function LegendDisclosure({ children }: { children: React.ReactNode }): React.ReactElement {
   const t = useT();
   const narrow = useTimelineNarrow();
   return narrow
      ? <Disclosure label={t('timeline.legend.title')}><div className="tl-legends">{children}</div></Disclosure>
      : <>{children}</>;
}
