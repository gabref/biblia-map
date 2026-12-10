import { ChevronRight } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import { useT } from '../i18n';
import { AppLink } from '../routing/AppLink';
import { preloadPageHref } from '../routing/pageRegistry';
import { timelineHref, type RouteParams } from '../routing/routes';
import { TIMELINE_VIEWS, type TimelineViewId } from '../timeline/views';

const EDGE = 8;

/** Top edge for a panel of `height` that wants to start at `top`: fully inside the viewport (it scrolls inside when taller). */
export function clampPanelTop(top: number, height: number, viewport: number, edge = EDGE): number {
   return Math.max(edge, Math.min(top, viewport - height - edge));
}

/**
 * The Timeline view list for the folded left menu (the sub-list is hidden there). A native disclosure button
 * under the Timeline icon opens a panel to the right of the rail with the same links. Click-driven, never hover.
 * Closes on Escape (focus returns to the button), outside click, focus leaving, and after a link is followed.
 */
export function RailViewsFlyout({ active, params }: { active: TimelineViewId | null; params: RouteParams }): React.ReactElement {
   const t = useT();
   const id = useId();
   const [ open, setOpen ] = useState(false);
   const [ top, setTop ] = useState(0);
   const wrap = useRef<HTMLDivElement>(null);
   const button = useRef<HTMLButtonElement>(null);
   const panel = useRef<HTMLDivElement>(null);

   useEffect(() => {
      if (!open) return undefined;

      const onPointerDown = (event: PointerEvent): void => {
         if (!wrap.current?.contains(event.target as Node)) setOpen(false);
      };

      document.addEventListener('pointerdown', onPointerDown);

      return () => document.removeEventListener('pointerdown', onPointerDown);
   }, [ open ]);

   useLayoutEffect(() => {
      if (open && panel.current) setTop((current) => clampPanelTop(current, panel.current?.offsetHeight ?? 0, window.innerHeight));
   }, [ open ]);

   // A moved sidebar or a resized window would leave the panel stranded.
   useEffect(() => {
      if (!open) return undefined;

      const close = (): void => setOpen(false);
      const sidebar = wrap.current?.closest('.sidebar');

      window.addEventListener('resize', close);
      sidebar?.addEventListener('scroll', close);

      return () => {
         window.removeEventListener('resize', close);
         sidebar?.removeEventListener('scroll', close);
      };
   }, [ open ]);

   useEffect(() => {
      if (open) (panel.current?.querySelector<HTMLElement>('[aria-current="page"]') ?? panel.current?.querySelector<HTMLElement>('a'))?.focus();
   }, [ open ]);

   const label = t('timeline.nav.views');

   return (
      <div
         ref={wrap}
         className="rail-views"
         onKeyDown={(event) => {
            if (event.key === 'Escape' && open) {
               event.stopPropagation();
               setOpen(false);
               button.current?.focus();
            }
         }}
         onBlur={(event) => {
            if (open && event.relatedTarget && !wrap.current?.contains(event.relatedTarget as Node)) setOpen(false);
         }}
      >
         <button
            ref={button}
            type="button"
            className="rail-views__button"
            aria-expanded={open}
            aria-controls={id}
            aria-label={label}
            title={label}
            onClick={() => {
               setTop(button.current?.getBoundingClientRect().top ?? 0);
               setOpen(!open);
            }}
         >
            <ChevronRight size={14} aria-hidden="true" />
         </button>
         {open ? (
            <div ref={panel} id={id} role="group" aria-label={label} className="rail-views__panel" style={{ top }}>
               {TIMELINE_VIEWS.map((view) => {
                  const href = timelineHref(view, params);

                  return (
                     <AppLink
                        key={view}
                        href={href}
                        aria-current={view === active ? 'page' : undefined}
                        onFocus={() => preloadPageHref(href)}
                        onClick={() => setOpen(false)}
                     >
                        {t(view === 'prophecies' ? 'timeline.view.prophecies.nav' : `timeline.view.${view}.title`)}
                     </AppLink>
                  );
               })}
            </div>
         ) : null}
      </div>
   );
}
