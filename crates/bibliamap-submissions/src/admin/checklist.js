export const endpoint = '/api/admin/research';
export const statusChips = {
   checked: ['Checked in data', 'chip--published'],
   ticked: ['Ticked', 'chip--accepted'],
   pending: ['To verify', 'chip--plain'],
   todo: ['To research', 'chip--plain'],
   unknown: ['Unknown', 'chip--plain'],
};

export function element(tag, label, className) {
   const node = document.createElement(tag);
   if (label !== undefined) node.textContent = label;
   if (className) node.className = className;
   return node;
}

export async function json(url) {
   const response = await fetch(url, { cache: 'no-store', redirect: 'error' });
   if (!response.ok) throw new Error('Read failed');
   return response.json();
}

export function loadChecklist() {
   return Promise.all([
      json('/generated/timeline/checklists.json'),
      json(`${endpoint}/marks`),
   ]);
}

export function effectiveStatus(status, ticked) {
   return status === 'pending' && ticked ? 'ticked' : status;
}
