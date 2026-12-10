'use strict';

const root = document.getElementById('research');
const get = id => document.getElementById(`research-${id}`);
const endpoint = '/api/admin/research';
const pageSize = 200;
const statusLabels = {
   pending: 'To verify', ticked: 'Ticked', checked: 'Checked in data', todo: 'To research',
};
// Book numbers in the compiled VerseRange encoding are the standard 1-based Bible book numbers.
const books = ('Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|'
   + '1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalms|Proverbs|'
   + 'Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|'
   + 'Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|'
   + 'Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|'
   + '1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|'
   + '1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation').split('|');

const content = get('content');
const listSelect = get('list');
const search = get('search');
const statusFilter = get('status');
const needsCheck = get('needs-check');
const range = get('range');
const rows = get('rows');
const previous = get('prev');
const next = get('next');
const reviewer = get('by');
const download = get('download');
let savedBy = root.dataset.by;
let page = 0;
let data;
let ticks;
let exporting = false;
const lists = new Map();
const pending = new Set();
const inData = new Set();
const saving = new Map(); // entry -> pre-request tick, for rollback and stable filtering
const failures = new Map();

function element(tag, label, className) {
   const node = document.createElement(tag);
   if (label !== undefined) node.textContent = label;
   if (className) node.className = className;
   return node;
}

async function json(url) {
   const response = await fetch(url, { cache: 'no-store', redirect: 'error' });
   if (!response.ok) throw new Error('Read failed');
   return response.json();
}

async function post(action, body) {
   const response = await fetch(`${endpoint}/${action}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-csrf': root.dataset.csrf },
      body: JSON.stringify(body),
      redirect: 'error',
   });
   if (response.status !== 204) throw new Error('Save failed');
}

function title(list) {
   return list[0].toUpperCase() + list.slice(1).replaceAll('-', ' ');
}

function summaryRow(label, counts, pendingIds) {
   let verified = counts.entriesChecked;
   for (const id of pendingIds) if (ticks.has(id)) verified++;
   const percent = counts.entries ? 100 * verified / counts.entries : 0;
   const tr = element('tr');
   const name = element('th', label);
   name.scope = 'row';
   if (counts.todo) name.append(element('span', `${counts.todo} still to research`, 'hint research-todo'));
   const progress = element('progress');
   progress.max = 100;
   progress.value = percent;
   progress.setAttribute('aria-label', `${label} verified`);
   const meter = element('td', undefined, 'research-meter');
   meter.append(progress, element('span', `${percent.toFixed(1)}%`));
   tr.append(name, element('td', `${verified} / ${counts.entries}`), meter);
   return tr;
}

function renderSummary() {
   get('summary').replaceChildren(...data.lists.map(list =>
      summaryRow(title(list.list), list.counts, lists.get(list.list).pending)));
   get('total').replaceChildren(summaryRow('Total', data.counts, pending));
}

function effectiveStatus(item, filter = false) {
   const ticked = filter && saving.has(item.entry) ? saving.get(item.entry) : ticks.has(item.entry);
   return item.status === 'pending' && ticked ? 'ticked' : item.status;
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
   const label = element('label', undefined, 'research-check');
   const box = element('input');
   box.id = `research-row-${index}`;
   box.type = 'checkbox';
   box.checked = status === 'ticked' || status === 'checked';
   box.disabled = item.status !== 'pending' || !item.entry;
   if (saving.has(item.entry)) box.setAttribute('aria-disabled', 'true');
   box.addEventListener('change', () => {
      if (saving.has(item.entry)) box.checked = ticks.has(item.entry);
      else void saveTick(item, box.checked);
   });
   label.append(box, element('span', item.name.en));
   const meta = element('div', undefined, 'research-row-meta');
   const detail = element('div', undefined, 'research-row-detail');
   if (item.firstRef.length) detail.append(element('span', item.firstRef.map(reference).join('; ')));
   if (item.what) detail.append(element('span', item.what));
   if (item.entry) detail.append(element('code', item.entry));
   meta.append(element('span', statusLabels[status], 'research-status'));
   if (item.needsCheck) meta.append(element('span', 'Needs check', 'hint'));
   li.append(label, detail, meta);
   if (failures.has(item.entry)) {
      const error = element('span', failures.get(item.entry), 'research-error');
      error.setAttribute('role', 'alert');
      li.append(error);
   }
   return li;
}

function renderRows() {
   const focused = rows.contains(document.activeElement) ? document.activeElement.id : '';
   const query = search.value.trim().toLowerCase();
   const matches = (lists.get(listSelect.value)?.items ?? []).filter(({ item, searchText }) =>
      (!needsCheck.checked || item.needsCheck)
      && (!statusFilter.value || effectiveStatus(item, true) === statusFilter.value)
      && searchText.includes(query));
   page = Math.min(page, Math.max(0, Math.ceil(matches.length / pageSize) - 1));
   const start = page * pageSize;
   const visible = matches.slice(start, start + pageSize);
   rows.replaceChildren(...visible.map(({ item, index }) => row(item, index)));
   range.textContent = matches.length
      ? `Showing ${start + 1}–${start + visible.length} of ${matches.length}`
      : 'No entries match these filters.';
   previous.hidden = page === 0;
   next.hidden = start + pageSize >= matches.length;
   if (focused) (document.getElementById(focused) ?? range).focus({ preventScroll: true });
   const visibleIds = new Set(visible.map(({ item }) => item.entry));
   get('tick-error').textContent = [...failures].filter(([id]) => !visibleIds.has(id))
      .map(([, message]) => message).join(' ');
}

function updateDownload() {
   download.disabled = saving.size > 0 || exporting;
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
   setTick(id, on);
   updateDownload();
   renderSummary();
   renderRows();
   try {
      await post('marks', { id, on });
   } catch {
      setTick(id, before);
      failures.set(id, `Could not save the tick for ${item.name.en}. Try again or reload to sign in.`);
   } finally {
      saving.delete(id);
      updateDownload();
      renderSummary();
      renderRows();
   }
}

function today() {
   const now = new Date();
   const pad = (n, length) => String(n).padStart(length, '0');
   return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1, 2)}-${pad(now.getDate(), 2)}`;
}

async function exportTicks(event) {
   event.preventDefault();
   if (saving.size || exporting) return;
   const by = reviewer.value.trim();
   const error = get('export-error');
   if (!by || [...by].length > 80) {
      error.textContent = 'Enter a reviewer name of 1–80 characters.';
      reviewer.focus();
      return;
   }
   error.textContent = '';
   exporting = true;
   updateDownload();
   try {
      const { ids } = await json(`${endpoint}/marks`);
      if (by !== savedBy) {
         await post('by', { by });
         savedBy = by;
      }
      reviewer.value = by;
      const checked = [...new Set(ids.filter(id => pending.has(id)))].sort();
      const marks = { format: 'bibliamap-review-marks', version: 1, by, date: today(), checked, unchecked: [] };
      const url = URL.createObjectURL(new Blob([JSON.stringify(marks, null, 2) + '\n'], {
         type: 'application/json',
      }));
      const link = element('a');
      link.href = url;
      link.download = 'review-marks.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
   } catch {
      error.textContent = 'Could not download ticks. Try again or reload to sign in.';
   } finally {
      exporting = false;
      updateDownload();
   }
}

async function load() {
   try {
      const [checklists, marks] = await Promise.all([
         json('/generated/timeline/checklists.json'),
         json(`${endpoint}/marks`),
      ]);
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
            return { item, index, searchText: `${item.name.en} ${item.entry ?? ''} ${item.id}`.toLowerCase() };
         });
         lists.set(list.list, { items, pending: pendingIds });
      }
      if (lists.has('people')) listSelect.value = 'people';
      renderSummary();
      renderRows();
      content.hidden = false;
      const shipped = [...ticks].filter(id => inData.has(id));
      if (shipped.length) {
         try {
            await post('forget', { ids: shipped });
            for (const id of shipped) ticks.delete(id);
         } catch {
            get('error').textContent = 'Could not clear ticks already checked in the data. Reload to try again.';
         }
      }
   } catch {
      get('error').textContent = 'Could not load the research checklist. Try reloading or signing in again.';
   } finally {
      get('loading').hidden = true;
   }
}

function resetPage() {
   page = 0;
   renderRows();
}
function movePage(delta) {
   page += delta;
   renderRows();
   range.focus();
}

reviewer.value = savedBy;
listSelect.addEventListener('change', resetPage);
statusFilter.addEventListener('change', resetPage);
needsCheck.addEventListener('change', resetPage);
search.addEventListener('input', resetPage);
previous.addEventListener('click', () => movePage(-1));
next.addEventListener('click', () => movePage(1));
get('export').addEventListener('submit', exportTicks);
void load();
