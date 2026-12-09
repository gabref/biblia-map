import type { Challenge, PowSolution } from './types';

function checkAbort(signal?: AbortSignal): void {
   if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
}

export async function solveChallenge(c: Challenge, signal?: AbortSignal): Promise<PowSolution> {
   const encoder = new TextEncoder();
   const { algorithm, challenge, maxNumber, salt, signature } = c;

   checkAbort(signal);
   for (let number = 0; number <= maxNumber; number++) {
      const digest = await crypto.subtle.digest('SHA-256', encoder.encode(salt + number));
      checkAbort(signal);
      const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      if (hex === challenge) return { algorithm, challenge, number, salt, signature };
   }

   throw new Error('pow: no solution');
}
