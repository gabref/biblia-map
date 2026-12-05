import { Skeleton } from '../../../components/ui/Skeleton';
import { useLocale, useT } from '../../../i18n';
import { cx } from '../../../lib/cx';
import { AppLink } from '../../../routing/AppLink';
import { researchHref, timelineHref, type RouteParams } from '../../../routing/routes';
import type { AltDate, KinLink, Person } from '../../../timeline/contract';
import type { TimelineStore } from '../../../timeline/data/store';
import { paletteVar } from '../../../timeline/format/colors';
import { formatWhen } from '../../../timeline/format/dates';
import { txt } from '../../../timeline/format/text';
import { Disclosure } from '../../../timeline/ui/Disclosure';
import { EntryCard } from '../../../timeline/ui/EntryCard';
import { PassagesPanel } from '../../../timeline/ui/PassagesPanel';
import { ResearchCards } from '../../../timeline/ui/ResearchCards';
import { ReviewMark } from '../../../timeline/ui/ReviewMark';
import { UnverifiedLinksNote } from '../../../timeline/ui/UnverifiedLinksNote';

type People = ReadonlyMap<string, Person>;
interface Props {
   store: TimelineStore; people: People; person: Person; params: RouteParams;
   counts: { anc: number; desc: number }; select(id: string): void;
}

function KinRows({ direct, distant, people, select, up }: {
   direct: KinLink[]; distant: KinLink[]; people: People; select(id: string): void; up: boolean;
}): React.ReactElement {
   const t = useT(), locale = useLocale();
   return <div className="gen-kin">
      <h3>{t(up ? 'timeline.genealogy.up' : 'timeline.genealogy.down')}</h3>
      {!direct.length && !distant.length && <p>{t(up ? 'timeline.genealogy.noUp' : 'timeline.genealogy.noDown')}</p>}
      {[...direct, ...distant].map((link, i) => {
         const person = people.get(link.person);
         if (!person) return null;
         const gap = i >= direct.length;
         return <button type="button" className="gen-kin-row" key={i} onClick={() => select(person.id)}>
            <span aria-hidden="true" className={cx('gen-sample', link.kind === 'legal' && 'gen-legal')}>{gap && <b>⋯</b>}</span>
            <span><strong>{txt(person.name, locale)}</strong> · {t(`timeline.genealogy.kind.${link.kind}`)}
               {gap && <> · {t('timeline.genealogy.gap', { count: 1 })}</>}
               {link.label && <small>{txt(link.label, locale)}</small>}
            </span>
         </button>;
      })}
   </div>;
}

function PersonDates({ person }: { person: Person }): React.ReactElement {
   const t = useT(), locale = useLocale();
   function dateText(date: AltDate): string {
      const chronology = date.chronology === 'secular' ? t('timeline.genealogy.secular') : t('timeline.genealogy.jw');
      return formatWhen(date, locale) + ' · ' + chronology;
   }
   const dates = [person.born, person.died];
   const annotated = dates.some(d => d?.chronology || d?.alt?.length);
   if (!annotated) return <>{formatWhen({ from: person.born, to: person.died }, locale)}</>;
   return <>{dates.map((d, i) => d && <span key={i} className="gen-date">
      {t(i === 0 ? 'timeline.genealogy.born' : 'timeline.genealogy.died')} · {dateText(d)}
      {d.alt?.map((alt, j) => <small key={j}>{t('timeline.entry.altDating')} · {dateText(alt)}</small>)}
   </span>)}</>;
}

export function GenealogyPanels({ store, people, person, params, counts, select }: Props): React.ReactElement {
   const t = useT(), locale = useLocale();
   const name = txt(person.name, locale);
   const onTimeline = !!(person.born || person.died || person.periods.length);
   const index = store.researchIndex();
   const ties = [...person.parents, ...person.children, ...person.relations].filter(link => link.label && people.has(link.person));
   return <aside className="gen-side">
      <section className="panel gen-card" aria-label={t('timeline.genealogy.selected')}>
         <p className="eyebrow">{t('timeline.genealogy.selected')}</p>
         <h2><i className="gen-dot" style={{ backgroundColor: paletteVar(person.color) }} />{name}</h2>
         <p><PersonDates person={person} /> · {t(`timeline.genealogy.importance.${person.importance}`)}</p>
         <p>{t('timeline.genealogy.stats', { anc: counts.anc, desc: counts.desc })}</p>
         <ReviewMark review={person.review} /><UnverifiedLinksNote count={person.unverifiedLinks} />
         {!index ? <Skeleton lines={1} /> : index.byEntry[person.id]?.length ?
            <ResearchCards store={store} id={person.id} params={params} /> :
            <div className="tl-no-research"><h3>{t('timeline.genealogy.resTitle')}</h3><p>{t('timeline.genealogy.noRes', { name })}</p></div>}
         <div className="tl-row-links">
            {onTimeline ? <AppLink href={timelineHref('regions', params, [['sel', person.id]])}>{t('timeline.genealogy.seeInTimeline')}</AppLink> :
               <span className="caption">{t('timeline.genealogy.notInTimeline')}</span>}
            <AppLink href={researchHref(undefined, params)}>{t('timeline.genealogy.allResearch')}</AppLink>
         </div>
         <KinRows direct={person.parents} distant={person.ancestors} up {...{ people, select }} />
         {person.spouses.length > 0 && <div><h3>{t('timeline.genealogy.spouse')}</h3><div className="tl-seg">
            {person.spouses.map(id => <button type="button" key={id} onClick={() => select(id)}>{txt(people.get(id)?.name, locale)}</button>)}
         </div></div>}
         <KinRows direct={person.children} distant={person.descendants} up={false} {...{ people, select }} />
         <Disclosure label={t('timeline.entry.sources')}>
            <EntryCard store={store} entry={{ kind: 'person', row: person }} params={params} headingLevel={3}>
               {(person.born?.chronology || person.died?.chronology || person.born?.alt?.length || person.died?.alt?.length) ?
                  <p><PersonDates person={person} /></p> : null}
            </EntryCard>
         </Disclosure>
      </section>
      {ties.length > 0 && <section className="panel gen-card"><h2>{t('timeline.genealogy.specialTies')}</h2>
         {ties.map((tie, i) => <div className="gen-tie" key={i}><strong>{txt(people.get(tie.person)!.name, locale)}</strong>
            <p>{txt(tie.label, locale)}</p></div>)}
      </section>}
      <div className="panel gen-card"><PassagesPanel store={store} id={person.id} isPerson params={params} cap={4} /></div>
   </aside>;
}
