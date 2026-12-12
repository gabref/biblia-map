import { useLocale, useT, type Locale } from '../../i18n';
import type { RouteParams } from '../../routing/routes';
import type { Lang, Source } from '../../timeline/contract';
import { SourceList } from '../../timeline/ui/SourceList';
import { bodyLanguages } from './researchList';

interface Edition {
   lang: Lang;
   cite: string;
   url: string;
}

/** WOL uses one document number across editions. Titles, issue numbers and other sites' URLs are not work IDs. */
export function groupEditions(sources: readonly Source[], locale: Locale) {
   const works = new Map<string, Edition[]>();
   const other: Source[] = [];

   for (const source of sources) {
      const match = source.url?.match(/^https:\/\/wol\.jw\.org\/(\w+)\/wol\/d\/r\d+\/lp-\w+\/(\d+)\/?$/);
      const lang = bodyLanguages.find(code => code === match?.[1]);
      if (!source.url || !match || !lang || source.verses?.length) {
         other.push(source);
         continue;
      }

      // The index sometimes appends an English edition label, even to a translated title.
      const cite = source.cite.replace(/(?: \((?:Italian|Portuguese|English)\)|, (?:Italian|Portuguese|English) page)$/, '');
      const editions = works.get(match[2]) ?? [];
      const edition = { lang, cite, url: source.url };
      if (lang === locale) editions.unshift(edition);
      else editions.push(edition);
      works.set(match[2], editions);
   }

   return { works: [...works.values()], other };
}

export function ResearchSources({ sources, params }: { sources: readonly Source[]; params: RouteParams }): React.ReactElement {
   const t = useT(), locale = useLocale();
   const { works, other } = groupEditions(sources, locale);

   function link({ lang, cite, url }: Edition) {
      return <a href={url} hrefLang={lang} target="_blank" rel="noreferrer">
         <span lang={lang}>{cite}</span>{lang !== locale && <> ({t(`research.lang.${lang}`)})</>} <span className="tl-host">[wol.jw.org]</span>
      </a>;
   }

   return <>
      {works.length > 0 && <ul className="tl-sources">
         {works.map(([first, ...others]) => <li key={first.url}>
            {link(first)}
            {others.length > 0 && <details>
               <summary>{t('research.otherLanguages')}<span className="visually-hidden"> · {first.cite}</span></summary>
               <ul>{others.map(edition => <li key={edition.url}>{link(edition)}</li>)}</ul>
            </details>}
         </li>)}
      </ul>}
      {(other.length > 0 || !works.length) && <SourceList sources={other} params={params} />}
   </>;
}
