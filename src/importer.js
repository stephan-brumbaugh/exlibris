// Spreadsheet import (XLSX / CSV) — built around the "Bookcase Database" layout but tolerant of any sheet with a title column.
import XLSX from 'xlsx';
import { getDb } from './db.js';
import { createBook, updateBook, findExactMatch } from './books.js';
import { createShelf, getShelf, saveShelfItems, updateShelf } from './shelves.js';
import { normTitle, normAuthor } from './util.js';

const SYNONYMS = {
  title: ['book title', 'title', 'name'],
  authors: ['book author', 'author', 'authors', 'author(s)', 'writer'],
  location: ['shelf', 'location', 'shelf code', 'current shelf'],
  location_position: ['shelf position', 'position', 'shelf order'],
  plan_location: ['new shelf'],
  plan_position: ['new position'],
  series: ['series', 'series name'],
  series_index: ['series order', 'series index', 'series #', 'series number', 'book number', 'volume'],
  binding: ['binding', 'format', 'type'],
  disposition: ['disposition'],
  isbn: ['isbn', 'isbn13', 'isbn 13', 'isbn10'],
  description: ['description', 'summary', 'blurb'],
  tags: ['tags', 'genre', 'genres', 'categories', 'subjects'],
  publisher: ['publisher'],
  published: ['published', 'year', 'publication year', 'date published', 'publish date'],
  pages: ['pages', 'page count', 'number of pages'],
  notes: ['note', 'notes', 'comments'],
  room: ['room'],
  audible_url: ['audible', 'audible url', 'audible link'],
  plex_url: ['plex', 'plex url', 'plex link'],
  abs_url: ['audiobookshelf', 'audiobookshelf url', 'abs url', 'abs link'],
  cover_url: ['cover', 'cover url', 'image', 'cover image'],
  bookcase: ['bookcase', 'case'],
};

export function detectColumns(headers) {
  const map = {};
  const norm = headers.map(h => String(h ?? '').trim().toLowerCase());
  for (const [field, names] of Object.entries(SYNONYMS)) {
    const i = norm.findIndex(h => names.includes(h));
    if (i >= 0) map[field] = i;
  }
  return map;
}

export function readWorkbook(buffer, filename = '') {
  const isCsv = /\.(csv|tsv|txt)$/i.test(filename);
  return isCsv ? XLSX.read(buffer.toString('utf8'), { type: 'string' }) : XLSX.read(buffer, { type: 'buffer' });
}

function sheetRows(wb, name) {
  return XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false });
}

/** Map of shelf code -> { room, note } from a "Case Identifier" sheet, if the workbook has one. */
function readCases(wb) {
  for (const name of wb.SheetNames) {
    const rows = sheetRows(wb, name);
    if (!rows.length || !/case identifier/i.test(String(rows[0][0] || ''))) continue;
    const cases = {};
    for (const r of rows.slice(1)) {
      const code = String(r[0] || '').trim();
      if (!code) continue;
      const note = String(r[1] || '').trim();
      const room = String(r[2] || '').trim();
      const c = cases[code] || (cases[code] = { room, notes: [] });
      if (!c.room && room) c.room = room;
      if (note && !/^books$/i.test(note) && !/^(left|right)( side)?$/i.test(note) && !/^left to right/i.test(note)) c.notes.push(note);
    }
    for (const c of Object.values(cases)) c.note = [...new Set(c.notes)].join(' / ');
    return { sheet: name, cases };
  }
  return { sheet: null, cases: {} };
}

export function inspect(buffer, filename) {
  const wb = readWorkbook(buffer, filename);
  const { sheet: casesSheet, cases } = readCases(wb);
  const sheets = wb.SheetNames.map(name => {
    const rows = sheetRows(wb, name);
    const headers = (rows[0] || []).map(h => (h === null ? '' : String(h)));
    const cols = detectColumns(headers);
    const dataRows = rows.slice(1).filter(r => cols.title !== undefined && r[cols.title]);
    return {
      name, headers, columns: cols, rows: dataRows.length,
      usable: cols.title !== undefined,
      hasPlan: cols.plan_location !== undefined,
      hasDisposition: cols.disposition !== undefined,
      dispositions: cols.disposition !== undefined ? [...new Set(dataRows.map(r => r[cols.disposition]).filter(Boolean).map(String))] : [],
      sample: dataRows.slice(0, 5).map(r => ({ title: r[cols.title], authors: cols.authors !== undefined ? r[cols.authors] : '', location: cols.location !== undefined ? r[cols.location] : '' })),
    };
  });
  // Prefer a sheet literally called "Master Database", else the usable sheet with most rows.
  const usable = sheets.filter(s => s.usable);
  const preferred = usable.find(s => /^master database$/i.test(s.name)) || usable.sort((a, b) => b.rows - a.rows)[0];
  return { sheets, casesSheet, caseCount: Object.keys(cases).length, suggested: preferred?.name || null };
}

function cell(r, i) {
  if (i === undefined) return null;
  const v = r[i];
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function normBinding(b) {
  if (!b) return null;
  const s = b.toLowerCase();
  if (s.startsWith('hard')) return 'Hardback';
  if (s.startsWith('paper') || s.startsWith('soft') || s === 'mass market') return 'Paperback';
  if (s.startsWith('ebook') || s.startsWith('e-book') || s === 'digital') return 'Ebook';
  if (s.startsWith('audio')) return 'Audiobook';
  return b.length < 24 ? b.charAt(0).toUpperCase() + b.slice(1) : 'Other';
}

export function caseOf(code) {
  if (!code) return 'Unshelved';
  if (/^loose$/i.test(code)) return 'Loose';
  const m = String(code).match(/^([A-Za-z]+)\d*/);
  return m ? m[1].toUpperCase() : String(code);
}

/** Natural sort for shelf codes: A3 < A4 < B1 < B10. */
export function codeCompare(a, b) {
  const pa = String(a || '').match(/^([A-Za-z]*)(\d*)(.*)$/), pb = String(b || '').match(/^([A-Za-z]*)(\d*)(.*)$/);
  return pa[1].localeCompare(pb[1]) || (Number(pa[2] || 0) - Number(pb[2] || 0)) || pa[3].localeCompare(pb[3]);
}

/**
 * opts: { sheet, usePlan, skipDispositions: string[], mergeWithEbooks, buildShelves, rebuildShelves }
 */
export function runImport(buffer, filename, opts = {}) {
  const db = getDb();
  const wb = readWorkbook(buffer, filename);
  const sheet = opts.sheet || inspect(buffer, filename).suggested;
  if (!sheet || !wb.Sheets[sheet]) throw new Error('Sheet not found');
  const rows = sheetRows(wb, sheet);
  const cols = detectColumns(rows[0] || []);
  if (cols.title === undefined) throw new Error('No title column found (looked for "Title" or "Book Title")');
  const { cases } = readCases(wb);
  const usePlan = !!opts.usePlan && cols.plan_location !== undefined;
  const skip = new Set((opts.skipDispositions || []).map(s => s.toLowerCase()));

  const result = { sheet, created: 0, updated: 0, merged: 0, skipped: 0, shelves: [], warnings: [] };
  const seen = new Map(); // occurrence counter for identical title/author/binding (distinct physical copies)
  const placed = []; // {bookId, code, pos, order}

  const tx = db.transaction(() => {
    rows.slice(1).forEach((r, idx) => {
      const title = cell(r, cols.title);
      if (!title) return;
      const disposition = cell(r, cols.disposition);
      if (disposition && skip.has(disposition.toLowerCase())) { result.skipped++; return; }
      const authors = cell(r, cols.authors);
      const binding = normBinding(cell(r, cols.binding));
      let code = cell(usePlan ? r : r, usePlan ? cols.plan_location : cols.location);
      let pos = cell(r, usePlan ? cols.plan_position : cols.location_position);
      if (usePlan && !code) { code = cell(r, cols.location); pos = cell(r, cols.location_position); }
      if (code && /^loose$/i.test(code)) code = 'Loose';
      const caseInfo = code ? cases[code] : null;
      const data = {
        title, authors,
        series: cell(r, cols.series),
        series_index: cell(r, cols.series_index),
        binding,
        location: code,
        location_position: pos !== null ? Math.round(Number(pos)) || null : null,
        room: cell(r, cols.room) || caseInfo?.room || null,
        isbn: cell(r, cols.isbn), description: cell(r, cols.description), tags: cell(r, cols.tags),
        publisher: cell(r, cols.publisher), published: cell(r, cols.published), pages: cell(r, cols.pages),
        audible_url: cell(r, cols.audible_url), plex_url: cell(r, cols.plex_url), abs_url: cell(r, cols.abs_url),
        notes: cell(r, cols.notes),
      };
      const k = `${normTitle(title, { keepSubtitle: true })}|${normAuthor(authors)}|${binding || ''}`;
      const n = (seen.get(k) || 0) + 1; seen.set(k, n);
      const sourceKey = `sheet:${k}|${n}`;

      const existing = db.prepare('SELECT * FROM books WHERE source_key = ?').get(sourceKey);
      let bookId;
      if (existing) {
        // The sheet owns location/series/binding; anything else only fills blanks.
        const upd = { location: data.location, location_position: data.location_position, room: data.room, binding: data.binding,
          series: data.series ?? existing.series, series_index: data.series_index ?? existing.series_index, title: data.title, authors: data.authors ?? existing.authors };
        for (const f of ['isbn', 'description', 'tags', 'publisher', 'published', 'pages', 'audible_url', 'plex_url', 'abs_url', 'notes']) {
          if (data[f] && !existing[f]) upd[f] = data[f];
        }
        updateBook(existing.id, upd);
        bookId = existing.id; result.updated++;
      } else {
        let target = null;
        if (opts.mergeWithEbooks !== false && n === 1) {
          const m = findExactMatch(title, authors);
          if (m && !m.source_key && !m.location) target = m;
        }
        if (target) {
          const upd = { source_key: sourceKey, binding: data.binding || target.binding, location: data.location, location_position: data.location_position, room: data.room };
          for (const f of ['series', 'series_index', 'isbn', 'description', 'tags', 'publisher', 'published', 'pages', 'audible_url', 'plex_url', 'abs_url']) if (data[f] && !target[f]) upd[f] = data[f];
          updateBook(target.id, upd);
          bookId = target.id; result.merged++;
        } else {
          bookId = createBook({ ...data, source: 'import', source_key: sourceKey }); result.created++;
        }
      }
      placed.push({ bookId, code: data.location, pos: data.location_position, order: idx });
    });

    const known = new Set(getDb().prepare('SELECT code FROM physical_shelves').all().map(r => r.code.toLowerCase()));
    rememberPhysicalShelves(placed.map(p => p.code), cases);
    // New shelves start "unmeasured" (width 0) so the reorganiser sizes them from their current contents.
    const unmeasured = getDb().prepare('UPDATE physical_shelves SET width_in = 0 WHERE code = ? COLLATE NOCASE');
    for (const c of new Set(placed.map(p => p.code).filter(Boolean))) if (!known.has(String(c).toLowerCase())) unmeasured.run(c);
    if (opts.buildShelves !== false) result.shelves = buildCaseShelves(placed, cases, { rebuild: opts.rebuildShelves !== false });
  });
  tx();
  return result;
}

/** Record every shelf code (with its room and note) so the reorganiser knows the physical shelves. */
export function rememberPhysicalShelves(codes, cases = {}) {
  const st = getDb().prepare(`INSERT INTO physical_shelves (code, room, note) VALUES (?, ?, ?)
    ON CONFLICT(code) DO UPDATE SET room = COALESCE(excluded.room, physical_shelves.room), note = COALESCE(excluded.note, physical_shelves.note)`);
  for (const code of new Set(codes)) {
    if (!code || /^loose$/i.test(code)) continue;
    st.run(code, cases[code]?.room || null, cases[code]?.note || null);
  }
}

/** Shelf code -> { room, note } from the physical_shelves table. */
export function casesFromDb() {
  const db = getDb();
  // Fill in rooms and notes that pre-date the physical_shelves table: rooms from the books, notes from bookcase labels.
  db.prepare(`UPDATE physical_shelves SET room = (SELECT b.room FROM books b WHERE b.location = physical_shelves.code COLLATE NOCASE AND COALESCE(b.room,'') <> '' LIMIT 1)
    WHERE COALESCE(room, '') = ''`).run();
  const setNote = db.prepare("UPDATE physical_shelves SET note = ? WHERE code = ? COLLATE NOCASE AND COALESCE(note, '') = ''");
  for (const l of db.prepare("SELECT i.text FROM shelf_items i JOIN shelves s ON s.id = i.shelf_id WHERE s.generated_by LIKE 'import:%' AND i.kind = 'label'").all()) {
    const m = String(l.text || '').match(/^([A-Za-z]{1,3}\d{1,3})\s+·\s+(.+)$/);
    if (m) setNote.run(m[2].trim(), m[1]);
  }
  const out = {};
  for (const r of getDb().prepare('SELECT * FROM physical_shelves').all()) out[r.code] = { room: r.room, note: r.note };
  return out;
}

/** Rebuild the "Bookcase X" shelves from where books are recorded at home, keeping per-book spine/cover choices. */
export function rebuildCaseShelvesFromDb() {
  rememberPhysicalShelves(getDb().prepare("SELECT DISTINCT location FROM books WHERE COALESCE(location,'') <> ''").all().map(r => r.location), {});
  const books = getDb().prepare("SELECT id, location, location_position FROM books WHERE COALESCE(location, '') <> ''").all();
  return buildCaseShelves(books.map((b, i) => ({ bookId: b.id, code: b.location, pos: b.location_position, order: i })), casesFromDb(), { rebuild: true });
}

/* ───────── The home layout: which piece of furniture each shelf code belongs to, in house order ───────── */

const roomBase = r => String(r || '').toLowerCase().replace(/\b(left|right|upstairs|downstairs|north|south|east|west)\b/g, '').replace(/[^a-z]/g, '');
const prettyRoom = r => String(r || '').replace(/\b(living|dining|family|sitting|play|bed|bath)room\b/gi, (m, a) => `${a} room`).replace(/\b(living|dining|family|sitting|play) room\b/gi, (m, a) => `${a} Room`).replace(/\bbed room\b/gi, 'Bedroom').replace(/\bbath room\b/gi, 'Bathroom').replace(/\b\w/g, c => c.toUpperCase()).trim();

/**
 * Default pieces: one bookcase per case letter, except that a shelf in a different room from the rest of
 * its case (D4 in the living room while D1–D3 are in the bedroom) becomes a piece of its own, named after its note.
 */
function defaultPieces(rows) {
  const out = new Map();
  const byCase = new Map();
  for (const r of rows) { const c = caseOf(r.code); if (!byCase.has(c)) byCase.set(c, []); byCase.get(c).push(r); }
  for (const [letter, list] of byCase) {
    list.sort((a, b) => codeCompare(a.code, b.code));
    const counts = new Map();
    for (const r of list) if (r.room) counts.set(roomBase(r.room), (counts.get(roomBase(r.room)) || 0) + 1);
    const main = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
    for (const r of list) {
      const apart = main && r.room && roomBase(r.room) !== main;
      out.set(r.code.toLowerCase(), apart ? (r.note || `${prettyRoom(r.room)} ${letter}`) : `Bookcase ${letter}`);
    }
  }
  return out;
}

/** Every shelf code at home with its room, note, piece and book count, in house order. */
export function houseLayout() {
  const db = getDb();
  rememberPhysicalShelves(db.prepare("SELECT DISTINCT location FROM books WHERE COALESCE(location,'') <> ''").all().map(r => r.location), {});
  casesFromDb();
  const counts = new Map(db.prepare("SELECT location, COUNT(*) n FROM books WHERE COALESCE(location,'') <> '' GROUP BY location COLLATE NOCASE").all().map(r => [String(r.location).toLowerCase(), r.n]));
  const rows = db.prepare('SELECT * FROM physical_shelves').all();
  const defaults = defaultPieces(rows);
  return rows.map(r => ({ code: r.code, room: r.room || '', note: r.note || '', piece: r.piece || defaults.get(r.code.toLowerCase()),
    defaultPiece: defaults.get(r.code.toLowerCase()), position: r.position, books: counts.get(r.code.toLowerCase()) || 0, width: r.width_in, enabled: !!r.enabled }))
    .sort(houseCompare);
}
export function houseCompare(a, b) {
  const pa = a.position ?? null, pb = b.position ?? null;
  if (pa !== null && pb !== null && pa !== pb) return pa - pb;
  if ((pa === null) !== (pb === null)) return pa === null ? 1 : -1;
  return codeCompare(a.code, b.code);
}

/** Save the layout (rows in house order) and rebuild the home bookcases from it. */
export function saveHouseLayout(rows) {
  const db = getDb();
  const st = db.prepare('UPDATE physical_shelves SET room = ?, note = ?, piece = ?, position = ? WHERE code = ? COLLATE NOCASE');
  const room = db.prepare("UPDATE books SET room = ?, updated_at = datetime('now') WHERE location = ? COLLATE NOCASE");
  db.transaction(() => {
    rows.forEach((r, i) => {
      const code = String(r.code || '').trim();
      if (!code) return;
      const rm = String(r.room || '').trim().slice(0, 60) || null;
      st.run(rm, String(r.note || '').trim().slice(0, 80) || null, String(r.piece || '').trim().slice(0, 60) || null, i, code);
      room.run(rm, code);
    });
  })();
  return rebuildCaseShelvesFromDb();
}

export function buildCaseShelves(placed, cases, { rebuild }) {
  const db = getDb();
  // Remember spine/cover choices made on the old bookcases so a rebuild doesn't undo them.
  const display = new Map(db.prepare(`SELECT i.book_id, i.display FROM shelf_items i JOIN shelves s ON s.id = i.shelf_id
    WHERE s.generated_by LIKE 'import:%' AND i.kind = 'book' AND i.display <> 'inherit'`).all().map(r => [r.book_id, r.display]));
  // Shelf code -> piece and house position (from the home layout).
  const layout = new Map(houseLayout().map((r, i) => [r.code.toLowerCase(), { ...r, order: i }]));
  const pieceOf = code => {
    if (!code) return { key: 'Unshelved', name: 'Unshelved', order: 1e9 + 1 };
    if (/^loose$/i.test(code)) return { key: 'Loose', name: 'Loose Books', order: 1e9 };
    const l = layout.get(String(code).toLowerCase());
    return { name: l?.piece || `Bookcase ${caseOf(code)}`, order: l ? l.order : 1e8 };
  };
  const groups = new Map();
  for (const p of placed) {
    const pc = pieceOf(p.code);
    const k = pc.key || pc.name.toLowerCase();
    if (!groups.has(k)) groups.set(k, { ...pc, list: [] });
    const g = groups.get(k);
    g.order = Math.min(g.order, pc.order);
    g.list.push(p);
  }
  const ordered = [...groups.values()].sort((a, b) => a.order - b.order);
  // Each piece keeps a stable identity: the first piece of a case letter is "import:D" (as before); a piece
  // split off from it is "import:D:D4". Renaming a piece therefore keeps its bookcase, look and all.
  const usedLetter = new Set();
  const out = [];
  const usedKeys = new Set();
  for (const g of ordered) {
    const sortPos = p => layout.get(String(p.code || '').toLowerCase())?.order ?? 1e8;
    const list = g.list.sort((a, b) => sortPos(a) - sortPos(b) || codeCompare(a.code, b.code) || ((a.pos ?? 1e9) - (b.pos ?? 1e9)) || a.order - b.order);
    let gen;
    if (g.key) gen = `import:${g.key}`;
    else {
      const letter = caseOf(list[0].code);
      gen = usedLetter.has(letter) ? `import:${letter}:${list[0].code}` : `import:${letter}`;
      usedLetter.add(letter);
    }
    usedKeys.add(gen);
    const rooms = [...new Set(list.map(p => layout.get(String(p.code || '').toLowerCase())?.room || cases[p.code]?.room).filter(Boolean))];
    const description = rooms.length ? rooms.map(prettyRoom).join(' · ') : null;
    const items = [];
    let last;
    for (const p of list) {
      if (p.code !== last) {
        if (last !== undefined) items.push({ kind: 'break' });
        const note = layout.get(String(p.code || '').toLowerCase())?.note || cases[p.code]?.note;
        if (p.code && g.key !== 'Loose') items.push({ kind: 'label', text: note ? `${p.code} · ${note}` : p.code });
        last = p.code;
      }
      items.push({ kind: 'book', book_id: p.bookId, display: display.get(p.bookId) || 'inherit' });
    }
    const existing = db.prepare('SELECT id FROM shelves WHERE generated_by = ?').get(gen);
    let id;
    if (existing) {
      id = existing.id;
      if (!rebuild) { out.push({ id, name: g.name, rebuilt: false }); continue; }
      updateShelf(id, { name: g.name, description });
    } else {
      id = createShelf({ name: g.name, description, kind: 'manual', display: 'mixed', generated_by: gen, collection: 'physical' });
    }
    saveShelfItems(id, items);
    out.push({ id, name: g.name, slug: getShelf(id).slug, books: list.length, rebuilt: true });
  }
  if (rebuild) {
    // Generated bookcases that no longer hold anything (a piece was merged into another) are removed.
    for (const s of db.prepare("SELECT id, generated_by FROM shelves WHERE generated_by LIKE 'import:%' AND generated_by <> 'import:all'").all()) {
      if (!usedKeys.has(s.generated_by)) db.prepare('DELETE FROM shelves WHERE id = ?').run(s.id);
    }
    // Home bookcases appear in house order, where the first of them used to be.
    const all = db.prepare('SELECT id, generated_by FROM shelves ORDER BY position, id').all();
    const home = out.map(o => o.id);
    const homeSet = new Set(home);
    const at = all.findIndex(s => homeSet.has(s.id));
    const rest = all.filter(s => !homeSet.has(s.id)).map(s => s.id);
    const order = at < 0 ? [...rest, ...home] : [...rest.slice(0, at), ...home, ...rest.slice(at)];
    const pos = db.prepare('UPDATE shelves SET position = ? WHERE id = ?');
    order.forEach((id, i) => pos.run(i, id));
  }
  // A single "whole house" smart shelf, grouped by shelf code.
  if (!getDb().prepare("SELECT id FROM shelves WHERE generated_by = 'import:all'").get()) {
    createShelf({ name: 'The Whole House', description: 'Every physical book, shelf by shelf', kind: 'smart', sort: 'location',
      rules: { has: 'physical', groupBy: 'location' }, display: 'spine', generated_by: 'import:all', collection: 'physical' });
  }
  return out;
}
