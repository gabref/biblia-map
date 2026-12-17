import type { ArticleBody, ResearchIndex } from '../../src/timeline/contract';

// A small, fixed article with the two same-titled entries and the three editions of one work.
const id = 'jerusalem-607-or-587';
const name = { en: 'Seventy years of desolation', it: 'Settant’anni di desolazione' };
const index: ResearchIndex = {
   articles: [{
      id, title: { en: 'Jerusalem: 607 or 587 B.C.E.?', it: 'Gerusalemme: 607 o 587 a.E.V.?' },
      summary: { en: 'Two dates', it: 'Le due date' }, updated: '2026-03-02', review: 'pending', unverifiedLinks: 0,
      about: ['babylonian-exile', 'seventy-years'], refs: [],
      bodies: { en: { hash: 'f1x7000000000004', bytes: 0 }, it: { hash: 'f1x7000000000005', bytes: 0 } },
      sources: [
         { cite: 'it-1 “Chronology”', url: 'https://wol.jw.org/en/wol/d/r1/lp-e/1200000970' },
         { cite: 'it-1 “Cronologia” (Italian)', url: 'https://wol.jw.org/it/wol/d/r6/lp-i/1200000970' },
         { cite: 'it-1 “Cronologia” (Portuguese)', url: 'https://wol.jw.org/pt/wol/d/r5/lp-t/1200000970' },
         { cite: 'Livius.org, Babylonian Empire', url: 'https://www.livius.org/articles/place/babylonian-empire/' },
      ],
   }],
   byEntry: { 'babylonian-exile': [id], 'seventy-years': [id] },
   entries: { 'babylonian-exile': { kind: 'event', name }, 'seventy-years': { kind: 'prophecy', name } },
};

function body(lang: 'it' | 'en'): ArticleBody {
   const heading = lang === 'it' ? 'Fonti' : 'Sources';
   return { id, lang, blocks: [
      { type: 'paragraph', children: [
         { type: 'entry', id: 'babylonian-exile', kind: 'event', children: [name[lang]] }, ' · ',
         { type: 'entry', id: 'seventy-years', kind: 'prophecy', children: [name[lang]] },
      ] },
      { type: 'heading', level: 2, anchor: heading.toLowerCase(), children: [heading] },
      { type: 'paragraph', children: [index.articles[0].sources[0].cite] },
   ] };
}

export const jerusalemFiles: Record<string, ResearchIndex | ArticleBody> = {
   'index.json': index, [id + '.en.json']: body('en'), [id + '.it.json']: body('it'),
};
