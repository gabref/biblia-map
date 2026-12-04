import type { TimelineCore } from '../../contract';
import { core as all } from '../all/core';

export const core: TimelineCore = {
   ...all, minor: { people: [], events: [] }, groups: [], places: all.places.filter((p) => p.review === 'checked'), lineages: [],
   books: all.books.map((book) => ({ ...book, written: null, composed: null, writers: [], writersLabel: null, regions: [],
      places: [], placeName: null, refersTo: null })),
};
