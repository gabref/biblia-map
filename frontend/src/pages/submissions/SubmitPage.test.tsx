import { createHash, webcrypto } from 'node:crypto';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { loadLocale } from '../../i18n';
import { SubmitPage } from './SubmitPage';

const salt = '1796472000.0123456789abcdef01234567';
const challenge = {
   algorithm: 'SHA-256', salt, maxNumber: 5, signature: 'sig',
   challenge: createHash('sha256').update(salt + '3').digest('hex'),
};
const token = 'T'.repeat(43);
const receipt = { reference: 'RS-2026-0001', token };
const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

function mockSubmit(respond: () => Response | Promise<Response> = () => Response.json(receipt, { status: 202 })) {
   fetchMock.mockImplementation(async (url, init) => {
      if (url === '/api/submissions/challenge') return Response.json(challenge);
      if (url === '/api/submissions' && init?.method === 'POST') return respond();
      throw new Error('Unexpected request');
   });
}

beforeAll(() => loadLocale('en'));
beforeEach(() => {
   fetchMock.mockReset();
   vi.stubGlobal('fetch', fetchMock);
   vi.stubGlobal('crypto', webcrypto);
   mockSubmit();
});
afterEach(() => vi.unstubAllGlobals());

const open = () => render(<SubmitPage datasetId="nwt" params={{}} />);
const send = () => screen.getByRole('button', { name: /^Send$/ });
const posts = () => fetchMock.mock.calls.filter(([url, init]) => url === '/api/submissions' && init?.method === 'POST');
const consents = () => [
   screen.getByRole('checkbox', { name: /read the privacy notice/i }),
   screen.getByRole('checkbox', { name: /permanent licence/i }),
   screen.getByRole('checkbox', { name: /at least 16/i }),
];
function fill() {
   fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'event' } });
   fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'A reign' } });
   fireEvent.change(screen.getByLabelText('Claim'), { target: { value: 'The reign began after that event.' } });
   fireEvent.change(screen.getByLabelText('Citation'), { target: { value: 'Jer 25:1' } });
   consents().forEach(checkbox => fireEvent.click(checkbox));
}

it('starts with every consent unticked and no credit', () => {
   open();
   for (const checkbox of consents()) expect(checkbox).not.toBeChecked();
   expect(screen.getByRole('radio', { name: 'Do not credit me' })).toBeChecked();
   expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
   const website = screen.getByLabelText('Website');
   expect(website).toHaveAttribute('tabindex', '-1');
   expect(website).toHaveAttribute('autocomplete', 'off');
   expect(website.closest('[aria-hidden="true"]')).not.toBeNull();
   expect(screen.getByText('Only if you want to be told when it is published or receive questions. Never shown; deleted 90 days after our decision.')).toBeInTheDocument();
});

it('asks for a name only when credit is chosen', () => {
   open();
   fireEvent.click(screen.getByRole('radio', { name: /credit me on the site/i }));
   expect(screen.getByLabelText('Name')).toBeRequired();
   fireEvent.click(screen.getByRole('radio', { name: 'Do not credit me' }));
   expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
});

it('keeps between 1 and 8 source rows', () => {
   open();
   const add = screen.getByRole('button', { name: 'Add source' });
   expect(screen.getByRole('button', { name: /remove source 1/i })).toBeDisabled();
   for (let i = 0; i < 7; i++) fireEvent.click(add);
   expect(screen.getAllByLabelText('Citation')).toHaveLength(8);
   expect(add).toBeDisabled();
   fireEvent.click(screen.getByRole('button', { name: /remove source 3/i }));
   expect(screen.getAllByLabelText('Citation')).toHaveLength(7);
   expect(add).toBeEnabled();
});

it('needs a link for a JW publication before sending', () => {
   open();
   fill();
   fireEvent.change(screen.getByLabelText('Basis'), { target: { value: 'publication' } });
   fireEvent.click(send());
   const row = screen.getByRole('group', { name: 'Source 1' });
   expect(within(row).getByText(/add a link for a jw publication/i)).toBeInTheDocument();
   expect(posts()).toHaveLength(0);
});

it('sends once and shows the reference and the receipt link', async () => {
   open();
   fill();
   const button = send();
   act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
   });
   expect(await screen.findByText(receipt.reference)).toBeInTheDocument();
   expect(posts()).toHaveLength(1);
   expect(JSON.parse(String(posts()[0][1]?.body))).toMatchObject({
      pow: { number: 3 }, credit: false, age16: true, privacy: true, licence: true,
      noticeVersion: '2026-12-05', licenceVersion: '2026-12-05', lang: 'en',
   });
   expect(screen.getByDisplayValue(location.origin + '/research/status/' + token)).toHaveAttribute('readonly');
   expect(screen.getByText('Keep this link: it is the only way to follow or withdraw your submission.')).toBeVisible();
   expect(screen.queryByLabelText('Claim')).not.toBeInTheDocument();
});

it('disables send while waiting for the challenge and while posting', async () => {
   let issue!: (response: Response) => void;
   let finish!: (response: Response) => void;
   const pending = new Promise<Response>(resolve => { issue = resolve; });
   const post = new Promise<Response>(resolve => { finish = resolve; });
   fetchMock.mockImplementation(url => url.endsWith('/challenge') ? pending : post);
   open();
   fill();
   fireEvent.click(send());
   expect(send()).toBeDisabled();
   expect(posts()).toHaveLength(0);
   issue(Response.json(challenge));
   await waitFor(() => expect(posts()).toHaveLength(1));
   expect(send()).toBeDisabled();
   finish(Response.json(receipt));
   await screen.findByText(receipt.reference);
});

it('shows field errors next to their fields and links there from the summary', async () => {
   mockSubmit(() => Response.json({ errors: [{ field: 'sources[1].link', code: 'https_only' }] }, { status: 422 }));
   open();
   fill();
   fireEvent.click(screen.getByRole('button', { name: 'Add source' }));
   const row = screen.getByRole('group', { name: 'Source 2' });
   fireEvent.change(within(row).getByLabelText('Citation'), { target: { value: 'Jer 25:2' } });
   fireEvent.click(send());
   const error = await within(row).findByText(/use an https link/i);
   const link = within(row).getByLabelText('Link');
   expect(link).toHaveAttribute('aria-invalid', 'true');
   expect(link.getAttribute('aria-describedby')?.split(' ')).toContain(error.parentElement?.id);
   const summaryLink = within(screen.getByRole('alert')).getByRole('link', { name: /use an https link/i });
   expect(summaryLink).toHaveAttribute('href', '#' + link.id);
   fireEvent.click(summaryLink);
   expect(link).toHaveFocus();
});

it('shows a too long message on a non-JSON 413', async () => {
   mockSubmit(() => new Response('Payload Too Large', { status: 413 }));
   open();
   fill();
   fireEvent.click(send());
   expect(await screen.findByText(/submission is too long/i)).toBeVisible();
});

it('shows how long to wait on 429', async () => {
   mockSubmit(() => new Response(null, { status: 429, headers: { 'Retry-After': '1800' } }));
   open();
   fill();
   fireEvent.click(send());
   expect(await screen.findByText(/30 minutes/i)).toBeVisible();
});

it('refreshes an expired challenge without resending or clearing fields', async () => {
   mockSubmit(() => Response.json({ errors: [{ field: 'pow', code: 'reload' }] }, { status: 422 }));
   open();
   fill();
   fireEvent.click(send());
   await screen.findByText(/fresh security check/i);
   expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/challenge'))).toHaveLength(2);
   expect(posts()).toHaveLength(1);
   expect(screen.getByLabelText('Claim')).toHaveValue('The reign began after that event.');
});
