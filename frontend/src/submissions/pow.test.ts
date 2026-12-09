import { createHash, webcrypto } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { solveChallenge } from './pow';

const salt = '1796472000.0123456789abcdef01234567';
const challengeFor = (number: number, maxNumber: number) => ({
   algorithm: 'SHA-256' as const,
   challenge: createHash('sha256').update(`${salt}${number}`).digest('hex'),
   maxNumber,
   salt,
   signature: 'sig',
});

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => vi.unstubAllGlobals());

it('solves a challenge the service would issue', async () => {
   const input = challengeFor(37, 50);
   expect(await solveChallenge(input)).toEqual({
      algorithm: 'SHA-256', challenge: input.challenge, number: 37, salt, signature: 'sig',
   });
});

it('includes both bounds and rejects when there is no solution', async () => {
   await expect(solveChallenge(challengeFor(0, 0))).resolves.toMatchObject({ number: 0 });
   await expect(solveChallenge(challengeFor(2, 2))).resolves.toMatchObject({ number: 2 });
   await expect(solveChallenge(challengeFor(3, 2))).rejects.toThrow('pow: no solution');
});

it('stops when aborted', async () => {
   const controller = new AbortController();
   const solving = solveChallenge(challengeFor(0, 50), controller.signal);
   controller.abort();
   await expect(solving).rejects.toMatchObject({ name: 'AbortError' });
   await expect(solveChallenge(challengeFor(0, 50), controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
});
