import { afterEach, expect, it, vi } from 'vitest';

import {
   answerQuestion, ApiError, changeCredit, changeEmail, fetchChallenge, fetchPrivacyContact,
   fetchReceipt, submitResearch, withdrawSubmission,
} from './api';

afterEach(() => vi.unstubAllGlobals());

it('turns 422, 429 and network failures into ApiError', async () => {
   const errors = [ { field: 'title', code: 'too_long', max: 120 } ];
   const rateErrors = [ { field: '', code: 'rate_limited' } ];
   const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ errors }, { status: 422 }))
      .mockResolvedValueOnce(Response.json({ errors: rateErrors }, { status: 429, headers: { 'Retry-After': '120' } }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response('upstream unavailable', { status: 503 }));
   vi.stubGlobal('fetch', fetchMock);

   const invalid = await fetchChallenge().catch((error: unknown) => error);
   expect(invalid).toBeInstanceOf(ApiError);
   expect(invalid).toMatchObject({ status: 422, errors, retryAfter: null });
   await expect(fetchChallenge()).rejects.toMatchObject({ status: 429, errors: rateErrors, retryAfter: 120 });
   await expect(fetchChallenge()).rejects.toMatchObject({ status: 0, errors: [], retryAfter: null });
   await expect(fetchChallenge()).rejects.toMatchObject({ status: 503, errors: [], retryAfter: null });
});

it('uses the service paths and JSON shapes without credentials or receipt caching', async () => {
   const token = 'A'.repeat(43);
   const path = `/api/receipt/${token}`;
   const receipt = {
      reference: 'RS-2026-0042', createdAt: '2026-12-05', title: null, kind: 'place',
      state: 'received', questions: [], publishedEntries: [],
      credit: { credited: false, name: null, proposedName: null }, hasEmail: false, rejectReason: null,
   };
   const challenge = { algorithm: 'SHA-256', challenge: 'hash', maxNumber: 50, salt: 'salt', signature: 'sig' } as const;
   const body = {
      kind: 'place', title: 'Title', claim: 'Claim', sources: [ { basis: 'historical', citation: 'Source' } ],
      credit: false, age16: true, licence: true, privacy: true, noticeVersion: '2026-12-05',
      licenceVersion: '2026-12-05', lang: 'en', website: '',
      pow: { algorithm: 'SHA-256', challenge: 'hash', number: 37, salt: 'salt', signature: 'sig' },
   } as const;
   const expectedSubmit = { reference: receipt.reference, token };
   const privacy = { controller: 'Controller', contact: 'privacy@example.com' };
   const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(challenge))
      .mockResolvedValueOnce(Response.json(expectedSubmit, { status: 202 }))
      .mockImplementation(async (url) => {
         if (url === '/api/privacy-contact') return Response.json(privacy);
         if (url === `${path}/withdraw`) return Response.json({ withdrawn: true });
         return Response.json(receipt);
      });
   vi.stubGlobal('fetch', fetchMock);

   expect(await fetchChallenge()).toEqual(challenge);
   expect(await submitResearch({ ...body, sources: [ ...body.sources ] })).toEqual(expectedSubmit);
   expect(await fetchReceipt(token)).toEqual(receipt);
   expect(await answerQuestion(token, 'An answer')).toEqual(receipt);
   expect(await changeCredit(token, { credited: true, name: 'Anna' })).toEqual(receipt);
   expect(await changeCredit(token, { credited: false })).toEqual(receipt);
   expect(await changeEmail(token, null)).toEqual(receipt);
   expect(await withdrawSubmission(token)).toBeUndefined();
   expect(await fetchPrivacyContact()).toEqual(privacy);

   expect(fetchMock.mock.calls.map(([ url ]) => url)).toEqual([
      '/api/submissions/challenge', '/api/submissions', path, `${path}/answer`, `${path}/credit`,
      `${path}/credit`, `${path}/email`, `${path}/withdraw`, '/api/privacy-contact',
   ]);
   for (const [ url, init ] of fetchMock.mock.calls) {
      expect(init?.credentials).toBe('omit');
      if (String(url).startsWith(path)) expect(init?.cache).toBe('no-store');
   }
   for (const [ index, payload ] of [
      [ 1, body ], [ 3, { text: 'An answer' } ], [ 4, { credited: true, name: 'Anna' } ],
      [ 5, { credited: false } ], [ 6, { email: null } ],
   ] as const) {
      const init = fetchMock.mock.calls[index][1];
      expect(init?.method).toBe('POST');
      expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json');
      expect(JSON.parse(String(init?.body))).toEqual(payload);
   }
   expect(fetchMock.mock.calls[7][1]).toMatchObject({ method: 'POST' });
});
