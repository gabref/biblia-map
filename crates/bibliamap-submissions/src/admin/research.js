import { effectiveStatus as checklistStatus, element, endpoint, json, loadChecklist, statusChips } from './checklist.js';

const root = document.getElementById('research');
const get = id => document.getElementById(`research-${id}`);
const pageSize = 200;
// Book numbers in the compiled VerseRange encoding are the standard 1-based Bible book numbers.
const books = ('Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|'
   + '1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalms|Proverbs|'
   + 'Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|'
   + 'Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|'
   + 'Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|'
   + '1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|'
   + '1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation').split('|');

// Where the site shows an entry of each kind with its sources; `#entry` starts the page at the entry itself.
const sourcePages = {
   person: '/timeline/regions?sel=',
   event: '/timeline?sel=',
   group: '/timeline?sel=',
   chapter: '/timeline?pin=',
   prophecy: '/timeline/prophecies?sel=',
   fulfilment: '/timeline/prophecies?sel=',
   place: '/timeline/map?pick=place:',
   region: '/timeline/map?pick=region:',
   territory: '/timeline/map?pick=territory:',
   journey: '/timeline/map?journey=',
   lineage: '/timeline/genealogy?line=',
   article: '/research/',
};

const content = get('content');
const listSelect = get('list');
const search = get('search');
const statusFilter = get('status');
const needsCheck = get('needs-check');
const range = get('range');
const rows = get('rows');
const next = get('next');
const reviewer = get('by');
const download = get('download');
let savedBy = root.dataset.by;
let limit = pageSize;
let data;
let ticks;
let exporting = false;
let exactEntry = null;
const lists = new Map();
const pending = new Set();
const inData = new Set();
const removing = new Set();
const saving = new Map(); // entry -> pre-request tick, for rollback and stable filtering
const failures = new Map();
const rowItems = new WeakMap();
let shownIds = new Set();

async function post(action, body) {
   const response = await fetch(`${endpoint}/${action}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-csrf': root.dataset.csrf },
      body: JSON.stringify(body),
      redirect: 'error',
   });
   if (response.status !== 204) throw new Error('Save failed');
}

function message(id, text = '') {
   const node = get(id);
   node.textContent = text;
   node.hidden = !text;
}

const count = n => n.toLocaleString('en');
const rowCount = n => `${count(n)} ${n === 1 ? 'row' : 'rows'}`;
// Search ignores case, accents and the kind of apostrophe.
const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").toLowerCase();

/** The Italian name comes first; the English one stands alone where the list has no other. */
function names({ name }) {
   const first = name.it ?? name.en;
   const english = first === name.en ? null : name.en;
   return { first, english, full: english ? `${first} (${english})` : first };
}

function title(list) {
   return list[0].toUpperCase() + list.slice(1).replaceAll('-', ' ');
}

function summaryRow(label, counts, pendingIds) {
   let verified = counts.entriesChecked;
   for (const id of pendingIds) if (ticks.has(id)) verified++;
   const tr = element('tr');
   const name = element('th', label);
   name.scope = 'row';
   if (counts.todo) {
      const todo = element('span', `${count(counts.todo)} `, 'hint research-todo');
      todo.append(element('span', 'still ', 'research-todo-still'), 'to research');
      name.append(' ', todo);
   }
   const meter = element('td', undefined, 'research-meter');
   let percentage = '—';
   if (counts.entries) {
      const percent = 100 * verified / counts.entries;
      const progress = element('progress');
      progress.max = 100;
      progress.value = percent;
      progress.hidden = !verified;
      progress.setAttribute('aria-label', `${label} verified`);
      meter.append(progress);
      if (!verified) meter.classList.add('research-meter--zero');
      percentage = percent > 0 && percent < 0.05 ? '<0.1%' : `${percent.toFixed(1)}%`;
   }
   const verifiedText = counts.entries ? `${count(verified)} / ${count(counts.entries)}` : '—';
   tr.append(name, element('td', verifiedText), meter, element('td', percentage));
   return tr;
}

function renderSummary() {
   get('summary').replaceChildren(...data.lists.map(list =>
      summaryRow(title(list.list), list.counts, lists.get(list.list).pending)));
   get('total').replaceChildren(summaryRow('Total', data.counts, pending));
}

function effectiveStatus(item, filter = false) {
   const ticked = filter && saving.has(item.entry) ? saving.get(item.entry) : ticks.has(item.entry);
   return checklistStatus(item.status, ticked);
}

function reference([from, to]) {
   const parts = n => [Math.trunc(n / 1000000), Math.trunc(n / 1000) % 1000, n % 1000];
   const [book, chapter, verse] = parts(from);
   const [lastBook, lastChapter, lastVerse] = parts(to);
   const position = (ch, v) => v ? `${ch}:${v}` : String(ch);
   const start = `${books[book - 1]} ${position(chapter, verse)}`;
   if (from === to) return start;
   if (lastBook !== book) return `${start}–${books[lastBook - 1]} ${position(lastChapter, lastVerse)}`;
   return `${start}–${chapter === lastChapter ? lastVerse : position(lastChapter, lastVerse)}`;
}

function row(item, index) {
   const status = effectiveStatus(item);
   const li = element('li', undefined, 'research-row');
   if (item.entry) li.dataset.entry = item.entry;
   rowItems.set(li, { item, index });
   const toggle = element('label', undefined, 'research-toggle');
   const box = element('input');
   box.id = `research-row-${index}`;
   box.type = 'checkbox';
   box.checked = status === 'ticked' || status === 'checked';
   box.disabled = item.status !== 'pending' || !item.entry;
   const { first, english, full } = names(item);
   box.setAttribute('aria-label', full);
   li.classList.toggle('research-row--locked', box.disabled);
   if (saving.has(item.entry)) box.setAttribute('aria-disabled', 'true');
   box.addEventListener('change', () => {
      if (saving.has(item.entry)) box.checked = ticks.has(item.entry);
      else void saveTick(item, box.checked);
   });
   toggle.append(box);
   const name = element('label', first, 'research-name');
   name.htmlFor = box.id;
   name.title = full;
   if (item.name.it) name.lang = 'it';
   if (english) {
      const second = element('span', ` · ${english}`, 'research-name-en');
      second.lang = 'en';
      name.append(second);
   }
   const details = [];
   if (exactEntry !== null && item.entry === exactEntry) details.push(item.entry);
   if (item.firstRef.length) details.push(item.firstRef.map(reference).join('; '));
   if (item.what) details.push(item.what);
   const detail = element('span', details.join(' · '), 'hint research-detail');
   if (details.length) {
      detail.title = detail.textContent;
      const dot = element('span', '· ', 'research-detail-separator');
      dot.setAttribute('aria-hidden', 'true');
      detail.prepend(dot);
   }
   const badges = element('div', undefined, 'research-badges');
   if (status !== 'pending') {
      const [label, style] = statusChips[status];
      badges.append(element('span', label, `chip ${style}`));
   }
   if (item.needsCheck) badges.append(element('span', 'Needs check', 'chip chip--warn'));
   li.append(toggle, name, detail, badges);
   if (item.entry) {
      const link = element('a', 'Sources', 'research-link');
      link.id = `research-link-${index}`;
      link.href = `${sourcePages[item.entryKind]}${item.entry.replace('article:', '')}${item.entryKind === 'article' ? '' : '#entry'}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', `Sources for ${full}`);
      li.append(link);
   }
   if (failures.has(item.entry)) {
      const error = element('span', failures.get(item.entry), 'banner banner--error');
      li.append(error);
   }
   return li;
}

function renderRows(append = false) {
   const focused = rows.contains(document.activeElement) ? document.activeElement.id : '';
   const query = plain(search.value.trim());
   const list = lists.get(listSelect.value);
   const matches = (list?.items ?? []).filter(({ item, searchText }) =>
      (!needsCheck.checked || item.needsCheck)
      && (!statusFilter.value || effectiveStatus(item, true) === statusFilter.value)
      && (exactEntry === null ? searchText.includes(query) : item.entry === exactEntry));
   const visible = matches.slice(0, limit);
   if (append) rows.append(...visible.slice(rows.childElementCount).map(({ item, index }) => row(item, index)));
   else rows.replaceChildren(...visible.map(({ item, index }) => row(item, index)));
   get('count').textContent = rowCount(matches.length);
   const counts = list?.counts;
   get('list-note').textContent = counts
      ? `${count(counts.entries)} distinct ${counts.entries === 1 ? 'entry' : 'entries'} in this list · ${rowCount(counts.todo)} still to research`
      : '';
   range.textContent = `${count(visible.length)} of ${rowCount(matches.length)} shown`;
   next.hidden = visible.length >= matches.length;
   get('empty').hidden = matches.length > 0;
   if (focused && !append) (document.getElementById(focused) ?? range).focus({ preventScroll: true });
   shownIds = new Set(visible.map(({ item }) => item.entry));
   renderTickError();
}

function landOnEntry() {
   const row = rows.firstElementChild;
   if (exactEntry === null || row?.dataset.entry !== exactEntry) return;
   const box = row.querySelector('input:not(:disabled)');
   if (!box) row.tabIndex = -1;
   const filters = get('search').closest('.research-filters');
   const stickyHeight = getComputedStyle(filters).position === 'sticky' ? filters.offsetHeight : 0;
   const top = row.getBoundingClientRect().top - stickyHeight - 16;
   // The browser stops at the natural page end if the row can't align below the filters.
   window.scrollBy({ top, behavior: 'instant' });
   (box ?? row).focus({ preventScroll: true });
}

function renderTickError() {
   const texts = [...failures].filter(([id]) => !shownIds.has(id)).map(([, text]) => text);
   const node = get('tick-error');
   node.hidden = texts.length === 0;
   if (!texts.length) {
      node.replaceChildren();
      return;
   }
   const dismiss = element('button', 'Dismiss', 'btn');
   dismiss.type = 'button';
   dismiss.setAttribute('aria-label', 'Dismiss tick error');
   dismiss.addEventListener('click', () => {
      for (const id of [...failures.keys()]) if (!shownIds.has(id)) failures.delete(id);
      renderTickError();
      range.focus({ preventScroll: true });
   });
   node.replaceChildren(element('span', texts.join(' ')), dismiss);
}

function refreshEntry(id) {
   if (statusFilter.value) {
      renderRows();
      return;
   }
   for (const li of [...rows.querySelectorAll('[data-entry]')]) {
      if (li.dataset.entry !== id) continue;
      const { item, index } = rowItems.get(li);
      const focused = li.contains(document.activeElement) ? document.activeElement.id : '';
      li.replaceWith(row(item, index));
      if (focused) document.getElementById(focused)?.focus({ preventScroll: true });
   }
   renderTickError();
}

function pendingTicks(ids) {
   return [...ids].filter(id => pending.has(id)).sort();
}

function updateDownload() {
   const n = pendingTicks(ticks).length;
   download.textContent = n ? `Download ${count(n)} ${n === 1 ? 'tick' : 'ticks'}` : 'Download ticks';
   download.disabled = n === 0 || saving.size > 0 || exporting;
   message('download-note', n ? '' : 'No ticks to download yet.');
}

function renderUnknown() {
   const unknown = [...ticks].filter(id => !pending.has(id) && !inData.has(id)).sort();
   get('unknown').hidden = unknown.length === 0;
   get('unknown-title').textContent = `Unknown ticks (${count(unknown.length)})`;
   get('unknown-ids').replaceChildren(...unknown.map(id => {
      const item = element('li');
      const remove = element('button', 'Remove', 'btn');
      remove.type = 'button';
      if (removing.has(id)) remove.setAttribute('aria-disabled', 'true');
      remove.setAttribute('aria-label', `Remove unknown tick ${id}`);
      remove.addEventListener('click', async () => {
         if (removing.has(id)) return;
         removing.add(id);
         remove.setAttribute('aria-disabled', 'true');
         message('unknown-error');
         try {
            await post('forget', { ids: [id] });
            ticks.delete(id);
            const restoreFocus = document.activeElement === remove || document.activeElement === document.body;
            renderUnknown();
            if (restoreFocus) (get('unknown').hidden ? reviewer : get('unknown-title')).focus({ preventScroll: true });
         } catch {
            message('unknown-error', `Could not remove the unknown tick for ${id}. Try again.`);
            renderUnknown();
         } finally {
            removing.delete(id);
         }
      });
      item.append(element('code', id), remove);
      return item;
   }));
}

function setTick(id, on) {
   if (on) ticks.add(id);
   else ticks.delete(id);
}

async function saveTick(item, on) {
   const id = item.entry;
   const before = ticks.has(id);
   saving.set(id, before);
   failures.delete(id);
   get('tick-announcement').textContent = '';
   setTick(id, on);
   updateDownload();
   renderSummary();
   refreshEntry(id);
   try {
      await post('marks', { id, on });
   } catch {
      setTick(id, before);
      failures.set(id, `Could not save the tick for ${names(item).full}. Try again or reload to sign in.`);
      get('tick-announcement').textContent = failures.get(id);
   } finally {
      saving.delete(id);
      updateDownload();
      renderSummary();
      // The rows already show a tick that was saved. They stay in the page: a press on one still counts.
      if (statusFilter.value || failures.has(id)) refreshEntry(id);
      else for (const box of rows.querySelectorAll('[aria-disabled]')) if (rowItems.get(box.closest('li')).item.entry === id) box.removeAttribute('aria-disabled');
   }
}

function today() {
   const now = new Date();
   const pad = (n, length) => String(n).padStart(length, '0');
   return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1, 2)}-${pad(now.getDate(), 2)}`;
}

async function exportTicks(event) {
   event.preventDefault();
   if (download.disabled) return;
   const by = reviewer.value.trim();
   message('export-ok');
   message('export-error');
   let invalid = '';
   if (/[\p{Cc}\p{Bidi_Control}]/u.test(reviewer.value)) {
      invalid = 'Use a reviewer name without control or bidirectional formatting characters.';
   } else if (!by || [...by].length > 80) {
      invalid = 'Enter a reviewer name of 1–80 characters.';
   }
   if (invalid) reviewer.setAttribute('aria-invalid', 'true');
   else reviewer.removeAttribute('aria-invalid');
   if (invalid) {
      message('export-error', invalid);
      reviewer.focus();
      return;
   }
   exporting = true;
   updateDownload();
   try {
      const { ids } = await json(`${endpoint}/marks`);
      const checked = pendingTicks(new Set(ids));
      if (!checked.length) {
         message('export-error', 'No pending ticks on the server. Reload to refresh the checklist.');
         return;
      }
      if (by !== savedBy) {
         await post('by', { by });
         savedBy = by;
      }
      reviewer.value = by;
      const marks = { format: 'bibliamap-review-marks', version: 1, by, date: today(), checked, unchecked: [] };
      const url = URL.createObjectURL(new Blob([JSON.stringify(marks, null, 2) + '\n'], {
         type: 'application/json',
      }));
      const link = element('a');
      link.href = url;
      link.download = 'review-marks.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      message('export-ok', `Downloaded review-marks.json with ${count(checked.length)} ${checked.length === 1 ? 'tick' : 'ticks'}.`);
   } catch {
      message('export-error', 'Could not download ticks. Try again or reload to sign in.');
   } finally {
      exporting = false;
      updateDownload();
   }
}

async function load() {
   try {
      const [checklists, marks] = await loadChecklist();
      data = checklists;
      ticks = new Set(marks.ids);
      reviewer.value = savedBy = marks.by;
      for (const list of data.lists) {
         listSelect.append(new Option(title(list.list), list.list));
         const pendingIds = new Set();
         const items = list.items.map((item, index) => {
            if (item.entry && item.status === 'pending') {
               pendingIds.add(item.entry);
               pending.add(item.entry);
            } else if (item.entry && item.status === 'checked') inData.add(item.entry);
            return { item, index, searchText: plain(`${item.name.it ?? ''} ${item.name.en} ${item.entry ?? ''} ${item.id}`) };
         });
         lists.set(list.list, { items, counts: list.counts, pending: pendingIds });
      }
      const params = new URLSearchParams(location.search);
      const initialList = params.get('list');
      if (lists.has(initialList)) listSelect.value = initialList;
      else if (lists.has('people')) listSelect.value = 'people';
      exactEntry = params.get('entry') || null;
      if (exactEntry !== null) search.value = exactEntry;
      renderSummary();
      renderRows();
      updateDownload();
      renderUnknown();
      get('loading').hidden = true;
      content.hidden = false;
      landOnEntry();
      const shipped = [...ticks].filter(id => inData.has(id));
      if (shipped.length) {
         try {
            await post('forget', { ids: shipped });
            for (const id of shipped) ticks.delete(id);
         } catch {
            message('error', 'Could not clear ticks already checked in the data. Reload to try again.');
         }
      }
   } catch {
      message('error', 'Could not load the research checklist. Try reloading or signing in again.');
   } finally {
      get('loading').hidden = true;
   }
}

function resetPage() {
   limit = pageSize;
   renderRows();
   if (get('entries').getBoundingClientRect().bottom < 0) get('entries').scrollIntoView();
}

reviewer.value = savedBy;
listSelect.addEventListener('change', resetPage);
statusFilter.addEventListener('change', resetPage);
needsCheck.addEventListener('change', resetPage);
search.addEventListener('input', () => {
   exactEntry = null;
   resetPage();
});
get('clear').addEventListener('click', () => {
   search.value = '';
   exactEntry = null;
   statusFilter.value = '';
   needsCheck.checked = false;
   resetPage();
   search.focus();
});
next.addEventListener('click', () => {
   limit += pageSize;
   renderRows(true);
   range.focus({ preventScroll: true });
});
get('export').addEventListener('submit', exportTicks);
void load();
