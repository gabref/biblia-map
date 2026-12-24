import { FoldHorizontal } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useT } from '../../i18n';
import { goesLater } from '../scale/windows';
import './closeYears.css';

/** The period the reader had before the later years were opened: closing them goes back to it (null: all of the Bible's time). */
export function useYearsBefore(window: [ number, number ] | null) {
   const before = useRef(window), last = useRef(window);
   useEffect(() => {
      if (!goesLater(window)) before.current = null;
      else if (!goesLater(last.current)) before.current = last.current;
      last.current = window;
   }, [ window ]);
   return () => goesLater(before.current) ? null : before.current;
}

/** The way back from the opened years, on the chart itself while they are open (owner 2026-12-24). */
export function CloseYears({ onClose, ...props }: { onClose(): void; className?: string; style?: React.CSSProperties }): React.ReactElement {
   const t = useT();
   return <div {...props} className={'tl-close-years ' + (props.className ?? '')}>
      <button type="button" className="tl-years-button" title={t('timeline.years.closeHint')} onClick={onClose}
         onPointerDown={e => e.stopPropagation()}><FoldHorizontal size={13} aria-hidden="true" />{t('timeline.years.close')}</button></div>;
}
