import { expect, it } from 'vitest';
import { textWidth } from './packing';

// Chromium getComputedTextLength() at 11px, with the Regions SVG's loaded Instrument Sans Variable.
it.each([
   ['Menahem', 400, 51.945],
   ['Ahaz', 400, 25.972],
   ['Jehoiachin', 400, 55.940],
   ['Nebuchadnezzar', 400, 85.908],
   ['1117 B.C.E.', 400, 48.948],
   ['997 B.C.E.', 700, 51.945],
   ['1914–1918 C.E.', 400, 69.926],
   ['607 a.E.V.', 400, 49.947],
   ['607 a.E.V.', 700, 47.949],
   ['Nabucodonosor', 400, 79.915],
   ['Giosia', 500, 31.966],
   ['Noè', 400, 19.979],
   ['Esaù', 400, 23.974],
   ['Mosè', 700, 28.969],
   ['Giosuè', 700, 36.961],
   ['Gesù nasce a Betlemme', 400, 118.873],
   ['Regno d’Israele (dieci tribù)', 700, 142.848],
] as const)('measures %s at weight %d within 5%% of Chromium', (label, weight, browserWidth) => {
   expect(Math.abs(textWidth(label, 11, weight) / browserWidth - 1)).toBeLessThanOrEqual(0.05);
});

it('scales with font size and gives an unsupported code point one fallback advance', () => {
   expect(textWidth('Ahaz', 22)).toBeCloseTo(textWidth('Ahaz') * 2);
   expect(textWidth('')).toBe(0);
   expect(textWidth('😀')).toBeCloseTo(6.6);
});
