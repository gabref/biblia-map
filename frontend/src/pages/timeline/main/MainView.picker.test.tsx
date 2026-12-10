import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// The pickers are their own chunk (F-m5): each test starts with a fresh module, so with the chunk not loaded yet.
beforeEach(() => { vi.resetModules(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function renderMain() {
   const { MESSAGE_PARTS, loadLocale } = await import('../../../i18n');
   await loadLocale('en', MESSAGE_PARTS);
   const { clearTimelineCache } = await import('../../../timeline/data/loader');
   const { controlTimelineIdle, mockTimelineFetch } = await import('../../../timeline/__fixtures__/testing');
   const { MainView } = await import('./MainView');
   clearTimelineCache();
   controlTimelineIdle();
   history.replaceState(null, '', '/timeline?pin=jeremiah-25');
   mockTimelineFetch();
   await act(async () => render(<MainView params={{}} datasetId="nwt" />));
   return screen.findByRole('button', { name: 'Select in the chart' });
}

it('shows a loading line while the pickers’ chunk arrives', async () => {
   const toggle = await renderMain();
   fireEvent.click(toggle);
   const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!;
   expect(within(panel).getByRole('status')).toHaveTextContent('Loading…');
   expect(await screen.findByRole('combobox', { name: 'Chapter' })).toBeInTheDocument();
});

it('warms the pickers’ chunk on focus of the toggle: opened later, they are there at once', async () => {
   const toggle = await renderMain();
   fireEvent.focus(toggle);
   await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
   fireEvent.click(toggle);
   expect(screen.getByRole('combobox', { name: 'Chapter' })).toBeInTheDocument();
});
