import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Sheet } from '../../../components/ui/Sheet';
import { useT } from '../../../i18n';
import { buildReviewMarks, BY_KEY, marksForExport, pendingCount, reviewMarksFileName, type Marks } from './marks';

async function download(by: string): Promise<void> {
   const marks = await marksForExport();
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

function ExportDialog({ by, exporting, onSave, onClose }: {
   by: string; exporting: boolean; onSave(name: string): void; onClose(): void;
}): React.ReactElement {
   const t = useT();
   const [ name, setName ] = useState(by);
   return <Sheet open side="center" size="sm" title={t('timeline.review.byTitle')} onClose={onClose}>
      <form className="review-export" onSubmit={event => {
         event.preventDefault();
         if (name.trim()) onSave(name.trim());
      }}>
         <label>{t('timeline.review.byLabel')} <input type="text" required value={name} onChange={e => setName(e.target.value)} /></label>
         <Button type="submit" variant="primary" disabled={!name.trim()}>{t(exporting ? 'timeline.review.saveExport' : 'study.common.save')}</Button>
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
   const [ dialog, setDialog ] = useState<'name' | 'export' | 'clear' | null>(null);
   const count = pendingCount(marks);
   const close = () => setDialog(null);
   function saveName(name: string) {
      setBy(name);
      try { localStorage.setItem(BY_KEY, name); } catch { /* The name can still be reused this session. */ }
      close();
      if (dialog === 'export') void download(name);
   }
   return <div className="review-marks">
      <strong role="status">{t('timeline.review.pendingMarks', { count })}</strong>
      {!persistent && <span role="status">{t('timeline.review.notPersistent')}</span>}
      <Button variant="primary" disabled={!count} onClick={() => by ? void download(by) : setDialog('export')}>{t('timeline.review.export')}</Button>
      {by && <Button variant="ghost" onClick={() => setDialog('name')}>{t('timeline.review.changeBy')}</Button>}
      <Button variant="danger" disabled={!count} onClick={() => setDialog('clear')}>{t('timeline.review.clear')}</Button>
      {(dialog === 'name' || dialog === 'export') && <ExportDialog by={by} exporting={dialog === 'export'} onClose={close} onSave={saveName} />}
      {dialog === 'clear' && <Sheet open side="center" size="sm" title={t('timeline.review.clear')} onClose={close}
         footer={<><Button onClick={close}>{t('study.common.cancel')}</Button>
            <Button variant="danger" onClick={() => { onClear(); close(); }}>{t('timeline.review.clear')}</Button></>}>
         <p>{t('timeline.review.clearConfirm')}</p>
      </Sheet>}
   </div>;
}
