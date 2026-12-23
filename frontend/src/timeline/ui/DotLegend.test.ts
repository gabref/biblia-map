import { expect, it } from 'vitest';
import { core } from '../__fixtures__/all/core';
import { landLegend } from './DotLegend';

it('has one item per colour, so two lands that share theirs stand together', () => {
   const [ judah, , babylonia, asiaMinor ] = core.regions;
   const africa = { ...judah, id: 'africa', name: { en: 'Africa', it: 'Africa' }, top: 'africa' };
   expect(landLegend({ ...core, regions: [ judah, babylonia, asiaMinor, africa ] }, 'en').map(item => item.label))
      .toEqual([ 'Judah · Africa', 'Babylonia', 'Asia Minor', 'other lands' ]);
});
