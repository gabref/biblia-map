/**
 * Global keyboard shortcuts (owner: E-A). Mounted once by the shell.
 *
 *   /  or  ⌘K / Ctrl+K   open verse search
 *   ?                    shortcuts help
 *   [  /  ]              previous / next verse (verse route only; see routing/verseStep.ts)
 *   b                    save / unsave the current verse (verse route only)
 *   g then h s r i t m   go to Home, Study, Read, Insights, Timeline, My study (within 1 s; not under a modal)
 *   Esc                  closes the top-most overlay (native <dialog> behaviour)
 *
 * Single-key shortcuts are ignored while typing in a field (useHotkey).
 */
import { useEffect, useRef } from 'react';

import { isTypingTarget, useHotkey } from './useHotkey';
import { navigate, verseHref, type RouteParams, type VerseLocation } from '../routing/routes';
import { loadStudyStore } from './useStudySummary';

export interface ShortcutDefinition {
   keys: readonly string[];
   /** i18n key of the description. */
   description:
      | 'home.shortcuts.search'
      | 'home.shortcuts.help'
      | 'home.shortcuts.prevVerse'
      | 'home.shortcuts.nextVerse'
      | 'home.shortcuts.bookmark'
      | 'home.shortcuts.close'
      | 'shell.shortcuts.goTo';
}

/** Pages reachable with `g` then a letter. */
export type GoToTarget = 'home' | 'verse' | 'read' | 'insights' | 'timeline' | 'study';

/** Second key of a "go to" sequence → page. */
export const GO_TO_KEYS: Readonly<Record<string, GoToTarget>> = {
   h: 'home',
   s: 'verse',
   r: 'read',
   i: 'insights',
   t: 'timeline',
   m: 'study',
};

/** How long `g` waits for its second key. */
export const GO_TO_TIMEOUT_MS = 1000;

/** For the `?` help sheet. `mod` renders as ⌘ on Apple platforms, Ctrl elsewhere. */
export const SHORTCUTS: readonly ShortcutDefinition[] = [
   { keys: [ '/' ], description: 'home.shortcuts.search' },
   { keys: [ 'mod', 'K' ], description: 'home.shortcuts.search' },
   { keys: [ '[' ], description: 'home.shortcuts.prevVerse' },
   { keys: [ ']' ], description: 'home.shortcuts.nextVerse' },
   { keys: [ 'B' ], description: 'home.shortcuts.bookmark' },
   // The description names each second letter: g, then h Home · s Study · …
   { keys: [ 'g' ], description: 'shell.shortcuts.goTo' },
   { keys: [ '?' ], description: 'home.shortcuts.help' },
   { keys: [ 'Esc' ], description: 'home.shortcuts.close' },
];

export function isApplePlatform(): boolean {
   return typeof navigator !== 'undefined' && /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
}

export interface KeyboardShortcutsOptions {
   onOpenSearch: () => void;
   onOpenHelp: () => void;
   /** The verse being viewed, or `null` when not on a verse route. */
   verse: VerseLocation | null;
   /** Params carried into prev/next verse links (dataset, filters). */
   params?: RouteParams;
   /** Chapter lengths when known (search index); improves prev/next across chapters. */
   verseCount?: (bookNumber: number, chapterNumber: number) => number | undefined;
   /** Called after `b` toggles the bookmark; `saved` is the new state. */
   onBookmarkToggled?: (verse: VerseLocation, saved: boolean) => void;
   /** Where each "go to" page is (the shell's nav hrefs, which keep the dataset and last verse). */
   goTo?: Partial<Record<GoToTarget, string>>;
   /** Disable everything (e.g. while a modal owns the keyboard). */
   enabled?: boolean;
}

/** A modal (sheet, dialog, search palette) owns the keyboard: page jumps would happen behind it. */
function modalOpen(): boolean {
   return document.querySelector('dialog[open], [aria-modal="true"]') !== null;
}

export function useKeyboardShortcuts({
   onOpenSearch,
   onOpenHelp,
   verse,
   params,
   verseCount,
   onBookmarkToggled,
   goTo,
   enabled = true,
}: KeyboardShortcutsOptions): void {
   const goToRef = useRef(goTo);

   useEffect(() => {
      goToRef.current = goTo;
   });

   // `g` then a letter within GO_TO_TIMEOUT_MS. Ignored while typing, with modifiers and under a modal.
   useEffect(() => {
      if (!enabled) {
         return undefined;
      }

      let pendingSince: number | null = null;

      const handleKeyDown = (event: KeyboardEvent): void => {
         if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented || isTypingTarget(event.target) || modalOpen()) {
            pendingSince = null;

            return;
         }

         const key = event.key.toLowerCase();

         if (pendingSince !== null && Date.now() - pendingSince <= GO_TO_TIMEOUT_MS) {
            pendingSince = null;
            const href = Object.hasOwn(GO_TO_KEYS, key) ? goToRef.current?.[GO_TO_KEYS[key]] : undefined;

            if (href) {
               event.preventDefault();
               navigate(href);

               return;
            }
         }

         pendingSince = key === 'g' && !event.shiftKey ? Date.now() : null;
      };

      window.addEventListener('keydown', handleKeyDown);

      return () => window.removeEventListener('keydown', handleKeyDown);
   }, [ enabled ]);

   useHotkey('/', () => onOpenSearch(), { enabled });
   useHotkey('k', () => onOpenSearch(), { mod: true, enabled });
   useHotkey('?', () => onOpenHelp(), { enabled });

   const step = (delta: -1 | 1): void => {
      if (!verse) {
         return;
      }

      // Code-split (also imported by the Verse page, which listens for the step event).
      void import('../routing/verseStep').then(({ adjacentVerse, requestVerseStep }) => {
         if (requestVerseStep(delta)) {
            return;
         }

         const target = adjacentVerse(verse, delta, verseCount);

         if (target) {
            navigate(verseHref(target, params));
         }
      });
   };

   useHotkey('[', () => step(-1), { enabled: enabled && verse !== null });
   useHotkey(']', () => step(1), { enabled: enabled && verse !== null });
   useHotkey(
      'b',
      () => {
         if (verse) {
            // The study store is code-split; it is usually loaded already (nav badge).
            void loadStudyStore().then((store) => onBookmarkToggled?.(verse, store.toggleBookmark(verse)));
         }
      },
      { enabled: enabled && verse !== null },
   );
}
