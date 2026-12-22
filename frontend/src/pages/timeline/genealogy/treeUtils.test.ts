import { expect, it } from 'vitest';
import { layoutPx } from './treeUtils';

it('drops the float noise of a measured box and keeps real layout sizes', () => {
   expect(layoutPx(657.9999389648438)).toBe(658);
   expect(layoutPx(658.0000610351562)).toBe(658);
   expect(layoutPx(657.984375)).toBe(657.984375);
   expect(layoutPx(390.5)).toBe(390.5);
   expect(layoutPx(0)).toBe(0);
});
