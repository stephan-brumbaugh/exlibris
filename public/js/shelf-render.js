// Renders shelf items into a flex-wrap "bookcase". Shared by the public site and the admin shelf builder.

const REF_ROW = 250; // spine widths from the server are in px at this row height

export function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        if (sv === undefined || sv === null) continue;
        if (sk.startsWith('--')) n.style.setProperty(sk, sv); else n.style[sk] = sv;
      }
    }
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) n.append(c.nodeType ? c : document.createTextNode(String(c)));
  return n;
}

export function surname(authors) {
  const first = String(authors || '').split(/;|&/)[0].trim();
  if (!first) return '';
  if (first.includes(',')) return first.split(',')[0].trim();
  return first.split(/\s+/).pop();
}

export function effectiveDisplay(item, shelfDisplay, viewOverride) {
  if (viewOverride === 'spine' || viewOverride === 'cover') return viewOverride;
  if (item.display === 'spine' || item.display === 'cover' || item.display === 'flat') return item.display;
  if (item.auto) return item.auto;
  return shelfDisplay === 'cover' ? 'cover' : 'spine';
}

/** Lettering for designed spines (bundled fonts, see /css/fonts.css). */
export const SPINE_FONTS = {
  cinzel: { f: "'Cinzel', 'Trajan Pro', serif", up: true, k: 0.92 },
  uncial: { f: "'Uncial Antiqua', 'Cinzel', serif", k: 0.95 },
  cormorant: { f: "'Cormorant Garamond', Garamond, serif", k: 1.12, wt: 700 },
  playfair: { f: "'Playfair Display', Georgia, serif", k: 1, wt: 700 },
  dancing: { f: "'Dancing Script', cursive", k: 1.25, wt: 700 },
  abril: { f: "'Abril Fatface', 'Playfair Display', serif", k: 1 },
  baskerville: { f: "'Libre Baskerville', Baskerville, Georgia, serif", k: 0.9, wt: 700 },
  josefin: { f: "'Josefin Sans', 'Avenir Next', sans-serif", up: true, k: 0.95, wt: 700 },
  oswald: { f: "'Oswald', 'Arial Narrow', sans-serif", up: true, k: 1.05, wt: 600 },
  bebas: { f: "'Bebas Neue', 'Oswald', sans-serif", up: true, k: 1.3 },
  orbitron: { f: "'Orbitron', 'Oswald', sans-serif", up: true, k: 0.82, wt: 700 },
  special: { f: "'Special Elite', 'Courier New', monospace", k: 0.95 },
  pirata: { f: "'Pirata One', 'Uncial Antiqua', serif", k: 1.15 },
  fredoka: { f: "'Fredoka', 'Avenir Next Rounded', sans-serif", k: 1.05, wt: 600 },
};
const MARKS = ['◆', '●', '✦', '❦', '▲', '■'];

/** Every book drawn at the same height (the default), or each at its own. */
const EVEN_H = 0.86;
export const bookHeight = (book, opts = {}) => (opts.evenHeights ? EVEN_H : (book.spine?.h || 0.85));

/** Height in px of a book standing on a shelf of this row height (matches --avail in the CSS). */
const availPx = rowH => rowH - 44; // shelf board (26px) + headroom (18px)

function spineEl(book, rowH, opts = {}) {
  const s = book.spine;
  const scale = rowH / REF_ROW;
  let w = Math.max(12, Math.round(s.w * scale));
  // A spine photo keeps its own proportions.
  const hr = bookHeight(book, opts);
  if (s.image && s.ratio) w = Math.max(8, Math.round(availPx(rowH) * hr * s.ratio));
  const d = !s.image && opts.spineStyle !== 'simple' ? s.d : null;
  const font = d && opts.spineFonts !== 'theme' ? SPINE_FONTS[d.font] : null;
  const k = font?.k || 1;
  let fs = Math.max(8, Math.min(d ? 22 : 16, Math.round(w * (d ? 0.5 : 0.42) * k)));
  let twoLines = false;
  if (d) {
    // Shrink the lettering until the whole title fits down the spine; wide spines may use two lines.
    const height = opts.length || availPx(rowH) * hr;
    const room = height * ({ art: 0.58, split: 0.5, band: 0.6 }[d.tpl] || 0.66);
    const cw = (font?.up ? 0.7 : 0.55) * (font?.k ? 1 / font.k : 1) * k;
    const fit = room / (String(book.title).length * cw);
    if (fit < fs && w >= 30 && fit * 1.8 > w * 0.24) { twoLines = true; fs = Math.max(8, Math.min(fs * 0.62, Math.round(fit * 1.8))); }
    else fs = Math.max(8, Math.min(fs, Math.round(fit)));
  }
  const small = Math.max(7, Math.min(11, Math.round(w * 0.27)));
  const cls = ['spine'];
  if (!s.d || s.image || opts.spineStyle === 'simple' || s.d.tpl === 'cloth') cls.push(`sp-${s.style}`, `sp-v${s.v}`);
  if (s.image) cls.push('sp-img');
  if (w < 24) cls.push('sp-narrow');
  if (d) cls.push('sp-d', `sp-t-${d.tpl}`);
  if (font?.up) cls.push('sp-up');
  if (twoLines) cls.push('sp-2l');
  // The surname across the foot is shrunk to fit the spine's width.
  const lastName = surname(book.authors);
  const fsS = d && lastName ? Math.max(7, Math.min(small, Math.floor((w - 4) / (lastName.length * (font?.up ? 0.72 : 0.6))))) : small;
  const style = { '--w': `${w}px`, '--hr': hr, '--c': s.color, '--t': s.text, '--fs': `${fs}px`, '--fs-s': `${fsS}px` };
  if (s.image) style.backgroundImage = `url(${s.image})`;
  if (d?.accent) style['--a'] = d.accent;
  if (d?.art && (d.tpl === 'art' || d.tpl === 'split')) style['--art'] = `url(${d.art})`;
  if (font) { style['--sf'] = font.f; if (font.wt) style['--sw'] = font.wt; }
  if (opts.length) style.height = `${opts.length}px`;
  const spine = el('div', { class: cls.join(' '), style });
  if (!s.image) {
    const last = surname(book.authors);
    const num = book.series && book.series_index ? `#${fmtIndex(book.series_index)}` : '';
    // Title (and, on wider spines, the series name) run down the spine; the author's surname and the
    // number in the series sit across the foot, as on a real spine.
    const cols = el('span', { class: 'sp-cols' }, el('span', { class: 'sp-title' }, book.title),
      book.series && w >= 26 && !twoLines && !(d && d.tpl === 'band') ? el('span', { class: 'sp-series' }, book.series) : null);
    const mark = d ? el('span', { class: 'sp-mark', 'aria-hidden': 'true' }, MARKS[d.mark % MARKS.length]) : null;
    const top = el('span', { class: 'sp-top' });
    if (d?.tpl === 'band') top.append(num ? el('span', { class: 'sp-band-num' }, num.slice(1)) : mark);
    spine.append(...[
      top,
      cols,
      (last || (num && d?.tpl !== 'band')) ? el('span', { class: 'sp-foot' }, last ? el('span', { class: 'sp-author' }, w < 24 ? last.slice(0, 3) : last) : null, num && d?.tpl !== 'band' ? el('span', { class: 'sp-num' }, num) : null) : null,
      el('span', { class: 'sp-bottom' }, d && d.tpl !== 'band' ? mark : null),
    ].filter(Boolean));
  }
  return spine;
}

/** A book lying on its side: the same spine, turned so the title reads left to right. */
function flatEl(book, rowH, opts) {
  const len = Math.round(availPx(rowH) * bookHeight(book, opts) * 0.96);
  const sp = spineEl(book, rowH, { ...opts, length: len });
  const w = parseInt(sp.style.getPropertyValue('--w'), 10) || 20;
  sp.style.transform = `translateY(${w}px) rotate(-90deg)`;
  const fb = el('div', { class: 'flat-book', style: { width: `${len}px`, height: `${w}px` } }, sp);
  fb.dataset.len = len; fb.dataset.thick = w;
  return fb;
}

export function generatedCover(book, extraClass = '') {
  const s = book.spine || {};
  return el('div', { class: `gen-cover ${extraClass}`, style: { '--c': s.color || '#5a3a24', '--t': s.text || '#f4ecd8' } },
    el('div', { class: 'gc-frame' },
      el('div', { class: 'gc-title' }, book.title),
      book.series ? el('div', { class: 'gc-series' }, book.series + (book.series_index ? ` · ${fmtIndex(book.series_index)}` : '')) : null,
      el('div', { class: 'gc-author' }, book.authors || '')));
}

export function fmtIndex(n) { return Number.isInteger(n) ? String(n) : String(n).replace(/\.0+$/, ''); }

function coverEl(book, opts = {}) {
  const hr = Math.min(0.95, bookHeight(book, opts) + 0.04);
  if (book.cover) {
    const img = el('img', { src: book.cover, alt: book.title, loading: 'lazy', decoding: 'async', draggable: 'false' });
    return el('div', { class: 'cover', style: { '--hr': hr } }, img);
  }
  return el('div', { class: 'cover cover-gen', style: { '--hr': hr } }, generatedCover(book));
}

/**
 * @param item  {kind, display, book?, media?, text?, size?, link?}
 * @param opts  {shelfDisplay, viewOverride, rowH, hrefBase, editable}
 */
export function renderItem(item, opts) {
  const { shelfDisplay = 'mixed', viewOverride = null, rowH = 250, editable = false } = opts;
  const common = { 'data-item-id': item.id, 'data-kind': item.kind };
  if (item.kind === 'book') {
    const b = item.book;
    const disp = effectiveDisplay(item, shelfDisplay, viewOverride);
    const inner = disp === 'cover' ? coverEl(b, opts) : disp === 'flat' ? flatEl(b, rowH, opts) : spineEl(b, rowH, opts);
    if (item.copies?.length > 1) inner.append(el('span', { class: 'copies-badge', title: `${item.copies.length} copies` }, `×${item.copies.length}`));
    const attrs = { ...common, class: `item book is-${disp}`, 'data-book-id': b.id, title: `${b.title}${b.authors ? ' — ' + b.authors : ''}` };
    if (editable) return el('div', attrs, inner);
    return el('a', { ...attrs, href: `/book/${b.id}`, 'aria-label': `${b.title}${b.authors ? ' by ' + b.authors : ''}` }, inner);
  }
  if (item.kind === 'decor') {
    const img = el('img', { src: item.media.url, alt: item.text || '', loading: 'lazy', draggable: 'false' });
    const body = el('figure', { class: 'decor-fig' }, img, item.text ? el('figcaption', {}, item.text) : null);
    const cls = `item decor dz-${item.size || 'm'}${item.raise ? ' decor-raised' : ''}`;
    // "raise" lifts a picture up the back panel (0 = standing on the shelf, 100 = hung near the top).
    const style = item.raise ? { '--raise': item.raise / 100 } : null;
    if (item.link && !editable) return el('a', { ...common, class: cls, style, href: item.link, target: '_blank', rel: 'noopener' }, body);
    return el('div', { ...common, class: cls, style, 'data-media': item.media.url, tabindex: editable ? null : '0', role: editable ? null : 'button', 'aria-label': editable ? null : `View ${item.text || 'picture'} full size` }, body);
  }
  if (item.kind === 'space') {
    const w = Math.round((item.width || 40) * (rowH / REF_ROW));
    return el('div', { ...common, class: 'item space', style: { width: `${w}px` } }, editable ? el('span', { class: 'space-hint' }, '↔') : null);
  }
  if (item.kind === 'label') {
    return el('div', { ...common, class: `item label lb-${item.size || 'plaque'}` }, el('span', { class: 'lb-inner' }, item.text || ''));
  }
  if (item.kind === 'break') {
    return el('div', { ...common, class: `break${item.size === 'row' ? ' break-row' : ''}` }, editable ? el('span', { class: 'break-hint' }, item.size === 'row' ? 'empty shelf' : 'new shelf ↵') : null);
  }
  return el('div', common);
}

/**
 * A lived-in look for bookcases that ask for it: now and then a book faces out, or a few lie in a stack.
 * Only books left on "shelf default" are touched, and the choice is fixed per book, so it never jumps about.
 */
export function addVariety(items, { shelfDisplay } = {}) {
  if (shelfDisplay === 'cover') return items;
  let stack = 0, since = 0;
  return items.map(it => {
    if (it.kind !== 'book' || (it.display && it.display !== 'inherit')) { stack = 0; return it; }
    const h = Math.imul(Number(it.book?.id) || 0, 2654435761) >>> 0;
    since++;
    if (stack > 0) { stack--; return { ...it, auto: 'flat' }; }
    if (since > 5 && h % 7 === 0) { stack = 1 + ((h >>> 8) % 3); since = 0; return { ...it, auto: 'flat' }; }
    if (since > 3 && it.book?.cover && h % 5 === 0) { since = 0; return { ...it, auto: 'cover' }; }
    return it;
  });
}

export function renderShelf(container, items, opts) {
  const list = opts.variety ? addVariety(items, opts) : items;
  const nodes = list.map(it => renderItem(it, opts));
  container.replaceChildren(...nodes);
  stackFlats(nodes, opts.rowH || 250);
}

/** Books lying flat next to each other are piled up into one stack (as high as the shelf allows). */
export function stackFlats(nodes, rowH) {
  const avail = availPx(rowH) * 0.94;
  let run = [];
  const finish = () => {
    if (!run.length) return;
    const maxLen = Math.max(...run.map(r => r.len));
    let y = 0;
    run.forEach((r, i) => {
      r.node.style.width = `${maxLen}px`;
      r.node.classList.add('in-stack');
      if (i) r.node.style.marginLeft = `calc(${-maxLen}px - var(--gap))`;
      r.fb.style.bottom = `calc(var(--plank-h) + ${y}px)`;
      r.fb.style.left = `${(maxLen - r.len) / 2 + ((r.len * 7) % 9) - 4}px`;
      y += r.thick;
    });
    run = [];
  };
  for (const node of nodes) {
    const fb = node.classList?.contains('is-flat') ? node.querySelector('.flat-book') : null;
    if (!fb) { finish(); continue; }
    const r = { node, fb, len: Number(fb.dataset.len), thick: Number(fb.dataset.thick) };
    if (run.reduce((a, x) => a + x.thick, 0) + r.thick > avail) finish();
    run.push(r);
  }
  finish();
}

/** Pad the rows area to a whole number of shelves that fills the viewport (the "infinite" bookcase). */
export function fillRows(rowsEl, rowH, minRows = 2, scale = 1) {
  rowsEl.style.minHeight = '';
  const needed = Math.max(rowsEl.scrollHeight, (window.innerHeight - rowsEl.getBoundingClientRect().top - 40) / (scale || 1), rowH * minRows);
  rowsEl.style.minHeight = `${Math.ceil(needed / rowH) * rowH}px`;
}

/**
 * Fixed layout: the bookcase is always laid out at the same width (so a shelf ends where you ended it,
 * on any screen), then scaled down to fit. Wraps `root` in a sizer and returns it plus a refit function.
 */
export function scaledBookcase(root, getAvailable = null) {
  const sizer = el('div', { class: 'bc-sizer' }, root);
  let scale = 1;
  const fit = () => {
    root.style.transform = '';
    const natural = root.offsetWidth;
    const avail = getAvailable ? getAvailable() : sizer.parentElement?.clientWidth;
    scale = natural && avail ? Math.min(1, avail / natural) : 1;
    root.style.transform = scale < 1 ? `scale(${scale})` : '';
    sizer.style.width = `${Math.round(natural * scale)}px`;
    sizer.style.height = `${Math.round(root.offsetHeight * scale)}px`;
    return scale;
  };
  if ('ResizeObserver' in window) new ResizeObserver(() => { sizer.style.height = `${Math.round(root.offsetHeight * scale)}px`; }).observe(root);
  return { sizer, fit, scale: () => scale };
}
