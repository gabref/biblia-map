/**
 * Order of the main navigation per layout.
 *
 * - Sidebar (above 1100px): the five study pages, a separator, then the Timeline section
 *   (Timeline with its views, Research, Contribute), as in the design prototype.
 * - Tablet bar (761-1100px): the order the tabs have always had.
 * - Phone bar (760px and under): six tabs; Research and Contribute live inside Timeline
 *   (mobile design 2.2).
 */
export type NavLayout = 'sidebar' | 'tablet' | 'phone';

const BAR_ORDER = [ 'home', 'verse', 'read', 'insights', 'timeline', 'research', 'contribute', 'study' ] as const;
const SIDEBAR_ORDER = [ 'home', 'verse', 'read', 'insights', 'study', 'timeline', 'research', 'contribute' ] as const;

export type NavOrderId = (typeof BAR_ORDER)[number];

/** The sidebar draws a separator just before this item. */
export const SIDEBAR_SECTION_START: NavOrderId = 'timeline';

export function orderNavItems<T extends { id: NavOrderId }>(items: readonly T[], layout: NavLayout): T[] {
   const order: readonly NavOrderId[] = layout === 'sidebar' ? SIDEBAR_ORDER : BAR_ORDER;
   const byId = new Map(items.map((item) => [ item.id, item ]));

   return order
      .filter((id) => layout !== 'phone' || (id !== 'research' && id !== 'contribute'))
      .flatMap((id) => {
         const item = byId.get(id);

         return item ? [ item ] : [];
      });
}
