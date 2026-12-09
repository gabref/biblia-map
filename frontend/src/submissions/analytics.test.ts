import { expect, it } from 'vitest';

import index from '../../index.html?raw';

const origin = 'https://bibliamap.gabudev.cloud';
const status = '/research/status/' + 'T'.repeat(43);

interface AnalyticsPayload {
   url?: string;
   referrer?: string;
   title?: string;
}

function bootstrap(path: string) {
   const location = new URL(path, origin);
   const document = window.document.implementation.createHTMLDocument();
   const hooks: Record<string, (type: string, payload: AnalyticsPayload) => AnalyticsPayload | false> = {};
   const code = [...index.matchAll(/<script>([\s\S]*?)<\/script>/g)]
      .find(([, source]) => source.includes('script.dataset.websiteId'))![1];
   new Function('location', 'document', 'window', code)(location, document, hooks);
   const script = document.querySelector('script');
   return { location, script, beforeSend: hooks[script?.dataset.beforeSend ?? ''] };
}

it.each(['/research/submit', '/research/privacy?lang=it', status, origin + '/' + status, '/%72esearch/%73ubmit'])(
   'does not initialize analytics on %s', path => {
      expect(bootstrap(path).script).toBeNull();
   },
);

it('filters private URLs after SPA navigation and never forwards them as referrers', () => {
   const { beforeSend, location } = bootstrap('/research');
   const publicPage = { url: '/research', title: 'Research' };
   expect(beforeSend('event', publicPage)).toBe(publicPage);
   for (const url of ['/research/submit/', '/research/privacy?lang=it', status, origin + status, '/' + status, status.replace('/research/status', '/%72esearch/%73tatus')]) {
      expect(beforeSend('event', { url })).toBe(false);
   }
   location.pathname = status;
   expect(beforeSend('event', publicPage)).toBe(false);
   location.pathname = '/research';
   expect(beforeSend('event', { ...publicPage, referrer: origin + status })).toEqual({ ...publicPage, referrer: '' });
});
