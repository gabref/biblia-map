import { useEffect, useRef, useState, type FormEvent } from 'react';

import { PageHeader } from '../../components/PageHeader';
import { Button, Card, Field } from '../../components/ui';
import { useFormat, useLocale, useT, type MessageKey } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import type { ReceiptPageProps } from '../../routing/pageRegistry';
import type { RouteParams } from '../../routing/routes';
import { answerQuestion, ApiError, changeCredit, changeEmail, fetchReceipt, withdrawSubmission } from '../../submissions/api';
import type { Receipt } from '../../submissions/types';
import { useResolvedEntry, useTimeline } from '../../timeline/data/hooks';
import type { TimelineStore } from '../../timeline/data/store';
import { entryHref, entryName } from '../../timeline/format/entries';
import type { SetFile } from '../../timeline/views';

import './receipt.css';

const ENTRY_FILES: readonly SetFile[] = [
   'core.json', 'chapters.json', 'people.json', 'events.json', 'prophecies.json', 'territories.json', 'journeys.json',
];
const SYSTEM_REASONS: Readonly<Record<string, MessageKey>> = {
   'no answer': 'receipt.closedNoAnswer',
   expired: 'receipt.closedExpired',
};
const LIMITS = { answer: 10_000, name: 80, email: 254 };

type Props = Pick<ReceiptPageProps, 'token' | 'params'>;
type Action = keyof typeof LIMITS | 'withdraw';
type Problem = { key: MessageKey; max?: number };
type LoadState = { status: 'loading' | 'dead' | 'withdrawn' } | { status: 'error'; problem: Problem } | { status: 'ready'; receipt: Receipt };

function isDeadLink(error: unknown): boolean {
   return error instanceof ApiError && error.status === 404;
}

function requestProblem(error: unknown, action?: Action): Problem {
   if (error instanceof ApiError) {
      if (error.status === 429) return { key: 'receipt.rateLimited' };
      const code = error.errors[0]?.code;
      if (action && action !== 'withdraw') {
         if (code === 'too_long') return { key: 'receipt.tooLong', max: LIMITS[action] };
         if (code === 'required') return { key: 'receipt.required' };
         if (code === 'html') return { key: 'receipt.plainText' };
         if (code === 'control_chars') return { key: 'receipt.invalidText' };
         if (code === 'name') return { key: 'receipt.invalidName' };
         if (code === 'email') return { key: 'receipt.invalidEmail' };
         if (code === 'not_allowed') return { key: action === 'email' ? 'receipt.emailUnavailable' : 'receipt.answerUnavailable' };
      }
   }
   return { key: action ? 'receipt.updateError' : 'receipt.loadError' };
}

function checkText(text: string, action: keyof typeof LIMITS): Problem | null {
   const normalized = text.normalize('NFC').replace(/\r\n/g, '\n').trim();
   if (!normalized) return { key: 'receipt.required' };
   if ([...normalized].length > LIMITS[action]) return { key: 'receipt.tooLong', max: LIMITS[action] };
   return null;
}

function ErrorMessage({ problem }: { problem: Problem | null }) {
   const t = useT();
   if (!problem) return null;
   return <p role="alert">{t(problem.key, problem.max === undefined ? undefined : { max: problem.max })}</p>;
}

function ReceiptDate({ date }: { date: string }) {
   const { formatDate } = useFormat();
   return <time dateTime={date}>{formatDate(date, { dateStyle: 'medium', timeZone: 'UTC' })}</time>;
}

function PublishedEntry({ id, params, store }: { id: string; params: RouteParams; store: TimelineStore | null }) {
   const locale = useLocale();
   const { entry } = useResolvedEntry(store, id);
   return entry && store
      ? <AppLink href={entryHref(entry.row.id, entry.kind, { ...params, set: undefined }, store)}>{entryName(entry, store, locale) || id}</AppLink>
      : <>{id}</>;
}

function PublishedEntries({ ids, params }: { ids: string[]; params: RouteParams }) {
   const t = useT();
   const timeline = useTimeline(ENTRY_FILES, { set: 'all' });
   const store = timeline.status === 'ready' ? timeline.store : null;
   return (
      <Card as="section" className="receipt-card">
         <h2>{t('receipt.publishedEntries')}</h2>
         <ul>
            {ids.map((id, index) => <li key={index}><PublishedEntry id={id} params={params} store={store} /></li>)}
         </ul>
      </Card>
   );
}

/** Remount on token changes so one private URL can never render another token's data or drafts. */
export function ReceiptPage(props: Props): React.ReactElement {
   return <ReceiptView key={props.token} {...props} />;
}

function ReceiptView({ token, params }: Props) {
   const t = useT();
   const [state, setState] = useState<LoadState>({ status: 'loading' });
   const [attempt, setAttempt] = useState(0);
   const request = useRef<{ attempt: number; promise: Promise<Receipt> } | null>(null);
   const [pending, setPending] = useState<Action | null>(null);
   const [error, setError] = useState<{ action: Action; problem: Problem } | null>(null);
   const [answer, setAnswer] = useState('');
   const [edit, setEdit] = useState<'name' | 'email' | null>(null);
   const [draft, setDraft] = useState('');
   const [confirm, setConfirm] = useState(false);
   const withdrawButton = useRef<HTMLButtonElement>(null);

   useEffect(() => {
      let active = true;
      // React's development StrictMode replays effects. Share the request, not the result.
      if (request.current?.attempt !== attempt) request.current = { attempt, promise: fetchReceipt(token) };
      void request.current.promise.then(
         receipt => { if (active) setState({ status: 'ready', receipt }); },
         (error: unknown) => {
            if (active) setState(isDeadLink(error) ? { status: 'dead' } : { status: 'error', problem: requestProblem(error) });
         },
      );
      return () => { active = false; };
   }, [token, attempt]);

   async function update(action: Action, work: () => Promise<Receipt | void>, input?: string) {
      if (pending) return;
      const problem = input !== undefined && action !== 'withdraw' ? checkText(input, action) : null;
      if (problem) {
         setError({ action, problem });
         return;
      }
      setError(null);
      setPending(action);
      try {
         const receipt = await work();
         request.current = null;
         setState(receipt ? { status: 'ready', receipt } : { status: 'withdrawn' });
         if (action === 'answer') setAnswer('');
         if (action === edit) closeEdit();
      } catch (error) {
         if (isDeadLink(error)) {
            request.current = null;
            setState({ status: 'dead' });
         } else {
            setError({ action, problem: requestProblem(error, action) });
         }
      } finally {
         setPending(null);
      }
   }

   function closeEdit() {
      setEdit(null);
      setDraft('');
   }

   function openEdit(field: 'name' | 'email', initial = '') {
      setError(null);
      setDraft(initial);
      setEdit(field);
   }

   function submitEdit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      if (edit === 'name') void update('name', () => changeCredit(token, { credited: true, name: draft }), draft);
      if (edit === 'email') void update('email', () => changeEmail(token, draft.trim()), draft.trim());
   }

   function problemFor(action: Action) {
      return error?.action === action ? error.problem : null;
   }

   const receipt = state.status === 'ready' ? state.receipt : null;
   const editor = edit && (
      <form className="receipt-form" onSubmit={submitEdit}>
         <Field label={t(edit === 'name' ? 'receipt.nameLabel' : 'receipt.emailLabel')}>
            {id => <input id={id} value={draft} required autoFocus disabled={pending !== null}
               inputMode={edit === 'email' ? 'email' : 'text'} autoComplete={edit === 'email' ? 'email' : 'name'}
               aria-describedby={edit === 'name' ? 'receipt-name-rules' : undefined}
               onChange={event => setDraft(event.currentTarget.value)} />}
         </Field>
         {edit === 'name' && <p className="ui-field__hint" id="receipt-name-rules">{t('receipt.nameRules')}</p>}
         <div className="receipt-actions">
            <Button type="submit" variant="primary" loading={pending === edit} disabled={pending !== null}>
               {t(edit === 'name' ? 'receipt.saveName' : 'receipt.saveEmail')}
            </Button>
            <Button disabled={pending !== null} onClick={() => { closeEdit(); setError(null); }}>{t('receipt.cancel')}</Button>
         </div>
      </form>
   );

   return (
      <div className="page-stack receipt-page">
         <PageHeader eyebrow={t('receipt.eyebrow')} title={t('receipt.title')} />
         {state.status === 'loading' && <p role="status">{t('receipt.loading')}</p>}
         {state.status === 'dead' && <p role="status">{t('receipt.deadLink')}</p>}
         {state.status === 'withdrawn' && <p role="status">{t('receipt.withdrawn')}</p>}
         {state.status === 'error' && <div>
            <ErrorMessage problem={state.problem} />
            <Button onClick={() => { setState({ status: 'loading' }); setAttempt(n => n + 1); }}>{t('receipt.retry')}</Button>
         </div>}
         {receipt && <>
            <Card as="section" className="receipt-card">
               <p className="eyebrow">{receipt.reference}</p>
               <h2>{receipt.title ?? t('receipt.deleted')}</h2>
               <p><ReceiptDate date={receipt.createdAt} /></p>
               <p role="status"><strong>{t(`receipt.state.${receipt.state}`)}</strong></p>
               {receipt.state === 'rejected' && receipt.rejectReason &&
                  <p>{Object.hasOwn(SYSTEM_REASONS, receipt.rejectReason)
                     ? t(SYSTEM_REASONS[receipt.rejectReason]!)
                     : <><strong>{t('receipt.rejectReason')}</strong> {receipt.rejectReason}</>}</p>}
            </Card>
            {(receipt.questions.length > 0 || receipt.state === 'needs_info') && (
               <Card as="section" className="receipt-card">
                  <h2>{t('receipt.conversation')}</h2>
                  {receipt.questions.length > 0 && <ol className="receipt-conversation" role="list">
                     {receipt.questions.map((question, index) => (
                        <li key={index}>
                           <p className="receipt-message-meta">
                              <strong>{t(question.author === 'owner' ? 'receipt.question' : 'receipt.answer')}</strong>
                              <ReceiptDate date={question.at} />
                           </p>
                           <p className="receipt-message">{question.text}</p>
                        </li>
                     ))}
                  </ol>}
                  {receipt.state === 'needs_info' && (
                     <form className="receipt-form" onSubmit={event => {
                        event.preventDefault();
                        void update('answer', () => answerQuestion(token, answer), answer);
                     }}>
                        <Field label={t('receipt.answerLabel')}>
                           {id => <textarea id={id} value={answer} rows={4} required disabled={pending !== null}
                              aria-describedby="receipt-answer-limit" onChange={event => setAnswer(event.currentTarget.value)} />}
                        </Field>
                        <p id="receipt-answer-limit" className="ui-field__hint">{t('receipt.answerLimit')}</p>
                        <div className="receipt-actions">
                           <Button type="submit" variant="primary" loading={pending === 'answer'} disabled={pending !== null}>
                              {t('receipt.sendAnswer')}
                           </Button>
                        </div>
                     </form>
                  )}
                  <ErrorMessage problem={problemFor('answer')} />
               </Card>
            )}
            {receipt.state === 'published' && receipt.publishedEntries.length > 0 &&
               <PublishedEntries ids={receipt.publishedEntries} params={params} />}
            <Card as="section" className="receipt-card">
               <h2>{t('receipt.credit')}</h2>
               <div aria-live="polite">
                  <p>{receipt.credit.name ?? t('receipt.noName')}</p>
                  {receipt.credit.proposedName && <p>{t('receipt.waiting', { name: receipt.credit.proposedName })}</p>}
               </div>
               <div className="receipt-actions">
                  <Button disabled={pending !== null || edit === 'name'}
                     onClick={() => openEdit('name', receipt.credit.proposedName ?? receipt.credit.name ?? '')}>
                     {t(receipt.credit.name || receipt.credit.proposedName ? 'receipt.changeName' : 'receipt.addName')}
                  </Button>
                  {(receipt.credit.name || receipt.credit.proposedName || receipt.credit.credited) && (
                     <Button disabled={pending !== null} onClick={() => void update('name', () => changeCredit(token, { credited: false }))}>
                        {t('receipt.removeName')}
                     </Button>
                  )}
               </div>
               {edit === 'name' && editor}
               <ErrorMessage problem={problemFor('name')} />
            </Card>
            <Card as="section" className="receipt-card">
               <h2>{t('receipt.email')}</h2>
               <p role="status">{t(receipt.hasEmail ? 'receipt.emailSaved' : 'receipt.noEmail')}</p>
               <div className="receipt-actions">
                  <Button disabled={pending !== null || edit === 'email'} onClick={() => openEdit('email')}>
                     {t(receipt.hasEmail ? 'receipt.changeEmail' : 'receipt.addEmail')}
                  </Button>
                  {receipt.hasEmail && (
                     <Button disabled={pending !== null} onClick={() => void update('email', () => changeEmail(token, null))}>
                        {t('receipt.removeEmail')}
                     </Button>
                  )}
               </div>
               {edit === 'email' && editor}
               <ErrorMessage problem={problemFor('email')} />
            </Card>
            <Card as="section" className="receipt-card">
               <h2>{t('receipt.withdrawTitle')}</h2>
               <div className="receipt-actions">
                  <Button className="danger" variant="danger" ref={withdrawButton} aria-expanded={confirm}
                     disabled={pending !== null} onClick={() => setConfirm(value => !value)}>
                     {t('receipt.withdraw')}
                  </Button>
               </div>
               {confirm && <div className="receipt-form">
                  <p>{t('receipt.withdrawExplanation')}</p>
                  <div className="receipt-actions">
                     <Button autoFocus disabled={pending !== null} onClick={() => {
                        setConfirm(false);
                        setError(null);
                        withdrawButton.current?.focus();
                     }}>{t('receipt.cancel')}</Button>
                     <Button className="danger" variant="danger" loading={pending === 'withdraw'} disabled={pending !== null}
                        onClick={() => void update('withdraw', () => withdrawSubmission(token))}>
                        {t('receipt.confirmWithdraw')}
                     </Button>
                  </div>
               </div>}
               <ErrorMessage problem={problemFor('withdraw')} />
            </Card>
         </>}
      </div>
   );
}
