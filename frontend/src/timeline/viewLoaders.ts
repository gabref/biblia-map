import { lazy } from 'react';

import type { TimelineViewId } from './views';

/** Boot, navigation and React.lazy share the same imports. */
const loaders = {
   main: () => import('../pages/timeline/main/MainView').then((m) => ({ default: m.MainView })),
   regions: () => import('../pages/timeline/regions/RegionsView').then((m) => ({ default: m.RegionsView })),
   map: () => import('../pages/timeline/map/MapView').then((m) => ({ default: m.MapView })),
   genealogy: () => import('../pages/timeline/genealogy/GenealogyView').then((m) => ({ default: m.GenealogyView })),
   spiral: () => import('../pages/timeline/spiral/SpiralView').then((m) => ({ default: m.SpiralView })),
   prophecies: () => import('../pages/timeline/prophecies/PropheciesView').then((m) => ({ default: m.PropheciesView })),
};

export const timelineViews = {
   main: lazy(loaders.main),
   regions: lazy(loaders.regions),
   map: lazy(loaders.map),
   genealogy: lazy(loaders.genealogy),
   spiral: lazy(loaders.spiral),
   prophecies: lazy(loaders.prophecies),
};

export function preloadTimelineView(view: TimelineViewId): void {
   void loaders[view]().catch(() => undefined);
}
