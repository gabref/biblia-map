import { CircleDashed } from 'lucide-react';
import { useT } from '../../i18n';
import type { Review } from '../contract';

export function ReviewMark({ review }: { review: Review }): React.ReactElement | null {
   const t = useT();
   return review === 'pending' ? <span className="tl-review-mark" title={t('timeline.review.pendingTitle')}>
      <CircleDashed size={10} aria-hidden="true" />{t('timeline.review.pending')}
   </span> : null;
}
