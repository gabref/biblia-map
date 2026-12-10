/**
 * Hover / focus preview of a cited verse (design-spec §7.1): a compact VerseCard with the text
 * in the edition's language. Code-split from VerseLink and mounted only while the tooltip is
 * open, so the book's text file is fetched on the first hover (and cached by the data layer).
 */
import { loadVerseTextBook } from '../data/generated';
import { displayVerseText } from '../data/chapterData';
import { useAsyncData } from '../hooks/useAsyncData';
import { datasetLocale, useLocale, useT } from '../i18n';
import { bookByNumber } from '../routing/routes';
import type { Book, VerseText, VerseTextBook } from '../types/generated';
import { VerseCard } from './ui/VerseCard';
import { fallbackVerseLabel, type VerseLinkTarget } from './VerseLink';

export interface VerseLinkPreviewProps {
   verse: VerseLinkTarget & { jwpubVerseId?: number };
   datasetId: string;
}

/** The verse's entry in its book's text file: by id when the caller has one, else by "c:v". */
export function findVerseText(file: VerseTextBook | null, verse: VerseLinkPreviewProps['verse']): VerseText | null {
   if (!file) {
      return null;
   }

   // Labels are "<book> <chapter>:<verse>" in every edition (also one-chapter books: "Jude 1:3").
   const suffix = ` ${verse.chapterNumber}:${verse.verseNumber}`;
   const byId = verse.jwpubVerseId === undefined ? undefined : file[String(verse.jwpubVerseId)];

   if (byId?.label.endsWith(suffix)) {
      return byId;
   }

   return Object.values(file).find((entry) => entry.label.endsWith(suffix)) ?? null;
}

export default function VerseLinkPreview({ verse, datasetId }: VerseLinkPreviewProps): React.ReactElement {
   const t = useT();
   const uiLocale = useLocale();
   const editionLocale = datasetLocale(datasetId) ?? uiLocale;
   const { data, error, isLoading } = useAsyncData(
      async () => {
         const entry = bookByNumber(verse.bookNumber);

         if (!entry) {
            return null;
         }

         // loadVerseTextBook only reads bookNumber and slug (bookFileName); the routing table has both.
         const file = await loadVerseTextBook(datasetId, entry as Pick<Book, 'bookNumber' | 'slug'> as Book);

         return findVerseText(file, verse);
      },
      [ datasetId, verse.bookNumber, verse.chapterNumber, verse.verseNumber, verse.jwpubVerseId ],
   );
   // undefined = loading (skeleton); null = the file loaded without this verse, or did not load.
   const text = isLoading ? undefined : data ? displayVerseText(data.text) : null;

   // `lang` goes on the reference and the text only: the "missing" / error line is in the UI language.
   return (
      <div className="verse-link-preview">
         <VerseCard
            reference={data?.label ?? verse.label ?? fallbackVerseLabel(verse, editionLocale)}
            text={text}
            unavailableText={error ? t('shell.verse.loadError') : undefined}
            lang={editionLocale}
            density="compact"
         />
      </div>
   );
}
