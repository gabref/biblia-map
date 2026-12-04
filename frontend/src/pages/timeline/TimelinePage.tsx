import { lazy, Suspense } from 'react';

import { LoadingShimmer } from '../../components/LoadingShimmer';
import type { TimelinePageProps } from '../../routing/pageRegistry';

const views = {
   main: lazy(() => import('./main/MainView').then((m) => ({ default: m.MainView }))),
   regions: lazy(() => import('./regions/RegionsView').then((m) => ({ default: m.RegionsView }))),
   map: lazy(() => import('./map/MapView').then((m) => ({ default: m.MapView }))),
   genealogy: lazy(() => import('./genealogy/GenealogyView').then((m) => ({ default: m.GenealogyView }))),
   spiral: lazy(() => import('./spiral/SpiralView').then((m) => ({ default: m.SpiralView }))),
   prophecies: lazy(() => import('./prophecies/PropheciesView').then((m) => ({ default: m.PropheciesView }))),
   review: lazy(() => import('./review/ReviewPage').then((m) => ({ default: m.ReviewPage }))),
};

export function TimelinePage({ view, ...props }: TimelinePageProps): React.ReactElement {
   const View = views[view];
   return (
      <Suspense fallback={<LoadingShimmer rows={6} />}>
         <View {...props} />
      </Suspense>
   );
}
