// Chromium SVG advances at 100px in Instrument Sans Variable, in hundredths of an em.
// Printable ASCII in code-point order, then the extra glyphs below. Interpolate variable weights in between.
const EXTRA_GLYPHS = 'àèéìòùÀÈÉÌÒÙ’‘–—…·←→';
const WIDTH_400 = [
   20, 27, 38, 72, 61, 79, 76, 23, 41, 41, 41, 53, 26, 51, 26, 44, // space through /
   67, 39, 55, 57, 60, 57, 60, 53, 58, 61, // 0–9
   26, 26, 53, 53, 53, 57, 85, // : through @
   73, 64, 74, 75, 64, 60, 77, 74, 25, 46, 69, 59, 91, 74, 79, 66, 79, 66, 61, 65, 71, 73, 109, 69, 68, 62, // A–Z
   41, 44, 41, 53, 43, 35, // [ through backtick
   53, 61, 53, 61, 56, 35, 61, 60, 24, 24, 54, 24, 92, 60, 58, 61, 61, 38, 47, 38, 59, 52, 77, 55, 52, 50, // a–z
   41, 24, 41, 53, // { through ~
   53, 56, 56, 24, 58, 59, 73, 64, 64, 25, 79, 71, 26, 26, 59, 89, 66, 10, 99, 99, // extra glyphs
];
const WIDTH_700 = [
   19, 31, 48, 73, 65, 79, 77, 27, 46, 46, 44, 55, 29, 49, 29, 45, // space through /
   68, 39, 56, 58, 62, 59, 62, 58, 61, 62, // 0–9
   29, 29, 55, 55, 55, 59, 87, // : through @
   74, 65, 75, 76, 63, 59, 76, 72, 25, 41, 72, 59, 89, 72, 80, 67, 82, 67, 65, 67, 70, 74, 109, 72, 71, 64, // A–Z
   46, 45, 46, 55, 49, 35, // [ through backtick
   57, 63, 56, 63, 57, 38, 63, 62, 27, 27, 57, 27, 95, 62, 60, 63, 63, 40, 50, 42, 61, 54, 82, 61, 54, 52, // a–z
   46, 23, 46, 55, // { through ~
   57, 57, 57, 27, 60, 61, 74, 63, 63, 25, 80, 70, 29, 29, 61, 91, 77, 17, 96, 96, // extra glyphs
];
// Period kerning around the letters in localized era abbreviations (B.C.E., C.E., a.E.V., E.V.).
const BEFORE_PERIOD = 'BCEVa', AFTER_PERIOD = 'BCV';
const PERIOD_LEFT = [4, 6, 4, 14, 4], PERIOD_RIGHT = [4, 7, 14];

export function textWidth(text: string, px = 11, weight = 400): number {
   const bold = Math.min(1, Math.max(0, (weight - 400) / 300));
   let width = 0, previous = '';
   for (const char of text) {
      const code = char.charCodeAt(0), extra = code < 32 || code > 126 ? EXTRA_GLYPHS.indexOf(char) : -1;
      const i = code >= 32 && code <= 126 ? code - 32 : extra >= 0 ? 95 + extra : -1;
      const regular = WIDTH_400[i] ?? 60;
      width += regular + ((WIDTH_700[i] ?? 60) - regular) * bold;
      if (char === '.') width -= PERIOD_LEFT[previous ? BEFORE_PERIOD.indexOf(previous) : -1] ?? 0;
      else if (previous === '.') width -= PERIOD_RIGHT[AFTER_PERIOD.indexOf(char)] ?? 0;
      previous = char;
   }
   return width * px / 100;
}

export function createRowPacker() {
   const rows: Array<Array<[ number, number ]>> = [];
   return {
      place(x1: number, x2: number, maxRows: number, pad = 0, allowRow?: (row: number) => boolean): number {
         for (let i = 0; i < maxRows; i++) {
            if (allowRow && !allowRow(i)) continue;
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
   return { free, take(x: number, y: number, w: number, h: number): void { boxes.push({ x, y, w, h }); },
   fits(x: number, y: number, w: number, h: number, pad = 0): boolean {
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
export function chapterNumberFont(cell: number, chapter: number, book: boolean, widerSquares = false): number | null {
   const twoDigits = chapter >= 10 && chapter < 100;
   if (!book && twoDigits && cell < (widerSquares ? 13 : 14)) return null;
   const inner = cell * markFaceRatio(cell, widerSquares && !book) * (book ? 0.84 : 1);
   for (let size = Math.max(11, Math.min(12, cell * 0.58)); size >= MIN_NUMBER_FONT; size = size > 11 ? 11 : size - 0.5) {
      // At small sizes a square can spend some of its cell gutter on two digits. The drawing
      // tightens the advances back to the face, so neighbouring numbers never touch.
      if (!book && twoDigits && cell <= 14 && size > MIN_NUMBER_FONT) continue;
      const tight = size === MIN_NUMBER_FONT && !book && twoDigits;
      const width = tight ? cell - (cell === 13 ? 0 : 1) : inner - (size >= 11 ? 2 : 0.4);
      if (size <= inner && textWidth(String(chapter), size, 700) <= width + 1e-6) return size;
   }
   return null;
}
/** The 13-unit mouse square borrows face width for two digits. A 1.2-unit stroke leaves 0.425 units between marks. */
export function markFaceRatio(cell: number, widerSquares: boolean): number { return widerSquares && cell === 13 ? 0.875 : 0.82; }
/** Design r4-2: under 10px the numbers can be made out, not read; a block that cannot hold its widest number at 10px has none. */
export const MIN_NUMBER_FONT = 10;
/**
 * One number size per block (the squares of one book in one cluster): the smallest that every number of the block fits
 * at, or no numbers in that block, so a block never mixes numbered and blank squares (design n-3).
 */
export function blockNumberFonts(marks: ReadonlyArray<{ chapter: { id: string; book: number; chapter: number; writtenFrom?: string | null }; x: number; cell: number }>, widerSquares = false): Map<string, number | null> {
   const fonts = new Map<string, number | null>();
   const sorted = marks.filter(m => m.cell >= 13).sort((a, b) => a.chapter.book - b.chapter.book || a.cell - b.cell || a.x - b.x);
   let block: typeof sorted = [];
   const flush = () => {
      const sizes = block.map(m => chapterNumberFont(m.cell, m.chapter.chapter, m.chapter.writtenFrom === 'book', widerSquares));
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
