import { expect, it } from 'vitest';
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
