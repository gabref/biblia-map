import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

import { i18nParts } from './scripts/vite-plugin-i18n-parts.mjs';

export default defineConfig({
   // i18nParts: the dictionaries ship as core + on-demand parts (src/i18n/parts.ts).
   plugins: [ react(), tailwindcss(), i18nParts() ],
   server: {
      // Research-submissions service: run it with LISTEN_ADDR=127.0.0.1:8787 (see README).
      proxy: { '/api': 'http://127.0.0.1:8787' },
   },
   build: {
      rolldownOptions: {
         output: {
            // Long-lived vendor chunks: app deploys do not invalidate the cached React/d3 code.
            codeSplitting: {
               groups: [
                  { name: 'geo-vendor', test: /node_modules[\\/](d3-geo|topojson-client)[\\/]/ },
                  { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
                  { name: 'd3-vendor', test: /node_modules[\\/](d3-[a-z]+|internmap)[\\/]/ },
               ],
            },
         },
      },
   },
   test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/test/setup.ts',
      // The view tests mount whole charts in jsdom with React's development build: up to 1.6 s each when
      // a file runs alone, most of it in the first test of a file (warm-up). That is CPU time, so it
      // stretches with machine load; 5 s timed out when other suites and builds ran alongside.
      testTimeout: 20_000,
      // Playwright specs (npm run e2e) live in e2e/ and must not be collected by Vitest.
      exclude: [ '**/node_modules/**', 'e2e/**' ],
   },
});
