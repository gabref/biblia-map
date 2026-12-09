import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';

import { loadLocale } from '../i18n';

// Dictionaries are lazy chunks in the app (main.tsx awaits initI18n()); tests get both up
// front so components translate synchronously. Lazy loading itself is covered in i18n tests.
await Promise.all([ loadLocale('en'), loadLocale('it') ]);

// findBy/waitFor in the view tests wait for data loads plus full chart renders (often two: the first
// files, then a minor file or a passage bucket). That is CPU-bound work, not a timer, so it takes
// longer when the machine is busy: the 1 s default ran out under load with nothing stuck.
// A wait that never succeeds still fails, just later.
configure({ asyncUtilTimeout: 5_000 });
