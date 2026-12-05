import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ArticleSummary, Lang, ResearchIndex } from '../../timeline/contract';
import { research, seventyYears, seventyYearsBody } from '../../timeline/__fixtures__/all/research';
import { ArticleBody } from './ArticleBody';
import { articleKind, filterArticles, pickBodyLang, relatedArticles } from './researchList';

function withBodies(...languages: Lang[]): ArticleSummary {
   return { ...seventyYears, bodies: Object.fromEntries(languages.map(lang => [ lang, seventyYears.bodies.en ])) };
}

it('picks an available requested language, then the reader’s language, then it/en/pt', () => {
   expect(pickBodyLang(withBodies('it'), 'en', null)).toEqual({ lang: 'it', fallback: true });
   expect(pickBodyLang(withBodies('it', 'en'), 'en', null)).toEqual({ lang: 'en', fallback: false });
   expect(pickBodyLang(withBodies('pt', 'en'), 'it', null)).toEqual({ lang: 'en', fallback: true });
   expect(pickBodyLang(withBodies('it', 'en'), 'en', 'it')).toEqual({ lang: 'it', fallback: false });
   expect(pickBodyLang(withBodies('it', 'en'), 'it', 'pt')).toEqual({ lang: 'it', fallback: false });
   expect(pickBodyLang(withBodies('pt'), 'en', 'it')).toEqual({ lang: 'pt', fallback: true });
});

it('filters by first about kind and searches localized and English titles and summaries without accents', () => {
   expect(filterArticles(research, '', 'person', 'en').map(a => a.id)).toEqual([ 'abraham-dates' ]);
   expect(filterArticles(research, 'sèttant', 'all', 'it')).toEqual([ seventyYears ]);
   expect(filterArticles(research, 'READING JER', 'chapter', 'it')).toEqual([ seventyYears ]);
   expect(filterArticles(research, 'seventy', 'prophecy', 'en')).toEqual([]);
   expect(articleKind({ ...seventyYears, about: [] }, research)).toBe('other');
   expect(articleKind({ ...seventyYears, about: ['end'] }, {
      ...research, entries: { end: { kind: 'fulfilment', name: { en: 'End' } } },
   })).toBe('prophecy');
});

it('returns related articles once each in index order, excluding the current one', () => {
   const newer = { ...seventyYears, id: 'later', updated: '2026-03-08' };
   const older = { ...seventyYears, id: 'earlier', about: ['seventy-years'], updated: '2026-01-08' };
   const index: ResearchIndex = { ...research, articles: [ newer, ...research.articles, older ],
      byEntry: { ...research.byEntry, 'jeremiah-25': [ newer.id, seventyYears.id ],
         'seventy-years': [ newer.id, seventyYears.id, older.id ] } };
   expect(relatedArticles(index, seventyYears.id)).toEqual([ newer, older ]);
   expect(relatedArticles(index, 'missing')).toEqual([]);
});

it('renders structured text, nested blocks, aligned tables and links to their destinations', () => {
   const { container } = render(<ArticleBody lang="en" params={{}} blocks={[
      ...seventyYearsBody('en', false).blocks,
      { type: 'list', ordered: false, start: null, items: [[
         { type: 'list', ordered: true, start: 5, items: [[{ type: 'paragraph', children: ['Five'] }]] },
      ]] },
   ]} />);
   expect(screen.getByRole('heading', { level: 2 })).toHaveAttribute('id', 'seventy-years');
   expect(screen.getByText('<b>not html</b>').tagName).toBe('P');
   expect(container.querySelector('.md')).toHaveAttribute('lang', 'en');
   expect(container.querySelector('ul > li > ol')).toHaveAttribute('start', '5');
   expect(container.querySelector('blockquote em')).toHaveTextContent('Seventy years');
   expect(container.querySelector('li strong')).toHaveTextContent('Jeremiah 25');
   expect(container.querySelector('code')).toHaveTextContent('25');
   expect(container.querySelector('br')).toBeInTheDocument();
   expect(screen.getByRole('separator')).toBeInTheDocument();
   expect(screen.getByRole('columnheader')).toHaveStyle({ textAlign: 'left' });
   expect(screen.getByRole('cell')).toHaveTextContent('WOL [wol.jw.org]');
   expect(screen.getByRole('cell')).toHaveStyle({ textAlign: 'left' });
   const external = screen.getByRole('link', { name: 'WOL' });
   expect(external).toHaveAttribute('target', '_blank');
   expect(external).toHaveAttribute('rel', 'noreferrer');
   expect(screen.getByRole('link', { name: 'Jer 25:11-12' })).toHaveAttribute('href', '/verse/jeremiah/25/11');
   expect(screen.getByRole('link', { name: 'Jeremiah 25' })).toHaveAttribute('href', '/timeline?pin=jeremiah-25');
});
