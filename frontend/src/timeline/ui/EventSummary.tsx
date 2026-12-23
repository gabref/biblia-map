import { useLocale, useT } from '../../i18n';
import type { TimelineEvent } from '../contract';
import { formatDated } from '../format/dates';
import { txt } from '../format/text';
import { ReviewMark } from './ReviewMark';

/** What the card of a picked text says that its mark on a chart does not: its full name, its years and kind, and what it is. */
export function EventSummary({ event }: { event: TimelineEvent }): React.ReactElement {
   const t = useT(), locale = useLocale();
   return <>
      <div><strong>{txt(event.title, locale)}</strong> <ReviewMark review={event.review} /></div>
      <small>{formatDated(event.when, locale)}{event.textKind && ` · ${t(`timeline.textKind.${event.textKind}`)}`}</small>
      <p>{txt(event.summary, locale)}</p>
   </>;
}
