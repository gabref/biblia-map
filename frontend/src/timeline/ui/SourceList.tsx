import { useLocale, useT } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import type { RouteParams } from '../../routing/routes';
import type { Source } from '../contract';
import { verseRangeHref, verseRangeLabel } from '../format/verses';

export function SourceList({ sources, params }: { sources: readonly Source[]; params: RouteParams }): React.ReactElement {
   const t = useT(), locale = useLocale();
   if (!sources.length) return <p className="caption">{t('timeline.entry.noSources')}</p>;
   return <ul className="tl-sources">{sources.map(({ cite, url, verses }, i) => <li key={i}>
      {url ? <a href={url} target="_blank" rel="noreferrer"><span className="tl-cite">{cite}</span> <span className="tl-host">[{new URL(url).host}]</span></a>
         : !verses?.length && <span className="tl-cite">{cite}</span>}
      {verses?.[0] && <AppLink href={verseRangeHref(verses[0], params)}>{url ? verseRangeLabel(verses[0], locale) : cite}</AppLink>}
   </li>)}</ul>;
}
