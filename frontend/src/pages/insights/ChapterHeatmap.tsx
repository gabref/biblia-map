import { ArrowRight, BookOpen } from 'lucide-react';
import { memo, useCallback, useMemo, useState } from 'react';

import { Card, Tabs } from '../../components/ui';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useT } from '../../i18n';
import { cx } from '../../lib/cx';
import { bookHref, type RouteParams } from '../../routing/routes';
import type { Book } from '../../types/generated';
import { formatNumber } from '../../utils/format';
import { CANON_SECTIONS } from './canon';
import { loadChapterStats, loadVerseLocator } from './data';
import { bucketOf, chapterValue, quantileThresholds, type ChapterStat, type HeatmapMetric } from './heatmap';
import type { InsightsPanelProps } from './InsightsPage';
import {
   BookLink,
   ChapterLink,
   Finding,
   HeatLegend,
   PanelError,
   PanelSkeleton,
   RouteLink,
   TAP_QUERY,
   VizTooltip,
   isPlainLeftClick,
   useVizTooltip,
} from './shared';

type Normalise = 'count' | 'perVerse';

/** Tap mode selection: a chapter, or the book alone (`chapterNumber: null`). */
interface Picked {
   bookNumber: number;
   chapterNumber: number | null;
}

const STEPS = 6;

function formatDensity(value: number): string {
   return value >= 10 ? value.toFixed(0) : value.toFixed(1);
}

/**
 * Tap mode: a plain click on a cell or a book name must not navigate (the row handler selects
 * instead). Ctrl / Cmd / Shift clicks keep the link's own behaviour (open in a new tab).
 */
function holdPlainClick(event: React.MouseEvent<HTMLAnchorElement>): void {
   if (isPlainLeftClick(event)) {
      event.preventDefault();
   }
}

/**
 * Chapter heatmap: one cell per chapter (1,189 links), coloured by how many references touch
 * it. Cells wrap inside each book row, so the grid never needs page-level horizontal scroll.
 * On screens without hover (TAP_QUERY) a tap anywhere in a book's row selects: a cell picks its
 * chapter, the name or the empty part of the row picks the book. A read-out under the row gives
 * the count and the 44px links ("Read Genesis 3", "Genesis profile"). Cells stay links in the
 * tab order, so Enter on one selects it there and keyboard users reach the read-out too.
 */
export function ChapterHeatmap({ datasetId, books, location }: InsightsPanelProps): React.ReactElement {
   const t = useT();
   const tooltip = useVizTooltip();
   const tap = useMediaQuery(TAP_QUERY);
   const [ metric, setMetric ] = useState<HeatmapMetric>('total');
   const [ normalise, setNormalise ] = useState<Normalise>('count');
   const [ picked, setPicked ] = useState<Picked | null>(null);
   const { data: stats, error, showLoading } = useAsyncData(() => loadChapterStats(datasetId), [ datasetId ]);
   // Verse counts are only needed for the per-verse view; load them on demand.
   const locatorState = useAsyncData(
      () => (normalise === 'perVerse' ? loadVerseLocator(datasetId) : Promise.resolve(null)),
      [ datasetId, normalise ],
      { keepPreviousData: true },
   );
   const locator = normalise === 'perVerse' ? locatorState.data : null;
   const model = useMemo(() => {
      if (!stats) {
         return null;
      }

      const byBook = new Map<number, ChapterStat[]>();

      for (const stat of stats) {
         const list = byBook.get(stat.bookNumber);

         if (list) {
            list.push(stat);
         } else {
            byBook.set(stat.bookNumber, [ stat ]);
         }
      }

      const values = new Map<ChapterStat, number>();
      let densest: ChapterStat | null = null;

      for (const book of books) {
         const sizes = locator ? locator.chapterSizes(book.bookNumber, book.chapters) : null;

         for (const stat of byBook.get(book.bookNumber) ?? []) {
            const count = chapterValue(stat, metric);
            const verses = sizes?.[stat.chapterNumber - 1] ?? 0;
            const value = sizes ? (verses > 0 ? count / verses : 0) : count;

            values.set(stat, value);

            if (!densest || value > (values.get(densest) ?? 0)) {
               densest = stat;
            }
         }
      }

      return { byBook, values, densest, thresholds: quantileThresholds(Array.from(values.values()), STEPS) };
   }, [ stats, books, metric, locator ]);

   const perVerse = normalise === 'perVerse' && locator !== null;
   const format = perVerse ? formatDensity : formatNumber;
   // Stable while data and scale stay the same, so a tap re-renders two book rows, not 1,189 cells.
   const describe = useCallback(
      (stat: ChapterStat): string =>
         t(perVerse ? 'insights.heatmap.cell.perVerse' : 'insights.heatmap.cell.count', {
            chapter: stat.label,
            value: format(model?.values.get(stat) ?? 0),
            incoming: formatNumber(stat.incoming),
            outgoing: formatNumber(stat.outgoing),
         }),
      [ t, perVerse, format, model ],
   );
   // A second tap on the same chapter (or the same book) clears the selection.
   const pick = useCallback((bookNumber: number, chapterNumber: number | null): void => {
      setPicked((current) =>
         current?.bookNumber === bookNumber && current.chapterNumber === chapterNumber
            ? null
            : { bookNumber, chapterNumber });
   }, []);

   if (error || locatorState.error) {
      return <PanelError error={(error ?? locatorState.error) as Error} />;
   }

   if (!model || showLoading) {
      return <PanelSkeleton rows={10} />;
   }

   const selection = tap ? picked : null;
   const pickedBook = selection ? books[selection.bookNumber - 1] : undefined;
   const pickedStat = selection && selection.chapterNumber !== null
      ? model.byBook.get(selection.bookNumber)?.find((stat) => stat.chapterNumber === selection.chapterNumber)
      : undefined;
   const showFromTarget = (target: EventTarget, pointer?: { x: number; y: number }): void => {
      const cell = target instanceof Element ? target.closest<HTMLElement>('[data-tip]') : null;

      if (!cell) {
         tooltip.hide();

         return;
      }

      if (pointer) {
         tooltip.showAt(pointer.x, pointer.y, cell.dataset.tip);
      } else {
         tooltip.showFor(cell, cell.dataset.tip);
      }
   };

   return (
      <div className="ins-stack">
         {model.densest ? (
            <Finding>
               {t(perVerse ? 'insights.heatmap.finding.perVerse' : 'insights.heatmap.finding.count', {
                  chapter: model.densest.label,
                  value: format(model.values.get(model.densest) ?? 0),
               })}
            </Finding>
         ) : null}

         <Card as="section" aria-label={t('insights.tab.heatmap')}>
            <div className="ins-toolbar">
               <Tabs
                  label={t('insights.heatmap.metric.label')}
                  variant="pill"
                  size="sm"
                  value={metric}
                  onChange={setMetric}
                  items={[
                     { value: 'total', label: t('insights.heatmap.metric.total') },
                     { value: 'incoming', label: t('insights.heatmap.metric.incoming') },
                     { value: 'outgoing', label: t('insights.heatmap.metric.outgoing') },
                  ]}
               />
               <Tabs
                  label={t('insights.heatmap.normalise.label')}
                  variant="pill"
                  size="sm"
                  value={normalise}
                  onChange={setNormalise}
                  items={[
                     { value: 'count', label: t('insights.heatmap.normalise.count') },
                     { value: 'perVerse', label: t('insights.heatmap.normalise.perVerse') },
                  ]}
               />
            </div>

            <HeatLegend
               thresholds={model.thresholds}
               label={perVerse ? t('insights.heatmap.legend.perVerse') : t('insights.heatmap.legend.count')}
               format={format}
            />

            <div
               className="ins-hm"
               onPointerOver={(event) => {
                  if (event.pointerType !== 'touch') {
                     showFromTarget(event.target, { x: event.clientX, y: event.clientY });
                  }
               }}
               onPointerLeave={tooltip.hide}
               onFocus={(event) => showFromTarget(event.target)}
               onBlur={tooltip.hide}
            >
               {CANON_SECTIONS.map((section) => (
                  <section key={section.id} className="ins-hm__section" aria-label={t(section.labelKey)}>
                     <h2 className="ins-hm__section-title t-eyebrow">
                        <span className="ins-dot" style={{ background: section.color }} aria-hidden="true" />
                        {t(section.labelKey)}
                     </h2>
                     {books
                        .filter((book) => book.bookNumber >= section.first && book.bookNumber <= section.last)
                        .map((book) => {
                           const mine = selection?.bookNumber === book.bookNumber ? selection : null;

                           return (
                              <HeatmapBookRow
                                 key={book.bookNumber}
                                 book={book}
                                 stats={model.byBook.get(book.bookNumber)}
                                 values={model.values}
                                 thresholds={model.thresholds}
                                 describe={describe}
                                 carry={location.carry}
                                 tap={tap}
                                 bookPicked={mine !== null}
                                 pickedChapter={mine?.chapterNumber ?? null}
                                 onPick={pick}
                              />
                           );
                        })}
                  </section>
               ))}
            </div>
            {tap ? (
               <p className="visually-hidden" role="status">
                  {pickedStat ? describe(pickedStat) : pickedBook ? pickedBook.name : ''}
               </p>
            ) : null}
            <p className="t-caption">{t(tap ? 'insights.heatmap.hintTouch' : 'insights.heatmap.hint')}</p>
            <VizTooltip api={tooltip} />
         </Card>
      </div>
   );
}

interface HeatmapBookRowProps {
   book: Book;
   stats: ChapterStat[] | undefined;
   values: Map<ChapterStat, number>;
   thresholds: number[];
   describe: (stat: ChapterStat) => string;
   carry: RouteParams;
   /** TAP_QUERY: a tap selects instead of navigating. */
   tap: boolean;
   /** This book holds the selection (tap mode only). */
   bookPicked: boolean;
   /** The selected chapter of this book, or null (none, or the book alone). */
   pickedChapter: number | null;
   onPick: (bookNumber: number, chapterNumber: number | null) => void;
}

/**
 * One book: its name and a cell per chapter. Memoised, so a selection re-renders only the rows
 * it leaves and enters. In tap mode one click handler on the row selects (event delegation: a
 * cell carries `data-chapter`), and the read-out under the cells holds the real 44px links.
 */
const HeatmapBookRow = memo(function HeatmapBookRow({
   book,
   stats,
   values,
   thresholds,
   describe,
   carry,
   tap,
   bookPicked,
   pickedChapter,
   onPick,
}: HeatmapBookRowProps): React.ReactElement {
   const t = useT();
   const picked = pickedChapter === null ? undefined : stats?.find((stat) => stat.chapterNumber === pickedChapter);
   const onRowClick = tap
      ? (event: React.MouseEvent<HTMLDivElement>): void => {
         const target = event.target as Element;

         if (!isPlainLeftClick(event) || target.closest('.ins-hm__readout')) {
            return;
         }

         const cell = target.closest<HTMLElement>('[data-chapter]');

         onPick(book.bookNumber, cell ? Number(cell.dataset.chapter) : null);
      }
      : undefined;

   return (
      // A pointer convenience only: the name and the cells are links in the tab order, and Enter
      // on them reaches this handler through the same click event.
      <div className="ins-hm__row" onClick={onRowClick}>
         <BookLink
            book={book}
            params={carry}
            className={cx('ins-hm__book', bookPicked && pickedChapter === null && 'is-selected')}
            aria-current={bookPicked && pickedChapter === null ? 'true' : undefined}
            onClick={tap ? holdPlainClick : undefined}
         />
         <div className="ins-hm__cells">
            {(stats ?? []).map((stat) => {
               const label = describe(stat);
               const selected = stat === picked;

               return (
                  <ChapterLink
                     key={stat.chapterNumber}
                     bookNumber={stat.bookNumber}
                     chapterNumber={stat.chapterNumber}
                     params={carry}
                     className={cx(
                        'ins-hm__cell ins-heat',
                        `ins-heat--${bucketOf(values.get(stat) ?? 0, thresholds)}`,
                        stat.chapterNumber % 10 === 0 && 'ins-hm__cell--tenth',
                        selected && 'is-selected',
                     )}
                     aria-label={label}
                     aria-current={selected ? 'true' : undefined}
                     data-chapter={stat.chapterNumber}
                     data-tip={tap ? undefined : label}
                     onClick={tap ? holdPlainClick : undefined}
                  />
               );
            })}
         </div>
         {bookPicked ? (
            <div className="ins-hm__readout">
               <p>{picked ? describe(picked) : book.name}</p>
               <div className="ins-hm__readout-actions">
                  {picked ? (
                     <ChapterLink
                        className="ui-button ui-button--secondary ui-button--sm"
                        bookNumber={picked.bookNumber}
                        chapterNumber={picked.chapterNumber}
                        params={carry}
                     >
                        <BookOpen size={14} aria-hidden="true" />
                        <span className="ui-button__label">{t('insights.book.read', { book: picked.label })}</span>
                     </ChapterLink>
                  ) : null}
                  <RouteLink className="ui-button ui-button--secondary ui-button--sm" href={bookHref(book.bookNumber, carry)} scrollTop>
                     <span className="ui-button__label">{t('insights.book.open', { book: book.name })}</span>
                     <ArrowRight size={14} aria-hidden="true" />
                  </RouteLink>
               </div>
            </div>
         ) : null}
      </div>
   );
});
