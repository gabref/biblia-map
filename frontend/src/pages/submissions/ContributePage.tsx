import { ArrowRight } from 'lucide-react';

import { PageHeader } from '../../components/PageHeader';
import { buttonClassName } from '../../components/ui/Button';
import { useT, type MessageKey } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import type { BasePageProps } from '../../routing/pageRegistry';
import { researchHref, researchPrivacyHref, researchSubmitHref } from '../../routing/routes';

import './contribute.css';

const WHAT = [ 'research', 'correction', 'source' ] as const;
const HOW = [ 'send', 'review', 'publish', 'credit' ] as const;
const GOOD = [ 'basis', 'certainty', 'words', 'one' ] as const satisfies ReadonlyArray<string>;

/**
 * `/contribute`: what a reader can send, what happens to it, and the way into the form.
 * The facts here repeat the form's own instructions and the privacy notice: change them together.
 */
export function ContributePage({ params }: BasePageProps): React.ReactElement {
   const t = useT();
   // Plain anchors on purpose: the form and the privacy notice load as fresh documents, so the
   // submission flow never runs inside a document that already started analytics (index.html).
   const submitHref = researchSubmitHref(params);
   const privacyHref = researchPrivacyHref(params);

   return (
      <div className="page-stack contribute-page">
         <PageHeader eyebrow={t('contribute.nav')} title={t('contribute.title')} description={t('contribute.lead')}>
            <a className={buttonClassName('primary', 'lg')} href={submitHref}>
               {t('contribute.send')}
               <ArrowRight size={18} aria-hidden="true" />
            </a>
         </PageHeader>

         <div className="contribute-layout">
            <div className="contribute-main">
               <section className="contribute-section" aria-labelledby="contribute-what">
                  <h2 id="contribute-what">{t('contribute.what.title')}</h2>
                  <dl className="contribute-kinds">
                     {WHAT.map((item) => (
                        <div key={item}>
                           <dt>{t(`contribute.what.${item}.term`)}</dt>
                           <dd>{t(`contribute.what.${item}.body`)}</dd>
                        </div>
                     ))}
                  </dl>
               </section>

               <section className="contribute-section" aria-labelledby="contribute-how">
                  <h2 id="contribute-how">{t('contribute.how.title')}</h2>
                  <ol className="contribute-steps">
                     {HOW.map((step) => (
                        <li key={step}>
                           <h3>{t(`contribute.how.${step}.term`)}</h3>
                           <p>{t(`contribute.how.${step}.body`)}</p>
                        </li>
                     ))}
                  </ol>
               </section>

               <section className="contribute-section" aria-labelledby="contribute-good">
                  <h2 id="contribute-good">{t('contribute.good.title')}</h2>
                  <ul className="contribute-good">
                     {GOOD.map((item) => (
                        <li key={item}>{t(`contribute.good.${item}` as MessageKey)}</li>
                     ))}
                  </ul>
               </section>
            </div>

            <aside className="contribute-aside">
               <section className="contribute-note" aria-labelledby="contribute-link">
                  <h2 id="contribute-link">{t('contribute.link.title')}</h2>
                  <p>{t('contribute.link.body')}</p>
               </section>
               <nav className="contribute-links" aria-label={t('contribute.links')}>
                  <a href={privacyHref}>
                     {t('contribute.privacy')}
                     <ArrowRight size={16} aria-hidden="true" />
                  </a>
                  <AppLink href={researchHref(undefined, params)}>
                     {t('contribute.read')}
                     <ArrowRight size={16} aria-hidden="true" />
                  </AppLink>
               </nav>
            </aside>

            <p className="contribute-closing">
               <span>{t('contribute.ready')}</span>
               <a className={buttonClassName('primary', 'lg')} href={submitHref}>
                  {t('contribute.send')}
                  <ArrowRight size={18} aria-hidden="true" />
               </a>
            </p>
         </div>
      </div>
   );
}
