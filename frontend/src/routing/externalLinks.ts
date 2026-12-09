/**
 * Links that leave BibliaMap. JW Library (current and next-generation app) claims
 * `https://www.jw.org/finder` links, so one URL opens the verse in the app when it is
 * installed and on jw.org otherwise. The `bible=` key uses the same BBCCCVVV encoding
 * as `canonicalVerseId`, so no mapping is needed.
 */

/** BCP 47 language → jw.org `wtlocale` (MEPS symbol). */
const WT_LOCALES: Readonly<Record<string, string>> = {
   en: 'E',
   it: 'I',
   es: 'S',
   pt: 'T',
   fr: 'F',
   de: 'X',
};

/** The project's source repository. */
export const SOURCE_REPO_URL = 'https://github.com/gabref/biblia-map';

const FINDER_BASE = 'https://www.jw.org/finder';

export interface JwFinderOptions {
   /** BCP 47 language of the dataset, e.g. `it`. Unknown or missing falls back to English. */
   lang: string | undefined;
   /** Publication symbol of the dataset, e.g. `nwtsty`. */
   publicationSymbol: string | undefined;
}

function wtlocaleOf(lang: string | undefined): string {
   return WT_LOCALES[lang ?? ''] ?? 'E';
}

function finder(entries: Array<[string, string]>, publicationSymbol?: string): string {
   const query = new URLSearchParams(entries);

   if (publicationSymbol) {
      query.set('pub', publicationSymbol.toLowerCase());
   }

   return `${FINDER_BASE}?${query.toString()}`;
}

function isVerseId(id: number): boolean {
   return Number.isInteger(id) && id >= 1_001_000 && id <= 66_999_999;
}

/** Zero-padded BBCCCVVV, the form jw.org finder expects (`01001001`). */
export function bibleKey(canonicalVerseId: number): string {
   return String(canonicalVerseId).padStart(8, '0');
}

/**
 * `https://www.jw.org/finder?…&bible=43003016&pub=nwtsty` for a verse, or a
 * `start-end` range when `endVerseId` is a later verse. `null` for an invalid id.
 */
export function jwFinderHref(canonicalVerseId: number, options: JwFinderOptions, endVerseId?: number): string | null {
   if (!isVerseId(canonicalVerseId)) {
      return null;
   }

   const wtlocale = wtlocaleOf(options.lang);
   const range = endVerseId !== undefined && isVerseId(endVerseId) && endVerseId > canonicalVerseId
      ? `${bibleKey(canonicalVerseId)}-${bibleKey(endVerseId)}`
      : bibleKey(canonicalVerseId);
   return finder([ [ 'wtlocale', wtlocale ], [ 'prefer', 'lang' ], [ 'bible', range ] ], options.publicationSymbol);
}

/** A whole chapter: `bible=BBCCC000-BBCCC999` (verse 0 keeps Psalm superscriptions). */
export function jwFinderChapterHref(bookNumber: number, chapterNumber: number, options: JwFinderOptions): string | null {
   if (!Number.isInteger(bookNumber) || bookNumber < 1 || bookNumber > 66 || !Number.isInteger(chapterNumber) || chapterNumber < 1 || chapterNumber > 999) {
      return null;
   }

   const base = bookNumber * 1_000_000 + chapterNumber * 1_000;
   const range = `${bibleKey(base)}-${bibleKey(base + 999)}`;

   return finder([ [ 'wtlocale', wtlocaleOf(options.lang) ], [ 'prefer', 'lang' ], [ 'bible', range ] ], options.publicationSymbol);
}

/**
 * A MEPS document (a book introduction, outline, overview or a study note), optionally at a
 * paragraph: `docid=1001070669&par=7`. Only the id travels; the text stays on jw.org.
 */
export function jwFinderDocHref(docId: number | undefined, lang: string | undefined, paragraph?: number): string | null {
   if (docId === undefined || !Number.isInteger(docId) || docId <= 0) {
      return null;
   }

   const entries: Array<[string, string]> = [ [ 'wtlocale', wtlocaleOf(lang) ], [ 'prefer', 'lang' ], [ 'docid', String(docId) ] ];

   if (paragraph !== undefined && Number.isInteger(paragraph) && paragraph > 0) {
      entries.push([ 'par', String(paragraph) ]);
   }

   return finder(entries);
}
