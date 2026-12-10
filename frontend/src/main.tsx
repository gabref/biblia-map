import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import { preloadShellExtras } from './components/shellExtras';
import { ToastProvider } from './components/ui/Toast';
import { initI18n } from './i18n';
import { readStoredDatasetId } from './routing/datasets';
import { preloadInitialPage } from './routing/pageRegistry';
import './styles/index.css';

// Fetch the active locale's core dictionary first (a small lazy chunk), in parallel with the route
// preloads below; the first render waits for it so no raw keys flash.
const i18nReady = initI18n();

// Start the current route's code, dictionary part and timeline data without waiting for the
// edition registry. Bible data warms once the registry has validated the edition.
preloadInitialPage(window.location.href, readStoredDatasetId());

// With the menu stored folded, the first render also waits for the flyout chunk (< 1 KB, fetched in
// parallel), so its button is there on the first paint.
void Promise.all([ i18nReady, preloadShellExtras() ]).then(() => {
   createRoot(document.getElementById('root') as HTMLElement).render(
      <StrictMode>
         <ToastProvider>
            <App />
         </ToastProvider>
      </StrictMode>,
   );
});
