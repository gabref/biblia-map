import { useAsyncData } from '../../hooks/useAsyncData';
import { useT } from '../../i18n';
import { navigate } from '../../routing/routes';
import type { SetId, TimelineManifest } from '../contract';
import { loadTimelineManifest } from '../data/loader';
import { setEntryTotal } from '../data/sets';

export function switchSet(set: SetId): void {
   const url = new URL(window.location.href);
   if (set === 'checked') url.searchParams.set('set', set);
   else url.searchParams.delete('set');
   navigate(url.pathname + url.search + url.hash, { replace: false });
}
export function SetSwitch({ set, manifest }: { set: SetId; manifest: TimelineManifest }): React.ReactElement {
   const t = useT();
   return <div className="tl-set">
      <div role="group" aria-label={t('timeline.set.label')} className="tl-seg">
         {([ 'all', 'checked' ] as const).map(id => <button type="button" key={id} aria-pressed={id === set}
            onClick={() => { if (id !== set) switchSet(id); }}>
            {t(`timeline.set.${id}`)} <small>{t('timeline.set.count', { count: setEntryTotal(manifest.sets[id].counts) })}</small>
         </button>)}
      </div>
      <p className="caption">{t('timeline.set.help')}</p>
   </div>;
}
/** The set switch once the manifest (which has the entry counts) has loaded. */
export function ManifestSetSwitch({ set }: { set: SetId }): React.ReactElement | null {
   const { data } = useAsyncData(loadTimelineManifest, []);
   return data ? <SetSwitch manifest={data} set={set} /> : null;
}
