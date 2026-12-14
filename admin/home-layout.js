import { api, el, guard, toast, app } from './common.js';
import Sortable from '/vendor/sortable.js';

// Home layout: which room and piece of furniture every shelf code is in, and the order you walk round the house.
const root = app();
let { rows } = await api('GET', '/home-layout');
const tbody = el('tbody');
const summary = el('div', { class: 'stack' });
const datalists = el('div');

function readRows() {
  return [...tbody.querySelectorAll('tr')].map(tr => ({
    code: tr.dataset.code,
    piece: tr.querySelector('[name=piece]').value.trim(),
    room: tr.querySelector('[name=room]').value.trim(),
    note: tr.querySelector('[name=note]').value.trim(),
  }));
}

function drawSummary() {
  const cur = readRows();
  const pieces = [];
  for (const r of cur) {
    const name = r.piece || '(no bookcase)';
    const last = pieces.at(-1);
    if (last && last.name === name) last.codes.push(r.code); else pieces.push({ name, codes: [r.code], rooms: new Set() });
    if (r.room) pieces.at(-1).rooms.add(r.room);
  }
  const names = pieces.map(p => p.name);
  const split = names.filter((n, i) => names.indexOf(n) !== i);
  summary.replaceChildren(
    el('h2', {}, 'Bookcases this makes, in house order'),
    el('ol', { class: 'layout-summary' }, ...pieces.map(p => el('li', {}, el('b', {}, p.name), ` — ${p.codes.join(', ')}`, p.rooms.size ? el('span', { class: 'muted' }, ` · ${[...p.rooms].join(' / ')}`) : null)),
      el('li', {}, el('b', {}, 'Loose Books'), el('span', { class: 'muted' }, ' — always last'))),
    ...[split.length ? el('p', { class: 'small', style: { color: 'var(--bad)' } }, `“${[...new Set(split)].join('”, “')}” appears in two places. Its shelves will still be one bookcase; drag them next to each other to keep the order tidy.`) : null].filter(Boolean));
  const uniq = (k, fallback = []) => [...new Set([...fallback, ...cur.map(r => r[k]).filter(Boolean)])];
  datalists.replaceChildren(
    el('datalist', { id: 'pieces' }, ...uniq('piece').map(v => el('option', { value: v }))),
    el('datalist', { id: 'rooms' }, ...uniq('room', ['Bedroom', 'Living Room', 'Kitchen', 'Office', 'Hallway', 'Basement']).map(v => el('option', { value: v }))));
}

function draw() {
  tbody.replaceChildren(...rows.map(r => el('tr', { dataset: { code: r.code } },
    el('td', { class: 'handle', title: 'Drag to reorder' }, '⠿'),
    el('td', {}, el('b', {}, r.code)),
    el('td', { class: 'small muted' }, String(r.books)),
    el('td', {}, el('input', { name: 'piece', value: r.piece || '', list: 'pieces', placeholder: r.defaultPiece, oninput: drawSummary })),
    el('td', {}, el('input', { name: 'room', value: r.room || '', list: 'rooms', oninput: drawSummary })),
    el('td', {}, el('input', { name: 'note', value: r.note || '', placeholder: 'e.g. Dresser top' })))));
  drawSummary();
}

root.append(
  el('section', { class: 'panel stack' },
    el('p', { class: 'muted', style: { maxWidth: '80ch' } }, 'Every shelf code from your spreadsheet, in the order you’d walk round the house. Each shelf belongs to a bookcase (a piece of furniture) and a room. Shelves with the same bookcase name become one digital bookcase; give a shelf its own name — “Media Center”, “Side Table” — to make it a bookcase of its own. Drag rows to change the order; the home page, “The Whole House” and the reorganise planner all follow it.'),
    el('p', { class: 'small muted' }, 'Saving rebuilds the home bookcases from the shelf codes. Their looks and spine/cover choices are kept; if you rearranged books in the builder, use “Save as home locations” there first.'),
    el('table', { class: 'table layout-table' },
      el('thead', {}, el('tr', {}, el('th', {}), el('th', {}, 'Shelf'), el('th', {}, 'Books'), el('th', {}, 'Bookcase / furniture'), el('th', {}, 'Room'), el('th', {}, 'Note'))),
      tbody),
    datalists,
    el('div', { class: 'row' },
      el('button', { class: 'btn primary', onclick: guard(async () => {
        const r = await api('PUT', '/home-layout', { rows: readRows() });
        rows = r.rows; draw();
        toast(`Saved — ${r.shelves.length} home bookcases rebuilt`);
      }) }, 'Save & rebuild home bookcases'),
      el('button', { class: 'btn', onclick: () => { rows = rows.map(r => ({ ...r, piece: r.defaultPiece })); draw(); toast('Suggested bookcases filled in — press Save to use them'); } }, 'Use suggested bookcases'))),
  el('section', { class: 'panel' }, summary));
draw();
Sortable.create(tbody, { handle: '.handle', animation: 150, onEnd: drawSummary });
