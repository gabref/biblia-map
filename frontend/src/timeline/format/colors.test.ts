import { expect, it } from 'vitest';
import { bookTextColor, chapterColor } from './colors';

it('book names as text: half ink in the light theme, a fifth of ink in the dark theme (I-4, measured ≥ 5.4:1 in both)', () => {
   for (const book of [ 1, 13, 14, 28, 34, 42, 65 ]) {
      const color = chapterColor(book);
      expect(bookTextColor(book)).toBe(`light-dark(color-mix(in oklab, ${color} 50%, var(--ink)), color-mix(in oklab, ${color} 80%, var(--ink)))`);
   }
});
