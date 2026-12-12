import { Info } from 'lucide-react';
import { useId, useState, type ComponentProps } from 'react';
import { IconButton } from '../../../components/ui/Button';
import { useT } from '../../../i18n';
import { TimelineLayout } from '../../../timeline/ui/TimelineLayout';

/** Keep the chart hints in About on desktop too. The narrow layout provides its own toggle. */
export function ChartLayout({ narrow, actions, about, children, ...props }: ComponentProps<typeof TimelineLayout> & {
   narrow: boolean;
}): React.ReactElement {
   const t = useT(), id = useId();
   const [open, setOpen] = useState(false);
   return <TimelineLayout {...props} about={about} actions={!narrow && <>
      {actions}
      <IconButton className="tl-about-toggle" label={t('timeline.layout.about')} aria-expanded={open} aria-controls={id}
         onClick={() => setOpen(!open)}><Info size={20} aria-hidden="true" /></IconButton>
   </>}>
      {!narrow && <div id={id} className="tl-about" hidden={!open}>{open && about}</div>}
      {children}
   </TimelineLayout>;
}
