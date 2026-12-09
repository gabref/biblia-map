import type { Challenge, FieldError, Receipt, SubmissionBody, SubmitResult } from './types';

export class ApiError extends Error {
   constructor(
      readonly status: number,
      readonly errors: FieldError[] = [],
      readonly retryAfter: number | null = null,
   ) {
      super(status === 0 ? 'Network request failed' : `Request failed (HTTP ${status})`);
      this.name = 'ApiError';
   }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
   let response: Response;
   try {
      response = await fetch(path, { ...init, credentials: 'omit', mode: 'same-origin' });
   } catch {
      throw new ApiError(0);
   }

   if (!response.ok) {
      // Proxies and middleware can return an HTTP error without the service's JSON envelope.
      const body = await response.json().catch(() => null) as { errors?: FieldError[] } | null;
      const header = response.headers.get('Retry-After');
      const seconds = header !== null && /^\d+$/.test(header) ? Number(header) : NaN;
      throw new ApiError(
         response.status,
         Array.isArray(body?.errors) ? body.errors : [],
         Number.isSafeInteger(seconds) ? seconds : null,
      );
   }

   return response;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
   const response = await request(path, init);
   try {
      return await response.json() as T;
   } catch {
      throw new ApiError(response.status);
   }
}

function jsonPost(body: unknown): RequestInit {
   return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

function receiptPath(token: string): string {
   return `/api/receipt/${encodeURIComponent(token)}`;
}

export function fetchChallenge(signal?: AbortSignal): Promise<Challenge> {
   return requestJson('/api/submissions/challenge', { cache: 'no-store', signal });
}

export function submitResearch(body: SubmissionBody): Promise<SubmitResult> {
   return requestJson('/api/submissions', jsonPost(body));
}

export function fetchReceipt(token: string): Promise<Receipt> {
   return requestJson(receiptPath(token), { cache: 'no-store' });
}

export function answerQuestion(token: string, text: string): Promise<Receipt> {
   return requestJson(`${receiptPath(token)}/answer`, { ...jsonPost({ text }), cache: 'no-store' });
}

export function changeCredit(token: string, change: { credited: false } | { credited: true; name: string }): Promise<Receipt> {
   return requestJson(`${receiptPath(token)}/credit`, { ...jsonPost(change), cache: 'no-store' });
}

export function changeEmail(token: string, email: string | null): Promise<Receipt> {
   return requestJson(`${receiptPath(token)}/email`, { ...jsonPost({ email }), cache: 'no-store' });
}

export async function withdrawSubmission(token: string): Promise<void> {
   await request(`${receiptPath(token)}/withdraw`, { method: 'POST', cache: 'no-store' });
}

export function fetchPrivacyContact(): Promise<{ controller: string; contact: string }> {
   return requestJson('/api/privacy-contact');
}
