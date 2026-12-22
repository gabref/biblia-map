import type { Person } from '../../../timeline/contract';

export function groupBy<T, K>(items: Iterable<T>, key: (item: T) => K) {
   const groups = new Map<K, T[]>();
   for (const item of items) {
      const k = key(item), group = groups.get(k);
      if (group) group.push(item);
      else groups.set(k, [item]);
   }
   return groups;
}

export function kinIds(person: Person | undefined, direction: 'anc' | 'desc') {
   if (!person) return [];
   const kin = direction === 'anc' ? [...person.parents, ...person.ancestors] : [...person.children, ...person.descendants];
   return kin.map(link => link.person);
}

/** Walk in discovery order. Set iteration visits new entries once, even in a cycle.
 * A targeted search stops as soon as the requested relative is found. */
export function reach(start: string, next: (id: string) => string[], stopAt?: string, limit = Infinity) {
   const seen = new Set([start]);
   let visited = 0;
   walk: for (const id of seen) {
      if (visited++ >= limit) break;
      for (const other of next(id)) {
         seen.add(other);
         if (other === stopAt) {
            if (other === start) return seen; // A cycle really did lead back to the requested person.
            break walk;
         }
      }
   }
   seen.delete(start);
   return seen;
}

/** A measured length without float noise. During the page's entrance (a translate) a 658 px box can measure
 * 657.99994, and a name ending exactly on its edge would not fit. Browsers lay out in 1/64 px, so real sizes stay. */
export const layoutPx = (measured: number) => Math.round(measured * 64) / 64;
