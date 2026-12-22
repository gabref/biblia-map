import { useT } from '../../i18n';
import { cx } from '../../lib/cx';
import { Skeleton } from './Skeleton';

export interface VerseCardProps {
   /** Citation, e.g. "Romans 1:12". */
   reference: string;
   /** Verse text. `undefined` = still loading (skeleton); `null` = not available in this dataset. */
   text?: string | null;
   /** Shown instead of the "not in this edition" line when `text` is `null` (e.g. a load error). */
   unavailableText?: string;
   /** Language of the reference and the verse text (the edition's), when it differs from the page's. */
   lang?: string;
   /** Language of the verse text only (the reference stays in the interface language). Overrides `lang` for the text. */
   textLang?: string;
   /**
    * default  — a verse in a list.
    * selected — the verse being studied (select rule, gilt wash).
    * outgoing / incoming — a neighbour, tinted by direction.
    */
   tone?: 'default' | 'selected' | 'outgoing' | 'incoming';
   /** compact — reference + two clamped lines, for lists and hover previews. */
   density?: 'comfortable' | 'compact';
   /** Small line under the reference: direction, reference type, counts. */
   meta?: React.ReactNode;
   /** Trailing controls (open, copy, pin). */
   actions?: React.ReactNode;
   /**
    * The card is the content of a link: a plain box with no label of its own, so the link's name is all of it
    * (reference, meta, verse). A labelled `article` would replace that content with the reference alone.
    * `actions` and `onClick` are ignored: a link holds no other controls.
    */
   inLink?: boolean;
   /** Makes the whole card a button. */
   onClick?: () => void;
   /** Shared-element name so the card can morph between views (View Transitions). */
   transitionName?: string;
   className?: string;
}

/**
 * The core object of the app: a citation plus its text, set as scripture.
 * Used for the selected verse, neighbour lists, hover previews and search results.
 */
export function VerseCard({
   reference,
   text,
   unavailableText,
   lang,
   textLang,
   tone = 'default',
   density = 'comfortable',
   meta,
   actions,
   inLink,
   onClick,
   transitionName,
   className,
}: VerseCardProps): React.ReactElement {
   const t = useT();
   const classes = cx(
      'ui-verse',
      `ui-verse--${tone}`,
      `ui-verse--${density}`,
      onClick && 'ui-verse--interactive',
      className,
   );
   const style = transitionName ? ({ viewTransitionName: transitionName } as React.CSSProperties) : undefined;
   const body = (
      <>
         <span className="ui-verse__head">
            <span className="ui-verse__ref t-ref" lang={lang}>{reference}</span>
            {meta ? <span className="ui-verse__meta">{meta}</span> : null}
         </span>
         {text === undefined ? (
            <Skeleton lines={density === 'compact' ? 2 : 3} />
         ) : text === null ? (
            <span className="ui-verse__missing">{unavailableText ?? t('shell.verse.missingText')}</span>
         ) : (
            <span className="ui-verse__text" lang={textLang ?? lang}>{text}</span>
         )}
      </>
   );

   if (onClick && !actions) {
      return (
         <button type="button" className={classes} style={style} onClick={onClick}>
            {body}
         </button>
      );
   }

   if (inLink) {
      return (
         <div className={classes} style={style}>
            <div className="ui-verse__main">{body}</div>
         </div>
      );
   }

   return (
      <article className={classes} style={style} aria-label={reference}>
         {onClick ? (
            <button type="button" className="ui-verse__main" onClick={onClick}>
               {body}
            </button>
         ) : (
            <div className="ui-verse__main">{body}</div>
         )}
         {actions ? <div className="ui-verse__actions">{actions}</div> : null}
      </article>
   );
}
