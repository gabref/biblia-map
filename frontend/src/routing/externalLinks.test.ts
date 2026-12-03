import { describe, expect, it } from 'vitest';

import { bibleKey, jwFinderChapterHref, jwFinderDocHref, jwFinderHref } from './externalLinks';

describe('jwFinderHref', () => {
   it('builds a jw.org finder link in the dataset language', () => {
      expect(jwFinderHref(43_003_016, { lang: 'it', publicationSymbol: 'nwtsty' })).toBe(
         'https://www.jw.org/finder?wtlocale=I&prefer=lang&bible=43003016&pub=nwtsty',
      );
   });

   it('pads Genesis ids and lowercases the symbol', () => {
      expect(bibleKey(1_001_001)).toBe('01001001');
      expect(jwFinderHref(1_001_001, { lang: 'en', publicationSymbol: 'Rbi8' })).toBe(
         'https://www.jw.org/finder?wtlocale=E&prefer=lang&bible=01001001&pub=rbi8',
      );
   });

   it('encodes a forward range and ignores a backward one', () => {
      expect(jwFinderHref(46_013_004, { lang: 'en', publicationSymbol: 'nwt' }, 46_013_007)).toContain(
         'bible=46013004-46013007',
      );
      expect(jwFinderHref(46_013_004, { lang: 'en', publicationSymbol: 'nwt' }, 46_013_001)).toContain('bible=46013004&');
   });

   it('falls back to English and omits a missing pub', () => {
      expect(jwFinderHref(43_003_016, { lang: undefined, publicationSymbol: undefined })).toBe(
         'https://www.jw.org/finder?wtlocale=E&prefer=lang&bible=43003016',
      );
   });

   it('rejects ids outside the canon', () => {
      expect(jwFinderHref(0, { lang: 'en', publicationSymbol: 'nwt' })).toBeNull();
      expect(jwFinderHref(67_001_001, { lang: 'en', publicationSymbol: 'nwt' })).toBeNull();
   });

   it('links a whole chapter with the verse-0 range', () => {
      expect(jwFinderChapterHref(19, 23, { lang: 'it', publicationSymbol: 'nwtsty' })).toBe(
         'https://www.jw.org/finder?wtlocale=I&prefer=lang&bible=19023000-19023999&pub=nwtsty',
      );
      expect(jwFinderChapterHref(67, 1, { lang: 'en', publicationSymbol: 'nwt' })).toBeNull();
   });

   it('links a MEPS document, optionally at a paragraph', () => {
      expect(jwFinderDocHref(1_001_070_669, 'it', 7)).toBe('https://www.jw.org/finder?wtlocale=I&prefer=lang&docid=1001070669&par=7');
      expect(jwFinderDocHref(1_001_070_047, 'en')).toBe('https://www.jw.org/finder?wtlocale=E&prefer=lang&docid=1001070047');
      expect(jwFinderDocHref(undefined, 'en')).toBeNull();
   });
});
