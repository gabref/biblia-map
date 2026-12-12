import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, expect, it } from 'vitest';

import { loadLocale, setLocale } from '../../i18n';
import { ContributePage } from './ContributePage';

beforeAll(async () => {
   await loadLocale('en');
   await loadLocale('it');
});
afterEach(() => act(() => setLocale('en')));

it('explains what to send and leads to the form', () => {
   render(<ContributePage datasetId="nwt" params={{}} />);
   expect(screen.getByRole('heading', { level: 1, name: 'Help build the timeline' })).toBeVisible();
   expect(screen.getByText(/We’re still adding sources.*flag entries that don’t have one yet.*marked “to be verified” until someone checks them/)).toBeVisible();
   for (const name of [ 'What you can send', 'How it works', 'What makes a good submission', 'Your private link' ]) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeVisible();
   }
   const send = screen.getAllByRole('link', { name: 'Send your research' });
   expect(send).toHaveLength(2);
   for (const link of send) expect(link).toHaveAttribute('href', '/research/submit');
   expect(send[0]).toHaveClass('ui-button--primary');
});

it('lists the four steps in order and says what the service really does', () => {
   render(<ContributePage datasetId="nwt" params={{}} />);
   const steps = screen.getAllByRole('heading', { level: 3 });
   expect(steps.map((step) => step.textContent)).toEqual([
      'You send it', 'The owner reads it', 'It joins the timeline', 'Credit, only if you want it',
   ]);
   expect(steps[0].closest('ol')).not.toBeNull();
   expect(screen.getByText(/marked “to be verified” until they have been checked/)).toBeVisible();
   expect(screen.getByText(/answer it from your private link\. You may not get a reply\./)).toBeVisible();
   expect(screen.getByText(/A claim without a source cannot be used\./)).toBeVisible();
   expect(screen.getByText(/If you gave an email address, the emails we send you include it too\./)).toBeVisible();
});

it('links to the privacy notice and the published research, keeping the shared params', () => {
   render(<ContributePage datasetId="nwt" params={{ ds: 'nwt', lang: 'it', set: 'checked' }} />);
   const related = within(screen.getByRole('navigation', { name: 'Related pages' }));
   expect(related.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/research/privacy?ds=nwt&lang=it&set=checked');
   expect(related.getByRole('link', { name: 'Read published research' })).toHaveAttribute('href', '/research?ds=nwt&lang=it&set=checked');
   expect(screen.getAllByRole('link', { name: 'Send your research' })[0]).toHaveAttribute('href', '/research/submit?ds=nwt&lang=it&set=checked');
});

it('is written in Italian too', () => {
   act(() => setLocale('it'));
   render(<ContributePage datasetId="nwt" params={{}} />);
   expect(screen.getByRole('heading', { level: 1, name: 'Aiuta a costruire la linea del tempo' })).toBeVisible();
   expect(screen.getAllByRole('link', { name: 'Invia la tua ricerca' })[0]).toHaveAttribute('href', '/research/submit');
   expect(screen.getByText(/Stiamo ancora aggiungendo le fonti.*alcune voci non ne hanno una.*«da verificare» finché una persona non le controlla/)).toBeVisible();
   expect(screen.getByText(/con la dicitura «da verificare»/)).toBeVisible();
});
