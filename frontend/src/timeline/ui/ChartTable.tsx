import { useId, useMemo, useState } from 'react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useT } from '../../i18n';
import { Disclosure } from './Disclosure';
import { useVirtualRows } from './VirtualList';

type Rows = ReadonlyArray<Record<string, string>>;
interface TableProps {
   caption: string; columns: ReadonlyArray<{ key: string; label: string }>; rows: Rows | (() => Rows);
   /** The disclosure's label, where one page has two tables (default "Show as a table"). */
   label?: string;
}
/** Rows are 44px in the tap band (timeline.css); the virtual window has to use the same height. */
const TAP_BAND = '(max-width: 760px), (pointer: coarse)';

export function ChartTable(props: TableProps): React.ReactElement {
   const t = useT();
   return <Disclosure label={props.label ?? t('timeline.table.show')}><TableContents {...props} /></Disclosure>;
}

function TableContents({ caption, columns, rows: source }: TableProps): React.ReactElement {
   // Disclosure does not mount this component (or format factory rows) until the table opens.
   const rows = useMemo(() => typeof source === 'function' ? source() : source, [source]);
   const [ top, setTop ] = useState(0);
   const captionId = useId();
   const rowHeight = useMediaQuery(TAP_BAND) ? 44 : 32;
   const virtual = rows.length > 200;
   const { start, end, padTop, padBottom } = useVirtualRows({ count: rows.length, rowHeight, viewport: 480, scrollTop: top });
   function spacer(h: number) {
      return virtual && h > 0 ? <tr aria-hidden="true"><td colSpan={columns.length} style={{ height: h, padding: 0 }} /></tr> : null;
   }
   // Always a focusable region: on a phone the table scrolls sideways (and down when virtual).
   return <div className="tl-scroll" style={{ maxHeight: virtual ? 480 : undefined }} tabIndex={0}
      role="region" aria-labelledby={captionId} onScroll={e => setTop(e.currentTarget.scrollTop)}>
      <table className="tl-table" aria-rowcount={rows.length + 1}>
         <caption id={captionId}><span className="tl-table-caption">{caption}</span></caption>
         <thead><tr>{columns.map(c => <th scope="col" key={c.key}>{c.label}</th>)}</tr></thead>
         <tbody>{spacer(padTop)}{(virtual ? rows.slice(start, end) : rows).map((row, i) => <tr key={(virtual ? start : 0) + i}
            aria-rowindex={(virtual ? start : 0) + i + 2}>
            {columns.map(c => <td key={c.key}>{row[c.key]}</td>)}
         </tr>)}{spacer(padBottom)}</tbody>
      </table>
   </div>;
}
