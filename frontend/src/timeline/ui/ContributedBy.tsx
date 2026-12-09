import { useEffect, useMemo, useState } from 'react';
import { INTL_TAGS, useLocale, useT } from '../../i18n';
import { loadContributorNames } from '../../submissions/contributors';

/** Credits the people whose research an entry or article draws on. Silent while loading, on failure and when no id resolves. */
export function ContributedBy({ ids }: { ids?: readonly string[] }): React.ReactElement | null {
   const t = useT(), locale = useLocale();
   const key = ids?.join(',') ?? '';
   const [ names, setNames ] = useState<{ key: string; names: Record<string, string> } | null>(null);

   useEffect(() => {
      if (!key) return;
      let current = true;
      void loadContributorNames(key.split(',')).then(found => { if (current) setNames({ key, names: found }); });
      // A result never outlives its lookup: coming back to the same ids starts from nothing.
      return () => { current = false; setNames(null); };
   }, [ key ]);

   const list = useMemo(() => {
      if (names?.key !== key) return [];
      return key.split(',').flatMap(id => names.names[id] ?? []);
   }, [ names, key ]);
   if (list.length === 0) return null;

   const joined = new Intl.ListFormat(INTL_TAGS[locale], { type: 'conjunction' }).format(list);
   return <p className="caption t-caption">{t('contrib.researchBy', { names: joined })}</p>;
}
