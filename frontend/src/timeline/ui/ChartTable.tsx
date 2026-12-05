import { useState } from 'react';
import { useT } from '../../i18n';
import { Disclosure } from './Disclosure';
import { useVirtualRows } from './VirtualList';

interface TableProps {
   caption: string; columns: ReadonlyArray<{ key: string; label: string }>; rows: ReadonlyArray<Record<string, string>>;
}

export function ChartTable(props: TableProps): React.ReactElement {
   const t = useT();
   return <Disclosure label={t('timeline.table.show')}><TableContents {...props} /></Disclosure>;
}

function TableContents({ caption, columns, rows }: TableProps): React.ReactElement {
   const [ top, setTop ] = useState(0);
   const virtual = rows.length > 200;
   const { start, end, padTop, padBottom } = useVirtualRows({ count: rows.length, rowHeight: 32, viewport: 480, scrollTop: top });
   function spacer(h: number) {
      return virtual && h > 0 ? <tr aria-hidden="true"><td colSpan={columns.length} style={{ height: h, padding: 0 }} /></tr> : null;
   }
   return <div className="tl-scroll" style={{ maxHeight: virtual ? 480 : undefined }} tabIndex={virtual ? 0 : undefined}
      role="region" aria-label={caption} onScroll={e => setTop(e.currentTarget.scrollTop)}>
      <table className="tl-table" aria-rowcount={rows.length + 1}>
         <caption>{caption}</caption>
         <thead><tr>{columns.map(c => <th scope="col" key={c.key}>{c.label}</th>)}</tr></thead>
         <tbody>{spacer(padTop)}{(virtual ? rows.slice(start, end) : rows).map((row, i) => <tr key={(virtual ? start : 0) + i}
            aria-rowindex={(virtual ? start : 0) + i + 2}>
            {columns.map(c => <td key={c.key}>{row[c.key]}</td>)}
         </tr>)}{spacer(padBottom)}</tbody>
      </table>
   </div>;
}
