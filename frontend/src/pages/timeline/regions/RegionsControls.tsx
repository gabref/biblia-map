import { leadWithVisible } from '../../../lib/accessibleName';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useLocale, useT } from '../../../i18n';
import type { Region, SetId } from '../../../timeline/contract';
import { txt } from '../../../timeline/format/text';
import { windowLabel } from '../../../timeline/scale/windows';
import { DotLegend, LegendDisclosure, roleLegend } from '../../../timeline/ui/DotLegend';
import { useTimelineNarrow } from '../../../timeline/ui/TimelineFilters';
import { ZoomBar } from '../../../timeline/ui/ZoomBar';
import { LANE_TYPES, type LaneType } from './regionsLayout';

/**
 * Active filters for the "Filters" button (design 4.1.1): each lane kind switched off, each region switched off,
 * and "Verified only". Collapsing lanes is not a filter.
 */
export function filterCount({ lanes, regions, roots, set }: {
   lanes: ReadonlySet<LaneType>; regions: ReadonlySet<string> | null; roots: readonly Region[]; set: SetId;
}): number {
   return LANE_TYPES.filter(type => !lanes.has(type)).length + (regions ? roots.filter(r => !regions.has(r.id)).length : 0)
      + (set === 'checked' ? 1 : 0);
}

export interface RegionsZoomProps {
   window: [number, number] | null; zoom(factor: number): void; pan(fraction: number): void; reset(): void;
}
export function RegionsZoomBar(props: RegionsZoomProps): React.ReactElement {
   const t = useT(), locale = useLocale(), coarse = useMediaQuery('(pointer: coarse)');
   return <ZoomBar label={windowLabel(props.window, locale)} onZoomIn={() => props.zoom(1.5)} onZoomOut={() => props.zoom(1 / 1.5)}
      onBack={() => props.pan(-0.25)} onForward={() => props.pan(0.25)} onAll={props.reset} allPressed={!props.window}
      hint={t(coarse ? 'timeline.zoom.hintTouch' : 'timeline.regions.zoomHint')} />;
}

interface Props extends RegionsZoomProps {
   lanes: ReadonlySet<LaneType>; toggleLane(type: LaneType): void;
   regions: Region[]; selectedRegions: ReadonlySet<string> | null; toggleRegion(id: string): void;
   collapse(all: boolean): void;
}
/** Lanes and regions. When narrow they sit in the filters sheet and the zoom bar is under the chart (design 5.9). */
export function RegionsControls(props: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
   const narrow = useTimelineNarrow();
   const collapse = <>
      <button type="button" onClick={() => props.collapse(true)}>{t('timeline.regions.collapseAll')}</button>
      <button type="button" onClick={() => props.collapse(false)}>{t('timeline.regions.expandAll')}</button>
   </>;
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
            // The chip shows the short name; its accessible name and tooltip are the full one (R2-10), led by the short
            // one where the full name does not contain it ("Greece").
            aria-label={r.short ? leadWithVisible(txt(r.short, locale), txt(r.name, locale)) : undefined} title={r.short ? txt(r.name, locale) : undefined}
            onClick={() => props.toggleRegion(r.id)}>{txt(r.short ?? r.name, locale)}</button>)}
         {!narrow && collapse}
      </div>
      {narrow ? <div className="tl-seg">{collapse}</div> : <div className="regions-zoom"><span className="eyebrow">{t('timeline.regions.zoom')}</span>
         <RegionsZoomBar {...props} />
      </div>}
   </div>;
}

export function RegionsLegends(): React.ReactElement {
   const t = useT();
   return <LegendDisclosure><div className="regions-legends">
      <DotLegend title={t('timeline.legend.roles')} items={[ ...roleLegend(t), { label: t('timeline.legend.selected'), color: 'var(--select)', shape: 'bar' } ]} />
      <div className="tl-legend"><strong>{t('timeline.regions.shape.title')}</strong>
         {([ 'solid', 'hollow', 'line', 'uncertain', 'move', 'chapter', 'event', 'intensity' ] as const).map(shape => <span key={shape}>
            <i aria-hidden="true" className={'regions-key-' + shape} style={shape === 'chapter' ? { background: 'var(--ink-2)' } : undefined} />
            {t(shape === 'uncertain' ? 'timeline.legend.uncertain' : `timeline.regions.shape.${shape}`)}
         </span>)}
      </div>
   </div></LegendDisclosure>;
}
