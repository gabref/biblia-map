import type { TimelinePassagesFile } from '../../contract';
import { passages as all } from '../all/passages';

export const passages: TimelinePassagesFile = { byEntry: {
   jeremiah: [
      all.byEntry.jeremiah[0],
      { ...all.byEntry.jeremiah[1], refs: [ [ 24025000, 24025000 ] ] },
   ],
} };
