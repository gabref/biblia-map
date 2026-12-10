import { expect, it, vi } from 'vitest';
import { parseWindow, formatWindow, parseYear, setViewParams } from './urlState';

it('round-trips a window', () => { expect(parseWindow('-1010..-425')).toEqual([ -1010, -425 ]); expect(formatWindow([ -1010, -425 ])).toBe('-1010..-425'); expect(parseWindow('5..1')).toBeNull(); });
it('changes only the requested query parameters', () => {
   window.history.replaceState(null, '', '/timeline?pin=a&set=checked#here');
   setViewParams({ pin: null, year: '0' });
   expect(location.search + location.hash).toBe('?set=checked&year=0#here');
   expect(parseYear('0')).toBe(0);
   expect(parseYear('3.2')).toBeNull();
   expect(parseYear('2101')).toBeNull();
});
it('makes no history call when nothing changes (a scrub within one year)', () => {
   window.history.replaceState(null, '', '/timeline/map?year=-600');
   const replace = vi.spyOn(window.history, 'replaceState');
   setViewParams({ year: '-600' });
   setViewParams({ year: '-600', pick: null });
   expect(replace).not.toHaveBeenCalled();
   setViewParams({ year: '-601' });
   expect(replace).toHaveBeenCalledTimes(1);
   replace.mockRestore();
});
