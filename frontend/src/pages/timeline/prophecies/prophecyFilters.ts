import type { FulfilmentKind, SetId } from '../../../timeline/contract';
import { FAN } from './fanLayout';

export const KINDS: readonly FulfilmentKind[] = [ 'literal', 'partial', 'major', 'type', 'antitype' ];
export const ZONES = [ 'bible', 'modern', 'future' ] as const;
export type ListZone = typeof ZONES[number];

/** The view's filters: the fan's folded zones (0 = closed) and the list's kind and "Fulfilled in" chips. */
export interface ProphecyFilters {
   modern: number; future: number; kinds: readonly FulfilmentKind[]; zones: readonly ListZone[];
}
export const DEFAULT_FILTERS: ProphecyFilters = { modern: FAN.MODERN, future: FAN.FUTURE, kinds: KINDS, zones: ZONES };

/** Add or remove a chip; the last one stays on, so the list is never filtered to nothing by the chips alone. */
export function toggleValue<T>(values: readonly T[], value: T): readonly T[] {
   if (!values.includes(value)) return [ ...values, value ];
   return values.length === 1 ? values : values.filter(v => v !== value);
}

/**
 * The "Filters" count (design 4.1.1): Modern era or Future switched off (1 each), each kind and each
 * "Fulfilled in" switched off, and 1 for "Verified only". The fan / convergence switch is not a filter.
 */
export function filterCount(state: ProphecyFilters, set: SetId = 'all'): number {
   return (state.modern ? 0 : 1) + (state.future ? 0 : 1)
      + KINDS.filter(k => !state.kinds.includes(k)).length
      + ZONES.filter(z => !state.zones.includes(z)).length
      + (set === 'checked' ? 1 : 0);
}
