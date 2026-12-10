import { render, screen } from '@testing-library/react';
import { beforeAll, expect, it } from 'vitest';

import { loadLocale } from '../../i18n';
import { SourceList } from './SourceList';

beforeAll(() => loadLocale('en'));

it('sets the reference code apart from the host', () => {
   render(<SourceList params={{}} sources={[ { cite: 'it-2 “Persia”', url: 'https://wol.jw.org/en/x' }, { cite: 'Ger 25:1' } ]} />);
   expect(screen.getByText('it-2 “Persia”')).toHaveClass('tl-cite');
   expect(screen.getByText('[wol.jw.org]')).toHaveClass('tl-host');
   expect(screen.getByRole('link')).toHaveTextContent('it-2 “Persia” [wol.jw.org]');
   expect(screen.getByText('Ger 25:1')).toHaveClass('tl-cite');
});
