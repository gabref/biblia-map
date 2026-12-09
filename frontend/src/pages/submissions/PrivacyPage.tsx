import { useAsyncData } from '../../hooks/useAsyncData';
import { useT } from '../../i18n';
import type { BasePageProps } from '../../routing/pageRegistry';
import { fetchPrivacyContact } from '../../submissions/api';
import { NOTICE_VERSION } from '../../submissions/versions';

import './submissions.css';

const retention = ['spam', 'rejected', 'published', 'email', 'ip', 'credit', 'withdrawal', 'outbox', 'resend', 'backups'] as const;

export function PrivacyPage(_props: BasePageProps): React.ReactElement {
   const t = useT();
   const { data, error } = useAsyncData(fetchPrivacyContact, []);

   return <div className="page-stack submissions-page">
      <header className="page-header">
         <div>
            <h1>{t('privacy.title')}</h1>
            <p className="page-description">{t('privacy.version', { version: NOTICE_VERSION })}</p>
         </div>
      </header>
      <section className="panel submissions-box">
         <h2>{t('privacy.controller.title')}</h2>
         {data ? <dl className="submissions-contact">
            <dt>{t('privacy.controller.name')}</dt><dd>{data.controller}</dd>
            <dt>{t('privacy.controller.contact')}</dt><dd>{data.contact}</dd>
         </dl> : <p role="status">{t(error ? 'privacy.contact.unavailable' : 'privacy.contact.loading')}</p>}
      </section>
      <section className="panel submissions-box">
         <h2>{t('privacy.purposes.title')}</h2>
         <ul className="submissions-list">
            <li>{t('privacy.purposes.submissions')}</li>
            <li>{t('privacy.purposes.credit')}</li>
            <li>{t('privacy.purposes.facts')}</li>
            <li>{t('privacy.purposes.security')}</li>
         </ul>
         <p>{t('privacy.purposes.required')}</p>
      </section>
      <section className="panel submissions-box">
         <h2>{t('privacy.recipients.title')}</h2>
         <p>{t('privacy.recipients.host')}</p>
         <p>{t('privacy.recipients.resend')}</p>
         <p>{t('privacy.recipients.answers')}</p>
         <p>{t('privacy.recipients.link')}</p>
         <p>{t('privacy.recipients.linkcheck')}</p>
         <p>{t('privacy.recipients.transfer')}</p>
      </section>
      <section className="panel submissions-box">
         <h2>{t('privacy.retention.title')}</h2>
         <ul className="submissions-list">
            {retention.map(item => <li key={item}>{t(`privacy.retention.${item}`)}</li>)}
         </ul>
         <p>{t('privacy.retention.closing')}</p>
      </section>
      <section className="panel submissions-box">
         <h2>{t('privacy.rights.title')}</h2>
         <p>{t('privacy.rights.list')}</p>
         <p>{t('privacy.rights.withdraw')}</p>
         <p>{t('privacy.rights.contact')}</p>
      </section>
      <section className="panel submissions-box">
         <h2>{t('privacy.decisions.title')}</h2>
         <p>{t('privacy.decisions.spam')}</p>
      </section>
      <section className="panel submissions-box">
         <h2>{t('privacy.cookies.title')}</h2>
         <p>{t('privacy.cookies.admin')}</p>
      </section>
   </div>;
}
