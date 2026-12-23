import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { clearTimelineCache } from '../data/loader';
import { mockTimelineFetch, readyStore } from '../__fixtures__/testing';
import { ReviewMark } from './ReviewMark';
import { setLocale } from '../../i18n';
import type { GroupKind, PersonRole } from '../contract';
import { chapters } from '../__fixtures__/all/chapters';
import { span, year } from '../__fixtures__/all/core';
import { EntryCard } from './EntryCard';
import { EntrySources } from './EntrySources';
import { PassagesPanel } from './PassagesPanel';
import { ResearchCards } from './ResearchCards';

beforeEach(clearTimelineCache);
afterEach(() => {
   act(() => setLocale('en'));
   vi.restoreAllMocks();
   vi.unstubAllGlobals();
});

it('marks pending entries only', () => {
   const { rerender } = render(<ReviewMark review="pending" />);
   expect(screen.getByText('to be verified')).toHaveAttribute('title', 'Researched, not yet verified by the owner');
   rerender(<ReviewMark review="checked" />);
   expect(screen.queryByText('to be verified')).toBeNull();
});
it('shows unverified links in the checked set', async () => {
   const store = await readyStore('checked', [ 'core.json', 'people.json' ]);
   render(<EntryCard entry={store.get('jeremiah')!} store={store} params={{ set: 'checked' }} />);
   expect(screen.getByText('2 links not yet verified')).toBeInTheDocument();
   expect(screen.queryByText('to be verified')).toBeNull();
});
it('ends with a link to suggest a correction', async () => {
   const store = await readyStore('all', [ 'core.json' ]);
   const { container } = render(<EntryCard entry={{ kind: 'group', row: store.core().groups[0] }} store={store} params={{ set: 'checked' }}>
      <p>Passages</p>
   </EntryCard>);
   const link = screen.getByRole('link', { name: 'Suggest a correction' });
   expect(link).toHaveAttribute('href', '/contribute?set=checked');
   // The last line of the card, after what a view adds to it (passages).
   expect(container.querySelector('article')!.lastElementChild).toBe(link);
});
it('labels a secular main date', async () => {
   const store = await readyStore('all', [ 'core.json' ]);
   const row = { ...store.core().groups[0], when: { ...year(18), chronology: 'secular' as const } };
   render(<EntryCard entry={{ kind: 'group', row }} store={store} params={{}} />);
   expect(screen.getByText('18 C.E. · secular chronology')).toBeVisible();
});
it('labels the secular alternative to a JW date', async () => {
   const store = await readyStore('all', [ 'core.json' ]);
   const when = { ...year(18), alt: [ { ...year(17), chronology: 'secular' as const } ] };
   render(<EntryCard entry={{ kind: 'group', row: { ...store.core().groups[0], when } }} store={store} params={{}} />);
   expect(screen.getByText('18 C.E.')).toBeVisible();
   expect(screen.getByText('alternative dating · 17 C.E. · secular chronology')).toBeVisible();
});
it('lists a secular reign with its JW alternative alongside other periods', async () => {
   setLocale('it');
   const store = await readyStore('all', [ 'people.json' ]);
   const person = store.people()[0], period = person.periods[0];
   const reign = { ...period, role: 'reigned' as const,
      when: { ...span(12, 24), chronology: 'secular' as const, alt: [ span(11, 23) ] } };
   const row = { ...person, region: null, periods: [ reign, { ...period, when: year(25) } ] };
   render(<EntryCard entry={{ kind: 'person', row }} store={store} params={{}} />);
   expect(screen.getByText('regnò')).toBeVisible();
   expect(screen.getByText('12–24 E.V. · cronologia secolare')).toBeVisible();
   expect(screen.getByText('datazione alternativa · 11–23 E.V. · cronologia TdG')).toBeVisible();
   expect(screen.getByText('25 E.V.')).toBeVisible();
});
it('lists every source under what it backs, each once', async () => {
   const store = await readyStore('all', [ 'core.json', 'people.json' ]);
   const abraham = store.people().find(p => p.id === 'abraham')!, [ parent ] = abraham.parents, [ period ] = abraham.periods;
   const source = (cite: string) => ({ cite });
   const row = { ...abraham, sources: [ source('Own'), source('Own') ],
      born: { ...year(-2017), sources: [ source('Own'), source('Birth') ] },
      died: { ...year(-1842), alt: [ { ...year(-1840), sources: [ source('Other dating') ] } ] },
      periods: [ { ...period, sources: [ source('In Ur'), source('In Ur') ], when: { ...period.when, sources: [ source('Years in Ur') ] } }, { ...period, sources: [] } ],
      parents: [ { ...parent, sources: [ source('Father') ] } ], ancestors: [ { ...parent, sources: [ source('Forefather') ] } ],
      relations: [ { person: 'isaac', kind: 'other' as const, label: null, sources: [ source('Tie') ] } ] } as unknown as typeof abraham;
   const { container } = render(<EntryCard entry={{ kind: 'person', row }} store={store} params={{}} />);
   expect(await screen.findByText(/^Special ties:/)).toHaveTextContent('Special ties: Isaac');
   expect([ ...container.querySelectorAll('.tl-sources') ].map(list => [ list.previousElementSibling!.textContent,
      ...[ ...list.children ].map(item => item.textContent) ])).toEqual([
      [ 'Sources', 'Own' ], [ 'Life', 'Birth', 'Other dating' ], [ 'lived', 'In Ur', 'Years in Ur' ],
      [ expect.stringMatching(/^Child or descendant of /), 'Father', 'Forefather' ], [ 'Special ties: Isaac', 'Tie' ],
   ]);
});
it('gives the verses that name an entry without any source', async () => {
   const store = await readyStore('all', [ 'core.json' ]);
   const row = { ...store.core().groups[0], when: year(18), sources: [], refs: [ [ 1036002, 1036002 ] ] as Array<[ number, number ]> };
   const { rerender } = render(<EntryCard entry={{ kind: 'group', row }} store={store} params={{}} />);
   expect(screen.getByRole('link', { name: 'Genesis 36:2' })).toHaveAttribute('href', '/verse/genesis/36/2');
   expect(screen.queryByText('No source recorded')).toBeNull();
   rerender(<EntryCard entry={{ kind: 'group', row: { ...row, refs: [] } }} store={store} params={{}} />);
   expect(screen.getByText('No source recorded')).toBeVisible();
});
it('starts a page opened with #entry at the entry, once, and stays there while the chart above grows', async () => {
   const store = await readyStore('all', [ 'core.json', 'people.json' ]);
   vi.useFakeTimers();
   const scrolled: Element[] = [];
   Element.prototype.scrollIntoView = function() { scrolled.push(this); };
   let grow = () => {};
   vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { grow = callback; }
      observe() {}
      disconnect() { grow = () => {}; }
   });
   window.history.replaceState(null, '', '/timeline/regions?sel=jeremiah#entry');
   const page = <section className="tl-card-panel" aria-label="Details">
      <EntryCard entry={store.get('jeremiah')!} store={store} params={{}} />
      <EntrySources sources={[ { cite: 'Under a journey' } ]} params={{}} />
   </section>;
   const { unmount } = render(page);
   expect(scrolled).toEqual([ screen.getByRole('region', { name: 'Details' }) ]);
   expect(screen.getByRole('heading', { name: 'Jeremiah' })).toHaveFocus();
   expect(screen.getByText('Under a journey')).toBeVisible();
   expect(window.location.href).toMatch(/\/timeline\/regions\?sel=jeremiah$/);
   grow();
   expect(scrolled).toHaveLength(2);
   // The reader scrolls: from here on the page is theirs.
   fireEvent.wheel(window);
   grow();
   unmount();
   const again = render(page);
   expect(scrolled).toHaveLength(2);
   expect(screen.getByRole('button', { name: 'Sources' })).toHaveAttribute('aria-expanded', 'false');
   again.unmount();
   // Without any input it holds for ten seconds. A panel without a heading: the focus goes to the open row.
   window.history.replaceState(null, '', '/timeline/map?journey=x#entry');
   render(<div className="tl-card-panel"><button type="button" aria-expanded>Journey</button>
      <EntrySources sources={[]} params={{}} /></div>);
   expect(screen.getByRole('button', { name: 'Journey' })).toHaveFocus();
   expect(screen.getByRole('button', { name: 'Journey' })).not.toHaveAttribute('tabindex');
   vi.advanceTimersByTime(9_900);
   grow();
   expect(scrolled).toHaveLength(4);
   vi.advanceTimersByTime(200);
   grow();
   expect(scrolled).toHaveLength(4);
   vi.useRealTimers();
});
it('links sources by url and by verse', async () => {
   const store = await readyStore('all', [ 'core.json', 'chapters.json' ]);
   render(<EntryCard entry={store.get('jeremiah-25')!} store={store} params={{}} />);
   expect(screen.getByRole('link', { name: /wol\.jw\.org/ })).toHaveAttribute('target', '_blank');
   expect(screen.getByRole('link', { name: 'Jeremiah 25:1' })).toHaveAttribute('href', '/verse/jeremiah/25/1');
});
it('filters passages by mode and links them', async () => {
   const store = await readyStore('all', [ 'core.json', 'events.json' ]);
   const onShow = vi.fn();
   render(<PassagesPanel store={store} id="fall-of-jerusalem" isPerson={false} params={{}} onShowInChart={onShow} />);
   fireEvent.click(await screen.findByRole('button', { name: /Foretells 2/ }));
   expect(screen.getAllByRole('listitem')).toHaveLength(2);
   fireEvent.click(screen.getByRole('button', { name: /Narrates 1/ }));
   fireEvent.click(screen.getByRole('button', { name: 'In the chart' }));
   expect(onShow).toHaveBeenCalledWith('jeremiah-52');
});

it('has no empty list of passages for what the Bible does not tell', async () => {
   const store = await readyStore('all', [ 'core.json', 'events.json' ]);
   const panel = (scope: 'bible' | 'world') => {
      const entry = store.get('paul-in-ephesus')!;
      return render(<PassagesPanel store={Object.assign(Object.create(store), { get: () => ({ ...entry, row: { ...entry.row, scope } }) })}
         id="no-passages" isPerson={false} params={{}} />);
   };
   const { unmount } = panel('bible');
   expect(await screen.findByText('No passage recorded yet.')).toBeInTheDocument();
   unmount();
   const { container } = panel('world');
   await waitFor(() => expect(container).toBeEmptyDOMElement());
});

it('gives every range of a passage its own reference and links', async () => {
   const store = await readyStore('all', [ 'core.json', 'people.json' ]);
   render(<PassagesPanel store={store} id="jeremiah" isPerson params={{}} />);
   fireEvent.click(await screen.findByRole('button', { name: /Written by 1/ }));
   const row = screen.getByRole('listitem');
   const refs = [ ...row.querySelectorAll('strong') ].map(el => el.textContent);
   expect(refs).toHaveLength(2);
   expect(refs.every(Boolean)).toBe(true);
   expect(new Set(refs).size).toBe(2);
   const links = within(row).getAllByRole('link', { name: 'BibliaMap' });
   expect(links).toHaveLength(2);
   expect(links[0].getAttribute('title')).toContain(refs[0]!);
   expect(links[1].getAttribute('title')).toContain(refs[1]!);
   expect(row.querySelector('.tl-vrow-links')).toContainElement(links[1]);
});

it('loads the checked research note by entry and preserves the set', async () => {
   const store = await readyStore('checked', [ 'core.json' ]);
   render(<ResearchCards store={store} id="jeremiah-25" params={{ set: 'checked' }} />);
   expect(await screen.findByRole('link', { name: 'Read the research' })).toHaveAttribute('href', '/research/seventy-years?set=checked');
   expect(screen.getByText('2 links not yet verified')).toBeVisible();
});

it('retries a failed research card request without leaving the view', async () => {
   const store = await readyStore('all', [ 'core.json' ]);
   const fail = [ 'all/research/index.json' ];
   mockTimelineFetch({ fail });
   render(<ResearchCards store={store} id="jeremiah-25" params={{}} />);
   expect(await screen.findByRole('alert')).toHaveTextContent(fail[0]);
   fail.pop();
   fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
   expect(await screen.findByRole('link', { name: 'Read the research' })).toBeVisible();
});

it('retries a failed minor linked entry without leaving the card', async () => {
   const store = await readyStore('all', [ 'core.json' ]);
   const fail = [ 'all/people-minor.json' ];
   mockTimelineFetch({ fail });
   const row = { ...chapters.chapters[0], writers: [ 'obed' ] };
   render(<EntryCard entry={{ kind: 'chapter', row }} store={store} params={{}} />);
   expect(await screen.findByRole('alert')).toHaveTextContent(fail[0]);
   fail.pop();
   fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
   expect(await screen.findByRole('link', { name: 'Obed' })).toBeVisible();
});

it.each([
   [ 'en', 'Loading the timeline…', 'Not shown in this view.' ],
   [ 'it', 'Carico la linea del tempo…', 'Non mostrato in questa vista.' ],
] as const)('distinguishes loading from an unavailable linked writer in %s', async (locale, loading, missing) => {
   setLocale(locale);
   const store = await readyStore('all', [ 'core.json', 'chapters.json' ]);
   render(<EntryCard entry={store.get('jeremiah-25')!} store={store} params={{}} />);
   expect(screen.getByText(loading)).toBeVisible();
   expect(await screen.findByText(missing)).toBeVisible();
   expect(screen.queryByText(loading)).toBeNull();
   expect(screen.queryByText('jeremiah')).toBeNull();
});

const groupLabels: Record<GroupKind, string> = {
   nation: 'nazione', kingdom: 'regno', empire: 'impero', tribe: 'tribù', dynasty: 'dinastia',
   sect: 'setta', congregation: 'congregazione', other: 'altro',
};
it.each([ 'en', 'it' ] as const)('names each group kind in %s', async (locale) => {
   setLocale(locale);
   const store = await readyStore('all', [ 'core.json' ]);
   const group = store.core().groups[0];
   for (const kind of Object.keys(groupLabels) as GroupKind[]) {
      const card = render(<EntryCard entry={{ kind: 'group', row: { ...group, kind } }} store={store} params={{}} />);
      expect(screen.getByText(locale === 'it' ? groupLabels[kind] : kind, { selector: 'dd' })).toBeVisible();
      card.unmount();
   }
});

it.each([
   [ 'en', 'queen, priest, king, apostle, judge, prophet, patriarch, ruler, disciple' ],
   [ 'it', 'regina, sacerdote, re, apostolo, giudice, profeta, patriarca, sovrano, discepolo' ],
] as const)('names the individual roles in their source order in %s', async (locale, label) => {
   setLocale(locale);
   const store = await readyStore('all', [ 'people.json' ]);
   const roles: PersonRole[] = [ 'queen', 'priest', 'king', 'apostle', 'judge', 'prophet', 'patriarch', 'ruler', 'disciple' ];
   const row = { ...store.people()[0], region: null, roles };
   render(<EntryCard entry={{ kind: 'person', row }} store={store} params={{}} />);
   expect(screen.getByText(label)).toBeVisible();
});
