import { expect, it } from 'vitest';
import { fnv1a32, passageBucket } from './fnv';

it.each([
   [ 'abraham', 0xd21a12ff, '1f' ],
   [ 'fall-of-jerusalem', 0x91befc35, '15' ],
   [ 'jesus', 0x50c52b9d, '1d' ],
   [ 'paul', 0x66895c93, '13' ],
   [ 'babylonian-empire', 0x18eb66bd, '1d' ],
] as const)('hashes %s according to the compiled contract', (id, hash, bucket) => {
   expect(fnv1a32(id)).toBe(hash);
   expect(passageBucket(id, 32)).toBe(bucket);
});
