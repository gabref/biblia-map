import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { act } from '@testing-library/react';

import { setLocale } from '../i18n';
import { resetLocaleForTests } from '../i18n/locale';
import { VerseLink, fallbackVerseLabel } from './VerseLink';
import { findVerseText } from './VerseLinkPreview';

const loadVerseTextBook = vi.hoisted(() => vi.fn());

vi.mock('../data/generated', async (importOriginal) => ({ ...(await importOriginal<object>()), loadVerseTextBook }));

const john316 = { bookNumber: 43, chapterNumber: 3, verseNumber: 16 };

describe('VerseLink', () => {
   afterEach(() => window.history.replaceState({}, '', '/'));

   it('renders an href and a fallback label', () => {
      render(<VerseLink verse={john316} params={{ ds: 'nwtsty' }} className="x" />);
      const link = screen.getByRole('link', { name: 'John 3:16' });

      expect(link).toHaveAttribute('href', '/verse/john/3/16?ds=nwtsty');
      expect(link).toHaveClass('x');
   });

   it('prefers children, then label, then verse.label', () => {
      const { rerender } = render(<VerseLink verse={{ ...john316, label: 'Giovanni 3:16' }} />);

      expect(screen.getByRole('link')).toHaveTextContent('Giovanni 3:16');
      rerender(<VerseLink verse={john316} label="Jn 3:16" />);
      expect(screen.getByRole('link')).toHaveTextContent('Jn 3:16');
      rerender(<VerseLink verse={john316}><b>child</b></VerseLink>);
      expect(screen.getByRole('link')).toHaveTextContent('child');
   });

   it('navigates client-side on plain click only', () => {
      render(<VerseLink verse={john316} />);
      const link = screen.getByRole('link');

      let browserHandled = false;
      // Stop jsdom's (unimplemented) default navigation after our handler has declined it.
      const swallow = (event: Event): void => {
         browserHandled = !event.defaultPrevented;
         event.preventDefault();
      };

      window.addEventListener('click', swallow);
      fireEvent.click(link, { ctrlKey: true });
      window.removeEventListener('click', swallow);
      expect(browserHandled).toBe(true);
      expect(window.location.pathname).toBe('/');

      fireEvent.click(link);
      expect(window.location.pathname).toBe('/verse/john/3/16');
   });
});

describe('fallbackVerseLabel', () => {
   afterEach(() => {
      window.localStorage.clear();
      resetLocaleForTests();
   });

   it('uses the UI language, or an explicit locale', () => {
      expect(fallbackVerseLabel(john316, 'en')).toBe('John 3:16');
      expect(fallbackVerseLabel(john316, 'it')).toBe('Giovanni 3:16');
      expect(fallbackVerseLabel({ bookNumber: 66, chapterNumber: 21, verseNumber: 4 }, 'it')).toBe('Rivelazione 21:4');
      expect(fallbackVerseLabel({ bookNumber: 99, chapterNumber: 1, verseNumber: 1 }, 'it')).toBe('99 1:1');
   });

   it('re-renders VerseLink text when the language changes', () => {
      render(<VerseLink verse={john316} />);
      expect(screen.getByRole('link')).toHaveTextContent('John 3:16');
      act(() => setLocale('it'));
      expect(screen.getByRole('link')).toHaveTextContent('Giovanni 3:16');
   });
});

describe('VerseLink preview', () => {
   const johnFile = {
      26304: { label: 'John 3:16', text: 'For God loved the world so much,that he gave his only-begotten Son.' },
      26401: { label: 'John 13:16', text: 'A slave is not greater than his master.' },
   };
   const stubHover = (canHover: boolean): void => {
      vi.stubGlobal('matchMedia', (query: string) => ({
         matches: canHover && query === '(hover: hover)', media: query,
         addEventListener: () => undefined, removeEventListener: () => undefined,
      }));
   };

   afterEach(() => {
      vi.unstubAllGlobals();
      loadVerseTextBook.mockReset();
   });

   it('finds the verse by id when it matches, else by chapter and verse', () => {
      expect(findVerseText(johnFile, john316)?.label).toBe('John 3:16');
      expect(findVerseText(johnFile, { ...john316, jwpubVerseId: 26304 })?.label).toBe('John 3:16');
      // A stale id from another edition still resolves by "c:v"; "3:16" never matches "13:16".
      expect(findVerseText(johnFile, { ...john316, jwpubVerseId: 26401 })?.label).toBe('John 3:16');
      expect(findVerseText(johnFile, { bookNumber: 43, chapterNumber: 1, verseNumber: 16 })).toBeNull();
      expect(findVerseText(null, john316)).toBeNull();
   });

   it('shows the verse text in a card on hover, loaded only when it opens', async () => {
      stubHover(true);
      loadVerseTextBook.mockResolvedValue(johnFile);
      render(<VerseLink verse={john316} preview={{ datasetId: 'nwtsty' }} />);

      expect(loadVerseTextBook).not.toHaveBeenCalled();
      fireEvent.pointerEnter(screen.getByRole('link').parentElement!, { pointerType: 'mouse' });

      const tooltip = await screen.findByRole('tooltip', {}, { timeout: 3_000 });

      expect(await screen.findByText(/that he gave his only-begotten Son/)).toBeInTheDocument();
      expect(tooltip.querySelector('[lang="en"]')).not.toBeNull();
      expect(loadVerseTextBook).toHaveBeenCalledWith('nwtsty', expect.objectContaining({ bookNumber: 43, slug: 'john' }));
      expect(screen.getByRole('link')).toHaveAttribute('aria-describedby', tooltip.id);
   });

   it('says the text is missing when the edition has none', async () => {
      stubHover(true);
      loadVerseTextBook.mockRejectedValue(new Error('404'));
      render(<VerseLink verse={john316} preview={{ datasetId: 'nwtsty' }} />);
      fireEvent.pointerEnter(screen.getByRole('link').parentElement!, { pointerType: 'mouse' });

      expect(await screen.findByRole('tooltip', {}, { timeout: 3_000 })).toHaveTextContent('John 3:16');
      expect(await screen.findByText('The text of this verse is not included in this edition.')).toBeInTheDocument();
   });

   it('is a plain link where the device cannot hover', () => {
      stubHover(false);
      const { container } = render(<VerseLink verse={john316} preview={{ datasetId: 'nwtsty' }} />);

      expect(container.querySelector('.ui-tooltip-anchor')).toBeNull();
   });
});
