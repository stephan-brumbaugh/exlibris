// Arrange mode for the main library, right on the page (as in ShelfHaven): drag books and whole shelves,
// add gaps, decorations, shelf ends and tags with the + beside any item, then Save or Cancel.
import Sortable from '/vendor/sortable.js';
import { el, renderItem, stackFlats, scaledBookcase, fillRows } from './shelf-render.js';
import { themeClasses, themeStyle } from './themes.js';

let seq = 0;
const key = () => `a${++seq}`;

export function startArrange({ host, tools, items, theme, shelfName, sortedItems, onExit }) {
  let list = items.map(it => ({ ...it, key: key() }));
  const selected = new Set();
  let lastClicked = null, dirty = false, sortable = null, rowsEl = null, fit = null;
  const t = { ...theme };
  const rowH = t.rowHeight;
  const mark = () => { dirty = true; status.textContent = 'Unsaved changes'; status.classList.add('dirty'); };
  window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ───────── toolbar ───────── */
  const status = el('span', { class: 'arr-status' }, 'Arranging — drag books and shelves; use + to add things');
  const startFrom = el('select', { 'aria-label': 'Start over from a sort', onchange: () => {
    const v = startFrom.value; startFrom.value = '';
    if (!v) return;
    if (!confirm('Replace your arrangement with this order? Decorations and gaps are kept at the end so you can drag them back.')) return;
    const extras = list.filter(i => i.kind === 'decor' || i.kind === 'space');
    list = sortedItems(v).map(it => ({ ...it, display: 'inherit', key: key() }));
    if (extras.length) list.push({ kind: 'break', key: key() }, { kind: 'label', text: 'Decorations to place', key: key() }, ...extras);
    selected.clear(); mark(); draw();
  } }, el('option', { value: '' }, 'Start over from…'),
    ...[['home', 'As shelved at home'], ['library', 'Library order'], ['author', 'By author'], ['title', 'By title'], ['series', 'By series']].map(([v, l]) => el('option', { value: v }, l)));
  const save = el('button', { class: 'btn-find', onclick: async () => {
    save.disabled = true;
    try {
      const r = await fetch('/admin/api/main/arrangement', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: list.map(serialise) }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
      dirty = false; location.href = '/?sort=arranged';
    } catch (e) { alert(`Could not save: ${e.message}`); save.disabled = false; }
  } }, 'Save');
  const cancel = el('button', { class: 'btn-find alt', onclick: () => { if (!dirty || confirm('Throw away your changes?')) { dirty = false; onExit(); } } }, 'Cancel');
  tools.replaceChildren(el('div', { class: 'tool-group' }, status), el('div', { class: 'tool-group' }, startFrom, cancel, save));

  const bar = el('div', { class: 'arr-bar', hidden: true });
  document.body.append(bar);

  /* ───────── drawing ───────── */
  function draw() {
    rowsEl = el('div', { class: 'bc-rows' });
    const root = el('section', { class: `${themeClasses(t)} arranging`, style: themeStyle(t) },
      el('header', { class: 'bc-crown' }, el('div', { class: 'bc-nameplate' }, shelfName)), rowsEl);
    const nodes = list.map(it => {
      const n = renderItem({ ...it, id: it.key }, { rowH, editable: true, spineStyle: t.spineStyle, spineFonts: t.spineFonts, evenHeights: t.evenHeights });
      if (selected.has(it.key)) n.classList.add('sel');
      if (it.kind !== 'break') n.append(el('button', { class: 'arr-plus', type: 'button', title: 'Add something after this', 'aria-label': 'Add after this', dataset: { after: it.key } }, '+'));
      return n;
    });
    rowsEl.append(...nodes);
    stackFlats(nodes, rowH);
    const sc = t.layout === 'fluid' ? null : scaledBookcase(root);
    host.replaceChildren(sc ? sc.sizer : root);
    fit = () => { const s = sc ? sc.fit() : 1; fillRows(rowsEl, rowH, 3, s); if (sc) sc.fit(); rowHandles(); };
    fit();
    sortable?.destroy();
    sortable = Sortable.create(rowsEl, {
      animation: 150, draggable: '[data-item-id]', ghostClass: 'sortable-ghost', filter: '.arr-plus, .arr-row', preventOnFilter: false,
      onEnd: e => {
        const order = [...rowsEl.querySelectorAll(':scope > [data-item-id]')].map(n => n.dataset.itemId);
        const byKey = new Map(list.map(i => [i.key, i]));
        let next = order.map(k => byKey.get(k)).filter(Boolean);
        const moved = e.item.dataset.itemId;
        if (selected.has(moved) && selected.size > 1) { // the rest of the selection comes along, in order
          const group = list.filter(i => selected.has(i.key));
          next = next.filter(i => !selected.has(i.key) || i.key === moved);
          next.splice(next.findIndex(i => i.key === moved), 1, ...group);
        }
        if (next.map(i => i.key).join() !== list.map(i => i.key).join()) { list = next; mark(); }
        draw();
      },
    });
    drawBar();
  }

  /** Which items make up each shelf, from the laid-out page (shelves are never stored, only shelf ends). */
  function shelfRows() {
    const rows = [];
    for (const n of rowsEl.querySelectorAll(':scope > [data-item-id]')) {
      if (n.classList.contains('break')) continue;
      const r = Math.round(n.offsetTop / rowH);
      (rows[r] ||= []).push(n.dataset.itemId);
    }
    return rows.map((keys, r) => keys && { r, keys }).filter(Boolean);
  }

  function rowHandles() {
    rowsEl.querySelectorAll(':scope > .arr-row').forEach(n => n.remove());
    const rows = shelfRows();
    rows.forEach((row, i) => {
      rowsEl.append(el('div', { class: 'arr-row', style: { top: `${row.r * rowH + rowH / 2 - 40}px` } },
        el('button', { type: 'button', title: 'Select this whole shelf (then drag any book on it)', onclick: () => { selected.clear(); row.keys.forEach(k => selected.add(k)); draw(); } }, '⠿'),
        el('button', { type: 'button', title: 'Move this shelf up', disabled: i === 0, onclick: () => moveRow(rows, i, -1) }, '↑'),
        el('button', { type: 'button', title: 'Move this shelf down', disabled: i === rows.length - 1, onclick: () => moveRow(rows, i, 1) }, '↓')));
    });
  }

  /** Move a whole shelf past its neighbour. The moved block is fenced with shelf ends so it stays a shelf. */
  function moveRow(rows, i, dir) {
    const idx = k => list.findIndex(x => x.key === k);
    const span = row => [Math.min(...row.keys.map(idx)), Math.max(...row.keys.map(idx))];
    const [from, to] = span(rows[i]);
    const block = list.slice(from, to + 1);
    const rest = [...list.slice(0, from), ...list.slice(to + 1)];
    const other = rows[i + dir];
    let at;
    if (dir < 0) at = rest.findIndex(x => x.key === other.keys[0]);
    else { const lastKey = other.keys.at(-1); at = rest.findIndex(x => x.key === lastKey) + 1; if (rest[at]?.kind === 'break') at++; }
    rest.splice(at, 0, { kind: 'break', key: key() }, ...block, { kind: 'break', key: key() });
    list = tidyBreaks(rest);
    selected.clear(); block.forEach(b => selected.add(b.key));
    mark(); draw();
  }
  const tidyBreaks = l => l.filter((x, i, a) => !(x.kind === 'break' && (i === 0 || i === a.length - 1 || a[i - 1].kind === 'break')));

  /* ───────── selection & the edit bar ───────── */
  rowsEl = null;
  host.addEventListener('click', e => {
    if (e.target.closest('.arr-row')) return;
    const plus = e.target.closest('.arr-plus');
    if (plus) { e.preventDefault(); e.stopPropagation(); insertMenu(plus.dataset.after, plus); return; }
    const n = e.target.closest('[data-item-id]');
    if (!n) return;
    e.preventDefault();
    const k = n.dataset.itemId;
    if (e.shiftKey && lastClicked) {
      const a = list.findIndex(i => i.key === lastClicked), b = list.findIndex(i => i.key === k);
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) selected.add(list[i].key);
    } else if (e.metaKey || e.ctrlKey) { selected.has(k) ? selected.delete(k) : selected.add(k); }
    else { selected.clear(); selected.add(k); }
    lastClicked = k;
    draw();
  });

  function setOn(pred, patch) { list.forEach(i => { if (selected.has(i.key) && pred(i)) Object.assign(i, patch); }); mark(); draw(); }
  function removeSelected() {
    const books = list.filter(i => selected.has(i.key) && i.kind === 'book').length;
    list = tidyBreaks(list.filter(i => !selected.has(i.key) || i.kind === 'book'));
    selected.clear(); mark(); draw();
    if (books) toast('Books stay in your library — drag them anywhere instead');
  }
  function drawBar() {
    const sel = list.filter(i => selected.has(i.key));
    bar.hidden = !sel.length;
    if (!sel.length) return;
    const b = (label, fn, cls = '') => el('button', { type: 'button', class: cls, onclick: fn }, label);
    const parts = [el('b', {}, sel.length === 1 ? describe(sel[0]) : `${sel.length} selected`)];
    if (sel.some(i => i.kind === 'book')) {
      parts.push(el('span', { class: 'arr-seg' }, ...[['inherit', 'Default'], ['spine', 'Spine'], ['cover', 'Cover'], ['flat', 'Lying flat']].map(([v, l]) =>
        b(l, () => setOn(i => i.kind === 'book', { display: v }), sel.every(i => i.kind !== 'book' || (i.display || 'inherit') === v) ? 'on' : ''))));
    }
    if (sel.length === 1) {
      const it = sel[0];
      if (it.kind === 'space') parts.push(el('label', {}, 'Width ', el('input', { type: 'range', min: 4, max: 400, value: it.width || 40, oninput: e => { it.width = Number(e.target.value); mark(); draw(); } })));
      if (it.kind === 'decor') {
        parts.push(el('span', { class: 'arr-seg' }, ...[['s', 'S'], ['m', 'M'], ['l', 'L'], ['xl', 'XL']].map(([v, l]) => b(l, () => { it.size = v; mark(); draw(); }, (it.size || 'm') === v ? 'on' : ''))));
        parts.push(el('label', {}, 'Hang higher ', el('input', { type: 'range', min: 0, max: 100, value: it.raise || 0, oninput: e => { it.raise = Number(e.target.value); mark(); draw(); } })));
        parts.push(el('input', { placeholder: 'Caption (optional)', value: it.text || '', onchange: e => { it.text = e.target.value; mark(); draw(); } }));
      }
      if (it.kind === 'label') {
        parts.push(el('input', { value: it.text || '', 'aria-label': 'Tag text', onchange: e => { it.text = e.target.value; mark(); draw(); } }));
        parts.push(el('span', { class: 'arr-seg' }, b('On the shelf edge', () => { it.size = 'plaque'; mark(); draw(); }, (it.size || 'plaque') === 'plaque' ? 'on' : ''),
          b('Standing sign', () => { it.size = 'sign'; mark(); draw(); }, it.size === 'sign' ? 'on' : '')));
      }
    }
    if (sel.some(i => i.kind !== 'book')) parts.push(b('Remove', removeSelected, 'danger'));
    parts.push(b('Add after…', e => insertMenu(sel.at(-1).key, e.currentTarget)), b('Done', () => { selected.clear(); draw(); }));
    bar.replaceChildren(...parts);
  }
  const describe = i => i.kind === 'book' ? i.book.title : { decor: 'Decoration', space: 'Gap', label: 'Tag', break: 'Shelf end' }[i.kind] || i.kind;

  /* ───────── adding things ───────── */
  let menu = null;
  function insertMenu(afterKey, anchor) {
    menu?.remove();
    const add = it => { menu?.remove(); const at = list.findIndex(i => i.key === afterKey) + 1; const n = { ...it, key: key() }; list.splice(at, 0, n); selected.clear(); selected.add(n.key); mark(); draw(); };
    menu = el('div', { class: 'arr-menu', role: 'menu' },
      el('button', { type: 'button', onclick: () => add({ kind: 'space', width: 40 }) }, '↔ Gap'),
      el('button', { type: 'button', onclick: () => { menu.remove(); pickDecoration(m => add({ kind: 'decor', media_id: m.id, media: { id: m.id, url: m.url }, size: 'm', raise: 0 })); } }, '🪴 Decoration…'),
      el('button', { type: 'button', onclick: () => add({ kind: 'break' }) }, '↵ Shelf ends here'),
      el('button', { type: 'button', onclick: () => { const text = prompt('Tag text (shown on the front of the shelf)'); if (text) add({ kind: 'label', text, size: 'plaque' }); } }, '🏷 Tag…'),
      el('button', { type: 'button', onclick: () => add({ kind: 'break', size: 'row' }) }, '▭ Empty shelf'));
    document.body.append(menu);
    const r = anchor.getBoundingClientRect();
    menu.style.left = `${Math.min(window.innerWidth - 200, r.left)}px`;
    menu.style.top = `${r.bottom + 6 + window.scrollY}px`;
    setTimeout(() => document.addEventListener('click', function off(e) { if (!menu?.contains(e.target)) { menu?.remove(); document.removeEventListener('click', off); } }), 0);
  }

  async function pickDecoration(onPick) {
    const load = async () => (await fetch('/admin/api/media')).json();
    let media = await load();
    const grid = el('div', { class: 'arr-media' });
    const drawGrid = () => grid.replaceChildren(...media.map(m => el('button', { type: 'button', class: 'arr-media-tile', title: m.original_name || '', onclick: () => { dlg.close(); onPick(m); } }, el('img', { src: m.url, alt: '' }))),
      ...(media.length ? [] : [el('p', {}, 'No decorations yet — upload some pictures or animated GIFs.')]));
    const up = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/gif,image/webp,image/svg+xml', multiple: true, onchange: async () => {
      const fd = new FormData(); [...up.files].forEach(f => fd.append('files', f));
      await fetch('/admin/api/media', { method: 'POST', body: fd }); media = await load(); drawGrid();
    } });
    const builtin = el('button', { type: 'button', class: 'btn-find alt', onclick: async () => { await fetch('/admin/api/media/builtin', { method: 'POST' }); media = await load(); drawGrid(); } }, 'Add the built-in ones');
    const dlg = el('dialog', { class: 'arr-dialog' }, el('h2', {}, 'Choose a decoration'),
      el('div', { class: 'tool-group' }, el('label', { class: 'btn-find alt' }, 'Upload pictures or GIFs', up), builtin), grid,
      el('div', { class: 'tool-group', style: { justifyContent: 'flex-end' } }, el('button', { type: 'button', class: 'btn-find alt', onclick: () => dlg.close() }, 'Cancel')));
    up.hidden = true;
    drawGrid();
    document.body.append(dlg); dlg.showModal(); dlg.addEventListener('close', () => dlg.remove());
  }

  document.addEventListener('keydown', e => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || !selected.size) return;
    if (e.key === 'Escape') { selected.clear(); draw(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSelected(); }
    else if (!e.metaKey && !e.ctrlKey && ['s', 'c', 'f'].includes(e.key.toLowerCase())) setOn(i => i.kind === 'book', { display: { s: 'spine', c: 'cover', f: 'flat' }[e.key.toLowerCase()] });
  });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => fit?.(), 150); });

  function toast(msg) { const n = el('div', { class: 'arr-toast' }, msg); document.body.append(n); setTimeout(() => n.remove(), 2600); }
  draw();
}

function serialise(i) {
  return { kind: i.kind, book_id: i.book_id, media_id: i.media_id, display: i.display, size: i.size, text: i.text, link: i.link, width: i.width, raise: i.raise };
}
