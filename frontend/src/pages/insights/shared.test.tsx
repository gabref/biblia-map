import { act, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { setLocale } from '../../i18n';
import { resetLocaleForTests } from '../../i18n/locale';
import { BarRow, PairName } from './shared';

afterEach(() => {
   window.localStorage.clear();
   resetLocaleForTests();
});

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

it.each([
   [ 'en', 'Luke', 'Isaiah' ],
   [ 'it', 'Luca', 'Isaia' ],
] as const)('PairName (%s): each book gets its own dot, in the order of the translated label', (locale, luke, isaiah) => {
   act(() => setLocale(locale));

   const { container } = render(
      <PairName source={{ bookNumber: 42, name: luke }} target={{ bookNumber: 23, name: isaiah }} />,
   );
   const books = [ ...container.querySelectorAll<HTMLElement>('.ins-pair-book') ];

   expect(container).toHaveTextContent(new RegExp(`^${luke} → ${isaiah}$`));
   expect(books.map((book) => book.textContent)).toEqual([ luke, isaiah ]);
   expect(books.map((book) => book.querySelector<HTMLElement>('.ins-dot')!.style.background))
      .toEqual([ 'var(--canon-gospels)', 'var(--canon-prophets)' ]);
   // Decorative inside the pair link: its name stays the two books.
   expect(container.querySelector('.visually-hidden')).toBeNull();
});

it('BarRow names the dot colour in the UI language', () => {
   act(() => setLocale('it'));

   const { container } = render(
      <ol>
         <BarRow label="Isaia" value={40} max={80} identityBook={23} />
      </ol>,
   );

   expect(container.querySelector('.ins-bar-row__label')).toHaveTextContent(/^Profeti: Isaia$/);
});
