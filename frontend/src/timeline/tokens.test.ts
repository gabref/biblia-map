import { expect, it, vi } from 'vitest';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const css = readFileSync('src/styles/tokens.css', 'utf8');

it('declares the timeline tokens', () => {
   for (const name of [ '--select', '--select-soft', '--on-select', '--sea', '--land', '--coast', '--zone-gap', '--zone-modern' ]) {
      expect(css).toContain(`${name}:`);
   }
   for (let k = 1; k <= 12; k += 1) expect(css).toContain(`--tl-c${k}:`);
});

it('never derives selection from the red tokens', () => {
   const select = /--select:[^;]*;/.exec(css);
   expect(select).not.toBeNull();
   expect(select![0]).not.toMatch(/danger|selected/);
});

/** `light-dark(#light, #dark)` of a token, as two hex colours. */
function lightDark(name: string): [ string, string ] {
   const match = new RegExp(`${name}:\\s*light-dark\\((#[0-9a-f]{6}),\\s*(#[0-9a-f]{6})\\)`, 'i').exec(css);
   expect(match, name).not.toBeNull();
   return [ match![1], match![2] ];
}
function linear(hex: string): number[] {
   return [ 1, 3, 5 ].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
}
function oklab(hex: string): number[] {
   const [ r, g, b ] = linear(hex);
   const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
   const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
   const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
   return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
   ];
}
function deltaE(a: string, b: string): number {
   const [ x, y ] = [ oklab(a), oklab(b) ];
   return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
function contrast(a: string, b: string): number {
   const lum = (hex: string): number => {
      const [ r, g, bl ] = linear(hex);
      return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
   };
   const [ lo, hi ] = [ lum(a), lum(b) ].sort((x, y) => x - y);
   return (hi + 0.05) / (lo + 0.05);
}

it('keeps the disciple colour apart from the Prophets and Revelation chapters (all on the Main chart)', () => {
   const c7 = lightDark('--tl-c7');
   for (const other of [ '--canon-prophets', '--canon-revelation' ]) {
      const colours = lightDark(other);
      for (const mode of [ 0, 1 ]) expect(deltaE(c7[mode], colours[mode]), `${other} ${mode}`).toBeGreaterThanOrEqual(0.08);
   }
   const [ bg, surface ] = [ lightDark('--bg'), lightDark('--surface') ];
   for (const mode of [ 0, 1 ]) {
      expect(contrast(c7[mode], bg[mode])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c7[mode], surface[mode])).toBeGreaterThanOrEqual(4.5);
   }
});
