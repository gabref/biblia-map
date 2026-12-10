import { render } from '@testing-library/react';
import { expect, it } from 'vitest';

import { BarRow, PairName } from './shared';

it('BarRow: a book identity is a named dot before the label; the bar keeps the one list hue', () => {
   const { container } = render(
      <ol>
         <BarRow label="Isaiah" value={40} max={80} identityBook={23} />
      </ol>,
   );
   const dot = container.querySelector<HTMLElement>('.ins-bar-row__label .ins-dot');
   const fill = container.querySelector<HTMLElement>('.ins-bar__fill');

   expect(dot).toHaveAttribute('aria-hidden', 'true');
   expect(dot!.style.background).toBe('var(--canon-prophets)');
   // The colour is named for screen readers.
   expect(container.querySelector('.ins-bar-row__label')).toHaveTextContent(/^Prophets: Isaiah$/);
   // No inline colour: the fill falls back to --viz-bar from insights.css.
   expect(fill!.style.background).toBe('');
   expect(fill!.style.width).toBe('50%');
});

it('PairName: each book gets its own dot, in the order of the translated label', () => {
   const { container } = render(
      <PairName source={{ bookNumber: 42, name: 'Luke' }} target={{ bookNumber: 23, name: 'Isaiah' }} />,
   );
   const dots = [ ...container.querySelectorAll<HTMLElement>('.ins-dot') ];

   expect(container).toHaveTextContent(/^Luke → Isaiah$/);
   expect(dots.map((dot) => dot.style.background)).toEqual([ 'var(--canon-gospels)', 'var(--canon-prophets)' ]);
   expect(container.querySelector('.visually-hidden')).toBeNull();
});
