// Google Drive folders as library sources: sync files into books, import an optional catalogue Sheet
// (Files + Topics tabs) into searchable contents, fetch covers, and keep folder bookcases fed with new files.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import XLSX from 'xlsx';
import { config } from './config.js';
import { getDb } from './db.js';
import { createBook, updateBook, getBook, findExactMatch, PHYSICAL_SQL, invalidateSeriesColors } from './books.js';
import { createShelf, getShelf, saveShelfItems, addBooksToShelf, listShelves } from './shelves.js';
import { walkFolder, parseDriveId, getFile, downloadFile, exportSheetXlsx, thumbnailCandidates } from './drive.js';
import { describe, KIND_BINDING, SERIES_LOOKS } from './describe.js';
import { topicKind, estimateSkill } from './skill.js';
import { saveCover } from './covers.js';
import { parseEpub } from './ingest.js';
import { sleep } from './util.js';

const run = promisify(execFile);
const SKIP_NAMES = /^(\.ds_store|thumbs\.db|desktop\.ini|icon\r?)$/i;
const GOOGLE_NATIVE = /^application\/vnd\.google-apps\./;

/* ───────── Sources ───────── */
export function listSources() {
  const db = getDb();
  return db.prepare('SELECT * FROM sources ORDER BY name').all().map(s => ({
    ...s,
    items: db.prepare('SELECT COUNT(*) n FROM books WHERE source_id = ? AND drive_missing = 0').get(s.id).n,
    missing: db.prepare('SELECT COUNT(*) n FROM books WHERE source_id = ? AND drive_missing = 1').get(s.id).n,
    topics: db.prepare('SELECT COUNT(*) n FROM book_topics t JOIN books b ON b.id = t.book_id WHERE b.source_id = ?').get(s.id).n,
    noCover: db.prepare("SELECT COUNT(*) n FROM books WHERE source_id = ? AND COALESCE(cover,'') = ''").get(s.id).n,
    last_result: s.last_result ? JSON.parse(s.last_result) : null,
  }));
}

export function getSource(id) { return getDb().prepare('SELECT * FROM sources WHERE id = ?').get(Number(id)); }

export async function addSource({ folder, name, types, sheet, headerRow, collection }) {
  const folderId = parseDriveId(folder);
  if (!folderId) throw new Error('Paste the folder’s link from Google Drive (or its id)');
  const f = await getFile(folderId); // proves we can see it
  const sheetId = sheet ? parseDriveId(sheet) : null;
  const info = getDb().prepare(`INSERT INTO sources (name, folder_id, root_name, types, sheet_id, header_row, collection) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(name || f.name, folderId, f.name, cleanTypes(types), sheetId, Number(headerRow) || 5, ['digital', 'any'].includes(collection) ? collection : 'digital');
  return Number(info.lastInsertRowid);
}

export function updateSource(id, data) {
  const s = getSource(id);
  if (!s) throw new Error('Source not found');
  getDb().prepare('UPDATE sources SET name = ?, types = ?, sheet_id = ?, header_row = ?, auto_sync = ? WHERE id = ?').run(
    data.name ?? s.name, data.types !== undefined ? cleanTypes(data.types) : s.types,
    data.sheet !== undefined ? (parseDriveId(data.sheet) || null) : s.sheet_id,
    data.headerRow !== undefined ? Number(data.headerRow) || 5 : s.header_row,
    data.auto_sync !== undefined ? (data.auto_sync ? 1 : 0) : s.auto_sync, s.id);
}

/** Remove a source. Entries that are only Drive links are deleted; anything that is also a print copy or has local files just loses its Drive link. */
export function removeSource(id) {
  const db = getDb();
  let removed = 0, kept = 0;
  db.transaction(() => {
    for (const b of db.prepare('SELECT id FROM books WHERE source_id = ?').all(id)) {
      const local = db.prepare(`SELECT 1 FROM books WHERE id = ? AND (${PHYSICAL_SQL} OR EXISTS (SELECT 1 FROM book_files f WHERE f.book_id = books.id))`).get(b.id);
      if (local) { db.prepare("UPDATE books SET drive_id = NULL, drive_folder = NULL, source_id = NULL, drive_missing = 0 WHERE id = ?").run(b.id); kept++; }
      else { db.prepare('DELETE FROM books WHERE id = ?').run(b.id); removed++; }
    }
    db.prepare('DELETE FROM sources WHERE id = ?').run(id);
    db.prepare("INSERT INTO topics_fts(topics_fts) VALUES('rebuild')").run();
  })();
  return { removed, kept };
}

function cleanTypes(t) {
  const list = String(t || '').toLowerCase().split(/[\s,;]+/).map(x => x.replace(/^\./, '')).filter(Boolean);
  return list.length ? [...new Set(list)].join(',') : null;
}

/* ───────── Sync ───────── */
function wanted(file, types) {
  if (SKIP_NAMES.test(file.name) || file.name.startsWith('._')) return false;
  if (GOOGLE_NATIVE.test(file.mimeType || '')) return false;
  if (!types) return true;
  const ext = path.extname(file.name).slice(1).toLowerCase();
  return types.split(',').includes(ext);
}

/** Make sure the two big woodworking magazine runs keep their familiar spine colours (unless already chosen). */
function seedSeriesLooks(series) {
  const look = SERIES_LOOKS[String(series || '').toLowerCase()];
  if (!look) return;
  const db = getDb();
  if (db.prepare('SELECT 1 FROM series_info WHERE name = ? COLLATE NOCASE').get(series)) return;
  db.prepare('INSERT INTO series_info (name, color, text_color) VALUES (?, ?, ?)').run(series, look.color, look.text);
  invalidateSeriesColors();
}

export async function syncSource(id, job) {
  const db = getDb();
  const src = getSource(id);
  if (!src) throw new Error('Source not found');
  job?.msg(`Reading “${src.name}” from Google Drive…`);
  try {
    const { root, files, folders } = await walkFolder(src.folder_id, { onFolder: p => job?.msg(`Reading ${p}…`) });
    const list = files.filter(f => wanted(f, src.types));
    job?.total(list.length);
    const seen = new Set();
    const res = { files: list.length, folders: folders.length, added: 0, updated: 0, joined: 0, missing: 0, back: 0 };
    const added = [];
    db.transaction(() => {
      for (const f of list) {
        seen.add(f.id);
        const d = describe({ name: f.name, folder: f.folder });
        const existing = db.prepare('SELECT * FROM books WHERE drive_id = ?').get(f.id);
        const driveFields = {
          drive_name: f.name, drive_folder: f.folder, drive_mime: f.mimeType, drive_size: f.size ? Number(f.size) : null,
          drive_modified: f.modifiedTime || null, drive_thumb: f.thumbnailLink || null, drive_missing: 0, source_id: src.id, kind: d.kind,
        };
        if (existing) {
          const upd = { ...driveFields };
          // A renamed file gets its new title, unless the title was edited by hand.
          if (existing.drive_name !== f.name && existing.title === describe({ name: existing.drive_name || '', folder: existing.drive_folder || '' }).title) {
            Object.assign(upd, { title: d.title, authors: existing.authors || d.author || null });
          }
          if (existing.drive_missing) res.back++;
          updateBook(existing.id, upd);
          res.updated++;
        } else {
          // The same title already here as a print copy (or local file) with the same author? Join them.
          const twin = d.kind === 'book' && d.author ? findExactMatch(d.title, d.author) : null;
          if (twin && !twin.drive_id) { updateBook(twin.id, driveFields); res.joined++; added.push(twin.id); }
          else {
            const bookId = createBook({ title: d.title, authors: d.author || null, series: d.series || null, series_index: d.seriesIndex,
              binding: KIND_BINDING[d.kind] || 'Digital file', source: 'drive', ...driveFields, drive_id: f.id });
            added.push(bookId); res.added++;
          }
          if (d.series) seedSeriesLooks(d.series);
        }
        job?.tick(f.name);
      }
      // Files gone from Drive are flagged, never deleted, so their shelf places and contents survive.
      for (const b of db.prepare('SELECT id, drive_id FROM books WHERE source_id = ? AND drive_missing = 0').all(src.id)) {
        if (!seen.has(b.drive_id)) { db.prepare('UPDATE books SET drive_missing = 1 WHERE id = ?').run(b.id); res.missing++; }
      }
    })();
    if (root.name !== src.root_name) db.prepare('UPDATE sources SET root_name = ? WHERE id = ?').run(root.name, src.id);
    res.shelved = feedShelves(src.id, added);
    if (src.sheet_id) {
      job?.msg('Reading the catalogue Sheet…');
      Object.assign(res, await importCatalogue(src.id, await exportSheetXlsx(src.sheet_id)));
    }
    db.prepare("UPDATE sources SET last_sync = datetime('now'), last_result = ?, error = NULL WHERE id = ?").run(JSON.stringify(res), src.id);
    return res;
  } catch (e) {
    db.prepare("UPDATE sources SET last_sync = datetime('now'), error = ? WHERE id = ?").run(e.message, src.id);
    throw e;
  }
}

/* ───────── Folder bookcases ───────── */
/** Sub-folders of a source with item counts, for "make a bookcase from this folder". */
export function folderTree(sourceId) {
  const rows = getDb().prepare('SELECT drive_folder AS folder, COUNT(*) n FROM books WHERE source_id = ? AND drive_missing = 0 GROUP BY drive_folder').all(sourceId);
  const totals = new Map();
  for (const r of rows) {
    const parts = String(r.folder || '').split('/');
    for (let i = 1; i <= parts.length; i++) {
      const p = parts.slice(0, i).join('/');
      totals.set(p, (totals.get(p) || 0) + r.n);
    }
  }
  const feeds = new Map();
  for (const s of listShelves()) if (s.rules?.feed && Number(s.rules.feed.source) === Number(sourceId)) feeds.set(s.rules.feed.folder, { id: s.id, name: s.name });
  return [...totals.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([folder, n]) => ({ folder, n, depth: folder.split('/').length - 1, shelf: feeds.get(folder) || null }));
}

const SORT_BY = {
  natural: (a, b) => (a.series || '~').localeCompare(b.series || '~') || (a.series_index ?? 1e9) - (b.series_index ?? 1e9) || a.title.localeCompare(b.title, undefined, { numeric: true }),
  title: (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }),
  newest: (a, b) => String(b.drive_modified || '').localeCompare(String(a.drive_modified || '')),
};

/**
 * Create a hand-arrangeable bookcase holding everything in a Drive folder (and its sub-folders).
 * New files that later appear in that folder are added to the end of it automatically.
 * opts: { name, theme, display, labelEvery (start a labelled shelf every N issues of a series), section }
 */
export function createFolderShelf(sourceId, folder, opts = {}) {
  const db = getDb();
  const books = db.prepare("SELECT id, title, series, series_index, drive_modified FROM books WHERE source_id = ? AND drive_missing = 0 AND (drive_folder = ? OR drive_folder LIKE ? ESCAPE '\\')")
    .all(sourceId, folder, `${folder.replace(/[\\%_]/g, m => '\\' + m)}/%`).sort(SORT_BY[opts.sort] || SORT_BY.natural);
  const name = opts.name || folder.split('/').pop();
  const id = createShelf({ name, kind: 'manual', collection: 'digital', display: opts.display === 'spine' ? 'mixed' : (opts.display || 'cover'),
    theme: opts.theme ? { preset: opts.theme } : {}, rules: { feed: { source: Number(sourceId), folder } } });
  if (opts.section) db.prepare('UPDATE shelves SET section = ? WHERE id = ?').run(opts.section, id);
  const every = Number(opts.labelEvery) || 0;
  const items = [];
  let lastBand = null;
  for (const b of books) {
    if (every && b.series && Number.isFinite(b.series_index)) {
      const band = Math.floor((b.series_index - 1) / every);
      if (band !== lastBand) {
        if (items.length) items.push({ kind: 'break' });
        items.push({ kind: 'label', text: `${b.series} ${band * every + 1}–${(band + 1) * every}`, size: 'plaque' });
        lastBand = band;
      }
    }
    items.push({ kind: 'book', book_id: b.id, display: opts.display === 'spine' ? 'spine' : 'inherit' });
  }
  saveShelfItems(id, items);
  return id;
}

/** New files go to the end of the bookcase fed by the deepest matching folder (like the Woodshop site's byFolder rule). */
export function feedShelves(sourceId, bookIds) {
  if (!bookIds.length) return 0;
  const feeds = listShelves().filter(s => s.kind === 'manual' && s.rules?.feed && Number(s.rules.feed.source) === Number(sourceId))
    .sort((a, b) => b.rules.feed.folder.length - a.rules.feed.folder.length);
  if (!feeds.length) return 0;
  const db = getDb();
  const onShelf = new Set(db.prepare(`SELECT i.book_id FROM shelf_items i JOIN shelves s ON s.id = i.shelf_id WHERE i.kind = 'book' AND s.id IN (${feeds.map(f => f.id).join(',')})`).all().map(r => r.book_id));
  const byShelf = new Map();
  for (const id of bookIds) {
    if (onShelf.has(id)) continue;
    const b = getBook(id);
    const f = feeds.find(s => b.drive_folder === s.rules.feed.folder || String(b.drive_folder).startsWith(s.rules.feed.folder + '/'));
    if (!f) continue;
    if (!byShelf.has(f.id)) byShelf.set(f.id, []);
    byShelf.get(f.id).push(id);
  }
  let n = 0;
  for (const [shelfId, ids] of byShelf) n += addBooksToShelf(shelfId, ids);
  return n;
}

/* ───────── Catalogue Sheet (Files + Topics tabs) ───────── */
const ID_RE = /\/d\/([\w-]{10,})|[?&]id=([\w-]{10,})/;
const idFrom = v => { const m = ID_RE.exec(String(v || '')); return m ? (m[1] || m[2]) : ''; };
const SKILL_COLS = ['skill level', 'skill', 'complexity', 'difficulty'];
const cellStr = v => (v === null || v === undefined ? '' : String(v).trim());

function normLevel(s) {
  const t = String(s).toLowerCase();
  if (/begin|easy|novice|^1$/.test(t)) return 'Beginner';
  if (/adv|hard|expert|^3$/.test(t)) return 'Advanced';
  if (/inter|medium|^2$/.test(t)) return 'Intermediate';
  return String(s);
}

/** Rows of a tab as {header: value}, with headers taken from `headerRow` (or found automatically). */
function tabRows(wb, nameRe, headerRow, mustHave) {
  const name = wb.SheetNames.find(n => nameRe.test(n));
  if (!name) return null;
  // Keep blank rows so "header row 5" means row 5 of the sheet.
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true });
  const isHeader = r => (r || []).some(c => mustHave.test(cellStr(c)));
  let h = headerRow - 1;
  if (!isHeader(rows[h])) h = rows.findIndex(isHeader);
  if (h < 0) return null;
  const heads = rows[h].map(c => cellStr(c).toLowerCase());
  return rows.slice(h + 1).map(r => Object.fromEntries(heads.map((k, i) => [k, r[i]]).filter(([k, v]) => k && v !== null && v !== ''))).filter(o => Object.keys(o).length);
}
const pick = (o, ...names) => { for (const n of names) if (o[n] !== undefined && o[n] !== '') return o[n]; return null; };

/**
 * Import a catalogue workbook: the Files tab adds page counts / status / skill to each Drive file,
 * the Topics tab becomes each file's searchable contents. Topics are matched to files by the Drive id
 * inside "File link" — never by file name.
 */
export async function importCatalogue(sourceId, xlsxBuf) {
  const db = getDb();
  const src = getSource(sourceId);
  const wb = XLSX.read(xlsxBuf, { type: 'buffer' });
  const files = tabRows(wb, /^files$/i, src?.header_row || 5, /^(drive file id|file link)$/i) || [];
  const topics = tabRows(wb, /^topics$/i, src?.header_row || 5, /^(topic|topic \/ project|project)$/i) || [];
  if (!files.length && !topics.length) throw new Error('The workbook has no “Files” or “Topics” tab with headers like “File link”');
  const byDrive = new Map(db.prepare('SELECT id, drive_id, kind, title FROM books WHERE drive_id IS NOT NULL').all().map(b => [b.drive_id, b]));
  const fileSkill = new Map();
  let filesMatched = 0;
  db.transaction(() => {
    for (const r of files) {
      const id = cellStr(pick(r, 'drive file id')) || idFrom(pick(r, 'file link'));
      const b = id && byDrive.get(id);
      if (!b) continue;
      filesMatched++;
      const upd = { catalogue_status: cellStr(pick(r, 'catalogue status')) || null };
      const pages = Number(pick(r, 'pdf pages'));
      const cur = getBook(b.id);
      if (pages > 0 && (!cur.pages || cur.pages_source === 'catalogue')) { upd.pages = pages; upd.pages_source = 'catalogue'; }
      updateBook(b.id, upd);
      const sk = pick(r, ...SKILL_COLS);
      if (sk) fileSkill.set(b.id, normLevel(sk));
    }
  })();
  // Topics: replace the contents of every file this catalogue covers.
  const grouped = new Map();
  for (const r of topics) {
    const t = cellStr(pick(r, 'topic / project', 'topic', 'project', 'title'));
    const id = idFrom(pick(r, 'file link')) || cellStr(pick(r, 'drive file id'));
    const b = id && byDrive.get(id);
    if (!t || !b) continue;
    if (!grouped.has(b.id)) grouped.set(b.id, []);
    grouped.get(b.id).push({ t, r });
  }
  const ins = db.prepare(`INSERT INTO book_topics (book_id, position, topic, printed_page, pdf_page, contents_pdf_page, origin, kind, skill, skill_estimated)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  let topicCount = 0;
  db.transaction(() => {
    for (const [bookId, list] of grouped) {
      db.prepare('DELETE FROM book_topics WHERE book_id = ?').run(bookId);
      const b = byDrive.get(getBook(bookId).drive_id);
      const fileCtx = { kind: b.kind, title: b.title };
      list.forEach(({ t, r }, i) => {
        const origin = cellStr(pick(r, 'source'));
        const kind = topicKind(t, origin, fileCtx);
        const given = pick(r, ...SKILL_COLS) || fileSkill.get(bookId);
        const s = given ? { level: normLevel(given), estimated: false } : estimateSkill(t, fileCtx, kind);
        ins.run(bookId, i, t, cellStr(pick(r, 'printed page')) || null, cellStr(pick(r, 'pdf page')) || null, cellStr(pick(r, 'contents pdf page')) || null,
          origin || null, kind, s.level || '', s.estimated ? 1 : 0);
        topicCount++;
      });
    }
    db.prepare("INSERT INTO topics_fts(topics_fts) VALUES('rebuild')").run();
  })();
  return { catalogueFiles: filesMatched, topics: topicCount, topicFiles: grouped.size };
}

/* ───────── Covers ───────── */
async function renderFirstPage(buf, name) {
  const ext = path.extname(name).slice(1).toLowerCase();
  if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) return buf;
  const tmp = path.join(config.tmpDir, `drv-${process.pid}-${Date.now()}.${ext || 'bin'}`);
  fs.writeFileSync(tmp, buf);
  try {
    if (ext === 'pdf') {
      await run('pdftoppm', ['-jpeg', '-f', '1', '-l', '1', '-scale-to', '900', '-singlefile', tmp, `${tmp}-c`], { timeout: 60000 });
      return fs.existsSync(`${tmp}-c.jpg`) ? fs.readFileSync(`${tmp}-c.jpg`) : null;
    }
    if (ext === 'epub') return parseEpub(tmp).coverBuffer || null;
    return null;
  } finally { for (const f of [tmp, `${tmp}-c.jpg`]) fs.rm(f, { force: true }, () => {}); }
}

/** Covers for Drive items: Drive's thumbnail first, then its image server, then render page 1 of the file. */
export async function fetchDriveCovers(job, { sourceId = null, retry = false, maxMb = 150 } = {}) {
  const db = getDb();
  const rows = db.prepare(`SELECT * FROM books WHERE drive_id IS NOT NULL AND drive_missing = 0 AND COALESCE(cover,'') = ''
    ${sourceId ? 'AND source_id = ?' : ''} ${retry ? '' : 'AND cover_tried_at IS NULL'} ORDER BY id`).all(...(sourceId ? [sourceId] : []));
  job?.total(rows.length);
  const res = { covers: 0, failed: 0 };
  for (const b of rows) {
    if (job?.cancelled()) break;
    let buf = null;
    for (const u of thumbnailCandidates(b)) {
      try {
        const r = await fetch(u, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'ExLibris/1.0' } });
        if (r.ok && (r.headers.get('content-type') || '').startsWith('image/')) { buf = Buffer.from(await r.arrayBuffer()); if (buf.length > 2000) break; buf = null; }
      } catch { /* try the next one */ }
      await sleep(250);
    }
    if (!buf && /pdf|epub|image/i.test(`${b.drive_mime} ${b.drive_name}`) && (!b.drive_size || b.drive_size < maxMb * 1048576)) {
      try { buf = await renderFirstPage(await downloadFile(b.drive_id, maxMb * 1048576), b.drive_name || 'file.pdf'); } catch (e) { job?.log(`  ${b.title}: ${e.message}`); }
    }
    const saved = buf ? await saveCover(buf) : null;
    if (saved) { updateBook(b.id, { cover: saved.file, cover_color: saved.color, cover_tried_at: new Date().toISOString() }); res.covers++; }
    else { updateBook(b.id, { cover_tried_at: new Date().toISOString() }); res.failed++; job?.log(`– no cover: ${b.title}`); }
    job?.tick(b.title);
  }
  return res;
}
