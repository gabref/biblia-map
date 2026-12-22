/**
 * Shell routing integration: real router + App, stub pages (no lazy chunks, no JSON).
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetLocaleForTests, setLocale } from './i18n/locale';
import { TimelineSubnav } from './timeline/ui/TimelineSubnav';
import type { DatasetRegistryEntry } from './types/generated';

vi.mock('./timeline/ui/TimelineSubnav', { spy: true });

vi.mock('./data/generated', async (importOriginal) => ({
   ...(await importOriginal<typeof import('./data/generated')>()),
   loadDatasets: vi.fn(async () =>
      [
         { datasetId: 'nwtsty', publicationSymbol: 'nwtsty', publicationYear: 2026, language: 'English' },
         { datasetId: 'nwtsty-i', publicationSymbol: 'nwtsty-I', publicationYear: 2026, language: 'Italian' },
      ] as DatasetRegistryEntry[],
   ),
}));

vi.mock('./search/useSearchData', async (importOriginal) => {
   const actual = await importOriginal<typeof import('./search/useSearchData')>();
   const { STATIC_SEARCH_DATA } = await import('./search/searchData');

   return { ...actual, useSearchData: () => STATIC_SEARCH_DATA };
});

vi.mock('./routing/pageRegistry', async () => {
   const { retryableLazy } = await import('./components/ChunkBoundary');
   const stub =
      (name: string) =>
      (props: Record<string, unknown>): React.ReactElement => {
         const { params, datasets: _datasets, onDatasetChange: _change, ...rest } = props;

         return (
            <h1 data-testid="page" data-params={JSON.stringify(params ?? {})}>
               {name} {JSON.stringify(rest)}
            </h1>
         );
      };
   const names = [ 'home', 'notFound', 'verse', 'read', 'insights', 'book', 'study', 'timeline', 'research', 'researchSubmit', 'researchStatus', 'researchPrivacy', 'contribute', 'about', 'styleguide' ];

   // The privacy page's chunk fails once (offline, a new deploy), then arrives: see the route error boundary test.
   let tries = 0;
   const flaky = retryableLazy(() => (++tries === 1
      ? Promise.reject(new Error('Failed to fetch dynamically imported module'))
      : Promise.resolve({ default: stub('researchPrivacy') })));

   return {
      pages: { ...Object.fromEntries(names.map((name) => [ name, stub(name) ])), researchPrivacy: flaky },
      preloadPageHref: () => undefined,
      preloadPagesWhenIdle: () => undefined,
      loadPageMessages: () => Promise.resolve(),
   };
});

const { App } = await import('./App');
const { ToastProvider } = await import('./components/ui/Toast');
const { navigate } = await import('./routing/routes');
const { __resetStudyStoreForTests, recordVisit, toggleBookmark } = await import('./study/store');

async function renderAt(path: string): Promise<void> {
   window.history.replaceState({}, '', path);
   resetLocaleForTests();
   render(
      <ToastProvider>
         <App />
      </ToastProvider>,
   );
   await screen.findByTestId('page');
}

const page = (): HTMLElement => screen.getByTestId('page');
const url = (): string => `${window.location.pathname}${window.location.search}`;

describe('App route error boundary', () => {
   it('keeps the shell when a page chunk fails, shows “Couldn’t load this part” and loads it again on Try again', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      window.history.replaceState({}, '', '/research/privacy');
      render(
         <ToastProvider>
            <App />
         </ToastProvider>,
      );
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Couldn’t load this part.');
      expect(document.querySelector('#main-content')).toContainElement(alert);
      expect(screen.getAllByRole('navigation').length).toBeGreaterThan(0);
      fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
      expect(await screen.findByTestId('page')).toHaveTextContent('researchPrivacy');
   });
});

describe('App routing', () => {
   beforeEach(() => {
      window.localStorage.clear();
      __resetStudyStoreForTests();
      window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
   });

   afterEach(() => {
      window.history.replaceState({}, '', '/');
   });

   it('publishes the height when the top bar mounts after startup and clears it on unmount', async () => {
      vi.stubGlobal('matchMedia', (media: string) => ({
         media, matches: media === '(max-width: 1100px)',
         addEventListener: () => undefined, removeEventListener: () => undefined,
      }));
      let height = 68;
      const measure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 0, 768, height));
      const callbacks = new Map<Element, () => void>();
      class Observer {
         private element: Element | undefined;
         constructor(private readonly callback: () => void) {}
         observe(element: Element) {
            this.element = element;
            callbacks.set(element, this.callback);
         }
         disconnect() {
            if (this.element) callbacks.delete(this.element);
         }
      }
      vi.stubGlobal('ResizeObserver', Observer);
      const style = document.documentElement.style;
      const view = render(<ToastProvider><App /></ToastProvider>);
      try {
         expect(style.getPropertyValue('--topbar-h')).toBe('');
         await screen.findByTestId('page');
         const bar = view.container.querySelector('.sidebar')!;
         expect(style.getPropertyValue('--topbar-h')).toBe('68px');
         height = 102;
         callbacks.get(bar)!();
         expect(style.getPropertyValue('--topbar-h')).toBe('102px');
         view.unmount();
         expect(style.getPropertyValue('--topbar-h')).toBe('');
         expect(callbacks.has(bar)).toBe(false);
      } finally {
         view.unmount();
         measure.mockRestore();
         vi.unstubAllGlobals();
      }
   });

   it('shows Timeline and Research with links to the six public views', async () => {
      await renderAt('/timeline/regions');
      expect(vi.mocked(TimelineSubnav).mock.calls.some(([props]) => props.active === 'regions')).toBe(true);
      const nav = within(screen.getByRole('navigation', { name: 'Pages' }));
      expect(nav.getByRole('link', { name: 'Timeline' })).toHaveAttribute('aria-current', 'page');
      expect(nav.getByRole('link', { name: 'Research' })).toHaveAttribute('href', '/research');
      expect(nav.getByRole('link', { name: 'Regions and people' })).toHaveAttribute('href', '/timeline/regions');
      expect(document.title).toBe('Regions and people · BibliaMap');
   });

   it.each([ '/research/submit', `/research/status/${'a'.repeat(43)}`, '/research/privacy' ])('marks Research current on %s', async (path) => {
      await renderAt(path);
      const nav = within(screen.getByRole('navigation', { name: 'Pages' }));
      expect(nav.getByRole('link', { name: 'Research' })).toHaveAttribute('aria-current', 'page');
      expect(nav.getAllByRole('link', { current: 'page' })).toHaveLength(1);
   });

   it('has a Contribute item that is current on /contribute', async () => {
      await renderAt('/contribute?set=checked');
      const nav = within(screen.getByRole('navigation', { name: 'Pages' }));
      const link = nav.getByRole('link', { name: 'Contribute' });
      expect(link).toHaveAttribute('href', '/contribute?set=checked');
      expect(link).toHaveAttribute('aria-current', 'page');
      expect(nav.getAllByRole('link', { current: 'page' })).toHaveLength(1);
      expect(screen.getByTestId('page')).toHaveTextContent('contribute');
      expect(document.title).toBe('Contribute · BibliaMap');
   });

   it('shows the main Timeline on the old review URL', async () => {
      await renderAt('/timeline/review');
      const nav = within(screen.getByRole('navigation', { name: 'Pages' }));
      expect(nav.queryByRole('link', { name: /review/i })).toBeNull();
      expect(nav.getByRole('link', { name: 'Timeline' })).toHaveAttribute('aria-current', 'page');
      expect(page()).toHaveTextContent('"view":"main"');
   });

   it('opens a research article and carries the checked set across navigation', async () => {
      await renderAt('/research/why-607?set=checked');
      expect(page()).toHaveTextContent('"articleId":"why-607"');
      expect(document.title).toBe('Research · BibliaMap');
      expect(screen.getByRole('link', { name: 'Timeline' })).toHaveAttribute('href', '/timeline?set=checked');
   });

   it('renders the page for the current route with its params', async () => {
      await renderAt('/verse/john/3/16');

      expect(page()).toHaveTextContent('verse');
      expect(page()).toHaveTextContent('"book":43,"chapter":3,"verse":16');
      expect(page()).toHaveTextContent('"datasetId":"nwtsty"');
      expect(document.title).toBe('John 3:16 · BibliaMap');
   });

   it('follows pushState navigation, moves focus to the h1 and marks the active nav link', async () => {
      await renderAt('/');
      expect(page()).toHaveTextContent('home');
      expect(document.title).toBe('BibliaMap');

      await act(async () => navigate('/read/psalms/23'));

      expect(page()).toHaveTextContent('read');
      expect(page()).toHaveTextContent('"book":19,"chapter":23');
      expect(document.activeElement).toBe(page());
      expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Read');
   });

   it('redirects legacy paths with replace', async () => {
      await renderAt('/chord');

      expect(url()).toBe('/insights?tab=chord');
      expect(page()).toHaveTextContent('"tab":"chord"');
   });

   it('sends bare /verse to John 3:16 without history', async () => {
      await renderAt('/verse');
      expect(url()).toBe('/verse/john/3/16');
   });

   it('sends bare /verse to the last visited verse when there is one', async () => {
      recordVisit({ bookNumber: 19, chapterNumber: 23, verseNumber: 1 });
      await renderAt('/verse');
      expect(url()).toBe('/verse/psalms/23/1');
   });

   it('renders not found for unknown paths', async () => {
      await renderAt('/nope/really');

      expect(page()).toHaveTextContent('notFound');
      expect(document.title).toBe('Page not found · BibliaMap');
   });

   it('keeps an automatic edition in step with the UI across navigation without storing or pinning it', async () => {
      await renderAt('/read/john/3');
      act(() => setLocale('it'));
      expect(page()).toHaveTextContent('"datasetId":"nwtsty-i"');
      const link = document.querySelector<HTMLAnchorElement>('.nav-link[href^="/insights"]')!;
      expect(link).toHaveAttribute('href', '/insights');
      await act(async () => navigate(link.pathname));
      act(() => setLocale('en'));
      expect(page()).toHaveTextContent('"datasetId":"nwtsty"');
      expect(window.localStorage.getItem('bibliamap-dataset')).toBeNull();
   });

   it('?ds= wins over storage and is carried in nav links', async () => {
      window.localStorage.setItem('bibliamap-dataset', 'nwtsty');
      await renderAt('/?ds=nwtsty-i');

      expect(page()).toHaveTextContent('"datasetId":"nwtsty-i"');
      // The Italian edition also switches the UI to Italian, so match the nav link by its target.
      expect(document.querySelector('.nav-link[href^="/insights"]')).toHaveAttribute('href', '/insights?ds=nwtsty-i');
   });

   it('uses the stored dataset without adding ?ds=, and drops an unknown ?ds=', async () => {
      window.localStorage.setItem('bibliamap-dataset', 'nwtsty-i');
      await renderAt('/about?ds=bogus');

      expect(url()).toBe('/about?ds=nwtsty-i');
      expect(page()).toHaveTextContent('"datasetId":"nwtsty-i"');
   });

   it.each([ [ 'en', 'nwtsty' ], [ 'it', 'nwtsty-i' ] ])('drops a bogus edition when storage matches the %s default', async (locale, id) => {
      window.localStorage.setItem('bibliamap-lang', locale);
      window.localStorage.setItem('bibliamap-dataset', id);
      await renderAt('/study/saved?ds=bogus#notes');

      expect(url()).toBe('/study/saved');
      expect(window.location.hash).toBe('#notes');
      expect(page()).toHaveTextContent(`"datasetId":"${id}"`);
   });

   it('drops an unknown ?ds= entirely when falling back to the default', async () => {
      await renderAt('/about?ds=bogus');

      expect(url()).toBe('/about');
      expect(page()).toHaveTextContent('"datasetId":"nwtsty"');
   });

   it('shows the saved-verse count on My study and keeps it live', async () => {
      toggleBookmark({ bookNumber: 43, chapterNumber: 3, verseNumber: 16 });
      await renderAt('/');

      await waitFor(() => expect(screen.getByLabelText('1 saved verses')).toHaveTextContent('1'));

      act(() => {
         toggleBookmark({ bookNumber: 19, chapterNumber: 23, verseNumber: 1 });
      });
      await waitFor(() => expect(screen.getByLabelText('2 saved verses')).toHaveTextContent('2'));
   });
});

describe('App on a phone', () => {
   beforeEach(() => {
      window.localStorage.clear();
      __resetStudyStoreForTests();
      window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
      vi.stubGlobal('matchMedia', (query: string) => ({
         matches: query === '(max-width: 760px)',
         media: query,
         addEventListener: () => undefined,
         removeEventListener: () => undefined,
      }));
   });

   afterEach(() => {
      vi.unstubAllGlobals();
      window.history.replaceState({}, '', '/');
   });

   it('shows six tabs with short labels and the full name as aria-label', async () => {
      await renderAt('/');
      const nav = within(screen.getByRole('navigation', { name: 'Pages' }));

      expect(nav.getAllByRole('link')).toHaveLength(6);
      expect(nav.queryByRole('link', { name: 'Research' })).toBeNull();
      expect(nav.getByRole('link', { name: 'Timeline' })).toHaveTextContent('Timeline');
      expect(nav.getByRole('link', { name: 'Study' })).toHaveAttribute('data-nav', 'verse');
      expect(nav.getByRole('link', { name: 'My study' })).toHaveTextContent('My study');
   });

   it('has no Contribute tab on a phone: the page marks Timeline and is linked from the footer', async () => {
      await renderAt('/contribute');
      const nav = within(screen.getByRole('navigation', { name: 'Pages' }));

      expect(nav.getAllByRole('link')).toHaveLength(6);
      expect(nav.queryByRole('link', { name: 'Contribute' })).toBeNull();
      expect(nav.getByRole('link', { name: 'Timeline' })).toHaveAttribute('aria-current', 'page');
      expect(screen.getByRole('link', { name: 'Contribute' })).toHaveAttribute('href', '/contribute');
   });

   it('marks the timeline tab current on a research route', async () => {
      await renderAt('/research');
      const nav = within(screen.getByRole('navigation', { name: 'Pages' }));

      expect(nav.getByRole('link', { name: 'Timeline' })).toHaveAttribute('aria-current', 'page');
      expect(nav.queryByRole('link', { name: 'Research' })).toBeNull();
      expect(nav.getAllByRole('link', { current: 'page' })).toHaveLength(1);
   });

   it.each([ '/research/submit', `/research/status/${'a'.repeat(43)}`, '/research/privacy' ])('marks the timeline tab current on %s', async (path) => {
      await renderAt(path);
      const nav = within(screen.getByRole('navigation', { name: 'Pages' }));

      expect(nav.getByRole('link', { name: 'Timeline' })).toHaveAttribute('aria-current', 'page');
      expect(nav.getAllByRole('link', { current: 'page' })).toHaveLength(1);
   });

   it('opens the settings sheet from the top bar with edition, language and theme', async () => {
      await renderAt('/');

      const button = screen.getByRole('button', { name: 'Edition and display' });

      expect(button).toHaveAttribute('aria-haspopup', 'dialog');
      expect(screen.queryByRole('radiogroup')).toBeNull();
      act(() => button.click());

      const group = await screen.findByRole('radiogroup', { name: 'Edition' });

      expect(within(group).getAllByRole('radio')).toHaveLength(2);
      expect(within(group).getByRole('radio', { name: /Study Bible \(EN\)/ })).toBeChecked();
      expect(screen.getByRole('heading', { name: 'Theme' })).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'IT, Italiano' }).length).toBeGreaterThan(0);
   });
});

describe('App left menu rail', () => {
   beforeEach(() => {
      window.localStorage.clear();
      __resetStudyStoreForTests();
      window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
      vi.stubGlobal('matchMedia', (query: string) => ({
         matches: query === '(min-width: 1101px)',
         media: query,
         addEventListener: () => undefined,
         removeEventListener: () => undefined,
      }));
   });

   afterEach(() => {
      vi.unstubAllGlobals();
      window.history.replaceState({}, '', '/');
   });

   it('folds to a rail: toggle state, titles on the icons, choice remembered', async () => {
      await renderAt('/');
      const toggle = screen.getByRole('button', { name: 'Collapse the menu to icons' });
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(document.querySelector('.app-shell')).not.toHaveClass('is-rail');

      fireEvent.click(toggle);
      const open = screen.getByRole('button', { name: 'Expand the menu' });
      expect(open).toHaveAttribute('aria-expanded', 'false');
      expect(document.querySelector('.app-shell')).toHaveClass('is-rail');
      const nav = within(screen.getByRole('navigation', { name: 'Pages' }));
      expect(nav.getByRole('link', { name: 'Research' })).toHaveAttribute('title', 'Research');
      expect(window.localStorage.getItem('biblia-map:navRail')).toBe('1');

      fireEvent.click(open);
      expect(document.querySelector('.app-shell')).not.toHaveClass('is-rail');
      expect(nav.getByRole('link', { name: 'Research' })).not.toHaveAttribute('title');
   });

   it('lists the timeline views in a flyout while folded: opens, marks the current view, Escape returns focus, a link closes it', async () => {
      window.localStorage.setItem('biblia-map:navRail', '1');
      await renderAt('/timeline/regions');
      const button = await screen.findByRole('button', { name: 'Timeline views' });
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('group', { name: 'Timeline views' })).toBeNull();

      fireEvent.click(button);
      expect(button).toHaveAttribute('aria-expanded', 'true');
      const group = within(screen.getByRole('group', { name: 'Timeline views' }));
      expect(group.getByRole('link', { name: 'Regions and people' })).toHaveAttribute('aria-current', 'page');
      expect(group.getByRole('link', { name: 'Regions and people' })).toHaveFocus();
      expect(group.getByRole('link', { name: 'Map in time' })).toHaveAttribute('href', '/timeline/map');

      fireEvent.keyDown(group.getByRole('link', { name: 'Map in time' }), { key: 'Escape' });
      expect(screen.queryByRole('group', { name: 'Timeline views' })).toBeNull();
      expect(button).toHaveFocus();

      fireEvent.click(button);
      fireEvent.click(within(screen.getByRole('group', { name: 'Timeline views' })).getByRole('link', { name: 'Map in time' }));
      expect(screen.queryByRole('group', { name: 'Timeline views' })).toBeNull();
   });

   it('has no flyout button when the menu is open', async () => {
      await renderAt('/timeline/regions');
      expect(screen.queryByRole('button', { name: 'Timeline views' })).toBeNull();
   });

   it('starts folded when the choice was stored', async () => {
      window.localStorage.setItem('biblia-map:navRail', '1');
      await renderAt('/');
      expect(document.querySelector('.app-shell')).toHaveClass('is-rail');
   });
});

describe('App left menu on a tablet', () => {
   it('has no rail toggle below 1101px (the menu is a tab bar there)', async () => {
      window.localStorage.setItem('biblia-map:navRail', '1');
      vi.stubGlobal('matchMedia', (query: string) => ({
         matches: query === '(max-width: 1100px)', media: query,
         addEventListener: () => undefined, removeEventListener: () => undefined,
      }));
      try {
         await renderAt('/');
         expect(screen.queryByRole('button', { name: /Collapse the menu|Expand the menu/ })).toBeNull();
         expect(document.querySelector('.app-shell')).not.toHaveClass('is-rail');
      } finally {
         vi.unstubAllGlobals();
         window.localStorage.clear();
      }
   });
});
