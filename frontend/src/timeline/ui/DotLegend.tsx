import { translate, type Locale, type TranslateFn } from '../../i18n';
import { CANON_SECTIONS } from '../../pages/insights/canon';
import type { TimelineCore } from '../contract';
import { chapterColor, paletteVar, ROLE_GROUPS } from '../format/colors';
import { txt } from '../format/text';

export function landLegend(core: TimelineCore, locale: Locale) {
   return [ ...core.regions.filter(r => !r.parent).map(r => ({
      label: txt(r.name, locale), color: paletteVar(r.color), shape: 'diamond' as const,
   })), { label: translate(locale, 'timeline.legend.otherLands'), color: paletteVar(null), shape: 'diamond' as const } ];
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
