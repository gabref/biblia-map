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
