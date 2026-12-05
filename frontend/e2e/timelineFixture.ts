import type { Page } from '@playwright/test';
import { fixtureFiles } from '../src/timeline/__fixtures__/index';

export async function serveTimelineFixture(page: Page): Promise<void> {
   const prefix = '/generated/timeline/';
   await page.route('**/generated/timeline/**', async route => {
      const path = new URL(route.request().url()).pathname.slice(prefix.length);
      const found = Object.hasOwn(fixtureFiles, path);
      await route.fulfill({ status: found ? 200 : 404, contentType: 'application/json',
         body: JSON.stringify(found ? fixtureFiles[path] : null) });
   });
}
