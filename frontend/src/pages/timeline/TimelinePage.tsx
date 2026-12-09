import { memo, Suspense } from 'react';

import { LoadingShimmer } from '../../components/LoadingShimmer';
import type { TimelinePageProps } from '../../routing/pageRegistry';
import { timelineViews } from '../../timeline/viewLoaders';

export const TimelinePage = memo(function TimelinePage({ view, ...props }: TimelinePageProps): React.ReactElement {
   const View = timelineViews[view];
   return (
      <Suspense fallback={<LoadingShimmer rows={6} />}>
         <View {...props} />
      </Suspense>
   );
});
