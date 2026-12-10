import type { MessageKey } from '../../i18n';
import { canonSection } from '../../pages/insights/canon';
import type { PaletteKey, PersonRole } from '../contract';

export function paletteVar(key: PaletteKey | 'neutral' | null): string {
   return key && key !== 'neutral' ? `var(--tl-${key})` : 'var(--ink-2)';
}
/** A chapter's canon-section colour (as in Insights), in three shades so neighbouring books part. */
export function chapterColor(book: number): string {
   const section = canonSection(book);
   const base = section.color;
   const shade = (book - section.first) % 3;
   return shade ? `color-mix(in oklab, ${base} 70%, var(--${shade === 1 ? 'ink' : 'bg'}))` : base;
}
/**
 * A book's colour for text (design N-3, final review I-4): in the light theme mixed half with ink, so the lighter shades
 * keep 4.5:1 on the chart backgrounds (the Regions book names); in the dark theme a fifth of ink lifts the darker shades
 * (Luke, Hosea) over 4.5:1 too.
 */
export function bookTextColor(book: number): string {
   const color = chapterColor(book);
   return `light-dark(color-mix(in oklab, ${color} 50%, var(--ink)), color-mix(in oklab, ${color} 80%, var(--ink)))`;
}
export const ROLE_GROUPS: ReadonlyArray<{ roles: PersonRole[]; key: PaletteKey | 'neutral'; label: MessageKey }> = [
   { roles: [ 'patriarch' ], key: 'c1', label: 'timeline.role.patriarch' },
   { roles: [ 'judge' ], key: 'c2', label: 'timeline.role.judge' },
   { roles: [ 'king', 'queen' ], key: 'c3', label: 'timeline.role.king' },
   { roles: [ 'prophet' ], key: 'c4', label: 'timeline.role.prophet' },
   { roles: [ 'priest' ], key: 'c5', label: 'timeline.role.priest' },
   { roles: [ 'apostle' ], key: 'c6', label: 'timeline.role.apostle' },
   { roles: [ 'disciple' ], key: 'c7', label: 'timeline.role.disciple' },
   { roles: [ 'ruler' ], key: 'c8', label: 'timeline.role.ruler' },
   { roles: [], key: 'neutral', label: 'timeline.role.none' },
];
