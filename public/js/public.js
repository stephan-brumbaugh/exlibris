import { currentOccasion, decorate as decorateCase, fallingEffect } from './seasonal.js';
import { el, renderShelf, renderItem, fillRows, generatedCover, fmtIndex, surname, scaledBookcase } from './shelf-render.js';
import { themeStyle, themeClasses } from './themes.js';

const data = JSON.parse(document.getElementById('page-data').textContent);
const SEASONAL = data.site?.seasonal || {};
const OCCASION = currentOccasion(SEASONAL);

function fmtSize(n) {
  if (!n) return '';
  const u = ['B', 'KB', 'MB', 'GB']; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(n < 10 && i ? 1 : 0)} ${u[i]}`;
}

/* ───────────── Bookcase ───────────── */
export function bookcase({ shelf, theme, items, viewOverride = null, rowH = null, crown = true }) {
  // Small previews (home page) always flow to fit; full bookcases keep their arrangement and scale instead.
  const t = { ...theme, ...(rowH ? { rowHeight: rowH, layout: 'fluid' } : {}) };
  const fixed = t.layout !== 'fluid';
  // Phones, flowing layout only: shorter shelves so more than a handful of spines fit across.
  if (!rowH && !fixed && window.innerWidth < 640) t.rowHeight = Math.max(150, Math.round((t.rowHeight || 250) * 0.72));
  const rows = el('div', { class: 'bc-rows' });
  const root = el('section', { class: themeClasses(t), style: themeStyle(t), 'aria-label': shelf.name },
    crown ? el('header', { class: 'bc-crown' }, el('div', { class: 'bc-nameplate' }, shelf.name), shelf.description ? el('p', { class: 'bc-desc' }, shelf.description) : null) : null,
    rows);
  renderShelf(rows, items, { shelfDisplay: shelf.display, viewOverride, rowH: t.rowHeight, spineStyle: t.spineStyle, spineFonts: t.spineFonts, evenHeights: t.evenHeights, variety: t.variety && !viewOverride });
  const decorate = () => decorateCase(rows, { theme: t, occasion: OCCASION, cfg: SEASONAL, rowH: t.rowHeight, seed: shelf.slug || shelf.name, small: !!rowH });
  if (!fixed) return { root, rows, rowH: t.rowHeight, fit: () => 1, decorate };
  const sc = scaledBookcase(root);
  return { root: sc.sizer, rows, rowH: t.rowHeight, fit: sc.fit, decorate };
}

/* ───────────── Spine tooltip ───────────── */
let tip;
function setupTooltip(container, books) {
  if (matchMedia('(hover: none)').matches) return;
  tip = tip || document.body.appendChild(el('div', { class: 'spine-tip', role: 'presentation' }));
  container.addEventListener('mouseover', e => {
    const a = e.target.closest('.item.book.is-spine, .item.book.is-flat');
    if (!a) return;
    const b = books.get(Number(a.dataset.bookId));
    if (!b) return;
    a.removeAttribute('title');
    tip.replaceChildren(
      b.cover ? el('img', { src: b.cover, alt: '' }) : generatedCover(b),
      el('div', {}, el('div', { class: 'tt-title' }, b.title), el('div', { class: 'tt-meta' }, [b.authors, b.series ? `${b.series}${b.series_index ? ' #' + fmtIndex(b.series_index) : ''}` : null].filter(Boolean).join(' · '))));
    const r = a.getBoundingClientRect();
    const tw = 300;
    tip.style.left = `${Math.min(window.innerWidth - tw - 8, Math.max(8, r.left + r.width / 2 - 60))}px`;
    tip.style.top = `${Math.max(8, r.top - 104)}px`;
    tip.classList.add('show');
  });
  container.addEventListener('mouseout', e => { if (e.target.closest('.item.book')) tip.classList.remove('show'); });
  window.addEventListener('scroll', () => tip.classList.remove('show'), { passive: true });
}

/* ───────────── Book detail ───────────── */
/** Which copies you own — the same card appears from a home bookcase or a digital one. */
function ownedBadges(b) {
  const print = !!b.location || ['Hardback', 'Paperback', 'Other'].includes(b.binding);
  const digital = (b.files || []).length > 0 || b.digitalCount > 0;
  const audio = (b.links || []).some(l => ['abs', 'plex', 'audible'].includes(l.kind));
  const tags = [print && `Print copy at home${b.binding && b.binding !== 'Other' ? ` (${b.binding.toLowerCase()})` : ''}`, digital && 'Digital copy', audio && 'Audiobook'].filter(Boolean);
  return tags.length ? el('p', { class: 'bk-owned' }, ...tags.map(t => el('span', {}, t))) : null;
}

const SKILL_NOTE = 'Skill levels marked * are guesses from the title. “p.” is the page printed in the publication; “PDF p.” is the page in the file.';
export function pageRef(t) {
  const bits = [];
  if (t.printed) bits.push(`p. ${t.printed}`);
  if (t.pdf) bits.push(`PDF p. ${t.pdf}`);
  if (!bits.length && t.contentsPdf) bits.push(`listed on contents, PDF p. ${t.contentsPdf}`);
  return bits.join(' · ');
}
export function skillBadge(t) {
  if (!t.skill) return null;
  return el('span', { class: `skill sk-${t.skill.toLowerCase()}`, title: t.estimated ? 'Estimated from the title — not checked' : 'From the catalogue' }, t.skill + (t.estimated ? '*' : ''));
}

/** The publication's contents list, with a filter. Regular columns (Letters, Q&A…) are hidden unless asked for. */
function contentsList(b, focus) {
  const topics = b.topics || [];
  if (!topics.length) return null;
  const showCols = el('input', { type: 'checkbox' });
  const filter = el('input', { type: 'search', placeholder: 'Filter this contents list', class: 'fc-filter' });
  const list = el('ol', { class: 'fc-list' });
  const draw = () => {
    const q = filter.value.trim().toLowerCase();
    list.replaceChildren(...topics.filter(t => (showCols.checked || t.kind !== 'column' || t.id === focus) && (!q || t.topic.toLowerCase().includes(q)))
      .map(t => el('li', { class: `${t.kind === 'column' ? 'is-col' : ''}${t.id === focus ? ' focus' : ''}` },
        el('span', { class: 'fc-topic' }, t.topic), el('span', { class: 'fc-right' }, skillBadge(t), el('span', { class: 'pg' }, pageRef(t))))));
    if (!list.children.length) list.append(el('li', { class: 'empty' }, 'No entries match.'));
  };
  showCols.addEventListener('change', draw);
  filter.addEventListener('input', draw);
  draw();
  if (focus) requestAnimationFrame(() => list.querySelector('.focus')?.scrollIntoView({ block: 'center' }));
  const cols = topics.filter(t => t.kind === 'column').length;
  return el('section', { class: 'bk-contents' },
    el('h3', {}, `Contents · ${topics.length} entr${topics.length === 1 ? 'y' : 'ies'}`),
    el('div', { class: 'fc-tools' }, filter, cols ? el('label', { class: 'fc-cols' }, showCols, ` Show regular columns (${cols})`) : null),
    list, el('p', { class: 'fine' }, SKILL_NOTE));
}

function bookCard(b, { modal = false, focus = null } = {}) {
  const searchLink = (q, label) => el('a', { href: `/search?q=${encodeURIComponent(q)}` }, label || q);
  const authors = (b.authors || '').split(/\s*;\s*/).filter(Boolean);
  const actions = el('div', { class: 'bk-actions' });
  const files = [...(b.files || [])].sort((x, y) => ['epub', 'pdf'].indexOf(y.format) - ['epub', 'pdf'].indexOf(x.format));
  files.forEach((f, i) => {
    actions.append(el('a', { class: `btn-pub${i === 0 ? ' primary' : ''}`, href: `/files/${f.id}/download`, download: '' },
      `Download ${f.format.toUpperCase()}`, el('small', {}, fmtSize(f.size))));
    if (f.format === 'pdf') actions.append(el('a', { class: 'btn-pub', href: `/files/${f.id}/read`, target: '_blank', rel: 'noopener' }, 'Read PDF in browser'));
  });
  for (const l of b.links || []) actions.append(el('a', { class: `btn-pub ${l.kind}${l.kind === 'drive' && !files.length ? ' primary' : ''}`, href: l.url, target: '_blank', rel: 'noopener' }, `${['abs', 'plex', 'audible'].includes(l.kind) ? '▶ ' : ''}${l.label}${l.kind.startsWith('drive') ? ' ↗' : ''}`));

  const where = b.location ? el('div', { class: 'bk-where' }, '📍 On the shelf at home: ',
    el('strong', {}, [b.room, `Shelf ${b.location}`].filter(Boolean).join(' · ')),
    b.location_position ? ` — book ${b.location_position} from the left` : '', b.binding ? ` (${b.binding.toLowerCase()})` : '',
    b.copies?.length > 1 ? el('div', { class: 'bk-copies' }, `You have ${b.copies.length} copies of this edition: `,
      ...b.copies.flatMap((c, i) => [i ? '; ' : '', c.location ? `shelf ${c.location}${c.position ? ` #${c.position}` : ''}` : 'no shelf yet'])) : null) : null;

  const desc = b.description ? el('div', { class: 'bk-desc' }, b.description) : null;
  let more = null;
  if (desc && b.description.length > 700) {
    desc.classList.add('clamped');
    more = el('button', { class: 'bk-more', type: 'button', onclick: () => { desc.classList.remove('clamped'); more.remove(); } }, 'Read more');
  }
  const facts = [['Published', b.published], ['Publisher', b.publisher], ['Pages', b.pages], ['ISBN', b.isbn], ['Format', b.binding], ['Language', b.language]]
    .filter(([, v]) => v);
  const card = el('article', { class: 'book-card', role: modal ? 'dialog' : null, 'aria-modal': modal ? 'true' : null, 'aria-labelledby': 'bk-title' },
    modal ? el('button', { class: 'bk-close', type: 'button', 'aria-label': 'Close', onclick: closeModal }, '×') : null,
    el('div', { class: 'bk-cover' }, b.cover ? el('img', { src: b.cover, alt: `Cover of ${b.title}` }) : generatedCover(b)),
    el('div', { class: 'bk-body' },
      el('h2', { id: 'bk-title' }, b.title),
      b.subtitle ? el('p', { class: 'bk-sub' }, b.subtitle) : null,
      authors.length ? el('p', { class: 'bk-author' }, 'by ', ...authors.flatMap((a, i) => [i ? ', ' : '', searchLink(a)])) : null,
      b.series ? el('p', { class: 'bk-series' }, b.series_index ? `Book ${fmtIndex(b.series_index)} of ` : 'Part of ', searchLink(b.series)) : null,
      ownedBadges(b),
      actions.childElementCount ? actions : null,
      where,
      desc, more,
      facts.length ? el('dl', { class: 'bk-facts' }, ...facts.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, String(v))])) : null,
      b.tags?.length ? el('div', { class: 'bk-tags' }, ...b.tags.map(t => searchLink(t))) : null,
      b.shelves?.length ? el('p', { class: 'bk-shelves' }, 'On shelves: ', ...b.shelves.flatMap((s, i) => [i ? ', ' : '', el('a', { href: `/shelf/${s.slug}` }, s.name)])) : null,
      contentsList(b, focus),
    ));
  return card;
}

let modalEl = null, returnFocus = null, pushed = false;
let bookOrder = [];            // the order books appear on the current page, for Previous / Next
export function setBookOrder(ids) { bookOrder = ids; }

function navFor(id) {
  const i = bookOrder.indexOf(id);
  if (i < 0 || bookOrder.length < 2) return null;
  return { prev: i > 0 ? bookOrder[i - 1] : null, next: i < bookOrder.length - 1 ? bookOrder[i + 1] : null, pos: i + 1, total: bookOrder.length };
}

export async function openBook(id, push = true, focus = null) {
  try {
    const res = await fetch(`/api/books/${id}`);
    if (!res.ok) throw new Error();
    const b = await res.json();
    const wasOpen = !!modalEl;
    if (modalEl) { modalEl.remove(); modalEl = null; }
    if (!wasOpen) returnFocus = document.activeElement;
    const nav = navFor(id);
    const card = bookCard(b, { modal: true, focus });
    if (nav) {
      const go = to => () => { if (to) openBook(to, 'replace'); };
      card.append(el('div', { class: 'bk-nav' },
        el('button', { type: 'button', class: 'bk-prev', disabled: !nav.prev, onclick: go(nav.prev), 'aria-label': 'Previous book' }, '‹ Previous'),
        el('span', {}, `${nav.pos} of ${nav.total}`),
        el('button', { type: 'button', class: 'bk-next', disabled: !nav.next, onclick: go(nav.next), 'aria-label': 'Next book' }, 'Next ›')));
    }
    modalEl = el('div', { class: 'modal-backdrop', onclick: e => { if (e.target === modalEl) closeModal(); } }, card);
    modalEl.dataset.bookId = id;
    document.body.append(modalEl);
    document.body.style.overflow = 'hidden';
    modalEl.querySelector('.bk-close').focus();
    if (push === 'replace') history.replaceState({ book: id }, '', `/book/${id}`);
    else if (push) { history.pushState({ book: id }, '', `/book/${id}`); pushed = true; }
    document.title = `${b.title} · ${data.site.title}`;
    // Keep the shelf in step with the card, so closing it lands on the book you were last looking at.
    document.querySelector(`.item.book[data-book-id="${id}"]`)?.scrollIntoView({ block: 'center' });
  } catch { location.href = `/book/${id}`; }
}
function closeModal(pop = true) {
  if (!modalEl) return;
  modalEl.remove(); modalEl = null; document.body.style.overflow = '';
  if (pop && pushed) { pushed = false; history.back(); }
  returnFocus?.focus?.();
}
const baseTitle = document.title;
window.addEventListener('popstate', () => { if (modalEl) { pushed = false; closeModal(false); document.title = baseTitle; } });
document.addEventListener('keydown', e => {
  if (lightboxEl && e.key === 'Escape') { lightboxEl.remove(); lightboxEl = null; return; }
  if (!modalEl) return;
  if (e.key === 'Escape') { closeModal(); return; }
  const nav = navFor(Number(modalEl.dataset.bookId));
  if (nav && e.key === 'ArrowRight' && nav.next) openBook(nav.next, 'replace');
  if (nav && e.key === 'ArrowLeft' && nav.prev) openBook(nav.prev, 'replace');
});

/* Full-size view of a decoration */
let lightboxEl = null;
function showPicture(src, alt) {
  lightboxEl?.remove();
  lightboxEl = el('div', { class: 'lightbox', role: 'dialog', 'aria-label': alt || 'Picture', onclick: () => { lightboxEl.remove(); lightboxEl = null; } },
    el('img', { src, alt: alt || '' }), el('button', { type: 'button', 'aria-label': 'Close' }, '×'));
  document.body.append(lightboxEl);
}

function interceptBookLinks(container) {
  container.addEventListener('click', e => {
    const pic = e.target.closest('.decor[data-media]');
    if (pic) { showPicture(pic.dataset.media, pic.querySelector('img')?.alt); return; }
    const a = e.target.closest('a.item.book');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    tip?.classList.remove('show');
    openBook(Number(a.dataset.bookId));
  });
  container.addEventListener('keydown', e => {
    const pic = e.target.closest?.('.decor[data-media]');
    if (pic && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); showPicture(pic.dataset.media, pic.querySelector('img')?.alt); }
  });
}

/* ───────────── Pages ───────────── */
function shelfPage() {
  const tools = document.getElementById('tools');
  const host = document.getElementById('bookcase');
  const books = new Map(data.items.filter(i => i.kind === 'book').map(i => [i.book.id, i.book]));
  const params = new URLSearchParams(location.search);
  let view = params.get('view') || 'arranged';
  let current;
  const draw = () => {
    current = bookcase({ shelf: data.shelf, theme: data.theme, items: data.items, viewOverride: view === 'arranged' ? null : view });
    host.replaceChildren(current.root);
    const s1 = current.fit();
    fillRows(current.rows, current.rowH, 3, s1);
    current.fit();
    current.decorate();
    applyFilter();
    setBookOrder([...current.rows.querySelectorAll('.item.book')].map(n => Number(n.dataset.bookId)));
  };
  const viewBtns = [['arranged', 'As arranged'], ['spine', 'Spines'], ['cover', 'Covers']].map(([v, label]) =>
    el('button', { type: 'button', 'aria-pressed': String(view === v), onclick: () => {
      view = v; viewBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
      const u = new URL(location.href); v === 'arranged' ? u.searchParams.delete('view') : u.searchParams.set('view', v); history.replaceState(null, '', u);
      draw();
    }, dataset: { v } }, label));
  const filter = el('input', { type: 'search', placeholder: 'Find on this shelf…', 'aria-label': 'Find on this shelf (Enter opens the first match)', oninput: () => applyFilter(),
    onkeydown: e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const first = current.rows.querySelector('.item.book:not(.dim)');
      if (first && filter.value.trim()) { first.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => openBook(Number(first.dataset.bookId)), 350); }
    } });
  const note = el('span', { class: 'count-note' }, `${books.size} book${books.size === 1 ? '' : 's'}`);
  function applyFilter() {
    const q = filter.value.trim().toLowerCase();
    let hits = 0, first = null;
    current.rows.querySelectorAll('.item.book').forEach(n => {
      const b = books.get(Number(n.dataset.bookId));
      const hit = !q || `${b.title} ${b.authors || ''} ${b.series || ''}`.toLowerCase().includes(q);
      n.classList.toggle('dim', !hit);
      if (hit) { hits++; first = first || n; }
    });
    note.textContent = q ? `${hits} match${hits === 1 ? '' : 'es'}` : `${books.size} book${books.size === 1 ? '' : 's'}`;
    if (q && first) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  const jump = data.shelves?.length > 1 ? el('select', { 'aria-label': 'Go to another shelf', onchange: e => { location.href = `/shelf/${e.target.value}`; } },
    ...data.shelves.map(s => el('option', { value: s.slug, selected: s.slug === data.shelf.slug }, s.name))) : null;
  tools.append(
    el('div', { class: 'tool-group' }, data.page === 'search' ? null : el('div', { class: 'seg', role: 'group', 'aria-label': 'Show books as' }, ...viewBtns), note),
    el('div', { class: 'tool-group' }, data.page === 'search' ? null : filter, jump));
  draw();
  interceptBookLinks(host);
  setupTooltip(host, books);
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { const sc = current.fit(); fillRows(current.rows, current.rowH, 3, sc); current.fit(); current.decorate(); }, 150); });
  if (data.page === 'shelf') fallingEffect(OCCASION, SEASONAL);
}

/** Switch between the bookcases as they stand at home and the generated Library order. */
function viewSwitch(current) {
  return el('nav', { class: 'seg view-switch', 'aria-label': 'How to show the library' },
    el('a', { href: '/', 'aria-current': current === 'home' ? 'page' : null }, 'As shelved at home'),
    el('a', { href: '/library', 'aria-current': current === 'library' ? 'page' : null }, 'Library order'));
}

function libraryPage() {
  const host = document.getElementById('library');
  const tools = document.getElementById('tools');
  const cases = data.cases || [];
  const all = new Map();
  for (const c of cases) for (const i of c.items) if (i.kind === 'book') all.set(i.book.id, i.book);
  const total = cases.reduce((n, c) => n + c.total, 0), copies = cases.reduce((n, c) => n + c.copies, 0);
  tools.append(el('div', { class: 'tool-group' }, viewSwitch('library'),
    el('span', { class: 'count-note' }, `${total} titles${copies > total ? ` (${copies} books — copies of the same edition are shown once)` : ''}`)),
    el('div', { class: 'tool-group' }, ...cases.map(c => el('a', { class: 'jump', href: `#${c.shelf.slug}` }, c.shelf.name))));
  const built = [];
  for (const c of cases) {
    const bc = bookcase({ shelf: c.shelf, theme: c.theme, items: c.items });
    built.push(bc);
    host.append(el('section', { id: c.shelf.slug, class: 'library-case' }, bc.root));
  }
  const fit = () => built.forEach(bc => { const s = bc.fit(); fillRows(bc.rows, bc.rowH, 1, s); bc.fit(); bc.decorate(); });
  fit();
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(fit, 150); });
  setupTooltip(host, all);
  interceptBookLinks(host);
  setBookOrder([...host.querySelectorAll('.item.book')].map(n => Number(n.dataset.bookId)));
  fallingEffect(OCCASION, SEASONAL);
}

/* ───────────── The main library: one big bookcase ───────────── */
const SORTS = [['arranged', 'As I arranged them'], ['home', 'As shelved at home'], ['library', 'Library order'], ['author', 'By author'], ['title', 'By title'], ['series', 'By series']];
const titleKey = t => String(t || '').toLowerCase().replace(/^(the|a|an)\s+/, '');
const authorKey = b => `${surname(b.authors).toLowerCase() || '~'}|${String(b.authors || '').toLowerCase()}`;

function mainPage() {
  const books = new Map(data.books.map(b => [b.id, b]));
  const host = document.getElementById('bookcase');
  const tools = document.getElementById('tools');
  const params = new URLSearchParams(location.search);
  let sort = SORTS.some(([v]) => v === params.get('sort')) ? params.get('sort') : 'arranged';
  let view = ['spine', 'cover'].includes(params.get('view')) ? params.get('view') : 'placed';
  let current;

  /** The items (books, tags, shelf ends, gaps, decorations) for a sort, with each book filled in. */
  function sortedItems(which) {
    const withBook = it => (it.kind !== 'book' ? it : books.has(it.book_id) ? { ...it, book: books.get(it.book_id) } : null);
    if (data.views[which]) return data.views[which].map(withBook).filter(Boolean);
    const all = [...books.values()];
    const out = [];
    const letterTags = (list, keyOf) => { let last = null; for (const b of list) { const l = (keyOf(b)[0] || '#').toUpperCase(); if (l !== last) { out.push({ kind: 'label', text: /[A-Z]/.test(l) ? l : '#' }); last = l; } out.push({ kind: 'book', book_id: b.id, book: b }); } };
    if (which === 'title') letterTags(all.sort((a, b) => titleKey(a.title).localeCompare(titleKey(b.title))), b => titleKey(b.title));
    else if (which === 'author') letterTags(all.sort((a, b) => authorKey(a).localeCompare(authorKey(b)) || String(a.series || '').localeCompare(String(b.series || '')) || (a.series_index ?? 0) - (b.series_index ?? 0) || titleKey(a.title).localeCompare(titleKey(b.title))), b => authorKey(b));
    else if (which === 'series') {
      const inSeries = all.filter(b => b.series).sort((a, b) => titleKey(a.series).localeCompare(titleKey(b.series)) || (a.series_index ?? 1e9) - (b.series_index ?? 1e9));
      let last = null;
      for (const b of inSeries) { if (b.series !== last) { out.push({ kind: 'label', text: b.series }); last = b.series; } out.push({ kind: 'book', book_id: b.id, book: b }); }
      const rest = all.filter(b => !b.series).sort((a, b) => authorKey(a).localeCompare(authorKey(b)));
      if (rest.length) { out.push({ kind: 'break' }, { kind: 'label', text: 'Not in a series' }); rest.forEach(b => out.push({ kind: 'book', book_id: b.id, book: b })); }
    }
    return out;
  }

  const sortSel = el('select', { 'aria-label': 'Order', onchange: () => { sort = sortSel.value; remember(); draw(); } }, ...SORTS.map(([v, l]) => el('option', { value: v, selected: v === sort }, l)));
  const viewBtns = [['placed', 'As placed'], ['spine', 'Spines'], ['cover', 'Covers']].map(([v, label]) =>
    el('button', { type: 'button', 'aria-pressed': String(view === v), dataset: { v }, onclick: () => { view = v; viewBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v))); remember(); draw(); } }, label));
  const note = el('span', { class: 'count-note' });
  const find = el('input', { type: 'search', placeholder: 'Find on the shelves…', 'aria-label': 'Find a book on the shelves (Enter opens the first match)', oninput: () => applyFind(),
    onkeydown: e => { if (e.key !== 'Enter') return; e.preventDefault(); const first = current?.rows.querySelector('.item.book:not(.dim)'); if (first && find.value.trim()) { first.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => openBook(Number(first.dataset.bookId)), 350); } } });
  const arrange = data.authed ? el('button', { class: 'btn-find', type: 'button', title: 'Drag books and shelves, add gaps, decorations and tags', onclick: async () => {
    sort = 'arranged'; view = 'placed'; remember();
    const { startArrange } = await import('./arrange.js');
    tip?.classList.remove('show');
    startArrange({ host, tools, items: sortedItems('arranged'), theme: data.theme, shelfName: data.site.title || 'My Library', sortedItems, onExit: () => location.reload() });
  } }, '✋ Arrange') : null;
  tools.append(el('div', { class: 'tool-group' }, el('label', { class: 'sort-label' }, 'Order ', sortSel), el('div', { class: 'seg', role: 'group', 'aria-label': 'Show books as' }, ...viewBtns), note),
    el('div', { class: 'tool-group' }, find, arrange));

  function remember() {
    const u = new URL(location.href);
    sort === 'arranged' ? u.searchParams.delete('sort') : u.searchParams.set('sort', sort);
    view === 'placed' ? u.searchParams.delete('view') : u.searchParams.set('view', view);
    history.replaceState(null, '', u);
  }
  function applyFind() {
    const q = find.value.trim().toLowerCase();
    let hits = 0, first = null;
    current.rows.querySelectorAll('.item.book').forEach(n => {
      const b = books.get(Number(n.dataset.bookId));
      const hit = !q || `${b.title} ${b.authors || ''} ${b.series || ''}`.toLowerCase().includes(q);
      n.classList.toggle('dim', !hit);
      if (hit) { hits++; first = first || n; }
    });
    const titles = current.rows.querySelectorAll('.item.book').length;
    note.textContent = q ? `${hits} match${hits === 1 ? '' : 'es'}` : `${titles} books`;
    if (q && first) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function draw() {
    const items = sortedItems(sort).map((it, i) => ({ ...it, id: `${sort}-${i}` }));
    current = bookcase({ shelf: { name: data.site.title || 'My Library', display: 'mixed', slug: 'main' }, theme: data.theme, items, viewOverride: view === 'placed' ? null : view });
    host.replaceChildren(current.root);
    const s1 = current.fit(); fillRows(current.rows, current.rowH, 3, s1); current.fit(); current.decorate();
    applyFind();
    setBookOrder([...current.rows.querySelectorAll('.item.book')].map(n => Number(n.dataset.bookId)));
  }
  draw();
  setupTooltip(host, books);
  interceptBookLinks(host);
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (!host.querySelector('.arranging')) { const sc = current.fit(); fillRows(current.rows, current.rowH, 3, sc); current.fit(); current.decorate(); } }, 150); });
  fallingEffect(OCCASION, SEASONAL);

  // Other bookcases: the digital library, Google Drive folders, your own shelves.
  const others = document.getElementById('others');
  if (data.facets?.topics) others.append(finderStrip());
  if (data.others?.length) {
    others.append(el('h2', { class: 'section-title' }, 'More bookcases'),
      el('div', { class: 'other-links' }, ...data.others.map(o => el('a', { class: 'other-link', href: `/shelf/${o.slug}` }, el('b', {}, o.name), el('span', {}, `${o.count || ''}${o.section ? ` · ${o.section}` : ''}`)))));
  }
}

function homePage() {
  const { shelves, counts, recent } = data;
  document.getElementById('hall').before(el('div', { class: 'home-switch' }, viewSwitch('home')));
  const stats = document.getElementById('stats');
  const parts = [`${counts.books || 0} books`];
  if (counts.physical) parts.push(`${counts.physical} on shelves at home`);
  if (counts.digital) parts.push(`${counts.digital} to download`);
  if (counts.audio) parts.push(`${counts.audio} to listen to`);
  stats.replaceChildren(...parts.map(p => el('span', {}, p)));
  const hall = document.getElementById('hall');
  if (!shelves.length) hall.append(el('p', { class: 'hall-empty' }, 'No shelves yet. Sign in to the admin area to build your first bookcase.'));
  // The usual groups come first, unchanged; shelves with a section name (e.g. "Woodworking") follow under their own headings.
  const groups = [];
  const rest = shelves.filter(x => !x.shelf.section);
  for (const [key, title, sub] of [['physical', 'At home', 'The real bookcases around the house'], ['digital', 'Digital library', 'E-books, PDFs and audiobooks'], ['any', 'Other shelves', null]]) {
    const list = rest.filter(x => (x.shelf.collection || 'any') === key);
    if (list.length) groups.push({ title, sub, list });
  }
  for (const sh of shelves) if (sh.shelf.section && !groups.some(g => g.section === sh.shelf.section)) groups.push({ section: sh.shelf.section, title: sh.shelf.section, list: shelves.filter(x => x.shelf.section === sh.shelf.section) });
  const cases = [];
  for (const g of groups) {
    const grid = el('section', { class: 'hall', 'aria-label': g.title });
    for (const s of g.list) {
      const bc = bookcase({ shelf: s.shelf, theme: s.theme, items: s.items, rowH: 150 });
      cases.push(bc);
      grid.append(el('a', { class: 'hall-card', href: `/shelf/${s.shelf.slug}`, 'aria-label': `${s.shelf.name}, ${s.total} books` }, bc.root,
        el('div', { class: 'hall-meta' }, el('span', {}, `${s.total} ${s.shelf.section ? 'item' : 'book'}${s.total === 1 ? '' : 's'}`), el('span', {}, 'Browse →'))));
    }
    const showHeads = groups.length > 1;
    hall.append(el('div', { class: 'hall-group' }, showHeads ? el('h2', { class: 'section-title' }, g.title) : null, showHeads && g.sub ? el('p', { class: 'hall-sub' }, g.sub) : null, grid));
  }
  if (data.facets?.topics) hall.before(finderStrip());
  requestAnimationFrame(() => cases.forEach(c => c.decorate()));
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => cases.forEach(c => c.decorate()), 200); });
  fallingEffect(OCCASION, SEASONAL);
  if (recent?.length) {
    const sec = document.getElementById('recent');
    const items = recent.map(b => ({ id: `r${b.id}`, kind: 'book', display: 'cover', book: b }));
    const bc = bookcase({ shelf: { name: 'Recently added', display: 'cover' }, theme: data.theme, items, rowH: 200, crown: false });
    bc.rows.style.minHeight = '200px'; bc.rows.style.maxHeight = '200px'; bc.rows.style.overflow = 'hidden'; bc.rows.style.justifyContent = 'center';
    sec.append(el('h2', { class: 'section-title' }, 'Recently added'), bc.root);
    interceptBookLinks(sec);
  }
}

/* ───────────── Contents search & Surprise me ───────────── */
const KIND_LABEL = { book: 'Books & guides', magazine: 'Magazines', manual: 'Manuals', poster: 'Posters & charts', plan: 'Plans', cnc: 'CNC files', other: 'Other' };
function filterControls(f = {}, facets = data.facets || {}) {
  const skill = el('select', { name: 'skill', 'aria-label': 'Skill level' }, el('option', { value: '' }, 'Any skill level'), ...['Beginner', 'Intermediate', 'Advanced'].map(v => el('option', { value: v, selected: f.skill === v }, v)));
  const kind = el('select', { name: 'kind', 'aria-label': 'Kind of publication' }, el('option', { value: '' }, 'Everything'), ...(facets.kinds || []).map(k => el('option', { value: k.kind, selected: f.kind === k.kind }, `${KIND_LABEL[k.kind] || k.kind} (${k.n})`)));
  const cols = el('input', { type: 'checkbox', name: 'cols', value: '1', checked: f.hideColumns === false });
  return { skill, kind, cols };
}
function finderStrip() {
  const c = filterControls();
  const q = el('input', { type: 'search', name: 'q', placeholder: 'Search titles and contents — e.g. “blanket chest” dovetail', 'aria-label': 'Search titles and contents' });
  return el('form', { class: 'finder', action: '/search', method: 'get' },
    q, c.skill, c.kind,
    el('button', { class: 'btn-find', type: 'submit' }, 'Search'),
    el('button', { class: 'btn-find alt', type: 'button', onclick: () => showSurprise({ skill: c.skill.value, kind: c.kind.value }) }, '🎲 Surprise me'),
    el('p', { class: 'finder-note' }, `${data.facets.topics.toLocaleString()} catalogued articles and projects${data.facets.projects ? `, ${data.facets.projects.toLocaleString()} of them projects` : ''}.`));
}

async function showSurprise(f) {
  const r = await (await fetch(`/api/surprise?${new URLSearchParams({ skill: f.skill || '', kind: f.kind || '' })}`)).json();
  closeModal(false);
  const body = r.count ? el('div', { class: 'bk-body' },
    el('p', { class: 'eyebrow' }, 'Try this project'),
    el('h2', {}, r.topic.topic),
    el('p', { class: 'bk-sub' }, 'in ', el('a', { href: `/book/${r.book.id}`, onclick: e => { e.preventDefault(); openBook(r.book.id, true, r.topic.id); } }, r.book.title)),
    el('div', { class: 'plan-facts' }, skillBadge(r.topic) || el('span', { class: 'skill' }, 'Skill not estimated'), pageRef(r.topic) ? el('span', { class: 'pg' }, pageRef(r.topic)) : null),
    r.topic.estimated && r.topic.skill ? el('p', { class: 'fine' }, '* The skill level is a guess from the title. Look the plan over before you start.') : null,
    el('div', { class: 'bk-actions' },
      ...(r.book.links || []).filter(l => l.kind === 'drive').map(l => el('a', { class: 'btn-pub primary', href: l.url, target: '_blank', rel: 'noopener' }, 'Open in Google Drive ↗')),
      el('button', { class: 'btn-pub', type: 'button', onclick: () => showSurprise(f) }, 'Another one'),
      el('button', { class: 'btn-pub', type: 'button', onclick: () => openBook(r.book.id, true, r.topic.id) }, 'See the whole contents')),
    el('p', { class: 'fine' }, `Picked at random from ${r.count.toLocaleString()} matching projects.`))
    : el('div', { class: 'bk-body' }, el('h2', {}, 'Nothing matches'), el('p', {}, 'No projects match those filters. Try another skill level or “Everything”.'));
  const card = el('article', { class: 'book-card plan-card', role: 'dialog', 'aria-modal': 'true' },
    el('button', { class: 'bk-close', type: 'button', 'aria-label': 'Close', onclick: () => closeModal(false) }, '×'),
    r.count ? el('div', { class: 'bk-cover' }, r.book.cover ? el('img', { src: r.book.cover, alt: '' }) : generatedCover(r.book)) : null, body);
  modalEl = el('div', { class: 'modal-backdrop', onclick: e => { if (e.target === modalEl) closeModal(false); } }, card);
  document.body.append(modalEl);
  document.body.style.overflow = 'hidden';
}

function highlight(text, q) {
  const terms = String(q || '').replace(/"/g, ' ').toLowerCase().split(/\s+/).filter(w => w.length > 1);
  if (!terms.length) return text;
  const re = new RegExp(`(${terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig');
  const out = []; let last = 0;
  String(text).replace(re, (m, _g, off) => { out.push(text.slice(last, off), el('mark', {}, m)); last = off + m.length; return m; });
  out.push(String(text).slice(last));
  return out;
}

function searchPage() {
  const host = document.getElementById('search-root');
  const { q, filters: f, results: res } = data;
  const c = filterControls(f);
  const qIn = el('input', { type: 'search', name: 'q', value: q || '', placeholder: 'Search titles and contents', 'aria-label': 'Search' });
  const form = el('form', { class: 'finder', action: '/search', method: 'get' }, qIn,
    data.facets.topics ? c.skill : null, c.kind,
    data.facets.topics ? el('label', { class: 'finder-cols' }, c.cols, ' include regular columns') : null,
    el('button', { class: 'btn-find', type: 'submit' }, 'Search'),
    data.facets.projects ? el('button', { class: 'btn-find alt', type: 'button', onclick: () => showSurprise({ skill: c.skill.value, kind: c.kind.value }) }, '🎲 Surprise me') : null);
  for (const s of [c.skill, c.kind, c.cols]) s.addEventListener('change', () => form.requestSubmit());
  const order = [];
  const list = el('ol', { class: 'res-list' }, ...res.groups.map(g => {
    const b = g.book; order.push(b.id);
    const drive = (b.links || []).find(l => l.kind === 'drive');
    const open = (e, topic) => { e.preventDefault(); openBook(b.id, true, topic); };
    return el('li', { class: 'res-group' },
      el('a', { class: 'res-thumb', href: `/book/${b.id}`, onclick: e => open(e, null), 'aria-label': b.title }, b.cover ? el('img', { src: b.cover, alt: '', loading: 'lazy' }) : generatedCover(b)),
      el('div', { class: 'res-body' },
        el('h3', {}, el('a', { href: `/book/${b.id}`, onclick: e => open(e, null) }, highlight(b.title, q))),
        el('p', { class: 'res-meta' }, [KIND_LABEL[b.kind] || b.binding, b.authors, b.pages ? `${b.pages} pages` : '', b.location ? `shelf ${b.location}` : ''].filter(Boolean).join(' · '),
          drive ? el('span', {}, ' · ', el('a', { href: drive.url, target: '_blank', rel: 'noopener' }, 'Open in Drive ↗')) : null),
        el('ul', { class: 'res-entries' },
          ...g.topics.map(t => el('li', {}, el('a', { href: `/book/${b.id}`, onclick: e => open(e, t.id) }, highlight(t.topic, q)), ' ', el('span', { class: 'pg' }, pageRef(t)), ' ', skillBadge(t))),
          g.topicCount > g.topics.length ? el('li', { class: 'more-note' }, el('a', { href: `/book/${b.id}`, onclick: e => open(e, null) }, `+ ${g.topicCount - g.topics.length} more in this publication`)) : null,
          !g.topicCount && g.titleMatch ? el('li', { class: 'more-note' }, 'Title match') : null)));
  }));
  setBookOrder(order);
  const any = q || f.skill || f.kind;
  host.append(form,
    any ? el('h2', { class: 'res-head' }, res.total ? `${res.total} result${res.total === 1 ? '' : 's'}${res.topicTotal ? ` · ${res.topicTotal} matching entr${res.topicTotal === 1 ? 'y' : 'ies'}` : ''}${res.total > res.groups.length ? ` (showing the best ${res.groups.length})` : ''}` : 'Nothing found') : null,
    list,
    any && !res.total ? el('p', { class: 'res-tip' }, 'Try a shorter word, a different spelling, or clear the filters. Contents are only as complete as the catalogue, so something mentioned only inside an article will not show up.') : null,
    data.facets.topics ? el('p', { class: 'fine' }, SKILL_NOTE) : null);
}

function bookPage() {
  document.getElementById('book-root').append(bookCard(data.book));
}

if (data.page === 'shelf') shelfPage();
else if (data.page === 'search') searchPage();
else if (data.page === 'home') homePage();
else if (data.page === 'library') libraryPage();
else if (data.page === 'main') mainPage();
else if (data.page === 'book') bookPage();
