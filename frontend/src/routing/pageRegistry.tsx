/**
 * Route → page registry (owner: E-A). Every page is code-split with React.lazy (boot preloads
 * the current one in parallel with datasets.json, see main.tsx);
 * `App.tsx` renders `pages[route.name]` inside <Suspense>.
 *
 * ┌──────────────────────────────────────────────────────────────────────────────────────┐
 * │ OTHER STREAMS: to mount your page, change ONLY your line in `pageLoaders` below,     │
 * │ e.g. for E-C:                                                                        │
 * │    study: () => import('../pages/StudyPage').then((m) => ({ default: m.StudyPage })), │
 * │ Your component receives the props type named next to the line (extra props are fine │
 * │ to ignore). Don't edit App.tsx; ask E-A if you need a new prop.                      │
 * │ A page whose keys ship in an on-demand dictionary part (i18n/parts.ts) wraps its     │
 * │ import: withMessages(import('../pages/X'), 'timeline').then(...)                     │
 * └──────────────────────────────────────────────────────────────────────────────────────┘
 *
 * Shell guarantees for every page: one dataset id that exists in the registry; scroll reset
 * and focus moved to the page's first <h1> after client-side navigation (render one <h1>);
 * a default `document.title` per route (a page may set a more specific one after mount).
 */
import type { ComponentType } from 'react';
import { retryableLazy } from '../components/ChunkBoundary';

import { loadMessages, type LazyMessagePart } from '../i18n';
import { loadBookMatrix, loadBooks, loadChapters, loadDatasets, loadManifest, loadStatsSummary } from '../data/generated';
import { loadSetFile } from '../timeline/data/loader';
import { parseSet } from '../timeline/data/sets';
import { preloadTimelineView } from '../timeline/viewLoaders';
import { FIRST_FILES, type TimelineViewId } from '../timeline/views';
import type { HomePageProps } from '../pages/HomePage';
import type { NotFoundPageProps } from './NotFoundPage';
import { resolveDatasetId } from './datasets';
import { isStyleguidePath, parseLocation, type AppRoute, type RouteParams } from './routes';

export interface BasePageProps {
   datasetId: string;
   /** Validated query params (`ds`, `kind`, `dir`, `depth`, `lang`, `set`). */
   params: RouteParams;
}

/** E-B — `/verse/<book>/<chapter>/<verse>` */
export interface VersePageProps extends BasePageProps {
   book: number;
   chapter: number;
   verse: number;
}

/** E-E — `/read/<book>/<chapter>` */
export interface ReadPageProps extends BasePageProps {
   book: number;
   chapter: number;
}

/** E-D — `/insights?tab=<tab>` (legacy `/overview`, `/chord`, `/blocks` redirect here). */
export interface InsightsPageProps extends BasePageProps {
   tab?: string;
}

/** E-D — `/book/<book>` */
export interface BookPageProps extends BasePageProps {
   book: number;
}

/** E-C — `/study`, `/study/<collectionId>`, `/study/<collectionId>/print` */
export interface StudyPageProps extends BasePageProps {
   collectionId?: string;
   print?: boolean;
}

/** E-F — `/about` */
export type AboutPageProps = BasePageProps;

export interface TimelinePageProps extends BasePageProps {
   view: TimelineViewId;
}

export interface ResearchPageProps extends BasePageProps {
   articleId?: string;
}

export interface ReceiptPageProps extends BasePageProps {
   token: string;
}

export interface PagePropsByRoute {
   home: HomePageProps;
   notFound: NotFoundPageProps;
   verse: VersePageProps;
   read: ReadPageProps;
   insights: InsightsPageProps;
   book: BookPageProps;
   study: StudyPageProps;
   timeline: TimelinePageProps;
   research: ResearchPageProps;
   researchSubmit: BasePageProps;
   researchStatus: ReceiptPageProps;
   researchPrivacy: BasePageProps;
   contribute: BasePageProps;
   about: AboutPageProps;
   styleguide: Record<string, never>;
}

export type RegisteredPage = keyof PagePropsByRoute;

type Loader<P> = () => Promise<{ default: ComponentType<P> }>;
type Loaders = { [K in RegisteredPage]: Loader<PagePropsByRoute[K]> };

/** True while a loader runs to render its page (not to warm it): its parts are then in use (`loadMessages`). */
let loadingToRender = false;

/**
 * A page module together with the dictionary parts it renders with (see `i18n/parts.ts`). Both downloads start
 * at once and the page waits for both, so it does not show raw keys. A part that cannot be fetched never blocks
 * the page: it renders with what is loaded (English, at worst keys) and entering a page with that part again retries it.
 */
function withMessages<T>(module: Promise<T>, ...parts: LazyMessagePart[]): Promise<T> {
   const use = loadingToRender;
   // Idle warming of pages nobody asked for skips their dictionary parts when the reader saves data.
   const fetched = warmingWhenIdle && prefersReducedData() ? [] : parts;

   return Promise.all([ module, ...fetched.map((part) => loadMessages(part, { use }).catch(() => undefined)) ]).then(([ loaded ]) => loaded);
}

/** True while `preloadPagesWhenIdle` warms every page (as opposed to the boot page or a hovered link). */
let warmingWhenIdle = false;

/** Runs a page loader to render the page: hover, focus and idle warming call `pageLoaders` directly. */
function toRender<T>(loader: () => Promise<T>): () => Promise<T> {
   return () => {
      loadingToRender = true;

      try {
         return loader();
      } finally {
         loadingToRender = false;
      }
   };
}

export const pageLoaders: Loaders = {
   home: () => import('../pages/HomePage').then((m) => ({ default: m.HomePage })),
   notFound: () => import('./NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
   // E-B (reads the verse and filters from useRoute(); listens to the `[` / `]` step event).
   verse: () => withMessages(import('../pages/verse/VersePage'), 'bible').then((m) => ({ default: m.VersePage })),
   // E-E (manages its own scroll on chapter change / #vN).
   read: () => withMessages(import('../pages/read/ReadPage'), 'bible').then((m) => ({ default: m.ReadPage })),
   // E-D (tab, reference type and selection are read from the URL; each tab is its own chunk).
   insights: () => withMessages(import('../pages/insights/InsightsPage'), 'insights').then((m) => ({ default: m.InsightsPage })),
   book: () => withMessages(import('../pages/insights/BookProfilePage'), 'insights').then((m) => ({ default: m.BookProfilePage })),
   // E-C (reads collectionId / print from useRoute() itself).
   study: () => withMessages(import('../pages/StudyPage'), 'bible').then((m) => ({ default: m.StudyPage })),
   timeline: () => withMessages(import('../pages/timeline/TimelinePage'), 'timeline').then((m) => ({ default: m.TimelinePage })),
   research: () => withMessages(import('../pages/research/ResearchPage'), 'timeline').then((m) => ({ default: m.ResearchPage })),
   researchSubmit: () => withMessages(import('../pages/submissions/SubmitPage'), 'submissions').then((m) => ({ default: m.SubmitPage })),
   researchStatus: () => withMessages(import('../pages/submissions/ReceiptPage'), 'submissions').then((m) => ({ default: m.ReceiptPage })),
   researchPrivacy: () => withMessages(import('../pages/submissions/PrivacyPage'), 'submissions').then((m) => ({ default: m.PrivacyPage })),
   contribute: () => withMessages(import('../pages/submissions/ContributePage'), 'submissions').then((m) => ({ default: m.ContributePage })),
   about: () => withMessages(import('../pages/AboutPage'), 'about').then((m) => ({ default: m.AboutPage })),
   // The condition keeps the page out of the built site, which never asks for it (`isStyleguidePath`).
   styleguide: () => (import.meta.env.DEV ? import('../pages/StyleguidePage').then((m) => ({ default: m.StyleguidePage })) : Promise.reject(new Error('Dev server only'))),
};

/** Each page in its own chunk; a failed download loads again on Retry (ChunkBoundary). */
type LazyPages = { [K in RegisteredPage]: ComponentType<PagePropsByRoute[K]> };

export const pages: LazyPages = {
   home: retryableLazy(toRender(pageLoaders.home)),
   notFound: retryableLazy(toRender(pageLoaders.notFound)),
   verse: retryableLazy(toRender(pageLoaders.verse)),
   read: retryableLazy(toRender(pageLoaders.read)),
   insights: retryableLazy(toRender(pageLoaders.insights)),
   book: retryableLazy(toRender(pageLoaders.book)),
   study: retryableLazy(toRender(pageLoaders.study)),
   timeline: retryableLazy(toRender(pageLoaders.timeline)),
   research: retryableLazy(toRender(pageLoaders.research)),
   researchSubmit: retryableLazy(toRender(pageLoaders.researchSubmit)),
   researchStatus: retryableLazy(toRender(pageLoaders.researchStatus)),
   researchPrivacy: retryableLazy(toRender(pageLoaders.researchPrivacy)),
   contribute: retryableLazy(toRender(pageLoaders.contribute)),
   about: retryableLazy(toRender(pageLoaders.about)),
   styleguide: retryableLazy(toRender(pageLoaders.styleguide)),
};

/**
 * Call each time a page is entered (React.lazy runs a loader only once): the page's dictionary parts are in use, and a
 * part that failed before is fetched again. When it arrives, `useT` re-renders the texts it covers.
 */
export function loadPageMessages(name: ShellPageName): Promise<void> {
   if (!isRegisteredPage(name)) return Promise.resolve();

   const loader: () => Promise<unknown> = pageLoaders[name];

   return toRender(loader)().then(() => undefined, () => undefined);
}

export function isRegisteredPage(name: AppRoute['name'] | 'styleguide'): name is RegisteredPage {
   return name in pageLoaders;
}

/** Any route name the shell can render, plus the `/styleguide` page of the dev server. */
export type ShellPageName = AppRoute['name'] | 'styleguide';

/**
 * JSON each page reads on mount, warmed together with its chunk (boot, nav hover/focus).
 * Pages load the same files through `data/generated` (shared promise cache), so a prefetch
 * is never wasted. Keep heavy files (edges, adjacency) out of here.
 */
const dataPrefetchers: Record<Exclude<ShellPageName, 'timeline' | 'research'>, (datasetId: string, route?: AppRoute) => Array<Promise<unknown>>> = {
   // Home / not found: search data (search-index.json, when present, is fetched by the search itself).
   home: (datasetId) => [ loadManifest(datasetId), loadBooks(datasetId) ],
   notFound: (datasetId) => [ loadManifest(datasetId), loadBooks(datasetId) ],
   verse: (datasetId) => [ loadManifest(datasetId), loadBooks(datasetId), loadChapters(datasetId), loadStatsSummary(datasetId) ],
   read: (datasetId) => [ loadManifest(datasetId), loadBooks(datasetId), loadChapters(datasetId) ],
   insights: (datasetId, route) => {
      const tab = route?.name === 'insights' ? route.tab : undefined;

      const shell = [ loadManifest(datasetId), loadBooks(datasetId) ];

      // Hubs, heatmap, flows and clusters fetch their own (larger) files once the tab is open.
      if (tab === 'chord') return [ ...shell, loadBookMatrix(datasetId, 'combined') ];
      if (tab && tab !== 'overview') return shell;

      return [ ...shell, loadStatsSummary(datasetId), loadBookMatrix(datasetId, 'combined') ];
   },
   book: (datasetId) => [ loadManifest(datasetId), loadBooks(datasetId), loadBookMatrix(datasetId, 'combined') ],
   researchSubmit: () => [],
   researchStatus: () => [],
   researchPrivacy: () => [],
   contribute: () => [],
   study: () => [],
   about: (datasetId) => [ loadManifest(datasetId), loadStatsSummary(datasetId) ],
   styleguide: () => [],
};

function prefersReducedData(): boolean {
   const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;

   return connection?.saveData === true;
}

/**
 * A destination warms its code and first-render data. Idle calls pass no destination
 * and warm only the top-level page chunk. Failures surface when the page itself loads.
 */
function preloadPage(
   name: ShellPageName,
   datasetId?: string | null | Promise<string | undefined>,
   location?: ReturnType<typeof parseLocation>,
): void {
   if (isRegisteredPage(name)) {
      void pageLoaders[name]().catch(() => undefined);
   }

   const { route, params } = location ?? {};
   const view = route?.name === 'timeline' ? route.view : undefined;
   if (view) preloadTimelineView(view);
   if (!location || prefersReducedData()) return;

   if (name === 'timeline' || name === 'research') {
      // loadSetFile starts the shared manifest request and uses its versioned URL. Warm
      // the JSON cache, not the live store, so hover can't change the current view's data.
      const set = parseSet(params?.set);
      const requests = FIRST_FILES[view ?? 'research'].map((file) => loadSetFile(set, file));
      for (const request of requests) void request.catch(() => undefined);
      return;
   }

   const warmBibleData = (id: string | undefined): void => {
      if (!id) return;
      for (const request of dataPrefetchers[name](id, route)) void request.catch(() => undefined);
   };
   if (typeof datasetId === 'string') warmBibleData(datasetId);
   else if (datasetId) void datasetId.then(warmBibleData);
}

function parsePageHref(href: string) {
   const url = new URL(href, 'https://bibliamap.invalid');
   const location = parseLocation(url);
   const name: ShellPageName = isStyleguidePath(url.pathname) ? 'styleguide' : location.route.name;
   return { name, location };
}

/** Warm exactly the destination's route chunk, view chunk and first-render data. */
export function preloadPageHref(href: string, fallbackDatasetId?: string | null): void {
   const { name, location } = parsePageHref(href);
   preloadPage(name, location.params.ds ?? fallbackDatasetId, location);
}

/** Start boot preloads immediately, validating the edition before warming Bible data. */
export function preloadInitialPage(href: string, storedDatasetId: string | null): void {
   const { name, location } = parsePageHref(href);
   const datasetId = loadDatasets()
      .then(available => available.length ? resolveDatasetId(location.params.ds, storedDatasetId, available).datasetId : undefined)
      .catch(() => undefined);
   preloadPage(name, datasetId, location);
}

/** Page name for a URL path (`/styleguide` included), for boot-time preloading. */
export function pageNameFromPath(path: string): ShellPageName {
   if (isStyleguidePath(path)) {
      return 'styleguide';
   }

   return parseLocation(new URL(path, 'https://bibliamap.invalid')).route.name;
}

/**
 * Fetch the remaining page chunks once the main thread is idle, with their dictionary parts in the current
 * language unless the reader saves data (Save-Data): then a part loads only when its page is opened or hovered.
 */
export function preloadPagesWhenIdle(): () => void {
   const run = (): void => {
      warmingWhenIdle = true;

      try {
         (Object.keys(pageLoaders) as RegisteredPage[])
            .filter((name) => name !== 'styleguide')
            .forEach((name) => preloadPage(name));
      } finally {
         warmingWhenIdle = false;
      }
   };

   if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(run, { timeout: 4000 });

      return () => window.cancelIdleCallback(id);
   }

   const id = window.setTimeout(run, 2000);

   return () => window.clearTimeout(id);
}
