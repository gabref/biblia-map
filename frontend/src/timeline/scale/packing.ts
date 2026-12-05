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
export function beeswarm(xs: readonly number[], cell: number, maxRows: number): Array<{ x: number; row: number }> {
   const heights = new Map<number, number>();
   return xs.map(x => {
      const origin = Math.round(x / cell);
      let column = origin;
      // Try the closest available column, alternating sides on a tie.
      for (let offset = 1; (heights.get(column) ?? 0) >= Math.max(1, maxRows); offset++) {
         column = origin + Math.ceil(offset / 2) * (offset % 2 ? 1 : -1);
      }
      const row = heights.get(column) ?? 0;
      heights.set(column, row + 1);
      return { x: column * cell, row };
   });
}
