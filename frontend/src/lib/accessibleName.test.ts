import { describe, expect, it } from 'vitest';

import { leadWithVisible } from './accessibleName';

describe('leadWithVisible', () => {
   it('keeps a name that already says the visible text', () => {
      expect(leadWithVisible('+2', 'Kohath → Moses · 2 hidden generations')).toBe('Kohath → Moses · 2 hidden generations');
      expect(leadWithVisible('Job 1:1', 'Job 1:1')).toBe('Job 1:1');
   });

   it('leads with the visible text otherwise, matching whole words only', () => {
      expect(leadWithVisible('Gen', 'Genesis: cites other books')).toBe('Gen, Genesis: cites other books');
      expect(leadWithVisible('Greece', 'Macedonia and Achaia (Greece)')).toBe('Greece, Macedonia and Achaia (Greece)');
   });
});
