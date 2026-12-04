import type { RouteParams } from '../routing/routes';

export type TimelineViewId = 'main' | 'regions' | 'map' | 'genealogy' | 'spiral' | 'prophecies';
export type TimelinePageId = TimelineViewId | 'review';
export interface TimelineViewProps {
   params: RouteParams;
   datasetId: string;
}

export const TIMELINE_VIEWS: readonly TimelineViewId[] = [ 'main', 'regions', 'map', 'genealogy', 'spiral', 'prophecies' ];
export const VIEW_SEGMENT: Record<TimelinePageId, string> = {
   main: '', regions: 'regions', map: 'map', genealogy: 'genealogy', spiral: 'spiral', prophecies: 'prophecies', review: 'review',
};

export type SetFile = 'core.json' | 'chapters.json' | 'events.json' | 'events-minor.json' | 'people.json'
   | 'people-minor.json' | 'prophecies.json' | 'territories.json' | 'journeys.json' | 'research/index.json';

/** Files required for the first paint of each view (compiled contract §9). */
export const FIRST_FILES: Record<TimelineViewId | 'research', readonly SetFile[]> = {
   main: [ 'core.json', 'chapters.json', 'events.json', 'people.json', 'prophecies.json' ],
   regions: [ 'core.json', 'people.json', 'events.json', 'chapters.json' ],
   map: [ 'core.json', 'territories.json', 'journeys.json', 'people.json', 'events.json' ],
   genealogy: [ 'core.json', 'people.json', 'people-minor.json' ],
   spiral: [ 'core.json', 'events.json', 'chapters.json', 'people.json' ],
   prophecies: [ 'core.json', 'prophecies.json', 'chapters.json', 'events.json' ],
   research: [ 'core.json', 'research/index.json' ],
};
