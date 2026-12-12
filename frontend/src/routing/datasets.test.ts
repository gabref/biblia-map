import { describe, expect, it } from 'vitest';

import { datasetDescriptionKey } from './datasetNames';
import { DEFAULT_DATASET_ID, datasetLang, resolveDatasetId } from './datasets';

const available = [ { datasetId: 'nwtsty' }, { datasetId: 'nwtsty-i' }, { datasetId: 'rbi8' } ];

describe('resolveDatasetId', () => {
   it('follows the UI locale only without a valid explicit edition', () => {
      expect(resolveDatasetId(undefined, null, available, 'it')).toEqual({ datasetId: 'nwtsty-i', source: 'default', invalidUrlValue: false });
      expect(resolveDatasetId(undefined, null, available, 'en').datasetId).toBe('nwtsty');
      expect(resolveDatasetId('gone', 'gone', available, 'it')).toEqual({ datasetId: 'nwtsty-i', source: 'default', invalidUrlValue: true });
      expect(resolveDatasetId('nwtsty', 'nwtsty-i', available, 'it').datasetId).toBe('nwtsty');
      expect(resolveDatasetId(undefined, 'nwtsty', available, 'it').datasetId).toBe('nwtsty');
      expect(resolveDatasetId(undefined, 'nwtsty-i', available, 'en').datasetId).toBe('nwtsty-i');
   });

   it('falls back to the English study edition if the Italian one is unavailable', () => {
      expect(resolveDatasetId(undefined, null, [ available[2], available[0] ], 'it').datasetId).toBe('nwtsty');
   });

   it('prefers a known ?ds= over storage and the default', () => {
      expect(resolveDatasetId('rbi8', 'nwtsty-i', available)).toEqual({ datasetId: 'rbi8', source: 'url', invalidUrlValue: false });
   });

   it('falls back to storage, then the default, when ?ds= is absent', () => {
      expect(resolveDatasetId(undefined, 'nwtsty-i', available)).toEqual({ datasetId: 'nwtsty-i', source: 'storage', invalidUrlValue: false });
      expect(resolveDatasetId(undefined, null, available)).toEqual({ datasetId: DEFAULT_DATASET_ID, source: 'default', invalidUrlValue: false });
   });

   it('flags an unknown ?ds= and keeps going down the chain', () => {
      expect(resolveDatasetId('bogus', 'nwtsty-i', available)).toEqual({ datasetId: 'nwtsty-i', source: 'storage', invalidUrlValue: true });
      expect(resolveDatasetId('', null, available)).toEqual({ datasetId: DEFAULT_DATASET_ID, source: 'default', invalidUrlValue: true });
   });

   it('ignores an unknown stored value', () => {
      expect(resolveDatasetId(undefined, 'gone', available).source).toBe('default');
   });

   it('uses the first dataset when the default is missing from the registry', () => {
      expect(resolveDatasetId(undefined, null, [ { datasetId: 'rbi8' } ])).toEqual({ datasetId: 'rbi8', source: 'first', invalidUrlValue: false });
      expect(resolveDatasetId(undefined, null, []).datasetId).toBe(DEFAULT_DATASET_ID);
   });
});

describe('dataset names', () => {
   it('has a one-line description for the known editions only', () => {
      expect(datasetDescriptionKey('nwtsty-i')).toBe('home.dataset.nwtsty-i');
      expect(datasetDescriptionKey('abc')).toBeUndefined();
   });

   it('maps languages to BCP-47', () => {
      expect(datasetLang({ language: 'English' })).toBe('en');
      expect(datasetLang({ language: 'Italiano' })).toBe('it');
      expect(datasetLang({ language: 'Spanish' })).toBeUndefined();
      expect(datasetLang(null)).toBeUndefined();
   });
});
