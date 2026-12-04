import type { ArticleBody, ResearchIndex } from '../../contract';
import { research as all, seventyYears, seventyYearsBody } from '../all/research';

export const research: ResearchIndex = {
   articles: [ { ...seventyYears, about: [ 'jeremiah-25' ], unverifiedLinks: 1,
      bodies: { en: { hash: 'f1x7000000000004', bytes: 0 }, it: { hash: 'f1x7000000000005', bytes: 0 } } } ],
   byEntry: { 'jeremiah-25': [ 'seventy-years' ] },
   entries: { 'jeremiah-25': all.entries['jeremiah-25'] },
};

export const bodies: ArticleBody[] = [ seventyYearsBody('en', true), seventyYearsBody('it', true) ];
