import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearTimelineCache } from '../../../timeline/data/loader';
import { controlTimelineIdle, mockTimelineFetch } from '../../../timeline/__fixtures__/testing';
import { MainView } from './MainView';

// The panels' chunk fails to download (offline, a new deploy): the chart stays, a Retry takes the panels' place.
vi.mock('./ChapterDetail', () => {
   throw new Error('Failed to fetch dynamically imported module: ChapterDetail.js');
});

beforeEach(() => {
   clearTimelineCache();
   controlTimelineIdle();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('keeps the chart when the panels under it fail to load, and offers a retry there (shell error boundary)', async () => {
   vi.spyOn(console, 'error').mockImplementation(() => undefined);
   history.replaceState(null, '', '/timeline?pin=jeremiah-25');
   mockTimelineFetch();
   const { container } = await act(async () => render(<MainView params={{}} datasetId="nwt" />));
   const alert = await screen.findByRole('alert');
   expect(alert).toHaveTextContent('Couldn’t load this part.');
   expect(alert).toHaveClass('chunk-error--inline');
   expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
   expect(screen.getByRole('group', { name: /written/ })).toBeInTheDocument();
   expect(container.querySelector('.main-chapter-header')).toHaveTextContent('Jeremiah 25');
});
