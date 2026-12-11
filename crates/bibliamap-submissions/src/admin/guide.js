import { effectiveStatus, element, endpoint, loadChecklist, statusChips } from './checklist.js';

const isVerified = status => status === 'checked' || status === 'ticked';
const progress = (verified, total, className) =>
   element('p', `${verified}/${total} voci verificate`, className);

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

      const guide = document.getElementById('guide');
      const all = new Map();
      for (const step of guide.querySelectorAll('ol > li')) {
         const seen = new Map();
         for (const code of step.querySelectorAll('.guide-entry')) {
            const id = code.textContent;
            const entry = entries.get(id);
            const status = effectiveStatus(entry?.status ?? 'unknown', ticks.has(id));
            seen.set(id, status);
            all.set(id, status);

            const query = new URLSearchParams({ entry: id });
            if (entry) query.set('list', entry.list);
            const link = element('a');
            link.href = `${endpoint}?${query}`;
            const group = element('span', undefined, 'guide-entry-group');
            code.before(group);
            link.append(code);
            const [label, style] = statusChips[status];
            const chip = element('span', label, `chip guide-chip ${style}`);
            chip.lang = 'en';
            group.append(link, chip);
         }
         if (seen.size) {
            const verified = [...seen.values()].filter(isVerified).length;
            const count = progress(verified, seen.size, 'guide-progress');
            if (verified === seen.size) {
               count.classList.add('guide-progress--complete');
               const check = element('span', '✓ ');
               check.setAttribute('aria-hidden', 'true');
               count.prepend(check);
            }
            step.append(count);
         }
      }
      if (all.size) {
         const count = progress([...all.values()].filter(isVerified).length, all.size, 'guide-total');
         const jumps = guide.querySelector('.guide-jumps');
         if (jumps) jumps.before(count);
         else guide.append(count);
      }
   } catch {
      document.getElementById('guide-status').textContent =
         'Could not load verification progress. Try reloading or signing in again.';
   }
}

void annotate();
