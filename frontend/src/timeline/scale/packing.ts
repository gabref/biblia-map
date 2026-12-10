export function textWidth(text: string, px = 11): number { return text.length * px * 0.54; }

export function createRowPacker() {
   const rows: Array<Array<[ number, number ]>> = [];
   return {
      place(x1: number, x2: number, maxRows: number, pad = 0): number {
         for (let i = 0; i < maxRows; i++) {
            const row = rows[i] ??= [];
            if (row.every(([ a, b ]) => x2 + pad <= a || x1 >= b + pad)) {
               row.push([ x1, x2 ]);
               return i;
            }
         }
         return -1;
      },
   };
}
export function createLabelBoxes() {
   const boxes: Array<{ x: number; y: number; w: number; h: number }> = [];
   function free(x: number, y: number, w: number, h: number, pad = 0): boolean {
      return boxes.every(b => x + w + pad <= b.x || x >= b.x + b.w + pad || y + h + pad <= b.y || y >= b.y + b.h + pad);
   }
   return { free, fits(x: number, y: number, w: number, h: number, pad = 0): boolean {
      if (!free(x, y, w, h, pad)) return false;
      boxes.push({ x, y, w, h });
      return true;
   } };
}
/**
 * Stacks marks in columns `cell` wide, at most `maxRows` high. A full column sends a mark to the closest free column,
 * alternating sides on a tie, at most `maxDrift` columns away (default: no limit). Past that the mark stays on its own
 * column, on the last row, with `overflow: true` (it overlaps).
 */
export function beeswarm(xs: readonly number[], cell: number, maxRows: number, maxDrift = Infinity): Array<{ x: number; row: number; overflow?: boolean }> {
   const heights = new Map<number, number>();
   const cap = Math.max(1, maxRows);
   return xs.map(x => {
      const origin = Math.round(x / cell);
      let column = origin;
      for (let offset = 1; (heights.get(column) ?? 0) >= cap; offset++) {
         const drift = Math.ceil(offset / 2);
         if (drift > maxDrift) return { x: origin * cell, row: cap - 1, overflow: true };
         column = origin + drift * (offset % 2 ? 1 : -1);
      }
      const row = heights.get(column) ?? 0;
      heights.set(column, row + 1);
      return { x: column * cell, row };
   });
}

/** Pack one block per group, left to right by average x, with the whole swarm centred back over its source points. */
export function groupedBeeswarm(xs: readonly number[], groups: readonly number[], cell: number, maxRows: number, gap: number) {
   const kinds = [...new Set(groups)];
   if (kinds.length < 2) return beeswarm(xs, cell, maxRows);
   const blocks = kinds.map(book => {
      const indices = xs.map((_, i) => i).filter(i => groups[i] === book);
      return { indices, mean: indices.reduce((sum, i) => sum + xs[i], 0) / indices.length };
   }).sort((a, b) => a.mean - b.mean);
   const out = new Array<{ x: number; row: number }>(xs.length);
   let right = -Infinity;
   for (const { indices } of blocks) {
      const rows = beeswarm(indices.map(i => xs[i]), cell, maxRows);
      const left = Math.min(...rows.map(r => r.x)) - cell / 2;
      const shift = Math.max(0, right + gap - left);
      rows.forEach((r, j) => { out[indices[j]] = { x: r.x + shift, row: r.row }; });
      right = Math.max(...rows.map(r => r.x)) + shift + cell / 2;
   }
   const centre = (xs.reduce((sum, x) => sum + x, 0) - out.reduce((sum, r) => sum + r.x, 0)) / xs.length;
   return out.map(r => ({ x: r.x + centre, row: r.row }));
}

/**
 * The largest number size that fits inside a mark: from 11-12px down to MIN_NUMBER_FONT (design r4-2: about a 12px cell for
 * one digit, 14px for two, 21px for three), in half-pixel steps; null when even that does not fit.
 */
export function chapterNumberFont(cell: number, chapter: number, book: boolean): number | null {
   const inner = cell * 0.82 * (book ? 0.84 : 1);
   for (let size = Math.max(11, Math.min(12, cell * 0.58)); size >= MIN_NUMBER_FONT; size = size > 11 ? 11 : size - 0.5) {
      // Under 11px the digits may fill the square edge to edge (two digits at 10px in a 14px cell).
      if (size <= inner && textWidth(String(chapter), size) + (size >= 11 ? 2 : 0.4) <= inner) return size;
   }
   return null;
}
/** Design r4-2: under 10px the numbers can be made out, not read; a block that cannot hold its widest number at 10px has none. */
export const MIN_NUMBER_FONT = 10;
/**
 * One number size per block (the squares of one book in one cluster): the smallest that every number of the block fits
 * at, or no numbers in that block, so a block never mixes numbered and blank squares (design n-3).
 */
export function blockNumberFonts(marks: ReadonlyArray<{ chapter: { id: string; book: number; chapter: number; writtenFrom?: string | null }; x: number; cell: number }>): Map<string, number | null> {
   const fonts = new Map<string, number | null>();
   const sorted = marks.filter(m => m.cell >= 13).sort((a, b) => a.chapter.book - b.chapter.book || a.cell - b.cell || a.x - b.x);
   let block: typeof sorted = [];
   const flush = () => {
      const sizes = block.map(m => chapterNumberFont(m.cell, m.chapter.chapter, m.chapter.writtenFrom === 'book'));
      const font = sizes.some(f => f === null) ? null : Math.min(...(sizes as number[]));
      for (const m of block) fonts.set(m.chapter.id, font);
      block = [];
   };
   for (const m of sorted) {
      const last = block.at(-1);
      if (last && (last.chapter.book !== m.chapter.book || last.cell !== m.cell || m.x - last.x > 2 * m.cell)) flush();
      block.push(m);
   }
   flush();
   return fonts;
}
/** Use spare space for more rows first, then for a taller field above them. */
export function fitRowsAndField(room: number, fixed: number, pitch: number, minField: number, maxField: number) {
   const spare = room - fixed - minField;
   const rows = pitch ? Math.max(3, Math.min(6, Math.floor(spare / pitch))) : 6;
   const field = Math.max(minField, Math.min(maxField, minField + Math.floor(spare - rows * pitch)));
   return { field, rows };
}
