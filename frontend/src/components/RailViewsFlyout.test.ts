import { describe, expect, it } from 'vitest';

import { clampPanelTop } from './RailViewsFlyout';

describe('clampPanelTop', () => {
   it('keeps a panel that fits where it asked', () => {
      expect(clampPanelTop(300, 250, 900)).toBe(300);
   });

   it('moves a panel up when its bottom would leave the viewport', () => {
      expect(clampPanelTop(500, 250, 600)).toBe(342);
   });

   it('never goes above the top edge, even when taller than the viewport', () => {
      expect(clampPanelTop(100, 700, 600)).toBe(8);
   });
});
