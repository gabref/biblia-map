import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { useNavRailState } from './useNavRail';

const KEY = 'biblia-map:navRail';

describe('useNavRailState', () => {
   beforeEach(() => window.localStorage.clear());

   it('a page request folds the menu without touching storage, and release restores the stored choice', () => {
      const { result } = renderHook(() => useNavRailState());
      let release = (): void => undefined;

      act(() => { release = result.current.pushRail(); });
      expect(result.current.collapsed).toBe(true);
      expect(window.localStorage.getItem(KEY)).toBeNull();

      act(() => release());
      act(() => release());
      expect(result.current.collapsed).toBe(false);
      expect(window.localStorage.getItem(KEY)).toBeNull();
   });

   it('release gives back a stored rail, and requests stack', () => {
      window.localStorage.setItem(KEY, '1');
      const { result } = renderHook(() => useNavRailState());
      let a = (): void => undefined;
      let b = (): void => undefined;

      act(() => { a = result.current.pushRail(); b = result.current.pushRail(); });
      act(() => a());
      expect(result.current.collapsed).toBe(true);
      act(() => b());
      expect(result.current.collapsed).toBe(true);
      expect(window.localStorage.getItem(KEY)).toBe('1');
   });

   it("the user's toggle persists and cancels page requests", () => {
      const { result } = renderHook(() => useNavRailState());

      act(() => { result.current.pushRail(); });
      act(() => result.current.setCollapsed(false));
      expect(result.current.collapsed).toBe(false);
      expect(window.localStorage.getItem(KEY)).toBe('0');
   });

   it('follows another tab, including a cleared storage', () => {
      const { result } = renderHook(() => useNavRailState());

      act(() => { window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: '1' })); });
      expect(result.current.collapsed).toBe(true);
      act(() => { window.dispatchEvent(new StorageEvent('storage', { key: null, newValue: null })); });
      expect(result.current.collapsed).toBe(false);
   });
});
