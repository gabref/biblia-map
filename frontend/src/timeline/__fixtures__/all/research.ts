import type { ArticleBody, ArticleSummary, Inline, ResearchIndex } from '../../contract';
import { name } from './core';

export const seventyYears: ArticleSummary = {
   id: 'seventy-years', title: name('Seventy years', 'Settanta anni'), summary: name('Reading Jeremiah 25', 'Leggere Geremia 25'),
   about: [ 'jeremiah-25', 'seventy-years' ], refs: [ [ 24025011, 24025012 ] ], updated: '2026-03-02',
   bodies: { en: { hash: 'f1x7000000000001', bytes: 0 }, it: { hash: 'f1x7000000000002', bytes: 0 } },
   review: 'checked', reviewedBy: 'owner', sources: [], unverifiedLinks: 0,
};

export const research: ResearchIndex = {
   articles: [
      seventyYears,
      { id: 'abraham-dates', title: name('Dating Abraham', 'Le date di Abraamo'), summary: name('A life span', 'La durata della vita'),
         about: [ 'abraham' ], refs: [ [ 1012001, 1012004 ] ], updated: '2026-02-01',
         bodies: { it: { hash: 'f1x7000000000003', bytes: 0 } }, review: 'pending', sources: [], unverifiedLinks: 0 },
   ],
   byEntry: { 'jeremiah-25': [ 'seventy-years' ], 'seventy-years': [ 'seventy-years' ], abraham: [ 'abraham-dates' ] },
   entries: {
      'jeremiah-25': { kind: 'chapter', name: name('Jeremiah 25', 'Geremia 25') },
      'seventy-years': { kind: 'prophecy', name: name('Seventy years', 'Settanta anni') },
      abraham: { kind: 'person', name: name('Abraham', 'Abraamo') },
   },
};

export function seventyYearsBody(lang: 'it' | 'en', checked: boolean): ArticleBody {
   const italian = lang === 'it';
   const chapter = italian ? 'Geremia 25' : 'Jeremiah 25';
   const title = italian ? 'Settanta anni' : 'Seventy years';
   const prophecy: Inline = checked ? title : { type: 'entry', id: 'seventy-years', kind: 'prophecy', children: [ title ] };
   return { id: 'seventy-years', lang, blocks: [
      { type: 'heading', level: 2, anchor: italian ? 'settanta-anni' : 'seventy-years', children: [ title ] },
      { type: 'paragraph', children: [ '<b>not html</b>' ] },
      { type: 'paragraph', children: [
         { type: 'entry', id: 'jeremiah-25', kind: 'chapter', children: [ chapter ] }, ' · ', prophecy, { type: 'break' },
         { type: 'verse', refs: [ [ 24025011, 24025012 ] ], children: [ italian ? 'Ger 25:11-12' : 'Jer 25:11-12' ] },
      ] },
      { type: 'list', ordered: true, start: 1, items: [ [ { type: 'paragraph', children: [
         { type: 'strong', children: [ chapter ] }, ' ', { type: 'code', text: '25' },
      ] } ] ] },
      { type: 'quote', children: [ { type: 'paragraph', children: [ { type: 'emphasis', children: [ title ] } ] } ] },
      { type: 'table', align: [ 'left' ], head: [ [ italian ? 'Fonte' : 'Source' ] ], rows: [ [ [
         { type: 'link', href: 'https://wol.jw.org/', host: 'wol.jw.org', children: [ 'WOL' ] },
      ] ] ] },
      { type: 'rule' },
   ] };
}

export const bodies: ArticleBody[] = [
   seventyYearsBody('en', false), seventyYearsBody('it', false),
   { id: 'abraham-dates', lang: 'it', blocks: [ { type: 'paragraph', children: [ 'Le date della vita di Abraamo.' ] } ] },
];
