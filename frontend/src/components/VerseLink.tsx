import { Component, Suspense, type AnchorHTMLAttributes, type MouseEvent, type ReactElement, type ReactNode, type Ref } from 'react';

import { useMediaQuery } from '../hooks/useMediaQuery';
import { bookName, getLocale, useLocale, useT, type Locale } from '../i18n';
import { bookByNumber, navigate, verseHref, type RouteParams, type VerseLocation } from '../routing/routes';
import { resetChunk, retryableLazy } from './ChunkBoundary';
import { Skeleton } from './ui/Skeleton';
import { Tooltip, type TooltipSide } from './ui/Tooltip';
import { VerseCard } from './ui/VerseCard';

const VerseLinkPreview = retryableLazy(() => import('./VerseLinkPreview'));

/**
 * The verse to link to. Any `VerseRef` from `types/generated` fits. A bare `jwpubVerseId`
 * is deliberately NOT accepted: resolving it needs the (async, 4 MB) verse index, so resolve
 * it to a ref first. If `label` is present it is used as the default link text.
 */
export type VerseLinkTarget = VerseLocation & { label?: string };

/**
 * Opt-in hover preview of the verse (design-spec §7.1): a compact VerseCard in a card tooltip,
 * after 350 ms of hover or at once on keyboard focus. Only where the device can hover; touch
 * gets the plain link. The text is fetched on first open; a skeleton shows meanwhile.
 */
export interface VerseLinkPreviewOptions {
   /** Edition whose text (and verse label) the card shows. */
   datasetId: string;
   /** Preferred side of the link; flips when there is no room. Default `top`. */
   side?: TooltipSide;
}

export interface VerseLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
   /** Verse to link to. (Named `verse`, not `ref`: `ref` is React's reserved prop and is forwarded to the `<a>`.) */
   verse: VerseLinkTarget;
   /** Link text when no children are given. Defaults to `verse.label`, then an English "John 3:16". */
   label?: string;
   /** Query params to carry over (dataset, filters). */
   params?: RouteParams;
   /** Use `replaceState` instead of `pushState`. */
   replace?: boolean;
   /** Show the verse text on hover / keyboard focus. Leave off where the list already prints the text. */
   preview?: VerseLinkPreviewOptions;
   children?: ReactNode;
   ref?: Ref<HTMLAnchorElement>;
}

/**
 * Fallback label in the UI language, e.g. "John 3:16" / "Giovanni 3:16". Pass `locale` to force
 * one (e.g. `datasetLocale(datasetId)` for the edition's language). Prefer the dataset's
 * `label` from the verse index when it is loaded.
 */
export function fallbackVerseLabel(verse: VerseLocation, locale: Locale = getLocale()): string {
   const name = bookName(verse.bookNumber, locale) ?? bookByNumber(verse.bookNumber)?.nameEn ?? `${verse.bookNumber}`;

   return `${name} ${verse.chapterNumber}:${verse.verseNumber}`;
}

function isPlainLeftClick(event: MouseEvent<HTMLAnchorElement>): boolean {
   return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/**
 * Anchor to a verse's Study page. Plain left clicks navigate client-side via `navigate()`;
 * modifier clicks, middle clicks and `target` other than `_self` fall through to the browser
 * (new tab / window). All epics must use this for any verse label (§6.1).
 */
export function VerseLink({
   verse,
   label,
   params,
   replace,
   preview,
   children,
   onClick,
   target,
   ref,
   ...anchorProps
}: VerseLinkProps): ReactElement {
   const locale = useLocale();
   const href = verseHref(verse, params);

   const handleClick = (event: MouseEvent<HTMLAnchorElement>): void => {
      onClick?.(event);

      if (event.defaultPrevented || !isPlainLeftClick(event) || (target && target !== '_self')) {
         return;
      }

      event.preventDefault();
      navigate(href, { replace });
   };

   const link = (
      <a {...anchorProps} ref={ref} href={href} target={target} onClick={handleClick}>
         {children ?? label ?? verse.label ?? fallbackVerseLabel(verse, locale)}
      </a>
   );

   return preview ? <HoverPreview verse={verse} options={preview}>{link}</HoverPreview> : link;
}

/** Card tooltip around the link, only on devices that can hover (touch gets the plain link). */
function HoverPreview({ verse, options, children }: { verse: VerseLinkTarget; options: VerseLinkPreviewOptions; children: ReactElement }): ReactElement {
   const canHover = useMediaQuery('(hover: hover)');

   if (!canHover) {
      return children;
   }

   return (
      <Tooltip
         variant="card"
         side={options.side}
         content={
            <PreviewBoundary verse={verse}>
               <Suspense fallback={<div className="verse-link-preview"><Skeleton lines={3} /></div>}>
                  <VerseLinkPreview verse={verse} datasetId={options.datasetId} />
               </Suspense>
            </PreviewBoundary>
         }
      >
         {children}
      </Tooltip>
   );
}

/**
 * A preview whose code failed to download (offline, or a deploy removed the file) says so in the card, never takes the
 * page down. The card is mounted only while open: closing it lets the next hover try the download again.
 */
class PreviewBoundary extends Component<{ verse: VerseLinkTarget; children: ReactNode }, { error: unknown }> {
   state: { error: unknown } = { error: null };

   static getDerivedStateFromError(error: unknown): { error: unknown } {
      return { error: error ?? new Error('preview') };
   }

   componentWillUnmount(): void {
      if (this.state.error) resetChunk(this.state.error);
   }

   render(): ReactNode {
      return this.state.error ? <PreviewUnavailable verse={this.props.verse} /> : this.props.children;
   }
}

function PreviewUnavailable({ verse }: { verse: VerseLinkTarget }): ReactElement {
   const t = useT();
   const locale = useLocale();

   return (
      <div className="verse-link-preview">
         <VerseCard reference={verse.label ?? fallbackVerseLabel(verse, locale)} text={null}
            unavailableText={t('shell.verse.loadError')} density="compact" />
      </div>
   );
}
