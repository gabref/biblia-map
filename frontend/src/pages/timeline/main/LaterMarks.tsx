import { useMemo } from 'react';
import { UnfoldHorizontal } from 'lucide-react';
import { useT } from '../../../i18n';
import type { TimelineStore } from '../../../timeline/data/store';
import { paletteVar } from '../../../timeline/format/colors';
import { whenMid } from '../../../timeline/format/dates';
import type { TimeScale } from '../../../timeline/scale/timeScale';
import { TextMark } from '../../../timeline/ui/TextMark';
import { braidCurve, clippedX, textY, visible, type EventRow } from './mainLayout';

/** The kinds of text in the order of the legend; a find is told by its lane. */
const KINDS = [ 'manuscript', 'version', 'edition', 'writer', 'inscription', 'find' ] as const;

/**
 * From when a text was written, above, to when it was found again, below: faint while both are in view, strong when either
 * is picked, then also from the window's edge. `rowOf`: where the lanes below draw an event.
 */
export function FoundCurves({ store, scale, texts, writingAxis, referredAxis, selected, rowOf }: {
   store: TimelineStore; scale: TimeScale; texts: readonly EventRow[]; writingAxis: number; referredAxis: number; selected: string | null;
   rowOf(id: string): number | undefined;
}): React.ReactElement {
   // eslint-disable-next-line react-hooks/exhaustive-deps -- the store's files load in place (version)
   const links = useMemo(() => store.events().flatMap(text => (text.foundBy ?? []).flatMap(id => {
      const find = store.get(id), written = whenMid(text.when), year = find?.kind === 'event' ? whenMid(find.row.when) : null;
      if (find?.kind !== 'event' || written === null || year === null) return [];
      const x1 = clippedX(written, scale), x2 = clippedX(year, scale);
      return x1 === null || x2 === null || Math.abs(x1 - x2) < 1 ? [] : [ { text: text.id, find: id, x1, x2, color: paletteVar(text.color),
         writtenIn: visible(text.when, scale), foundIn: visible(find.row.when, scale) } ];
   })), [ store, store.version, scale ]);
   const drawn = new Map(texts.map(row => [ row.id, row ]));
   return <g pointerEvents="none">{links.map(({ text, find, x1, x2, color, writtenIn, foundIn }) => {
      const strong = selected === text || selected === find, row = drawn.get(text), y = rowOf(find);
      if (strong ? !writtenIn && !foundIn : !row || !foundIn) return null;
      return <g key={text + '/' + find} data-found={find} stroke={color} fill="none">
         <path d={braidCurve(x1, writingAxis + 3, x2, referredAxis - 4)} opacity={strong ? 0.95 : 0.28} strokeWidth={strong ? 1.7 : 1}
            strokeDasharray={writtenIn && foundIn ? undefined : '2 3'} />
         {strong && <g stroke="var(--gilt)" strokeDasharray="1 3">
            {row && <path d={`M${x1} ${writingAxis - 3}V${textY(writingAxis, row.row) + 7}`} />}
            {y !== undefined && foundIn && <path d={`M${x2} ${referredAxis + 3}V${y - 7}`} />}</g>}
      </g>;
   })}</g>;
}

/** The break of the axis opens the years it skips. On the drawing, not in it: that is an image to a screen reader. `x`, `y`: 0–1. */
export function OpenYearsButton({ x, y, onOpen }: { x: number; y: number; onOpen(): void }): React.ReactElement {
   const t = useT(), label = t('timeline.main.later.open');
   return <button type="button" className="tl-years-button main-open-years" style={{ left: x * 100 + '%', top: y * 100 + '%' }} title={label} aria-label={label} onClick={onOpen}>
      <UnfoldHorizontal size={13} aria-hidden="true" />{t('timeline.main.later.openShort')}</button>;
}

export function TextLegend({ kinds }: { kinds: ReadonlySet<string> }): React.ReactElement {
   const t = useT();
   return <div className="tl-legend"><strong>{t('timeline.main.lane.texts')}</strong>{KINDS.filter(kind => kinds.has(kind)).map(kind => <span key={kind}>
      <svg aria-hidden="true" width={12} height={12} viewBox="0 0 12 12"><TextMark kind={kind} x={6} y={6} r={4.6} color="var(--ink-2)" /></svg>
      {t(`timeline.textKind.${kind}`)}</span>)}</div>;
}
