import { render, screen } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';

import { loadLocale } from '../../i18n';
import { NOTICE_VERSION } from '../../submissions/versions';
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

it('says where the private link travels and how it is rebuilt, in the current version', async () => {
   vi.stubGlobal('fetch', vi.fn(async () => Response.json({ controller: 'C', contact: 'c@example.test' })));
   render(<PrivacyPage datasetId="nwt" params={{}} />);
   expect(NOTICE_VERSION).toBe('2026-12-09');
   expect(await screen.findByText(`Version of ${NOTICE_VERSION}.`)).toBeVisible();
   expect(screen.getByText(/contains the whole submission/i)).toBeVisible();
   expect(screen.getByText(/these emails contain your private link/i)).toBeVisible();
   expect(screen.getByText(/rebuilds it from a server key/i)).toBeVisible();
   expect(screen.getByText(/the link stops working, also in emails already sent/i)).toBeVisible();
   expect(screen.queryByText(/do not contain the question text or your private link/i)).toBeNull();
});

it('says that the owner may check a link with a link-safety service', async () => {
   vi.stubGlobal('fetch', vi.fn(async () => Response.json({ controller: 'C', contact: 'c@example.test' })));
   render(<PrivacyPage datasetId="nwt" params={{}} />);
   expect(await screen.findByText(/Google Safe Browsing or VirusTotal, to check it/i)).toBeVisible();
});

it('says that an answer is emailed to the owner and how long the copy stays', async () => {
   vi.stubGlobal('fetch', vi.fn(async () => Response.json({ controller: 'C', contact: 'c@example.test' })));
   render(<PrivacyPage datasetId="nwt" params={{}} />);
   expect(
      await screen.findByText(
         /your answer is emailed to the owner through Resend.*copy of that email in its outbox for 2 days after sending/i,
      ),
   ).toBeVisible();
});

it('names the page in the title and sets the shared header eyebrow', async () => {
   vi.stubGlobal('fetch', vi.fn(async () => Response.json({ controller: 'C', contact: 'c@example.test' })));
   render(<PrivacyPage datasetId="nwt" params={{}} />);
   expect(await screen.findByText('Contribute')).toHaveClass('eyebrow');
});
