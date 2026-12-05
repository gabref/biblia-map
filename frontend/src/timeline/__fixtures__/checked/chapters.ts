import type { TimelineChaptersFile } from '../../contract';
import { chapters as all } from '../all/chapters';

export const chapters: TimelineChaptersFile = {
   chapters: all.chapters.map((chapter) => chapter.review === 'checked'
      // Exercise the legacy checked file where an entirely filtered list was emitted as [].
      ? { ...chapter, refersTo: [], prophecies: [], unverifiedLinks: 1 }
      : { ...chapter, written: null, writtenFrom: null, writers: [], writersLabel: null, regions: [], places: [],
         placeName: null, refersTo: null, prophecies: [], sections: [] }),
};
