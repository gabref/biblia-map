import { useEffect } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useRoute } from '../../routing/routes';
import { research, seventyYears } from '../../timeline/__fixtures__/all/research';
import { mockTimelineFetch } from '../../timeline/__fixtures__/testing';
import { clearTimelineCache } from '../../timeline/data/loader';
import { ResearchPage } from './ResearchPage';

beforeEach(clearTimelineCache);
afterEach(() => {
   vi.restoreAllMocks();
   vi.unstubAllGlobals();
   window.history.replaceState(null, '', '/');
});

function RoutedResearch(): React.ReactElement | null {
   const { route, params } = useRoute();
   return route.name === 'research' ? <ResearchPage articleId={route.articleId} params={params} datasetId="nwt" /> : null;
}

function renderPage(url: string, options?: Parameters<typeof mockTimelineFetch>[0]) {
   const { requests } = mockTimelineFetch(options);
   window.history.replaceState(null, '', url);
   render(<RoutedResearch />);
   return requests;
}

it.each(['/research', '/research/seventy-years'])('opens %s and fetches only the first files and selected body', async url => {
   const requests = renderPage(url);
   expect(await screen.findByText('<b>not html</b>')).toBeVisible();
   expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('The research behind the timeline');
   const article = screen.getByRole('article');
   expect(within(article).getAllByRole('heading', { level: 2, name: 'Seventy years' })).toHaveLength(2);
   expect(window.location.pathname).toBe(url);
   expect([...requests].sort()).toEqual([
      'all/core.json', 'all/research/index.json', 'all/research/seventy-years.en.json', 'manifest.json',
   ]);
   const step = screen.queryByText('Entries with sources where available. We’re adding the missing sources.');
   if (url === '/research') expect(step).toBeVisible();
   else expect(step).toBeNull();
   const details = screen.getByRole('complementary');
   expect(within(details).getByText('Details').closest('details')).not.toHaveAttribute('open');
   expect(within(article).getByText('Verified by owner')).toBeVisible();
   expect(within(article).getByText('Mar 2, 2026')).toHaveAttribute('datetime', '2026-03-02');
   expect(within(details).getByRole('link', { name: 'Jeremiah 25' })).toHaveAttribute('href', '/timeline?pin=jeremiah-25');
});

it('uses the secondary ink for the selected article’s kind and update date', async () => {
   const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
   const timelineCss = readFileSync('src/timeline/ui/timeline.css', 'utf8');
   const researchCss = readFileSync('src/pages/research/research.css', 'utf8');
   render(<style>{`:root { --ink-2: #456; --ink-3: #789; }${timelineCss}${researchCss}`}</style>);
   renderPage('/research');
   const row = await screen.findByRole('button', { name: /^Seventy years/, pressed: true });
   expect(within(row).getByText(/Chapter ·/)).toHaveStyle({ color: '#456' });
   expect(within(row).getByText('Mar 2, 2026')).toHaveStyle({ color: '#456' });
});

it('navigates to a filtered article and shows its fallback language and pending review', async () => {
   renderPage('/research');
   const search = await screen.findByRole('searchbox');
   fireEvent.change(search, { target: { value: 'life span' } });
   expect(screen.queryByRole('button', { name: /^Seventy years/ })).toBeNull();
   fireEvent.click(screen.getByRole('button', { name: /^Dating Abraham/ }));
   expect(window.location.pathname).toBe('/research/abraham-dates');
   expect(await screen.findByText('This research is not yet available in English. It is shown in Italian.')).toBeVisible();
   expect(await screen.findByText('Le date della vita di Abraamo.')).toBeVisible();
   expect(within(screen.getByRole('article')).getByText('to be verified')).toBeVisible();
});

it('loads the requested language directly and switches bodies without changing the set', async () => {
   const requests = renderPage('/research/seventy-years?set=checked&body=it');
   expect(await screen.findByRole('columnheader', { name: 'Fonte' })).toBeVisible();
   expect(requests).not.toContain('checked/research/seventy-years.en.json');
   expect(screen.queryByText(/not yet available in English/)).toBeNull();
   fireEvent.click(screen.getByRole('button', { name: 'English' }));
   expect(await screen.findByRole('columnheader', { name: 'Source' })).toBeVisible();
   expect(new URLSearchParams(location.search).get('body')).toBe('en');
   expect(new URLSearchParams(location.search).get('set')).toBe('checked');
});

it('uses the checked body and index, including both removed links', async () => {
   renderPage('/research?set=checked');
   expect(await screen.findByText('2 links not yet verified')).toBeVisible();
   expect(await screen.findByRole('columnheader')).toBeVisible();
   expect(screen.queryByRole('button', { name: /^Dating Abraham/ })).toBeNull();
   expect(screen.queryByRole('link', { name: 'Seventy years' })).toBeNull();
   expect(within(screen.getByRole('complementary')).getByRole('link', { name: 'Jeremiah 25' }))
      .toHaveAttribute('href', '/timeline?pin=jeremiah-25&set=checked');
});

it('returns from an unknown id to the list in the same set without requesting an unknown body', async () => {
   const requests = renderPage('/research/unknown?set=checked');
   const back = await screen.findByRole('link', { name: 'Back to list' });
   expect(back).toHaveAttribute('href', '/research?set=checked');
   expect(requests.some(p => p.includes('unknown'))).toBe(false);
   fireEvent.click(back);
   expect(await screen.findByText('<b>not html</b>')).toBeVisible();
});

it('offers the complete set when no articles have been verified', async () => {
   renderPage('/research?set=checked', { override: { 'checked/research/index.json': { articles: [], byEntry: {}, entries: {} } } });
   fireEvent.click(await screen.findByRole('button', { name: 'Show the complete data' }));
   expect(await screen.findByText('<b>not html</b>')).toBeVisible();
});

it('returns from an unknown article to the empty checked list', async () => {
   renderPage('/research/unknown?set=checked', { override: { 'checked/research/index.json': { articles: [], byEntry: {}, entries: {} } } });
   expect(await screen.findByRole('heading', { name: 'Research article not found' })).toBeVisible();
   const back = screen.getByRole('link', { name: 'Back to list' });
   expect(back).toHaveAttribute('href', '/research?set=checked');
   fireEvent.click(back);
   expect(await screen.findByRole('button', { name: 'Show the complete data' })).toBeVisible();
});

it('virtualizes a large result set and switches to the filtered rows', async () => {
   const extra = Array.from({ length: 205 }, (_, i) => ({ ...seventyYears, id: 'note-' + i, title: { en: 'Note ' + i } }));
   renderPage('/research', { override: { 'all/research/index.json': { ...research, articles: [...research.articles, ...extra] } } });
   expect(await screen.findByRole('button', { name: /^Chapters\s?206$/ })).toBeVisible();
   const articles = screen.getByRole('region', { name: 'Research articles' });
   expect(within(articles).getByRole('searchbox')).toBeVisible();
   const results = within(articles).getByRole('region', { name: 'Research results' });
   expect(within(results).getByRole('button', { name: /^Seventy years/ })).toBeVisible();
   expect(screen.queryByRole('button', { name: /^Note 204/ })).toBeNull();
   fireEvent.click(screen.getByRole('button', { name: /^People\s?1$/ }));
   expect(screen.getByRole('button', { name: /^Dating Abraham/ })).toBeVisible();
   expect(screen.queryByRole('button', { name: /^Seventy years/ })).toBeNull();
});

it('retries the selected body after a failed request', async () => {
   const fail = ['all/research/seventy-years.en.json'];
   renderPage('/research', { fail });
   expect(await screen.findByRole('alert')).toHaveTextContent('seventy-years.en.json');
   fail.pop();
   fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
   expect(await screen.findByText('<b>not html</b>')).toBeVisible();
});

it('on a phone, the search and the kind filter survive opening an article and the back link', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 760px)' || query === '(width < 900px)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
   renderPage('/research');
   fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'abraham' } });
   fireEvent.click(screen.getByRole('button', { name: /^People/ }));
   expect(window.location.search).toContain('q=abraham');
   fireEvent.click(screen.getByRole('button', { name: /^Dating Abraham/ }));
   fireEvent.click(await screen.findByRole('link', { name: 'All articles' }));
   expect(await screen.findByRole('searchbox')).toHaveValue('abraham');
   expect(screen.getByRole('button', { name: /^People/ })).toHaveAttribute('aria-pressed', 'true');
});

it('on a phone, /research is the list alone and an article has a back link and no list', async () => {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 760px)' || query === '(width < 900px)', media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined,
   }));
   renderPage('/research');
   expect(await screen.findByRole('searchbox')).toBeVisible();
   expect(screen.queryByRole('article')).toBeNull();
   fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzz' } });
   expect(screen.getByText('No article matches.')).toBeVisible();
   fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
   expect(screen.getByRole('searchbox')).toHaveValue('');
   fireEvent.click(screen.getByRole('button', { name: /^Dating Abraham/ }));
   expect(await screen.findByRole('article')).toBeVisible();
   expect(screen.queryByRole('searchbox')).toBeNull();
   expect(screen.getByRole('link', { name: 'All articles' })).toHaveAttribute('href', '/research');
});

it('names the open article in the tab title', async () => {
   renderPage('/research/seventy-years');
   await screen.findByText('<b>not html</b>');
   await vi.waitFor(() => expect(document.title).toBe('Seventy years · Research · BibliaMap'));
});

it('keeps the article in the tab title when the language chip changes the URL', async () => {
   function Shell(): React.ReactElement {
      const location = useRoute();
      // Like the shell's own title effect: it runs again, after the page's, on every href change.
      useEffect(() => { document.title = 'Research · BibliaMap'; }, [location]);
      return <RoutedResearch />;
   }
   const { requests } = mockTimelineFetch();
   void requests;
   window.history.replaceState(null, '', '/research/seventy-years');
   render(<Shell />);
   await screen.findByText('<b>not html</b>');
   await vi.waitFor(() => expect(document.title).toBe('Seventy years · Research · BibliaMap'));
   const chips = screen.getAllByRole('button', { pressed: false }).filter(b => /Italian|Portuguese/.test(b.textContent ?? ''));
   expect(chips.length).toBeGreaterThan(0);
   fireEvent.click(chips[0]);
   await vi.waitFor(() => expect(window.location.search).toContain('body='));
   await vi.waitFor(() => expect(document.title).toBe('Seventy years · Research · BibliaMap'));
});
