import { ArrowUpRight, BarChart3, BookOpen, Bookmark, CircleHelp, FileText, GitBranch, History, Home, Keyboard, PanelLeftClose, PanelLeftOpen, PenLine, SlidersHorizontal } from 'lucide-react';
import { Fragment, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { DatasetBadge } from './components/DatasetBadge';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { LoadingShimmer } from './components/LoadingShimmer';
import { WIDE_SIDEBAR, railViewsFlyout, shellSettingsSheet, useDeferred } from './components/shellExtras';
import { ThemeToggle } from './components/ui/ThemeToggle';
import { useToast } from './components/ui/Toast';
import { VerseSearchTrigger } from './components/VerseSearchTrigger';
import { orderNavItems, SIDEBAR_SECTION_START } from './components/navOrder';
import { loadDatasets } from './data/generated';
import { useAsyncData } from './hooks/useAsyncData';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useStudySummary } from './hooks/useStudySummary';
import { useMediaQuery } from './hooks/useMediaQuery';
import { NavRailProvider, useNavRailState } from './hooks/useNavRail';
import { useSlidingIndicator } from './hooks/useSlidingIndicator';
import { useTheme } from './hooks/useTheme';
import { bookName, useLocale, useT, type Locale, type MessageKey, type TranslateFn } from './i18n';
import type { HomePageProps } from './pages/HomePage';
import { AppLink } from './routing/AppLink';
import { datasetLang, defaultDatasetId, readStoredDatasetId, resolveDatasetId, storeDatasetId } from './routing/datasets';
import { SOURCE_REPO_URL } from './routing/externalLinks';
import { loadPageMessages, pages, preloadPageHref, preloadPagesWhenIdle, type ShellPageName } from './routing/pageRegistry';
import { ChunkBoundary, retryableLazy } from './components/ChunkBoundary';
import {
   DEFAULT_VERSE,
   NAVIGATE_EVENT,
   bookByNumber,
   chapterHref,
   contributeHref,
   insightsHref,
   navigate,
   researchHref,
   routeHref,
   studyHref,
   timelineHref,
   useRoute,
   verseHref,
   type AppRoute,
   type NavigateEventDetail,
   type RouteParams,
   type VerseLocation,
} from './routing/routes';
import { TimelineSubnav } from './timeline/ui/TimelineSubnav';
import type { SearchData } from './search/searchData';

const STYLEGUIDE_PATH = /^\/styleguide\/?$/;

const loadPalette = (): Promise<{ default: typeof import('./components/VerseSearch').VerseSearchPalette }> =>
   import('./components/VerseSearch').then((m) => ({ default: m.VerseSearchPalette }));
// Each behind a ChunkBoundary: a failed download shows a Retry, it does not take the app down.
const VerseSearchPalette = retryableLazy(loadPalette);
// Only shown when datasets.json fails: not worth shipping in the initial bundle.
const ErrorState = retryableLazy(() => import('./components/ErrorState').then((m) => ({ default: m.ErrorState })));
const ShortcutsSheet = retryableLazy(() => import('./routing/ShortcutsSheet').then((m) => ({ default: m.ShortcutsSheet })));

type NavId = 'home' | 'verse' | 'read' | 'insights' | 'timeline' | 'research' | 'contribute' | 'study';

interface NavItem {
   id: NavId;
   href: string;
   label: MessageKey;
   /** Short label for the phone tab bar (`shell.tab.*`); the full label stays in the link's name. Omitted: no phone tab. */
   tab?: MessageKey;
   icon: React.ReactNode;
}

function pageNameOf(route: AppRoute, styleguide: boolean): ShellPageName {
   return styleguide ? 'styleguide' : route.name;
}

/** Same path, with `ds` set (or removed when `null`). Keeps every other query param. */
function hrefWithDataset(datasetId: string | null): string {
   const url = new URL(window.location.href);

   if (datasetId) {
      url.searchParams.set('ds', datasetId);
   } else {
      url.searchParams.delete('ds');
   }

   return `${url.pathname}${url.search}${url.hash}`;
}

function displayBookName(book: number, locale: Locale): string {
   return bookName(book, locale) ?? bookByNumber(book)?.nameEn ?? String(book);
}

function verseLabel(ref: VerseLocation, locale: Locale): string {
   return `${displayBookName(ref.bookNumber, locale)} ${ref.chapterNumber}:${ref.verseNumber}`;
}

/** Default `document.title` per route; pages may refine it after mount. */
export function routeTitle(route: AppRoute, styleguide: boolean, locale: Locale, t: TranslateFn): string {
   const name = (book: number): string => displayBookName(book, locale);
   let title: string | null;

   if (styleguide) {
      title = t('shell.nav.styleguide');
   } else {
      switch (route.name) {
         case 'home':
            title = null;
            break;
         case 'verse':
            title = `${name(route.book)} ${route.chapter}:${route.verse}`;
            break;
         case 'read':
            title = `${name(route.book)} ${route.chapter} · ${t('shell.nav.read')}`;
            break;
         case 'book':
            title = name(route.book);
            break;
         case 'insights':
            title = t('shell.nav.insights');
            break;
         case 'timeline':
            title = t(`timeline.view.${route.view}.title`);
            break;
         case 'research':
            title = t('research.title');
            break;
         case 'researchSubmit':
            title = t('submit.title');
            break;
         case 'researchStatus':
            title = t('receipt.title');
            break;
         case 'researchPrivacy':
            title = t('privacy.title');
            break;
         case 'contribute':
            title = t('contribute.nav');
            break;
         case 'study':
            title = t('shell.nav.study');
            break;
         case 'about':
            title = t('shell.nav.about');
            break;
         case 'notFound':
            title = t('home.notFound.title');
            break;
      }
   }

   return title ? t('shell.title.page', { page: title }) : t('shell.title.home');
}

/** Moves focus to the page's first <h1> (waiting for lazy pages to render it). */
function focusPageHeading(main: HTMLElement | null): () => void {
   if (!main) {
      return () => undefined;
   }

   const tryFocus = (): boolean => {
      const heading = main.querySelector('h1');

      if (!heading) {
         return false;
      }

      if (!heading.hasAttribute('tabindex')) {
         heading.setAttribute('tabindex', '-1');
      }

      heading.focus({ preventScroll: true });
      return true;
   };

   if (tryFocus()) {
      return () => undefined;
   }

   const observer = new MutationObserver(() => {
      if (tryFocus()) {
         observer.disconnect();
      }
   });
   const timeout = window.setTimeout(() => observer.disconnect(), 5000);

   observer.observe(main, { childList: true, subtree: true });

   return () => {
      observer.disconnect();
      window.clearTimeout(timeout);
   };
}

export function App(): React.ReactElement {
   const t = useT();
   const { toast } = useToast();
   const location = useRoute('shell');
   const { route, params } = location;
   const pathname = window.location.pathname;
   const isStyleguide = STYLEGUIDE_PATH.test(pathname);
   const pageName = pageNameOf(route, isStyleguide);
   const datasetsState = useAsyncData(loadDatasets, []);
   const [ storedDatasetId, setStoredDatasetId ] = useState(readStoredDatasetId);
   const datasets = useMemo(() => datasetsState.data ?? [], [ datasetsState.data ]);
   const locale = useLocale();
   const defaultId = defaultDatasetId(locale);
   const choice = resolveDatasetId(params.ds, storedDatasetId, datasets, locale);
   const dataset = datasets.find((entry) => entry.datasetId === choice.datasetId) ?? null;
   const datasetId = dataset?.datasetId ?? choice.datasetId;
   const lang = datasetLang(dataset);
   const study = useStudySummary();
   const { lastVisited, savedCount } = study;
   const theme = useTheme();
   const phone = useMediaQuery('(max-width: 760px)');
   const rail = useNavRailState();
   // The rail exists only where the menu is a left column; below 1101 px it is a top bar + tab bar.
   const sidebarWide = useMediaQuery(WIDE_SIDEBAR);
   const railOn = sidebarWide && rail.collapsed;
   // Fetched as soon as the menu can fold (or the phone sheet can open), well before the first click.
   const RailViewsFlyout = useDeferred(railViewsFlyout, sidebarWide);
   // Each tap on the settings button retries a sheet chunk that failed to load.
   const [ settingsTaps, setSettingsTaps ] = useState(0);
   const ShellSettingsSheet = useDeferred(shellSettingsSheet, phone, settingsTaps);
   // Keep keyboard focus when the control that has it disappears (a cross-tab collapse, or the 1101 px breakpoint).
   const sidebarHadFocus = useRef(false);
   useEffect(() => {
      const track = (event: Event): void => {
         sidebarHadFocus.current = event.target instanceof Element && event.target.closest('.sidebar') !== null;
      };

      document.addEventListener('focusin', track);
      document.addEventListener('pointerdown', track);

      return () => {
         document.removeEventListener('focusin', track);
         document.removeEventListener('pointerdown', track);
      };
   }, []);
   useEffect(() => {
      const active = document.activeElement;

      const lost = !active || active === document.body || (active instanceof HTMLElement && active.getClientRects().length === 0);

      if (sidebarHadFocus.current && lost) {
         (document.querySelector<HTMLElement>('.sidebar .nav-rail-toggle') ?? document.querySelector<HTMLElement>('.sidebar .brand'))?.focus({ preventScroll: true });
      }
   }, [ railOn, sidebarWide ]);
   const [ settingsOpen, setSettingsOpen ] = useState(false);
   // Before the shell mounts, idle time can just mean we're waiting for startup downloads.
   useEffect(preloadPagesWhenIdle, []);
   // Entering a page keeps the page's dictionary parts in use and retries one that failed before.
   useEffect(() => {
      void loadPageMessages(pageName);
   }, [ pageName ]);
   const mainRef = useRef<HTMLElement | null>(null);
   const topbar = useMediaQuery('(max-width: 1100px)');
   // The sidebar mounts after the dataset registry loads, so bind to the element's lifecycle.
   const sidebarRef = useCallback((bar: HTMLElement | null) => {
      if (!topbar || !bar) return;
      const style = document.documentElement.style;
      const update = () => style.setProperty('--topbar-h', `${bar.getBoundingClientRect().height}px`);
      update();
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
      observer?.observe(bar, { box: 'border-box' });
      return () => {
         observer?.disconnect();
         style.removeProperty('--topbar-h');
      };
   }, [topbar]);
   const pendingFocus = useRef<'push' | 'pop' | null>(null);
   const [ paletteOpen, setPaletteOpenState ] = useState(false);
   // The palette chunk loads on first use (or idle prefetch), not with the shell.
   const [ paletteRequested, setPaletteRequested ] = useState(false);
   const setPaletteOpen = useCallback((open: boolean) => {
      if (open) setPaletteRequested(true);
      setPaletteOpenState(open);
   }, []);
   const [ helpOpen, setHelpOpenState ] = useState(false);
   const [ helpRequested, setHelpRequested ] = useState(false);
   const setHelpOpen = useCallback((open: boolean) => {
      if (open) setHelpRequested(true);
      setHelpOpenState(open);
   }, []);

   /** Params every in-app link carries: the shared query params, plus `ds` when not the default. */
   const linkParams: RouteParams = useMemo(
      () => ({ ...params, ds: params.ds || datasetId !== defaultId ? datasetId : undefined }),
      [ params, datasetId, defaultId ],
   );

   // ---- Redirects: legacy paths, legacy bare /verse, unknown ?ds= ----
   useEffect(() => {
      if (location.redirectTo) {
         navigate(location.redirectTo, { replace: true });
      }
   }, [ location.redirectTo ]);

   const isVerseFallback = route.name === 'verse' && route.fallback === true;

   useEffect(() => {
      if (isVerseFallback && study.ready) {
         navigate(verseHref(lastVisited ?? DEFAULT_VERSE, params), { replace: true });
      }
      // Only when the fallback URL is shown (and history is known); `lastVisited` is read at that moment.
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [ isVerseFallback, study.ready ]);

   useEffect(() => {
      if (datasets.length > 0 && choice.invalidUrlValue) {
         navigate(hrefWithDataset(choice.source === 'storage' && datasetId !== defaultId ? datasetId : null), { replace: true });
      }
   }, [ datasets.length, choice.invalidUrlValue, choice.source, datasetId, defaultId ]);

   // ---- Scroll reset + heading focus after client-side navigation ----
   useEffect(() => {
      const onNavigate = (event: Event): void => {
         const { replace } = (event as CustomEvent<NavigateEventDetail>).detail;

         pendingFocus.current = replace ? null : 'push';
      };
      const onPopState = (): void => {
         pendingFocus.current = 'pop';
      };

      window.addEventListener(NAVIGATE_EVENT, onNavigate);
      window.addEventListener('popstate', onPopState);

      return () => {
         window.removeEventListener(NAVIGATE_EVENT, onNavigate);
         window.removeEventListener('popstate', onPopState);
      };
   }, []);

   const previousPage = useRef<ShellPageName>(pageName);

   useEffect(() => {
      const kind = pendingFocus.current;
      const fromPage = previousPage.current;

      pendingFocus.current = null;
      previousPage.current = pageName;

      // Read mode scrolls itself on chapter changes (top or #vN): leave scroll and focus to it.
      if (!kind || (pageName === 'read' && (fromPage === 'read' || window.location.hash))) {
         return undefined;
      }

      if (kind === 'push') {
         // A new page starts at the top, instantly: the route's own entrance animation carries the change.
         window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }

      return focusPageHeading(mainRef.current);
      // eslint-disable-next-line react-hooks/exhaustive-deps -- runs per path change only.
   }, [ pathname ]);

   // ---- Title ----
   useEffect(() => {
      document.title = routeTitle(route, isStyleguide, locale, t);
   }, [ route, isStyleguide, locale, t ]);

   // ---- Keyboard ----
   const currentVerse: VerseLocation | null =
      route.name === 'verse' && !route.fallback ? { bookNumber: route.book, chapterNumber: route.chapter, verseNumber: route.verse } : null;
   // Chapter lengths for `[` / `]` across chapters: the search data chunk + index load lazily, on verse routes only.
   const onVerseRoute = currentVerse !== null;
   const [ verseCounts, setVerseCounts ] = useState<{ datasetId: string; data: SearchData; of: typeof import('./search/searchData').verseCountOf } | null>(null);

   useEffect(() => {
      if (!onVerseRoute || verseCounts?.datasetId === datasetId) return undefined;

      let live = true;

      import('./search/searchData')
         .then(async (module) => ({ datasetId, data: await module.loadSearchData(datasetId), of: module.verseCountOf }))
         .then((next) => live && setVerseCounts(next), () => undefined);

      return () => {
         live = false;
      };
   }, [ onVerseRoute, datasetId, verseCounts?.datasetId ]);

   const verseCount = useCallback(
      (bookNumber: number, chapterNumber: number) => {
         if (!verseCounts || verseCounts.datasetId !== datasetId) return undefined;

         const book = verseCounts.data.books.find((candidate) => candidate.bookNumber === bookNumber);

         return book ? verseCounts.of(book, chapterNumber) : undefined;
      },
      [ verseCounts, datasetId ],
   );

   const handleDatasetChange = (nextId: string): void => {
      storeDatasetId(nextId);
      setStoredDatasetId(nextId);

      if (params.ds || nextId !== defaultId) {
         navigate(hrefWithDataset(nextId), { replace: true });
      } else {
         navigate(hrefWithDataset(null), { replace: true });
      }
   };

   const navItems: NavItem[] = useMemo(() => {
      const verseTarget = currentVerse ?? lastVisited ?? DEFAULT_VERSE;
      const readTarget = route.name === 'read' ? { bookNumber: route.book, chapterNumber: route.chapter } : verseTarget;

      return [
         { id: 'home', href: routeHref({ name: 'home' }, linkParams), label: 'shell.nav.home', tab: 'shell.tab.home', icon: <Home size={18} /> },
         { id: 'verse', href: verseHref(verseTarget, linkParams), label: 'shell.nav.verse', tab: 'shell.tab.verse', icon: <GitBranch size={18} /> },
         { id: 'read', href: chapterHref(readTarget, linkParams), label: 'shell.nav.read', tab: 'shell.tab.read', icon: <BookOpen size={18} /> },
         { id: 'insights', href: insightsHref(undefined, linkParams), label: 'shell.nav.insights', tab: 'shell.tab.insights', icon: <BarChart3 size={18} /> },
         { id: 'timeline', href: timelineHref('main', linkParams), label: 'timeline.nav.group', tab: 'shell.tab.timeline', icon: <History size={18} /> },
         { id: 'research', href: researchHref(undefined, linkParams), label: 'timeline.nav.research', icon: <FileText size={18} /> },
         { id: 'contribute', href: contributeHref(linkParams), label: 'contribute.nav', icon: <PenLine size={18} /> },
         { id: 'study', href: studyHref(undefined, undefined, linkParams), label: 'shell.nav.study', tab: 'shell.tab.study', icon: <Bookmark size={18} /> },
      ];
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [ linkParams, lastVisited, currentVerse?.bookNumber, currentVerse?.chapterNumber, currentVerse?.verseNumber, route ]);

   useKeyboardShortcuts({
      onOpenSearch: () => {
         setHelpOpen(false);
         setPaletteOpen(true);
      },
      onOpenHelp: () => {
         if (!paletteOpen) setHelpOpen(true);
      },
      verse: currentVerse,
      params: linkParams,
      verseCount,
      onBookmarkToggled: (verse, saved) => {
         toast({ title: t(saved ? 'home.shortcuts.saved' : 'home.shortcuts.unsaved', { ref: verseLabel(verse, locale) }), tone: saved ? 'success' : 'neutral' });
      },
      goTo: Object.fromEntries(navItems.map((item) => [ item.id, item.href ])),
      enabled: !paletteOpen,
   });

   const routeNav: NavId | null =
      !isStyleguide && (route.name === 'home' || route.name === 'verse' || route.name === 'read' || route.name === 'insights' || route.name === 'study'
         || route.name === 'research' || route.name === 'contribute' || route.name === 'timeline')
         ? route.name
         : !isStyleguide && (route.name === 'researchSubmit' || route.name === 'researchStatus' || route.name === 'researchPrivacy')
            ? 'research'
            : route.name === 'book' && !isStyleguide
               ? 'insights'
               : null;
   // On a phone Research and Contribute have no tab: they are parts of the Timeline section (design 2.2).
   const activeNav: NavId | null = phone && (routeNav === 'research' || routeNav === 'contribute') ? 'timeline' : routeNav;
   const tabItems = orderNavItems(navItems, phone ? 'phone' : sidebarWide ? 'sidebar' : 'tablet');
   const navRef = useSlidingIndicator<HTMLElement>(activeNav ?? 'none');

   if (datasetsState.error) {
      return (
         <main className="main-surface">
            <ChunkBoundary>
               <Suspense fallback={null}>
                  <ErrorState title={t('shell.error.registry')} error={datasetsState.error} />
               </Suspense>
            </ChunkBoundary>
         </main>
      );
   }

   if (!dataset || datasetsState.showLoading) {
      return (
         <main className="main-surface">
            <LoadingShimmer rows={5} />
         </main>
      );
   }

   return (
      <div className={railOn ? 'app-shell is-rail' : 'app-shell'}>
         <a
            className="skip-link"
            href="#main-content"
            onClick={(event) => {
               event.preventDefault();
               mainRef.current?.focus();
            }}
         >
            {t('shell.skipToContent')}
         </a>
         <aside ref={sidebarRef} className="sidebar" aria-label={t('shell.nav.primary')}>
            <AppLink href={routeHref({ name: 'home' }, linkParams)} className="brand">
               <span className="brand-mark">
                  <img src="/favicon.svg" alt="" />
               </span>
               <span>
                  <span className="brand-title">{t('shell.brand.title')}</span>
                  <span className="brand-subtitle">{t('shell.brand.subtitle')}</span>
               </span>
            </AppLink>

            {sidebarWide ? (
               <button
                  type="button"
                  className="nav-rail-toggle"
                  aria-expanded={!rail.collapsed}
                  aria-label={t(rail.collapsed ? 'shell.nav.expand' : 'shell.nav.collapse')}
                  title={t(rail.collapsed ? 'shell.nav.expand' : 'shell.nav.collapse')}
                  onClick={() => rail.setCollapsed(!rail.collapsed)}
               >
                  {rail.collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
               </button>
            ) : null}

            <div className="shell-search">
               <VerseSearchTrigger
                  onOpen={() => setPaletteOpen(true)}
                  onIntent={VerseSearchPalette.preload}
                  title={railOn ? t('home.search.trigger') : undefined}
               />
            </div>

            <button
               type="button"
               className="shell-settings-button"
               aria-label={t('shell.settings.open')}
               aria-haspopup="dialog"
               onClick={() => {
                  setSettingsOpen(true);
                  setSettingsTaps((taps) => taps + 1);
               }}
            >
               <SlidersHorizontal size={20} aria-hidden="true" />
            </button>

            <nav ref={navRef} className="nav-list" aria-label={t('home.nav.pages')}>
               {tabItems.map((item) => {
                  const active = item.id === activeNav;

                  return (
                     <Fragment key={item.id}>
                        {sidebarWide && item.id === SIDEBAR_SECTION_START ? <span className="nav-sep" aria-hidden="true" /> : null}
                        <AppLink
                           data-nav={item.id}
                           href={item.href}
                           className={active ? 'nav-link active' : 'nav-link'}
                           aria-current={active ? 'page' : undefined}
                           aria-label={phone ? navLabel(item, t, savedCount) : undefined}
                           title={railOn ? navLabel(item, t, savedCount) : undefined}
                           data-active={active}
                           onPointerEnter={(event) => {
                              if (event.pointerType !== 'touch') preloadPageHref(item.href, datasetId);
                           }}
                           onFocus={() => preloadPageHref(item.href, datasetId)}
                        >
                           {item.icon}
                           <span className="nav-link__label">{t(phone ? (item.tab ?? item.label) : item.label)}</span>{' '}
                           {item.id === 'study' && savedCount > 0 ? (
                              <span className="nav-count" aria-label={savedCountName(t, savedCount)}>
                                 {savedCount > 99 ? '99+' : savedCount}
                              </span>
                           ) : null}
                        </AppLink>
                        {item.id === 'timeline' && route.name === 'timeline' && (
                           <>
                              <TimelineSubnav active={route.view} params={linkParams} />
                              {railOn && RailViewsFlyout ? <RailViewsFlyout active={route.view} params={linkParams} /> : null}
                           </>
                        )}
                     </Fragment>
                  );
               })}
            </nav>

            <div className="sidebar-footer">
               <div className="sidebar-tools">
                  <DatasetBadge datasets={datasets} selectedDatasetId={datasetId} onChange={handleDatasetChange} />
                  <LanguageSwitcher />
                  <ThemeToggle theme={theme} />
               </div>
               <p className="sidebar-links">
                  <AppLink href={routeHref({ name: 'about' }, linkParams)} aria-current={route.name === 'about' ? 'page' : undefined}>
                     <CircleHelp size={14} aria-hidden="true" />
                     {t('shell.nav.about')}
                  </AppLink>
                  <button type="button" className="sidebar-links__button" onClick={() => setHelpOpen(true)}>
                     <Keyboard size={14} aria-hidden="true" />
                     {t('home.shortcuts.title')}
                  </button>
               </p>
               <CreditLinks className="sidebar-credit" />
            </div>
         </aside>

         <main ref={mainRef} id="main-content" className="main-surface" tabIndex={-1}>
            <NavRailProvider value={rail}>
               <div key={`${pageName}:${datasetId}`} className="route-view">
                  {/* A page chunk that fails to load shows "Couldn't load this part · Try again", not a blank app; a new
                      address clears it. */}
                  <ChunkBoundary resetKey={`${pathname}${window.location.search}`}>
                     <Suspense fallback={<LoadingShimmer rows={6} />}>
                        {renderPage({ route, pageName, datasetId, params: linkParams, lang, datasets, onDatasetChange: handleDatasetChange, pathname })}
                     </Suspense>
                  </ChunkBoundary>
               </div>
            </NavRailProvider>
         </main>
         <CreditLinks className="mobile-credit">
            <AppLink href={routeHref({ name: 'about' }, linkParams)}>{t('shell.nav.about')}</AppLink>
            <AppLink href={contributeHref(linkParams)}>{t('contribute.nav')}</AppLink>
            <button type="button" className="sidebar-links__button" onClick={() => setHelpOpen(true)}>
               {t('home.shortcuts.title')}
            </button>
         </CreditLinks>

         {/* A tap before the chunk is in keeps `settingsOpen`: the sheet opens as it mounts. */}
         {phone && ShellSettingsSheet ? (
            <ShellSettingsSheet
               open={settingsOpen}
               onClose={() => setSettingsOpen(false)}
               datasets={datasets}
               selectedDatasetId={datasetId}
               onDatasetChange={handleDatasetChange}
               theme={theme}
               aboutHref={routeHref({ name: 'about' }, linkParams)}
               contributeHref={contributeHref(linkParams)}
            />
         ) : null}

         {paletteRequested ? (
            <ChunkBoundary overlay={{ open: paletteOpen, onClose: () => setPaletteOpen(false) }}>
               <Suspense fallback={null}>
                  <VerseSearchPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} datasetId={datasetId} lang={lang} params={linkParams} />
               </Suspense>
            </ChunkBoundary>
         ) : null}
         {helpRequested ? (
            <ChunkBoundary overlay={{ open: helpOpen, onClose: () => setHelpOpen(false) }}>
               <Suspense fallback={null}>
                  <ShortcutsSheet open={helpOpen} onClose={() => setHelpOpen(false)} />
               </Suspense>
            </ChunkBoundary>
         ) : null}
      </div>
   );
}

/** Full accessible name of a phone tab: the short visible label is not enough on its own. */
function navLabel(item: NavItem, t: TranslateFn, savedCount: number): string {
   const full = t(item.label);
   const short = item.tab ? t(item.tab) : full;
   // WCAG 2.5.3: the name must contain the visible label; when the full name does not, lead with the label.
   const name = full.toLowerCase().includes(short.toLowerCase()) ? full : `${short} – ${full}`;

   if (item.id !== 'study' || savedCount === 0) return name;
   // The badge stops at "99+": say that first, then the real count (Label in Name).
   return `${name}${savedCount > 99 ? ' ' : ', '}${savedCountName(t, savedCount)}`;
}

function savedCountName(t: TranslateFn, savedCount: number): string {
   return (savedCount > 99 ? '99+, ' : '') + t('home.nav.savedCount', { count: savedCount });
}

interface RenderArgs {
   route: AppRoute;
   pageName: ShellPageName;
   datasetId: string;
   params: RouteParams;
   lang?: string;
   datasets: HomePageProps['datasets'];
   onDatasetChange: (datasetId: string) => void;
   pathname: string;
}

function renderPage({ route, pageName, datasetId, params, lang, datasets, onDatasetChange, pathname }: RenderArgs): React.ReactNode {
   if (pageName === 'styleguide') {
      return <pages.styleguide />;
   }

   switch (route.name) {
      case 'home':
         return <pages.home datasetId={datasetId} datasets={datasets} onDatasetChange={onDatasetChange} params={params} lang={lang} />;
      case 'verse':
         // The legacy bare `/verse` redirects in an effect; render nothing for that one frame.
         return route.fallback ? <LoadingShimmer rows={6} /> : <pages.verse datasetId={datasetId} params={params} book={route.book} chapter={route.chapter} verse={route.verse} />;
      case 'read':
         return <pages.read datasetId={datasetId} params={params} book={route.book} chapter={route.chapter} />;
      case 'insights':
         return <pages.insights datasetId={datasetId} params={params} tab={route.tab} />;
      case 'book':
         return bookByNumber(route.book) ? <pages.book datasetId={datasetId} params={params} book={route.book} /> : null;
      case 'timeline':
         return <pages.timeline datasetId={datasetId} params={params} view={route.view} />;
      case 'research':
         return <pages.research datasetId={datasetId} params={params} articleId={route.articleId} />;
      case 'researchSubmit':
         return <pages.researchSubmit datasetId={datasetId} params={params} />;
      case 'researchStatus':
         return <pages.researchStatus datasetId={datasetId} params={params} token={route.token} />;
      case 'researchPrivacy':
         return <pages.researchPrivacy datasetId={datasetId} params={params} />;
      case 'contribute':
         return <pages.contribute datasetId={datasetId} params={params} />;
      case 'study':
         return <pages.study datasetId={datasetId} params={params} collectionId={route.collectionId} print={route.print} />;
      case 'about':
         return <pages.about datasetId={datasetId} params={params} />;
      case 'notFound':
         return <pages.notFound path={pathname} datasetId={datasetId} params={params} lang={lang} />;
   }
}

function CreditLinks({ className, children }: { className: string; children?: React.ReactNode }): React.ReactElement {
   const t = useT();

   return (
      <p className={className}>
         {children}
         <span>
            {t('shell.credit.builtBy')}{' '}
            <a href="https://gabudev.cloud/" target="_blank" rel="noreferrer">
               gabudev.cloud
            </a>
         </span>
         <a href={SOURCE_REPO_URL} target="_blank" rel="noreferrer">
            {t('shell.credit.source')}
            <ArrowUpRight size={13} aria-hidden="true" />
         </a>
      </p>
   );
}
