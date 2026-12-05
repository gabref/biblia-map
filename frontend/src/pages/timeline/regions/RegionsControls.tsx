import { useLocale, useT } from '../../../i18n';
import type { Region } from '../../../timeline/contract';
import { paletteVar } from '../../../timeline/format/colors';
import { txt } from '../../../timeline/format/text';
import { windowLabel } from '../../../timeline/scale/windows';
import { DotLegend, roleLegend } from '../../../timeline/ui/DotLegend';
import { ZoomBar } from '../../../timeline/ui/ZoomBar';
import { LANE_TYPES, type LaneType } from './regionsLayout';

interface Props {
   lanes: ReadonlySet<LaneType>; toggleLane(type: LaneType): void;
   regions: Region[]; selectedRegions: ReadonlySet<string> | null; toggleRegion(id: string): void;
   collapse(all: boolean): void; window: [number, number] | null;
   zoom(factor: number): void; pan(fraction: number): void; reset(): void;
}
export function RegionsControls(props: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
   return <div className="regions-controls">
      <div className="tl-seg" role="group" aria-label={t('timeline.regions.lanes')}>
         <span className="eyebrow">{t('timeline.regions.lanes')}</span>
         {LANE_TYPES.map(type => <button key={type} type="button" disabled={props.lanes.size === 1 && props.lanes.has(type)} aria-pressed={props.lanes.has(type)}
            onClick={() => props.toggleLane(type)}>{t(`timeline.regions.lane.${type}`)}</button>)}
      </div>
      <div className="tl-seg" role="group" aria-label={t('timeline.regions.regions')}>
         <span className="eyebrow">{t('timeline.regions.regions')}</span>
         {props.regions.map(r => <button key={r.id} type="button" aria-pressed={!props.selectedRegions || props.selectedRegions.has(r.id)}
            disabled={(props.selectedRegions?.size ?? props.regions.length) === 1 && (!props.selectedRegions || props.selectedRegions.has(r.id))}
            onClick={() => props.toggleRegion(r.id)}>{txt(r.name, locale)}</button>)}
         <button type="button" onClick={() => props.collapse(true)}>{t('timeline.regions.collapseAll')}</button>
         <button type="button" onClick={() => props.collapse(false)}>{t('timeline.regions.expandAll')}</button>
      </div>
      <div className="regions-zoom"><span className="eyebrow">{t('timeline.regions.zoom')}</span>
         <ZoomBar label={windowLabel(props.window, locale)} onZoomIn={() => props.zoom(1.5)} onZoomOut={() => props.zoom(1 / 1.5)}
            onBack={() => props.pan(-0.25)} onForward={() => props.pan(0.25)} onAll={props.reset} allPressed={!props.window} hint={t('timeline.regions.zoomHint')} />
      </div>
   </div>;
}

export function RegionsLegends(): React.ReactElement {
   const t = useT();
   return <div className="regions-legends">
      <DotLegend title={t('timeline.legend.roles')} items={[ ...roleLegend(t), { label: t('timeline.legend.selected'), color: 'var(--select)', shape: 'bar' } ]} />
      <div className="tl-legend"><strong>{t('timeline.regions.shape.title')}</strong>
         {([ 'solid', 'hollow', 'line', 'uncertain', 'move', 'chapter', 'event', 'intensity' ] as const).map(shape => <span key={shape}>
            <i aria-hidden="true" className={'regions-key-' + shape} style={shape === 'chapter' ? { background: paletteVar('c4') } : undefined} />
            {t(shape === 'uncertain' ? 'timeline.legend.uncertain' : `timeline.regions.shape.${shape}`)}
         </span>)}
      </div>
   </div>;
}
