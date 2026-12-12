import { AArrowDown, AArrowUp, BookOpen, ChevronLeft, ChevronRight, Copy, Ellipsis, ExternalLink, NotebookPen, Rows3 } from 'lucide-react';
import { Suspense, useState } from 'react';

import type { NoteEditorProps } from '../../components/NoteEditor';
import { SaveVerseButton } from '../../components/SaveVerseButton';
import { Button, IconButton, VerseCard } from '../../components/ui';
import { VerseLink } from '../../components/VerseLink';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useT } from '../../i18n';
import { cx } from '../../lib/cx';
import type { RouteParams, VerseLocation } from '../../routing/routes';
import { useNote, verseKey } from '../../study/store';
import type { VerseRef } from '../../types/generated';
import { eagerLazy } from './eagerLazy';
import { isPlainClick } from './StudyTrail';

// The note editor only renders once a note exists or is asked for: its own chunk, warmed with the page.
const NoteEditor = eagerLazy<NoteEditorProps>(() => import('../../components/NoteEditor').then((module) => ({ default: module.NoteEditor })));

export interface ContextVerse {
   ref: VerseRef;
   text: string | null | undefined;
}

export interface StudiedVerseProps {
   verse: VerseRef;
   text: string | null | undefined;
   /** One-line summary under the citation, e.g. "42 cited · 46 citing". */
   meta: string;
   before: readonly ContextVerse[];
   after: readonly ContextVerse[];
   previous: VerseRef | undefined;
   next: VerseRef | undefined;
   params: RouteParams;
   chapterHref: string;
   /** jw.org finder link that opens this verse in JW Library (or jw.org); `null` hides the action. */
   jwLibraryHref: string | null;
   /** BCP 47 language of the scripture text, when known. */
   lang: string | undefined;
   /** Use icon-only secondary actions in the stacked layout. */
   compact: boolean;
   showContext: boolean;
   onToggleContext: () => void;
   textScale: number;
   canShrink: boolean;
   canGrow: boolean;
   onScale: (delta: -1 | 1) => void;
   /** `undefined` while the header is the target of a shared-element morph from a list row. */
   transitionName: string | undefined;
   onStudy: (verse: VerseLocation) => void;
   onCopy: () => void;
   onOpenChapter: (event: React.MouseEvent<HTMLAnchorElement>) => void;
}

function ContextLines({
   verses,
   params,
   onStudy,
}: {
   verses: readonly ContextVerse[];
   params: RouteParams;
   onStudy: (verse: VerseLocation) => void;
}): React.ReactElement | null {
   const t = useT();

   if (verses.length === 0) {
      return null;
   }

   return (
      <p className="vs-context">
         {verses.map(({ ref, text }) => (
            <span key={ref.jwpubVerseId} className="vs-context__verse">
               <VerseLink
                  verse={ref}
                  params={params}
                  className="vs-context__num"
                  aria-label={t('verse.action.study', { verse: ref.label })}
                  onClick={(event) => {
                     if (isPlainClick(event)) {
                        event.preventDefault();
                        onStudy(ref);
                     }
                  }}
               >
                  {ref.verseNumber}
               </VerseLink>{' '}
               {text ?? (text === undefined ? '…' : '')}{' '}
            </span>
         ))}
      </p>
   );
}

/**
 * The verse on the desk: large, set as scripture, with the two verses either side for
 * context, and the actions a student takes on it (step, read the chapter, save, note).
 */
export function StudiedVerse(props: StudiedVerseProps): React.ReactElement {
   const { verse, text, meta, before, after, params, lang, showContext, textScale, transitionName, onStudy } = props;
   const t = useT();
   return (
      <section
         className={cx('vs-studied', !showContext && 'vs-studied--bare')}
         aria-label={t('verse.studied.label', { verse: verse.label })}
         style={{ '--vs-scale': textScale } as React.CSSProperties}
      >
         <div className="vs-studied__scripture" lang={lang}>
            {showContext ? <ContextLines verses={before} params={params} onStudy={onStudy} /> : null}
            <VerseCard
               reference={verse.label}
               text={text}
               tone="selected"
               meta={meta}
               transitionName={transitionName}
               className="vs-studied__card"
            />
            {showContext ? <ContextLines verses={after} params={params} onStudy={onStudy} /> : null}
         </div>
         <VerseActions {...props} />
      </section>
   );
}

function VerseActions({
   verse, previous, next, params, chapterHref, jwLibraryHref, compact, showContext,
   onToggleContext, canShrink, canGrow, onScale, onStudy, onCopy, onOpenChapter,
}: StudiedVerseProps): React.ReactElement {
   const [note] = useNote(verseKey(verse));
   const verseId = verse.canonicalVerseId;
   const [editor, setEditor] = useState({ verseId, open: false });
   // Reset the editor on a verse change without remounting the step links and losing keyboard focus.
   if (editor.verseId !== verseId) setEditor({ verseId, open: false });
   const open = editor.verseId === verseId && editor.open;
   const editing = open || note.length > 0;
   const openNote = () => setEditor({ verseId, open: true });
   const t = useT();
   const stepLink = (target: VerseRef | undefined, direction: 'previous' | 'next'): React.ReactElement => {
      const icon = direction === 'previous' ? <ChevronLeft size={16} /> : <ChevronRight size={16} />;
      const className = 'ui-button ui-button--icon ui-button--secondary ui-button--sm';

      if (!target) {
         return (
            <button type="button" className={className} disabled aria-label={t(`verse.step.${direction}`)}>
               {icon}
            </button>
         );
      }

      return (
         <VerseLink
            verse={target}
            params={params}
            className={className}
            aria-label={t(`verse.step.${direction}To`, { verse: target.label })}
            title={target.label}
            onClick={(event) => {
               if (isPlainClick(event)) {
                  event.preventDefault();
                  onStudy(target);
               }
            }}
         >
            {icon}
         </VerseLink>
      );
   };

   const phone = useMediaQuery('(max-width: 760px)');
   const [ moreOpen, setMoreOpen ] = useState(false);
   const readInContext = (
      <a
         key="read"
         className={cx('ui-button ui-button--ghost ui-button--sm', phone && 'ui-button--icon')}
         href={chapterHref}
         onClick={onOpenChapter}
         title={phone ? t('verse.action.readInContext') : undefined}
      >
         <BookOpen size={15} aria-hidden="true" />
         <span className={phone ? 'visually-hidden' : 'ui-button__label'}>{t('verse.action.readInContext')}</span>
      </a>
   );
   const save = <SaveVerseButton key="save" verse={verse} label={verse.label} size="sm" appearance={compact ? 'icon' : 'button'} />;
   const jwLink = jwLibraryHref ? (
      <a
         key="jw"
         className={cx('ui-button ui-button--ghost ui-button--sm', compact && 'ui-button--icon')}
         href={jwLibraryHref}
         target="_blank"
         rel="noopener noreferrer"
         aria-label={compact ? t('verse.action.openInJwLibraryHint', { verse: verse.label }) : undefined}
         title={t('verse.action.openInJwLibraryHint', { verse: verse.label })}
      >
         <ExternalLink size={15} aria-hidden="true" />
         {compact ? null : <span className="ui-button__label">{t('verse.action.openInJwLibrary')}</span>}
      </a>
   ) : null;
   const noteTrigger = compact ? (
      <IconButton label={t('verse.note.add')} size="sm" onClick={openNote}>
         <NotebookPen size={15} />
      </IconButton>
   ) : (
      <Button size="sm" variant="ghost" leading={<NotebookPen size={15} />} onClick={openNote}>
         {t('verse.note.add')}
      </Button>
   );
   const copyButton = (
      <IconButton key="copy" label={t('verse.action.copy', { verse: verse.label })} size="sm" onClick={onCopy}>
         <Copy size={15} />
      </IconButton>
   );
   const contextButton = (
      <IconButton
         key="ctx"
         label={showContext ? t('verse.context.hide') : t('verse.context.show')}
         size="sm"
         aria-pressed={showContext}
         onClick={onToggleContext}
      >
         <Rows3 size={15} />
      </IconButton>
   );
   const smallerButton = (
      <IconButton key="sm" label={t('verse.text.smaller')} size="sm" disabled={!canShrink} onClick={() => onScale(-1)}>
         <AArrowDown size={16} />
      </IconButton>
   );
   const largerButton = (
      <IconButton key="lg" label={t('verse.text.larger')} size="sm" disabled={!canGrow} onClick={() => onScale(1)}>
         <AArrowUp size={16} />
      </IconButton>
   );

   return (
      <div className="vs-studied__bar">
         <div className="vs-studied__group">
            <div className="vs-studied__steps">
               {stepLink(previous, 'previous')}
               {stepLink(next, 'next')}
            </div>
            {phone ? save : readInContext}
            {phone ? readInContext : save}
         </div>
         <div className="vs-studied__group">
            {jwLink}
            {!editing && noteTrigger}
            {phone && !editing ? (
               <IconButton label={t('shell.nav.more')} size="sm" aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)}>
                  <Ellipsis size={18} />
               </IconButton>
            ) : null}
         </div>
         {!phone && <span className="vs-studied__spacer" />}
         {(!phone || editing || moreOpen) && (
            <div className="vs-studied__tools">
               {copyButton}
               {contextButton}
               {smallerButton}
               {largerButton}
            </div>
         )}
         {editing && (
            <div className="vs-studied__note">
               <Suspense fallback={null}>
                  <NoteEditor key={verseId} verse={verse} rows={3} autoFocus={open && note.length === 0} className="anim-fade-in" />
               </Suspense>
            </div>
         )}
      </div>
   );
}
