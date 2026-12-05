import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Sheet } from '../../../components/ui/Sheet';
import { useT } from '../../../i18n';
import { buildReviewMarks, BY_KEY, pendingCount, reviewMarksFileName, type Marks } from './marks';

function download(marks: Marks, by: string): void {
   const file = buildReviewMarks(marks, by, new Date());
   const blob = new Blob([ JSON.stringify(file, null, 2) + '\n' ], { type: 'application/json' });
   const link = document.createElement('a');
   link.href = URL.createObjectURL(blob);
   link.download = reviewMarksFileName();
   document.body.append(link);
   try {
      link.click();
   } finally {
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 0);
   }
}

function ExportDialog({ by, onSave, onClose }: {
   by: string; onSave(name: string): void; onClose(): void;
}): React.ReactElement {
   const t = useT();
   const [ name, setName ] = useState(by);
   return <Sheet open side="center" size="sm" title={t('timeline.review.byTitle')} onClose={onClose}>
      <form className="review-export" onSubmit={event => {
         event.preventDefault();
         if (name.trim()) onSave(name.trim());
      }}>
         <label>{t('timeline.review.byLabel')} <input type="text" required value={name} onChange={e => setName(e.target.value)} /></label>
         <Button type="submit" variant="primary" disabled={!name.trim()}>{t('timeline.review.saveExport')}</Button>
      </form>
   </Sheet>;
}

export function MarksBar({ marks, persistent, onClear }: {
   marks: Marks; persistent: boolean; onClear(): void;
}): React.ReactElement {
   const t = useT();
   const [ by, setBy ] = useState(() => {
      try { return localStorage.getItem(BY_KEY)?.trim() ?? ''; } catch { return ''; }
   });
   const [ dialog, setDialog ] = useState<'name' | 'clear' | null>(null);
   const count = pendingCount(marks);
   const close = () => setDialog(null);
   function saveName(name: string) {
      setBy(name);
      try { localStorage.setItem(BY_KEY, name); } catch { /* The name can still be reused this session. */ }
      close();
      download(marks, name);
   }
   return <div className="review-marks">
      <strong role="status">{t('timeline.review.pendingMarks', { count })}</strong>
      {!persistent && <span role="status">{t('timeline.review.notPersistent')}</span>}
      <Button variant="primary" disabled={!count} onClick={() => by ? download(marks, by) : setDialog('name')}>{t('timeline.review.export')}</Button>
      {by && <Button variant="ghost" disabled={!count} onClick={() => setDialog('name')}>{t('timeline.review.changeBy')}</Button>}
      <Button variant="danger" disabled={!count} onClick={() => setDialog('clear')}>{t('timeline.review.clear')}</Button>
      {dialog === 'name' && <ExportDialog by={by} onClose={close} onSave={saveName} />}
      {dialog === 'clear' && <Sheet open side="center" size="sm" title={t('timeline.review.clear')} onClose={close}
         footer={<><Button onClick={close}>{t('study.common.cancel')}</Button>
            <Button variant="danger" onClick={() => { onClear(); close(); }}>{t('timeline.review.clear')}</Button></>}>
         <p>{t('timeline.review.clearConfirm')}</p>
      </Sheet>}
   </div>;
}
