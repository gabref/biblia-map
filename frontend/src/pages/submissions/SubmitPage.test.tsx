import { createHash } from 'node:crypto';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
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
const matchMedia = vi.fn((_query: string) => ({ matches: false }));

function mockSubmit(respond: () => Response | Promise<Response> = () => Response.json(receipt, { status: 202 })) {
   fetchMock.mockImplementation(async (url, init) => {
      if (url === '/api/submissions/challenge') return Response.json({ ...challenge, signature: 'sig-' + challenges().length });
      if (url === '/api/submissions' && init?.method === 'POST') return respond();
      throw new Error('Unexpected request');
   });
}

beforeAll(() => loadLocale('en'));
beforeEach(() => {
   fetchMock.mockReset();
   matchMedia.mockReset();
   vi.stubGlobal('matchMedia', matchMedia);
   vi.stubGlobal('fetch', fetchMock);
   vi.useFakeTimers({ toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout'] });
   vi.stubGlobal('crypto', { subtle: { digest: async (_algorithm: string, data: Uint8Array) => {
      const hex = createHash('sha256').update(new TextDecoder().decode(data)).digest('hex');
      return Uint8Array.from(hex.match(/../g)!, byte => Number.parseInt(byte, 16)).buffer;
   } } });
   mockSubmit();
});
afterEach(() => {
   vi.useRealTimers();
   vi.unstubAllGlobals();
});

const open = () => render(<SubmitPage datasetId="nwt" params={{}} />);
const send = () => screen.getByRole('button', { name: /^Send$/ });
const posts = () => fetchMock.mock.calls.filter(([url, init]) => url === '/api/submissions' && init?.method === 'POST');
const challenges = () => fetchMock.mock.calls.filter(([url]) => url.endsWith('/challenge'));
const advance = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
const postedSignature = () => JSON.parse(String(posts().at(-1)?.[1]?.body)).pow.signature;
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

it('requires all three agreements to enable Send and describes why it is disabled', () => {
   open();
   const button = send();
   const [privacy, licence, age16] = consents();
   expect(button).toBeDisabled();
   expect(button).toHaveAccessibleDescription('Tick the three required agreements to send.');
   fireEvent.click(privacy);
   fireEvent.click(licence);
   expect(button).toBeDisabled();
   fireEvent.click(age16);
   expect(button).toBeEnabled();
   expect(button).not.toHaveAttribute('aria-describedby');
   for (const checkbox of consents()) {
      fireEvent.click(checkbox);
      expect(button).toBeDisabled();
      fireEvent.click(checkbox);
      expect(button).toBeEnabled();
   }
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

it.each(['scripture', 'publication', 'historical'])('sends a %s citation without a link', async basis => {
   open();
   fill();
   fireEvent.change(screen.getByLabelText('Basis'), { target: { value: basis } });
   expect(within(screen.getByRole('group', { name: 'Source 1' })).getByLabelText('Link')).not.toBeRequired();
   fireEvent.click(send());
   await advance(6_000);
   expect(posts()).toHaveLength(1);
   expect(JSON.parse(String(posts()[0][1]?.body)).sources).toEqual([{ basis, citation: 'Jer 25:1', link: null }]);
});

it.each([
   ['Https://wol.jw.org/it/WOL', 'https://wol.jw.org/it/WOL'],
   ['wol.jw.org/it/wol', 'https://wol.jw.org/it/wol'],
   ['http://wol.jw.org/it/wol', 'http://wol.jw.org/it/wol'],
   ['ftp://wol.jw.org/it/wol', 'ftp://wol.jw.org/it/wol'],
   ['/relative/path', '/relative/path'],
   // never made to look like a host: the server refuses a backslash with `invalid`
   ['evil.example\\.wol.jw.org/x', 'evil.example\\.wol.jw.org/x'],
])('normalizes %s in both link fields before sending', async (value, normalized) => {
   open();
   fill();
   expect(screen.getByRole('form')).toHaveAttribute('novalidate');
   for (const field of [screen.getByLabelText('Existing entry'), screen.getByLabelText('Link')]) {
      expect(field).toHaveAttribute('type', 'url');
      expect(field).toHaveAttribute('autocapitalize', 'none');
      expect(field).toHaveAttribute('autocorrect', 'off');
      expect(field).toHaveAttribute('spellcheck', 'false');
      expect(field).toHaveAttribute('inputmode', 'url');
      fireEvent.change(field, { target: { value } });
   }
   fireEvent.click(send());
   await advance(6_000);
   expect(posts()).toHaveLength(1);
   expect(JSON.parse(String(posts()[0][1]?.body))).toMatchObject({
      existingEntry: normalized, sources: [{ link: normalized }],
   });
});

it('focuses and centers the first invalid control without focusing the summary', () => {
   open();
   fill();
   const title = screen.getByLabelText('Title');
   const scrollIntoView = vi.fn();
   title.scrollIntoView = scrollIntoView;
   fireEvent.change(title, { target: { value: '' } });
   fireEvent.change(screen.getByLabelText('Claim'), { target: { value: '' } });
   fireEvent.click(send());
   expect(title).toHaveFocus();
   expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
   expect(screen.getByRole('alert')).toBeVisible();
   expect(posts()).toHaveLength(0);
});

it('focuses the invalid source row citation and honors reduced motion', () => {
   matchMedia.mockReturnValue({ matches: true });
   open();
   fill();
   fireEvent.click(screen.getByRole('button', { name: 'Add source' }));
   const row = screen.getByRole('group', { name: 'Source 2' });
   const citation = within(row).getByLabelText('Citation');
   const scrollIntoView = vi.fn();
   citation.scrollIntoView = scrollIntoView;
   fireEvent.click(send());
   expect(citation).toHaveFocus();
   expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
   expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'instant' });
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
   await advance(6_000);
   expect(screen.getByText(receipt.reference)).toBeInTheDocument();
   expect(posts()).toHaveLength(1);
   expect(JSON.parse(String(posts()[0][1]?.body))).toMatchObject({
      pow: { number: 3 }, credit: false, age16: true, privacy: true, licence: true,
      noticeVersion: '2026-12-09', licenceVersion: '2026-12-05', lang: 'en',
   });
   expect(screen.getByDisplayValue(location.origin + '/research/status/' + token)).toHaveAttribute('readonly');
   expect(screen.getByText('Keep this link: you need it to follow, change or withdraw your submission. If you gave an email address, the emails we send you include it too.')).toBeVisible();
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
   await advance(8_000);
   expect(posts()).toHaveLength(0);
   issue(Response.json(challenge));
   await advance(5_999);
   expect(posts()).toHaveLength(0);
   expect(send()).toBeDisabled();
   await advance(1);
   expect(posts()).toHaveLength(1);
   expect(send()).toBeDisabled();
   await act(async () => finish(Response.json(receipt)));
   expect(screen.getByText(receipt.reference)).toBeInTheDocument();
});

it('shows field errors next to their fields and links there from the summary', async () => {
   mockSubmit(() => Response.json({ errors: [
      { field: 'email', code: 'email' }, { field: 'sources[1].link', code: 'https_only' },
   ] }, { status: 422 }));
   open();
   fill();
   fireEvent.click(screen.getByRole('button', { name: 'Add source' }));
   const row = screen.getByRole('group', { name: 'Source 2' });
   const link = within(row).getByLabelText('Link');
   const scrollIntoView = vi.fn();
   link.scrollIntoView = scrollIntoView;
   fireEvent.change(within(row).getByLabelText('Citation'), { target: { value: 'Jer 25:2' } });
   fireEvent.click(send());
   await advance(6_000);
   const error = within(row).getByText('Start the link with https://');
   expect(link).toHaveFocus();
   expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
   expect(link).toHaveAttribute('aria-invalid', 'true');
   expect(link.getAttribute('aria-describedby')?.split(' ')).toContain(error.parentElement?.id);
   const summaryLink = within(screen.getByRole('alert')).getByRole('link', { name: /start the link with https:\/\//i });
   expect(summaryLink).toHaveAttribute('href', '#' + link.id);
   summaryLink.focus();
   fireEvent.click(summaryLink);
   expect(link).toHaveFocus();
});

it('explains how to write an international or underscore host', async () => {
   mockSubmit(() => Response.json({ errors: [{ field: 'sources[0].link', code: 'host_chars' }] }, { status: 422 }));
   open();
   fill();
   screen.getAllByLabelText('Link')[0].scrollIntoView = vi.fn();
   fireEvent.click(send());
   await advance(6_000);
   expect(screen.getAllByText(/as shown in the browser bar, e\.g\. https:\/\/xn--/i)[0]).toBeVisible();
});

it('shows a too long message on a non-JSON 413', async () => {
   mockSubmit(() => new Response('Payload Too Large', { status: 413 }));
   open();
   fill();
   fireEvent.click(send());
   await advance(6_000);
   expect(screen.getByText(/submission is too long/i)).toBeVisible();
});

it('shows how long to wait on 429', async () => {
   mockSubmit(() => new Response(null, { status: 429, headers: { 'Retry-After': '1800' } }));
   open();
   fill();
   fireEvent.click(send());
   await advance(6_000);
   expect(screen.getByText(/30 minutes/i)).toBeVisible();
});

it.each([
   ['reload', /fresh security check/i],
   ['pow', /security check did not pass/i],
] as const)('refreshes after 422 %s and delays an immediate retry for six seconds', async (code, message) => {
   mockSubmit(() => posts().length === 1
      ? Response.json({ errors: [{ field: 'pow', code }] }, { status: 422 })
      : Response.json(receipt));
   open();
   fill();
   await advance(0);
   fireEvent.click(send());
   await advance(6_000);
   expect(screen.getByText(message)).toBeVisible();
   expect(challenges()).toHaveLength(2);
   expect(posts()).toHaveLength(1);
   expect(screen.getByLabelText('Claim')).toHaveValue('The reign began after that event.');

   fireEvent.click(send());
   await advance(5_999);
   expect(send()).toBeDisabled();
   expect(posts()).toHaveLength(1);
   await advance(1);
   expect(posts()).toHaveLength(2);
   expect(postedSignature()).toBe('sig-2');
});

it('refreshes an expired challenge before posting', async () => {
   open();
   fill();
   await advance(0);
   await advance(7_201_000);
   fireEvent.click(send());
   await advance(0);
   expect(challenges()).toHaveLength(2);
   await advance(5_999);
   expect(posts()).toHaveLength(0);
   expect(send()).toBeDisabled();
   await advance(1);
   expect(posts()).toHaveLength(1);
   expect(postedSignature()).toBe('sig-2');
});

it('refreshes a nearly expired challenge on focus before clicking Send', async () => {
   open();
   await advance(6_480_000);
   fireEvent(window, new Event('focus'));
   await advance(0);
   expect(challenges()).toHaveLength(2);
   expect(posts()).toHaveLength(0);
});

it.each(['network', 'server'])('uses a fresh challenge after an ambiguous %s failure', async failure => {
   mockSubmit(() => {
      if (posts().length > 1) return Response.json(receipt);
      if (failure === 'network') throw new TypeError('Connection lost');
      return new Response(null, { status: 503 });
   });
   open();
   fill();
   fireEvent.click(send());
   await advance(6_000);
   expect(screen.getByRole('alert')).toBeVisible();
   fireEvent.click(send());
   await advance(5_999);
   expect(posts()).toHaveLength(1);
   await advance(1);
   expect(posts()).toHaveLength(2);
   expect(postedSignature()).toBe('sig-2');
});

it('aborts the challenge request on unmount', () => {
   fetchMock.mockImplementation(() => new Promise(() => {}));
   const { unmount } = open();
   const signal = challenges()[0][1]?.signal;
   expect(signal?.aborted).toBe(false);
   unmount();
   expect(signal?.aborted).toBe(true);
});

it.each([true, false])('copies the receipt link or selects it if copy fails (clipboard works: %s)', async works => {
   const writeText = vi.fn(async () => { if (!works) throw new DOMException('Denied'); });
   vi.stubGlobal('navigator', { language: 'en-US', clipboard: { writeText } });
   open();
   fill();
   fireEvent.click(send());
   await advance(6_000);
   const url = location.origin + '/research/status/' + token;
   const field = screen.getByDisplayValue<HTMLInputElement>(url);
   await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy' })); });
   expect(writeText).toHaveBeenCalledWith(url);
   if (works) {
      expect(screen.getByRole('status')).toHaveTextContent('Link copied.');
   } else {
      expect(screen.getByRole('status')).toHaveTextContent('Could not copy the link.');
      expect(field).toHaveFocus();
      expect(field.selectionStart).toBe(0);
      expect(field.selectionEnd).toBe(url.length);
   }
});
