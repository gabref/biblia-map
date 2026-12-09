import { useLayoutEffect, type RefObject } from 'react';

/**
 * Marks a list that scrolls sideways with `data-overflow-start` / `data-overflow-end` ("true" while content is hidden
 * past that edge), so CSS fades only an edge that has something behind it. `key` re-measures when the content changes.
 */
export function useOverflowEdges(ref: RefObject<HTMLElement | null>, key?: unknown): void {
   useLayoutEffect(() => {
      const list = ref.current;
      if (!list) return undefined;
      const update = (): void => {
         list.dataset.overflowStart = String(list.scrollLeft > 1);
         list.dataset.overflowEnd = String(list.scrollLeft + list.clientWidth < list.scrollWidth - 1);
      };
      update();
      list.addEventListener('scroll', update, { passive: true });
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
      observer?.observe(list);
      return () => {
         list.removeEventListener('scroll', update);
         observer?.disconnect();
      };
   }, [ ref, key ]);
}
