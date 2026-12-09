import { render, screen } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';

import { loadLocale } from '../../i18n';
import { PrivacyPage } from './PrivacyPage';

beforeAll(() => loadLocale('en'));
afterEach(() => vi.unstubAllGlobals());

it('shows the controller and contact from the service', async () => {
   const fetch = vi.fn(async () => Response.json({ controller: 'Test Controller', contact: 'privacy@example.test' }));
   vi.stubGlobal('fetch', fetch);
   render(<PrivacyPage datasetId="nwt" params={{}} />);
   expect(await screen.findByText('Test Controller')).toBeVisible();
   expect(screen.getByText('privacy@example.test')).toBeVisible();
   expect(fetch).toHaveBeenCalledWith('/api/privacy-contact', expect.anything());
});

it('still shows the notice when the contact cannot be loaded', async () => {
   vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 500 })));
   render(<PrivacyPage datasetId="nwt" params={{}} />);
   expect(await screen.findByText('The contact is not available right now; please try again later.')).toBeVisible();
   expect(screen.getByText(/daily backups on the same server for 7 days/i)).toBeVisible();
   expect(screen.getByText(/60 days closes the submission/i)).toBeVisible();
   expect(screen.getByText(/complain to the Garante/i)).toBeVisible();
});
