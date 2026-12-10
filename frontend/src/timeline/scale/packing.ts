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
