import type { TextKind } from '../contract';

/** A diamond: what happened. A find is an event of its own time, so it has the same mark. */
export function diamond(x: number, y: number, r: number): string {
   return `M${x} ${y - r}l${r} ${r}l${-r} ${r}l${-r} ${-r}Z`;
}
/** A page with a folded corner: a manuscript, and an edition printed from many. */
function page(x: number, y: number, r: number): string {
   const w = r * 0.8, fold = r * 0.6;
   return `M${x - w} ${y - r}h${2 * w - fold}l${fold} ${fold}V${y + r}h${-2 * w}Z`;
}
/** One shape per kind of text, about `r` from its centre to its edge, everywhere the same (chart, legend, lists). */
export function textShape(kind: TextKind | undefined, x: number, y: number, r: number): string {
   switch (kind) {
      case 'manuscript': case 'edition': return page(x, y, r);
      case 'version': return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
      case 'writer': return `M${x} ${y - r}l${r} ${2 * r}h${-2 * r}Z`;
      // A standing stone.
      case 'inscription': return `M${x - r * 0.8} ${y + r}V${y - r * 0.2}a${r * 0.8} ${r * 0.8} 0 0 1 ${r * 1.6} 0V${y + r}Z`;
      default: return diamond(x, y, r);
   }
}
/** Edited from many copies, an edition is an outline; everything else is full. */
export function TextMark({ kind, x, y, r, color, pinch }: {
   kind: TextKind | undefined; x: number; y: number; r: number; color: string;
   /** On a chart that is pinched it keeps its size. */
   pinch?: boolean;
}): React.ReactElement {
   const hollow = kind === 'edition';
   return <path data-main-pinch-glyph={pinch ? '' : undefined} d={textShape(kind, x, y, r)} fill={hollow ? 'var(--bg-sunken)' : color}
      stroke={hollow ? color : undefined} strokeWidth={hollow ? 1.5 : undefined} />;
}
