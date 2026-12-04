import { bookName, type Locale } from '../../i18n';
import { jwFinderChapterHref, jwFinderHref } from '../../routing/externalLinks';
import { chapterHref, verseHref, type RouteParams } from '../../routing/routes';
import type { VerseRange } from '../contract';

function unpack(id: number) {
   return { bookNumber: Math.floor(id / 1_000_000), chapterNumber: Math.floor(id / 1000) % 1000, verseNumber: id % 1000 };
}
export function verseRangeLabel([ start, end ]: VerseRange, locale: Locale): string {
   const a = unpack(start), b = unpack(end);
   const chapterVerse = (ref: typeof a) => ref.chapterNumber + (ref.verseNumber ? `:${ref.verseNumber}` : '');
   const label = `${bookName(a.bookNumber, locale)} ${chapterVerse(a)}`;
   if (start === end) return label;
   if (a.bookNumber !== b.bookNumber) return `${label}–${bookName(b.bookNumber, locale)} ${chapterVerse(b)}`;
   if (a.chapterNumber !== b.chapterNumber) return `${label}–${chapterVerse(b)}`;
   return `${label}-${b.verseNumber}`;
}
export function verseRangeHref([ start ]: VerseRange, params: RouteParams): string {
   const ref = unpack(start);
   return ref.verseNumber ? verseHref(ref, params) : chapterHref(ref, params);
}
export function verseRangeJwHref([ start, end ]: VerseRange, lang: string | undefined): string | null {
   const ref = unpack(start);
   const options = { lang, publicationSymbol: undefined };
   if (!ref.verseNumber && start === end) return jwFinderChapterHref(ref.bookNumber, ref.chapterNumber, options);
   return jwFinderHref(start, options, end % 1000 === 0 ? end + 999 : end);
}
