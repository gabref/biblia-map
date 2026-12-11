import { effectiveStatus, element, endpoint, loadChecklist } from './checklist.js';

const chips = {
   checked: ['Checked in data', 'chip--published'],
   ticked: ['Ticked', 'chip--in_review'],
   pending: ['To verify', 'chip--warn'],
   unknown: ['Unknown', 'chip--plain'],
};

async function annotate() {
   try {
      const [checklists, { ids }] = await loadChecklist();
      const ticks = new Set(ids);
      const entries = new Map();
      for (const { list, items } of checklists.lists) {
         for (const { entry, status } of items) {
            if (!entry || !['checked', 'pending'].includes(status)) continue;
            const prev = entries.get(entry);
            if (!prev || (prev.status !== 'checked' && status === 'checked')) {
               entries.set(entry, { status, list });
            }
         }
      }

      for (const step of document.querySelectorAll('#guide ol > li')) {
         const seen = new Set();
         const verified = new Set();
         for (const code of step.querySelectorAll('.guide-entry')) {
            const id = code.textContent;
            const entry = entries.get(id);
            const status = effectiveStatus(entry?.status ?? 'unknown', ticks.has(id));
            seen.add(id);
            if (status === 'checked' || status === 'ticked') verified.add(id);

            const query = new URLSearchParams({ entry: id });
            if (entry) query.set('list', entry.list);
            const link = element('a');
            link.href = `${endpoint}?${query}`;
            code.before(link);
            link.append(code);
            const [label, style] = chips[status];
            link.after(' ', element('span', label, `chip guide-chip ${style}`));
         }
         if (seen.size) {
            step.append(element('p', `${verified.size}/${seen.size} voci verificate`, 'guide-progress'));
         }
      }
   } catch {
      document.getElementById('guide-status').textContent =
         'Could not load verification progress. Try reloading or signing in again.';
   }
}

void annotate();
