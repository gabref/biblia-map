import { useT } from '../../i18n';
import { useTimelineNarrow } from './TimelineFilters';

export interface ZoomBarProps {
   label: string; onZoomIn(): void; onZoomOut(): void; onBack?(): void; onForward?(): void;
   onAll?(): void; allPressed?: boolean; hint?: string;
   /**
    * Keep "All" when narrow. Under 900px a bar sits under a chart whose period strip has its own
    * "All", so the bar drops it; a bar with no period strip (the prophecies canon band) keeps it.
    */
   keepAll?: boolean;
}
/**
 * `[−] [‹] label [›] [+]`. When narrow (design §4.6) the view renders it under the chart, one row
 * of 44px buttons; the hint moves to "About this view" and is not shown here.
 */
export function ZoomBar({ label, onZoomIn, onZoomOut, onBack, onForward, onAll, allPressed, hint, keepAll }: ZoomBarProps): React.ReactElement {
   const t = useT();
   const narrow = useTimelineNarrow();
   return <div className="tl-zoom tl-zoombar">
      <button type="button" aria-label={t('timeline.zoom.out')} onClick={onZoomOut}>−</button>
      {onBack && <button type="button" aria-label={t('timeline.zoom.back')} onClick={onBack}>‹</button>}
      {label && <span className="tl-zoom-label">{label}</span>}
      {onForward && <button type="button" aria-label={t('timeline.zoom.forward')} onClick={onForward}>›</button>}
      <button type="button" aria-label={t('timeline.zoom.in')} onClick={onZoomIn}>+</button>
      {onAll && (!narrow || keepAll) && <button type="button" aria-pressed={allPressed} onClick={onAll}>{t('timeline.zoom.all')}</button>}
      {hint && !narrow && <small>{hint}</small>}
   </div>;
}
