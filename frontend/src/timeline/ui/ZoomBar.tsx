import { useT } from '../../i18n';

export interface ZoomBarProps {
   label: string; onZoomIn(): void; onZoomOut(): void; onBack?(): void; onForward?(): void;
   onAll?(): void; allPressed?: boolean; hint?: string;
}
export function ZoomBar({ label, onZoomIn, onZoomOut, onBack, onForward, onAll, allPressed, hint }: ZoomBarProps): React.ReactElement {
   const t = useT();
   return <div className="tl-zoom">
      <button type="button" aria-label={t('timeline.zoom.out')} onClick={onZoomOut}>−</button>
      {onBack && <button type="button" aria-label={t('timeline.zoom.back')} onClick={onBack}>‹</button>}
      {label && <span className="tl-zoom-label">{label}</span>}
      {onForward && <button type="button" aria-label={t('timeline.zoom.forward')} onClick={onForward}>›</button>}
      <button type="button" aria-label={t('timeline.zoom.in')} onClick={onZoomIn}>+</button>
      {onAll && <button type="button" aria-pressed={allPressed} onClick={onAll}>{t('timeline.zoom.all')}</button>}
      {hint && <small>{hint}</small>}
   </div>;
}
