import { render } from '@testing-library/react';
import { expect, it } from 'vitest';

import { BarRow } from './shared';

it('BarRow: a book identity is a dot before the label; the bar keeps the one list hue', () => {
   const { container } = render(
      <ol>
         <BarRow label="Isaiah" value={40} max={80} identity="var(--canon-prophets)" />
      </ol>,
   );
   const dot = container.querySelector<HTMLElement>('.ins-bar-row__label .ins-dot');
   const fill = container.querySelector<HTMLElement>('.ins-bar__fill');

   expect(dot).not.toBeNull();
   expect(dot).toHaveAttribute('aria-hidden', 'true');
   expect(dot!.style.background).toBe('var(--canon-prophets)');
   // No inline colour: the fill falls back to --viz-bar from insights.css.
   expect(fill!.style.background).toBe('');
   expect(fill!.style.width).toBe('50%');
});
