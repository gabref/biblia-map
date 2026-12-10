import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { PageHeader } from '../../components/PageHeader';
import { Button, Field, Select } from '../../components/ui';
import { useLocale, useT, type MessageKey } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import type { BasePageProps } from '../../routing/pageRegistry';
import { researchPrivacyHref, researchStatusHref } from '../../routing/routes';
import { ApiError, fetchChallenge, submitResearch } from '../../submissions/api';
import { solveChallenge } from '../../submissions/pow';
import type { Basis, FieldError, PowSolution, SubmissionBody, SubmissionKind, SubmitResult } from '../../submissions/types';
import { LICENCE_VERSION, NOTICE_VERSION } from '../../submissions/versions';

import './submissions.css';

const kinds: SubmissionKind[] = ['person', 'event', 'place', 'prophecy', 'writing', 'other'];
const bases: Basis[] = ['scripture', 'publication', 'historical'];
const consents = ['privacy', 'licence', 'age16'] as const;
const maxSources = 8;
const minChallengeAgeMs = 6_000;
const refreshChallengeAgeMs = 7_200_000 * 0.9;
const limits = { title: 120, existingEntry: 300, claim: 600, citation: 200, link: 500, reasoning: 10_000, name: 80, email: 254 };
const linkInput = { type: 'url', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false, inputMode: 'url' } as const;
const hostLabel = '[a-z0-9](?:[a-z0-9-]*[a-z0-9])?';
const bareHost = new RegExp(`^${hostLabel}(?:\\.${hostLabel})+\\.?(?::[0-9]+)?$`, 'i');

const localFields = ['kind', 'title', 'existingEntry', 'claim', 'sources', 'reasoning', 'name', 'email', ...consents] as const;
const codes = [
   'required', 'too_long', 'invalid', 'control_chars', 'no_links', 'html', 'https_only', 'host_chars', 'sources_count',
   'email', 'name', 'must_accept', 'notice_changed', 'pow', 'reload', 'rate_limited', 'not_found', 'server',
] as const;
type ErrorCode = typeof codes[number];
const knownCodes: ReadonlySet<string> = new Set(codes);
const countChars = (value: string) => Array.from(value.trim().normalize('NFC')).length;
const controlId = (field: string) => 'submit-' + field.replace(/\[(\d+)\]\./, '-$1-');
const errorId = (field: string) => controlId(field) + '-errors';
type ChallengeOutcome = { solution: PowSolution; fetchedTick: number } | { error: unknown };
interface ChallengeAttempt {
   controller: AbortController;
   startedAt: number;
   startedTick: number;
   ready: Promise<ChallengeOutcome>;
}

function needsRefresh(attempt: ChallengeAttempt): boolean {
   const elapsed = Date.now() - attempt.startedAt;
   return elapsed < 0 || elapsed >= refreshChallengeAgeMs
      || performance.now() - attempt.startedTick >= refreshChallengeAgeMs;
}

async function waitUntilMature(fetchedTick: number, signal: AbortSignal): Promise<void> {
   // Use elapsed time, not the wall clock, so a clock change cannot shorten the wait.
   let remaining: number;
   while (!signal.aborted && (remaining = minChallengeAgeMs - (performance.now() - fetchedTick)) > 0) {
      await new Promise<void>(resolve => {
         const timer = window.setTimeout(done, Math.ceil(remaining));
         function done() {
            window.clearTimeout(timer);
            signal.removeEventListener('abort', done);
            resolve();
         }
         signal.addEventListener('abort', done, { once: true });
      });
   }
}
type FormBody = Omit<SubmissionBody, 'pow'>;

function validate(body: FormBody): FieldError[] {
   const errors: FieldError[] = [];
   const check = (field: string, value: string | null | undefined, max: number, required = false) => {
      const count = countChars(value ?? '');
      if (required && count === 0) errors.push({ field, code: 'required' });
      if (count > max) errors.push({ field, code: 'too_long', max });
   };

   if (!kinds.includes(body.kind)) errors.push({ field: 'kind', code: 'required' });
   check('title', body.title, limits.title, true);
   check('existingEntry', body.existingEntry, limits.existingEntry);
   check('claim', body.claim, limits.claim, true);
   body.sources.forEach((source, i) => {
      check(`sources[${i}].citation`, source.citation, limits.citation, true);
      check(`sources[${i}].link`, source.link, limits.link);
   });
   check('reasoning', body.reasoning, limits.reasoning);
   if (body.credit) check('name', body.name, limits.name, true);
   check('email', body.email, limits.email);
   for (const field of consents) if (!body[field]) errors.push({ field, code: 'must_accept' });
   return errors;
}

// Keep in step with Collector::link. Leave other schemes for the server to reject.
function normalizeLink(value: string): string | null {
   if (!value) return null;
   if (/^https:\/\//i.test(value)) return 'https://' + value.slice(8);
   const authority = value.split(/[/?#]/, 1)[0];
   return bareHost.exec(authority)?.[0] === authority ? 'https://' + value : value;
}

function focusField(field: HTMLElement) {
   field.focus({ preventScroll: true });
   field.scrollIntoView({
      block: 'center',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
   });
}

function readBody(data: FormData, sourceCount: number, lang: FormBody['lang']): FormBody {
   const read = (field: string) => String(data.get(field) ?? '').trim();
   const credit = data.get('credit') === 'yes';
   return {
      kind: read('kind') as SubmissionKind,
      title: read('title'),
      existingEntry: normalizeLink(read('existingEntry')),
      claim: read('claim'),
      sources: Array.from({ length: sourceCount }, (_, i) => ({
         basis: read(`sources[${i}].basis`) as Basis,
         citation: read(`sources[${i}].citation`),
         link: normalizeLink(read(`sources[${i}].link`)),
      })),
      reasoning: read('reasoning') || null,
      credit,
      name: credit ? read('name') : null,
      email: read('email') || null,
      age16: data.has('age16'),
      licence: data.has('licence'),
      privacy: data.has('privacy'),
      noticeVersion: NOTICE_VERSION,
      licenceVersion: LICENCE_VERSION,
      lang,
      website: read('website') || null,
   };
}

function ReceiptConfirmation({ result }: { result: SubmitResult }): React.ReactElement {
   const t = useT();
   const [copyState, setCopyState] = useState<'copied' | 'copyFailed' | null>(null);
   const heading = useRef<HTMLHeadingElement>(null);
   const receiptInput = useRef<HTMLInputElement>(null);
   const url = location.origin + researchStatusHref(result.token);
   useEffect(() => heading.current?.focus(), []);

   async function copy() {
      try {
         await navigator.clipboard.writeText(url);
         setCopyState('copied');
      } catch {
         receiptInput.current?.focus();
         receiptInput.current?.select();
         setCopyState('copyFailed');
      }
   }

   return <section className="panel submissions-box" aria-labelledby="submit-confirmation">
      <h2 id="submit-confirmation" ref={heading} tabIndex={-1}>{t('submit.success.title')}</h2>
      <p>{t('submit.success.reference')} <strong className="mono">{result.reference}</strong></p>
      <p id="submit-keep-link">{t('submit.success.keep')}</p>
      <Field label={t('submit.success.link')}>{id =>
         <input ref={receiptInput} className="ui-input" id={id} value={url} readOnly aria-describedby="submit-keep-link" />
      }</Field>
      <div className="submissions-actions">
         <Button onClick={() => void copy()}>{t('submit.success.copy')}</Button>
         <span role="status">{copyState ? t(`submit.success.${copyState}`) : null}</span>
      </div>
   </section>;
}

export function SubmitPage({ params }: BasePageProps): React.ReactElement {
   const t = useT(), lang = useLocale();
   const [kind, setKind] = useState<SubmissionKind | ''>('');
   const [sources, setSources] = useState([{ id: 0, basis: 'scripture' as Basis }]);
   const nextSource = useRef(1);
   const [reasoning, setReasoning] = useState('');
   const [credit, setCredit] = useState(false);
   const [agreements, setAgreements] = useState({ privacy: false, licence: false, age16: false });
   const hasAgreed = consents.every(name => agreements[name]);
   const [busy, setBusy] = useState(false);
   const [result, setResult] = useState<SubmitResult | null>(null);
   const [errors, setErrors] = useState<FieldError[]>([]);
   const [failure, setFailure] = useState<{ key: MessageKey; minutes?: number } | null>(null);
   const inFlight = useRef(false);
   const attempt = useRef<ChallengeAttempt | null>(null);
   const form = useRef<HTMLFormElement>(null);
   const summary = useRef<HTMLDivElement>(null);
   const focusErrors = useRef(false);

   const prepare = useCallback(() => {
      attempt.current?.controller.abort();
      const controller = new AbortController();
      // Request start bounds the challenge's maximum age. Response time bounds its minimum age.
      const startedAt = Date.now(), startedTick = performance.now();
      const ready = fetchChallenge(controller.signal)
         .then(async challenge => {
            const fetchedTick = performance.now();
            const solution = await solveChallenge(challenge, controller.signal);
            return { solution, fetchedTick };
         })
         .catch((error: unknown) => ({ error }));
      attempt.current = { controller, startedAt, startedTick, ready };
      return attempt.current;
   }, []);

   useEffect(() => {
      if (result) return;
      prepare();
      const refreshOnReturn = () => {
         if (!document.hidden && !inFlight.current && attempt.current && needsRefresh(attempt.current)) prepare();
      };
      window.addEventListener('focus', refreshOnReturn);
      document.addEventListener('visibilitychange', refreshOnReturn);
      return () => {
         window.removeEventListener('focus', refreshOnReturn);
         document.removeEventListener('visibilitychange', refreshOnReturn);
         attempt.current?.controller.abort();
         attempt.current = null;
      };
   }, [prepare, result]);

   useEffect(() => {
      if (!focusErrors.current) return;
      focusErrors.current = false;
      // The DOM order is the form order, regardless of the order returned by the API.
      const field = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (field) focusField(field);
      else if (errors.length || failure) summary.current?.focus();
   }, [errors, failure]);

   async function send(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      if (inFlight.current || !hasAgreed) return;
      const body = readBody(new FormData(event.currentTarget), sources.length, lang);
      const issues = validate(body);
      focusErrors.current = issues.length > 0;
      setErrors(issues);
      setFailure(null);
      if (issues.length) return;

      inFlight.current = true;
      setBusy(true);
      let current = attempt.current && !needsRefresh(attempt.current) ? attempt.current : prepare();
      try {
         for (;;) {
            const outcome = await current.ready;
            const signal = current.controller.signal;
            if (signal.aborted) return;
            if ('error' in outcome) {
               attempt.current = null;
               throw outcome.error;
            }
            await waitUntilMature(outcome.fetchedTick, signal);
            if (signal.aborted) return;
            // A sleeping tab can resume after the TTL even if the wait began while fresh.
            if (needsRefresh(current)) {
               current = prepare();
               continue;
            }
            const response = await submitResearch({ ...body, pow: outcome.solution });
            if (!signal.aborted) setResult(response);
            break;
         }
      } catch (error) {
         if (current.controller.signal.aborted) return;
         // An interrupted or failed POST may have consumed its challenge. Never retry
         // automatically, and give the next user-initiated retry a fresh challenge.
         if (!(error instanceof ApiError) || error.status === 0 || error.status >= 500) attempt.current = null;
         focusErrors.current = true;
         if (error instanceof ApiError && error.status === 413) {
            setFailure({ key: 'submit.error.status413' });
         } else if (error instanceof ApiError && error.status === 429) {
            setFailure(error.retryAfter === null
               ? { key: 'submit.error.rate_limited' }
               : { key: 'submit.error.status429', minutes: Math.max(1, Math.ceil(error.retryAfter / 60)) });
         } else if (error instanceof ApiError && error.status === 422 && error.errors.length) {
            setErrors(error.errors);
            if (error.errors.some(issue => issue.code === 'reload' || issue.code === 'pow')) prepare();
         } else if (error instanceof ApiError && error.status === 404) {
            setFailure({ key: 'submit.error.not_found' });
         } else {
            setFailure({ key: error instanceof ApiError && error.status === 0 ? 'submit.error.network' : 'submit.error.server' });
         }
      } finally {
         inFlight.current = false;
         if (attempt.current || !current.controller.signal.aborted) setBusy(false);
      }
   }

   function errorText(error: FieldError): string {
      const code = knownCodes.has(error.code) ? error.code as ErrorCode : 'invalid';
      return t(`submit.error.${code}`, error.max === undefined ? undefined : { max: error.max });
   }

   const errorsFor = (field: string) => errors.filter(error => error.field === field);
   const fieldErrors = (field: string) => {
      const issues = errorsFor(field);
      return issues.length > 0 && <div id={errorId(field)} className="submissions-field-error">
         {issues.map((error, i) => <p key={i}>{errorText(error)}</p>)}
      </div>;
   };
   const control = (field: string, hintId?: string, id = controlId(field)) => {
      const invalid = errorsFor(field).length > 0;
      return {
         id, name: field, 'aria-invalid': invalid || undefined,
         'aria-describedby': [hintId, invalid && errorId(field)].filter(Boolean).join(' ') || undefined,
      };
   };

   function field(
      name: string, label: MessageKey, render: (props: ReturnType<typeof control>) => ReactNode, hint?: string, extra?: ReactNode,
   ) {
      return <Field id={controlId(name)} label={t(label)} hint={hint}>{(id, hintId) => <>
         {render(control(name, hintId, id))}
         {extra}
         {fieldErrors(name)}
      </>}</Field>;
   }

   function summaryTarget(fieldName: string): string | undefined {
      if (fieldName === 'name' && !credit) return undefined;
      const source = /^sources\[(\d+)\]\.(basis|citation|link)$/.exec(fieldName);
      return (localFields as readonly string[]).includes(fieldName) || (source && Number(source[1]) < sources.length)
         ? controlId(fieldName) : undefined;
   }

   function summaryLabel(fieldName: string): string {
      const source = /^sources\[(\d+)\]\.(basis|citation|link)$/.exec(fieldName);
      if (source) {
         return t('submit.source.field', {
            number: Number(source[1]) + 1,
            field: t(`submit.field.${source[2] as 'basis' | 'citation' | 'link'}`),
         });
      }
      return t(`submit.field.${fieldName as typeof localFields[number]}`);
   }

   return <div className="page-stack submissions-page">
      <PageHeader eyebrow={t('contribute.nav')} title={t('submit.title')} />
      {result ? <ReceiptConfirmation result={result} /> : <>
         <section className="panel submissions-box">
            <h2>{t('submit.instructions.title')}</h2>
            <ul className="submissions-list">
               <li>{t('submit.instructions.claim')}</li>
               <li>{t('submit.instructions.quotes')}</li>
               <li>{t('submit.instructions.personal')}</li>
               <li>{t('submit.instructions.next')}</li>
            </ul>
         </section>
         <form className="panel submissions-box" noValidate ref={form} onSubmit={send} aria-label={t('submit.title')}>
            {(errors.length > 0 || failure) && <div className="submissions-summary" role="alert" ref={summary} tabIndex={-1}>
               {failure ? <p>{t(failure.key, failure.minutes === undefined ? undefined : { minutes: failure.minutes })}</p> : <>
                  <h2>{t('submit.error.summary')}</h2>
                  <ul className="submissions-list">{errors.map((error, i) => {
                     const id = summaryTarget(error.field);
                     return <li key={i}>{id
                        ? <a href={'#' + id} onClick={event => {
                           event.preventDefault();
                           const target = document.getElementById(id);
                           if (target) focusField(target);
                        }}>{summaryLabel(error.field)} — {errorText(error)}</a>
                        : errorText(error)}</li>;
                  })}</ul>
               </>}
            </div>}
            <fieldset className="submissions-fields" disabled={busy}>
               {field('kind', 'submit.field.kind', props => <Select {...props} required value={kind}
                  options={[{ value: '', label: t('submit.kind.choose') }, ...kinds.map(value => ({ value, label: t(`submit.kind.${value}`) }))]}
                  onChange={setKind} />)}
               {field('title', 'submit.field.title', props => <input {...props} className="ui-input" required />, t('submit.hint.title'))}
               {field('existingEntry', 'submit.field.existingEntry', props =>
                  <input {...props} {...linkInput} className="ui-input" />, t('submit.hint.existingEntry'))}
               {field('claim', 'submit.field.claim', props => <textarea {...props} className="ui-textarea" rows={3} required />, t('submit.hint.claim'))}

               <fieldset {...control('sources')} tabIndex={-1} className="submissions-fields">
                  <legend>{t('submit.field.sources')}</legend>
                  {fieldErrors('sources')}
                  {sources.map((source, i) => {
                     const base = `sources[${i}]`;
                     return <fieldset className="submissions-box submissions-source" key={source.id}>
                        <legend>{t('submit.source.row', { number: i + 1 })}</legend>
                        {field(base + '.basis', 'submit.field.basis', props => <Select {...props} value={source.basis}
                           options={bases.map(value => ({ value, label: t(`submit.basis.${value}`) }))}
                           onChange={basis => setSources(rows => rows.map(row => row.id === source.id ? { ...row, basis } : row))} />)}
                        {field(base + '.citation', 'submit.field.citation', props =>
                           <input {...props} className="ui-input" required />, t('submit.hint.citation'))}
                        {field(base + '.link', 'submit.field.link', props =>
                           <input {...props} {...linkInput} className="ui-input" />, t('submit.hint.link'))}
                        <div className="submissions-actions">
                           <Button disabled={sources.length === 1} aria-label={t('submit.source.removeRow', { number: i + 1 })} onClick={() => {
                              setSources(rows => rows.filter(row => row.id !== source.id));
                              setErrors(previous => previous.filter(error => !error.field.startsWith('sources')));
                           }}>{t('submit.source.remove')}</Button>
                        </div>
                     </fieldset>;
                  })}
                  <div className="submissions-actions">
                     <Button disabled={sources.length >= maxSources} onClick={() => {
                        const id = nextSource.current++;
                        setSources(rows => rows.length < maxSources ? [...rows, { id, basis: 'scripture' }] : rows);
                     }}>{t('submit.source.add')}</Button>
                  </div>
               </fieldset>

               {field('reasoning', 'submit.field.reasoning', props =>
                  <textarea {...props} className="ui-textarea" value={reasoning} rows={6}
                     onChange={event => setReasoning(event.target.value)} />, t('submit.hint.reasoning'),
               <p className="ui-field__hint mono">{t('submit.reasoning.count', { count: countChars(reasoning), max: limits.reasoning })}</p>)}
               <fieldset className="submissions-credit" aria-describedby="submit-credit-hint">
                  <legend>{t('submit.credit.legend')}</legend>
                  <label className="submissions-choice">
                     <input type="radio" name="credit" value="no" checked={!credit} onChange={() => {
                        setCredit(false);
                        setErrors(previous => previous.filter(error => error.field !== 'name'));
                     }} />
                     <span>{t('submit.credit.no')}</span>
                  </label>
                  <label className="submissions-choice">
                     <input type="radio" name="credit" value="yes" checked={credit} onChange={() => setCredit(true)} />
                     <span>{t('submit.credit.yes')}</span>
                  </label>
                  <p id="submit-credit-hint" className="ui-field__hint">{t('submit.credit.hint')}</p>
                  {credit && field('name', 'submit.field.name', props =>
                     <input {...props} className="ui-input" required autoComplete="name" />, t('submit.hint.name'))}
               </fieldset>
               {field('email', 'submit.field.email', props =>
                  <input {...props} className="ui-input" type="email" autoComplete="email" />, t('submit.hint.email'))}

               <div className="submissions-honeypot" aria-hidden="true">
                  <label htmlFor="submit-website">{t('submit.field.website')}</label>
                  <input id="submit-website" name="website" tabIndex={-1} autoComplete="off" />
               </div>

               <p className="submissions-notice">{t('submit.notice')} <AppLink href={researchPrivacyHref(params)}
                  target="_blank" rel="noopener noreferrer" aria-description={t('submit.notice.newTab')}>{t('privacy.title')}</AppLink>.</p>
               <fieldset className="submissions-credit">
                  <legend>{t('submit.consent.legend')}</legend>
                  {consents.map(name => <div key={name}>
                     <label className="submissions-choice">
                        <input {...control(name)} type="checkbox" required checked={agreements[name]}
                           onChange={event => {
                              const checked = event.target.checked;
                              setAgreements(previous => ({ ...previous, [name]: checked }));
                           }} />
                        <span>{t(`submit.consent.${name}`)}</span>
                     </label>
                     {fieldErrors(name)}
                  </div>)}
               </fieldset>
            </fieldset>
            <div className="submissions-actions">
               <Button type="submit" variant="primary" loading={busy} disabled={!hasAgreed}
                  aria-describedby={hasAgreed ? undefined : 'submit-agreements-hint'}>{t('submit.send')}</Button>
               {!hasAgreed && <p id="submit-agreements-hint" className="ui-field__hint">{t('submit.hint.agreements')}</p>}
               <span role="status">{busy ? t('submit.sending') : null}</span>
            </div>
         </form>
      </>}
   </div>;
}
