import { useState } from 'react';

interface VirtualRowsOptions { count: number; rowHeight: number; viewport: number; scrollTop: number; overscan?: number }
export function virtualRows({ count, rowHeight, viewport, scrollTop, overscan = 8 }: VirtualRowsOptions) {
   const top = Math.min(Math.max(0, scrollTop), Math.max(0, count * rowHeight - viewport));
   const start = Math.max(0, Math.floor(top / rowHeight) - overscan);
   const end = Math.min(count, Math.ceil((top + viewport) / rowHeight) + overscan);
   return { start, end, padTop: start * rowHeight, padBottom: (count - end) * rowHeight };
}
export function useVirtualRows(options: VirtualRowsOptions) { return virtualRows(options); }
export function VirtualList<T>({ items, rowHeight, maxHeight, renderRow, label }: {
   items: readonly T[]; rowHeight: number; maxHeight: number; renderRow(item: T, index: number): React.ReactNode; label: string;
}): React.ReactElement {
   const [ scrollTop, setScrollTop ] = useState(0);
   const { start, end, padTop, padBottom } = useVirtualRows({ count: items.length, rowHeight, viewport: maxHeight, scrollTop });
   return <div className="tl-scroll" role="region" aria-label={label} tabIndex={0} style={{ maxHeight }}
      onScroll={e => setScrollTop(e.currentTarget.scrollTop)}>
      <div role="list" aria-label={label} style={{ paddingTop: padTop, paddingBottom: padBottom }}>
         {items.slice(start, end).map((item, i) => <div key={start + i} role="listitem" aria-posinset={start + i + 1}
            aria-setsize={items.length} style={{ height: rowHeight }}>{renderRow(item, start + i)}</div>)}
      </div>
   </div>;
}
