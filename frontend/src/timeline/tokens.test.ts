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
   expect(select![0]).not.toMatch(/rubric|danger|selected/);
});
