// The main library: one big bookcase holding every book at home, in an arrangement you make yourself
// (with gaps, decorations, shelf ends and tags), plus ready-made orders to browse by:
// as shelved at home, library order, author, title and series.
import { getDb } from './db.js';
import { PHYSICAL_SQL, withFiles } from './books.js';
import { createShelf, getShelf, shelfItems, saveShelfItems } from './shelves.js';
import { houseLayout } from './importer.js';
import { libraryCases } from './library.js';

const GEN = 'main';

/** The shelf that stores your arrangement; made on first use, laid out as the books stand at home. */
export function mainShelf() {
  const db = getDb();
  const row = db.prepare('SELECT id FROM shelves WHERE generated_by = ?').get(GEN);
  if (row) return getShelf(row.id);
  const id = createShelf({ name: 'My Library', kind: 'manual', collection: 'any', display: 'mixed', generated_by: GEN, description: null });
  db.prepare('UPDATE shelves SET is_public = 0, position = -1 WHERE id = ?').run(id); // shown on the home page, not in shelf lists
  saveShelfItems(id, homeOrder().map(it => ({ ...it, display: 'inherit' })));
  return getShelf(id);
}

function physicalBooks() {
  return getDb().prepare(`SELECT * FROM books WHERE ${PHYSICAL_SQL} AND hidden = 0`).all();
}

/** Every book where it stands at home: shelf by shelf in house order, each shelf with its tag; Loose last. */
export function homeOrder() {
  const layout = houseLayout();
  const order = new Map(layout.map((r, i) => [r.code.toLowerCase(), i]));
  const info = new Map(layout.map(r => [r.code.toLowerCase(), r]));
  const books = physicalBooks().filter(b => b.location);
  const key = b => (/^loose$/i.test(b.location) ? 1e6 : order.get(String(b.location).toLowerCase()) ?? 5e5);
  books.sort((a, b) => key(a) - key(b) || String(a.location).localeCompare(String(b.location)) || (a.location_position ?? 1e9) - (b.location_position ?? 1e9) || a.id - b.id);
  const items = [];
  let last = null, lastPiece = null;
  for (const b of books) {
    if (b.location !== last) {
      if (items.length) items.push({ kind: 'break' });
      const l = info.get(String(b.location).toLowerCase());
      const loose = /^loose$/i.test(b.location);
      // The first shelf of each piece of furniture also names the piece.
      const pieceName = loose ? 'Loose books' : l?.piece;
      const tag = loose ? 'Loose books' : [b.location, l?.note || (pieceName !== lastPiece ? pieceName : null)].filter(Boolean).join(' · ');
      items.push({ kind: 'label', text: tag });
      last = b.location; lastPiece = pieceName;
    }
    items.push({ kind: 'book', book_id: b.id });
  }
  return items;
}

/** Library order as one run of shelves: each section starts a new shelf with its tag. */
export function libraryOrder(opts) {
  const items = [];
  for (const c of libraryCases(opts)) {
    if (items.length) items.push({ kind: 'break' });
    const start = items.length;
    let books = 0;
    for (const it of c.items) {
      if (it.kind === 'book') { items.push({ kind: 'book', book_id: it.book.id, copies: it.copies }); books++; }
      else if (it.kind === 'label') {
        // The section's first tag also carries its name ("Non-fiction · History").
        if (!books && items.length === start) items.push({ kind: 'label', text: `${c.shelf.name} · ${it.text}` });
        else items.push({ kind: 'label', text: it.text });
      } else if (it.kind === 'break') { if (items.length > start && items.at(-1)?.kind !== 'break') items.push({ kind: 'break' }); }
      else items.push({ kind: it.kind, width: it.width });
    }
    if (items[start]?.kind !== 'label') items.splice(start, 0, { kind: 'label', text: c.shelf.name });
  }
  return items;
}

/** Your arrangement as stored, with any books it doesn't have yet added at the end. */
export function arranged() {
  const shelf = mainShelf();
  const rows = shelfItems(shelf, { includeHidden: false });
  const items = rows.map(r => r.kind === 'book' ? { kind: 'book', book_id: r.book.id, display: r.display }
    : r.kind === 'decor' ? { kind: 'decor', media_id: r.media.id, media: r.media, size: r.size, text: r.text, link: r.link, raise: r.raise }
      : { kind: r.kind, text: r.text, size: r.size, width: r.width });
  const have = new Set(items.filter(i => i.kind === 'book').map(i => i.book_id));
  const missing = physicalBooks().filter(b => !have.has(b.id));
  if (missing.length) {
    items.push({ kind: 'break' }, { kind: 'label', text: 'New books — drag them where they belong' });
    for (const b of missing) items.push({ kind: 'book', book_id: b.id, display: 'inherit' });
  }
  return { shelf, items };
}

/** Everything the main page needs: every book once, plus the arranged, home and library orders. */
export function mainPayload({ seriesShelf = 4 } = {}) {
  const { shelf, items } = arranged();
  // Descriptions are left out (the book card fetches its own details) to keep the page light.
  const books = withFiles(physicalBooks()).map(({ description, ...b }) => b);
  return {
    shelf: { id: shelf.id, name: shelf.name, display: 'mixed' },
    books,
    views: { arranged: items, home: homeOrder(), library: libraryOrder({ seriesShelf }) },
  };
}

export function saveArrangement(items) {
  const shelf = mainShelf();
  saveShelfItems(shelf.id, items);
  return arranged();
}
