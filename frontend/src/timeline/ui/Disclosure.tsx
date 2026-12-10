import { ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';

/** `onIntent`: a hover or focus on the toggle, before it opens (warm up what the content needs). */
export function Disclosure({ label, summary, defaultOpen = false, children, id, onIntent }: {
   label: string; summary?: React.ReactNode; defaultOpen?: boolean; children: React.ReactNode; id?: string; onIntent?(): void;
}): React.ReactElement {
   const generated = useId();
   const [ open, setOpen ] = useState(defaultOpen);
   return <div className="tl-disclosure">
      <button type="button" aria-expanded={open} aria-controls={id ?? generated} onClick={() => setOpen(!open)}
         onPointerEnter={onIntent} onFocus={onIntent}>
         <ChevronRight size={14} aria-hidden="true" />{label}{summary}
      </button>
      <div id={id ?? generated} hidden={!open}>{open && children}</div>
   </div>;
}
