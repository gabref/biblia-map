import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { initI18n, setLocale } from '../../i18n';
import type { Receipt } from '../../submissions/types';
import { fixtureFiles } from '../../timeline/__fixtures__';
import { clearTimelineCache } from '../../timeline/data/loader';
import { entryHref } from '../../timeline/format/entries';
import { ReceiptPage } from './ReceiptPage';

const token = 'a'.repeat(43);
const path = `/api/receipt/${token}`;
const receipt: Receipt = {
   reference: 'RS-2026-0042',
   createdAt: '2026-12-05',
   title: 'The release of Jehoiachin',
   kind: 'event',
   state: 'needs_info',
   questions: [{ at: '2026-12-06', author: 'owner', text: 'Which verse?\n  Please cite it.' }],
   publishedEntries: [],
   credit: { credited: true, name: 'Ada Rossi', proposedName: null },
   hasEmail: false,
   rejectReason: null,
};

function open(initial: Receipt | null = receipt, replies: Record<string, Receipt | null> = {}) {
   const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input), 'https://fixture.invalid');
      const file = url.pathname.replace('/generated/timeline/', '');
      if (Object.hasOwn(fixtureFiles, file)) return Response.json(fixtureFiles[file]);
      if (url.pathname === path && !init?.method) {
         return initial ? Response.json(initial) : new Response(null, { status: 404 });
      }
      if (Object.hasOwn(replies, url.pathname)) return Response.json(replies[url.pathname]);
      return new Response(null, { status: 500 });
   });
   render(<StrictMode><ReceiptPage token={token} params={{ set: 'checked' }} /></StrictMode>);
   return fetch;
}

beforeEach(async () => {
   clearTimelineCache();
   window.history.replaceState(null, '', `/research/status/${token}?set=checked`);
   setLocale('en');
   await initI18n();
});

afterEach(() => {
   cleanup();
   vi.restoreAllMocks();
   window.history.replaceState(null, '', '/');
});

it('shows the state label in the reader language', async () => {
   act(() => setLocale('it'));
   open();
   expect(await screen.findByText('Domanda per te')).toBeVisible();
});

it.each([
   ['received', 'Sent', 'Inviato'],
   ['in_review', 'In review', 'In revisione'],
   ['needs_info', 'Question for you', 'Domanda per te'],
   ['accepted', 'Accepted, being added', 'Accettata, in inserimento'],
   ['published', 'Published', 'Pubblicata'],
   ['rejected', 'Not used', 'Non utilizzata'],
   ['withdrawn', 'Withdrawn', 'Ritirata'],
] as const)('labels public state %s in English and Italian', async (state, en, italian) => {
   open({ ...receipt, state });
   expect(await screen.findByText(en)).toBeVisible();
   expect(Boolean(screen.queryByRole('textbox', { name: 'Your answer' }))).toBe(state === 'needs_info');
   act(() => setLocale('it'));
   expect(await screen.findByText(italian)).toBeVisible();
});

it('shows a rejection reason immediately below the state as plain text', async () => {
   const reason = '<b>The source does not support the claim.</b>';
   open({ ...receipt, state: 'rejected', rejectReason: reason });
   const state = await screen.findByText('Not used');
   const reasonLine = screen.getByText(reason);
   expect(state.closest('p')?.nextElementSibling).toBe(reasonLine);
   expect(reasonLine.querySelector('b')).toBeNull();
});

it('shows system closures as translated text, not the internal reason', async () => {
   open({ ...receipt, state: 'rejected', rejectReason: 'no answer' });
   expect(await screen.findByText('Closed: no answer within 60 days')).toBeVisible();
   expect(screen.queryByText(/no answer$/)).toBeNull();
   act(() => setLocale('it'));
   expect(await screen.findByText('Chiusa: nessuna risposta entro 60 giorni')).toBeVisible();
});

it('answers a question and keeps the conversation in order as text', async () => {
   const text = 'Jer 52:31';
   const question = { ...receipt.questions[0], text: 'Which verse?\n  <b>Please cite it.</b>' };
   const updated: Receipt = {
      ...receipt, state: 'in_review', questions: [question, { at: '2026-12-07', author: 'contributor', text }],
   };
   const fetch = open({ ...receipt, questions: [question] }, { [`${path}/answer`]: updated });
   const input = await screen.findByRole('textbox', { name: 'Your answer' });
   fireEvent.change(input, { target: { value: 'x'.repeat(10_001) } });
   fireEvent.click(screen.getByRole('button', { name: 'Send answer' }));
   expect(fetch).toHaveBeenCalledTimes(1);
   fireEvent.change(input, { target: { value: text } });
   fireEvent.click(screen.getByRole('button', { name: 'Send answer' }));

   expect(fetch).toHaveBeenCalledWith(`${path}/answer`, expect.objectContaining({ method: 'POST', body: JSON.stringify({ text }) }));
   expect(await screen.findByText('In review')).toBeVisible();
   expect(screen.queryByRole('textbox', { name: 'Your answer' })).not.toBeInTheDocument();
   const [first, second] = within(screen.getByRole('list')).getAllByRole('listitem');
   const original = within(first).getByText(question.text, { normalizer: value => value });
   expect(original.querySelector('b')).toBeNull();
   expect(within(second).getByText(text)).toBeVisible();
});

it('removes the name at once and shows a new name as waiting', async () => {
   const fetch = open();
   const remove = await screen.findByRole('button', { name: 'Remove name' });
   fetch.mockResolvedValueOnce(Response.json({ ...receipt, credit: { credited: false, name: null, proposedName: null } }));
   fireEvent.click(remove);
   expect(fetch).toHaveBeenLastCalledWith(`${path}/credit`, expect.objectContaining({ method: 'POST', body: '{"credited":false}' }));
   fireEvent.click(await screen.findByRole('button', { name: 'Add name' }));
   expect(screen.queryByText(/Ada Rossi/)).not.toBeInTheDocument();
   const name = 'Anna D’Angelo';
   fetch.mockResolvedValueOnce(Response.json({ ...receipt, credit: { credited: true, name: null, proposedName: name } }));
   fireEvent.change(screen.getByRole('textbox', { name: 'Name for credit' }), { target: { value: name } });
   fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
   expect(fetch).toHaveBeenLastCalledWith(`${path}/credit`, expect.objectContaining({ method: 'POST', body: JSON.stringify({ credited: true, name }) }));
   expect(await screen.findByText(`waiting for approval: ${name}`)).toBeVisible();
});

it('adds, changes and removes an email without displaying the address', async () => {
   const fetch = open();
   const update = async (label: string, email: string) => {
      fireEvent.click(await screen.findByRole('button', { name: label }));
      fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), { target: { value: email } });
      fetch.mockResolvedValueOnce(Response.json({ ...receipt, hasEmail: true }));
      fireEvent.click(screen.getByRole('button', { name: 'Save email' }));
      expect(fetch).toHaveBeenLastCalledWith(`${path}/email`, expect.objectContaining({ method: 'POST', body: JSON.stringify({ email }) }));
      expect(await screen.findByText('An email address is saved')).toBeVisible();
      expect(screen.queryByDisplayValue(email)).not.toBeInTheDocument();
   };
   expect(await screen.findByText('No email address')).toBeVisible();
   await update('Add email', 'first@example.test');
   await update('Change email', 'other@example.test');
   fetch.mockResolvedValueOnce(Response.json(receipt));
   fireEvent.click(screen.getByRole('button', { name: 'Remove email' }));
   expect(fetch).toHaveBeenLastCalledWith(`${path}/email`, expect.objectContaining({ method: 'POST', body: '{"email":null}' }));
   expect(await screen.findByText('No email address')).toBeVisible();
});

it('confirms before withdrawing', async () => {
   const fetch = open(receipt, { [`${path}/withdraw`]: null });
   fireEvent.click(await screen.findByRole('button', { name: /^Withdraw$/ }));
   expect(screen.getByText(/published facts/i)).toBeVisible();
   expect(fetch).toHaveBeenCalledTimes(1);
   fireEvent.click(screen.getByRole('button', { name: 'Confirm withdrawal' }));
   expect(fetch).toHaveBeenLastCalledWith(`${path}/withdraw`, expect.objectContaining({ method: 'POST' }));
   expect(await screen.findByText('Your submission was withdrawn and your data deleted.')).toBeVisible();
   expect(screen.queryByText(receipt.reference)).not.toBeInTheDocument();
});

it('links published entries to the timeline in the all set', async () => {
   open({ ...receipt, state: 'published', questions: [], publishedEntries: ['obed', 'unknown-id'] });
   expect(await screen.findByRole('link', { name: 'Obed' })).toHaveAttribute('href', entryHref('obed', 'person', {}));
   expect(screen.getByText('unknown-id')).toBeVisible();
   expect(screen.queryByRole('link', { name: 'unknown-id' })).not.toBeInTheDocument();
});

it('displays a purged receipt and keeps the current credit', async () => {
   open({ ...receipt, title: null, state: 'published', questions: [] });
   expect(await screen.findByText('The content has been deleted; your credit choice is kept.')).toBeVisible();
   expect(screen.getByText('Ada Rossi')).toBeVisible();
   expect(screen.getByText(receipt.reference)).toBeVisible();
   expect(screen.getByText('Dec 5, 2026')).toHaveAttribute('datetime', receipt.createdAt);
});

it('shows a plain message for a dead link with no retry', async () => {
   const fetch = open(null);
   expect(await screen.findByText('This link does not work. It may have been withdrawn or deleted.')).toBeVisible();
   expect(screen.queryByRole('button')).not.toBeInTheDocument();
   expect(fetch).toHaveBeenCalledTimes(1);
});
