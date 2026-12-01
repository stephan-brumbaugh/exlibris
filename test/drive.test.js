// Google Drive sources, catalogue import, folder bookcases and contents search — against a simulated Drive.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import XLSX from 'xlsx';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'exl-drive-test-'));
process.env.DATA_DIR = tmp;
const { ensureDirs } = await import('../src/config.js');
const { openDb, getDb } = await import('../src/db.js');
const drive = await import('../src/drive.js');
const S = await import('../src/sources.js');
const Q = await import('../src/search.js');
const shelves = await import('../src/shelves.js');
const books = await import('../src/books.js');
const { describe } = await import('../src/describe.js');

const FOLDER = 'application/vnd.google-apps.folder';
const tree = {
  ROOTFOLDER01: { name: 'Woodworking', kids: [{ id: 'MAGSFOLDER01', name: 'Magazines', mimeType: FOLDER }, { id: 'BOOKSFOLDER1', name: 'Books and Guides', mimeType: FOLDER }] },
  MAGSFOLDER01: { name: 'Magazines', kids: [{ id: 'FWWFOLDER001', name: 'Fine Woodworking 1-220', mimeType: FOLDER }] },
  FWWFOLDER001: { name: 'Fine Woodworking 1-220', kids: [1, 2, 51, 52].map(n => ({ id: `FWWFILE000${n}`, name: `Fine Woodworking ${n}.pdf`, mimeType: 'application/pdf' })) },
  BOOKSFOLDER1: { name: 'Books and Guides', kids: [{ id: 'BOOKFILE0001', name: 'Shaker Furniture - Christian Becksvoort.pdf', mimeType: 'application/pdf' }, { id: 'DSSTOREFILE1', name: '.DS_Store', mimeType: 'application/octet-stream' }] },
};
let sheetBuf;
function makeSheet() {
  const wb = XLSX.utils.book_new();
  const pad = [[], ['title'], ['note'], []];
  const link = id => `https://drive.google.com/file/d/${id}/view`;
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([...pad,
    ['File', 'Folder', 'Type', 'PDF pages', 'Contents PDF pages', 'Topic entries', 'Catalogue status', 'File link', 'Drive file ID'],
    ['Fine Woodworking 1.pdf', 'Woodworking/Magazines/Fine Woodworking 1-220', 'PDF', 60, '3', 2, 'Contents captured', link('FWWFILE0001'), 'FWWFILE0001'],
    ['Shaker Furniture - Christian Becksvoort.pdf', 'Woodworking/Books and Guides', 'PDF', 240, '5', 1, 'Contents captured', link('BOOKFILE0001'), 'BOOKFILE0001']]), 'Files');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([...pad,
    ['Topic / project', 'Printed page', 'PDF page', 'Magazine / book / file', 'Contents PDF page', 'Source', 'File link', 'Folder'],
    ['Letters', 4, 6, 'x', 3, 'TOC', link('FWWFILE0001'), ''],
    ['Building a Shaker blanket chest', 40, 42, 'x', 3, 'TOC', link('FWWFILE0001'), ''],
    ['Cutting board for beginners', 12, null, 'x', 5, 'TOC', link('BOOKFILE0001'), ''],
    ['Orphan row', 1, 1, 'x', 1, 'TOC', link('UNKNOWNID001'), '']]), 'Topics');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

before(() => {
  ensureDirs(); openDb(path.join(tmp, 't.db'));
  sheetBuf = makeSheet();
  globalThis.fetch = async url => {
    const u = new URL(String(url));
    const json = o => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.pathname.endsWith('/export')) return new Response(sheetBuf, { status: 200, headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } });
    if (u.pathname === '/drive/v3/files') return json({ files: tree[/'([^']+)' in parents/.exec(u.searchParams.get('q'))[1]]?.kids || [] });
    const m = /\/drive\/v3\/files\/([^/]+)$/.exec(u.pathname);
    if (m) return tree[m[1]] ? json({ id: m[1], name: tree[m[1]].name, mimeType: FOLDER }) : new Response('{"error":{"message":"nope"}}', { status: 404 });
    return new Response('no', { status: 404 });
  };
  drive.saveDriveConfig({ apiKey: 'k' });
});

const job = { total() {}, tick() {}, msg() {}, log() {}, cancelled: () => false };

test('folder links are understood', () => {
  assert.equal(drive.parseDriveId('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz-0123?usp=sharing'), '1AbCdEfGhIjKlMnOpQrStUvWxYz-0123');
  assert.equal(drive.parseDriveId('https://docs.google.com/spreadsheets/d/1ExampleSheetId_abcdefghijklmnopqrstuvwxyz/edit#gid=0'), '1ExampleSheetId_abcdefghijklmnopqrstuvwxyz');
  assert.equal(drive.parseDriveId('not a link'), null);
});

test('titles are tidied from file names', () => {
  assert.deepEqual(describe({ name: 'Fine Woodworking 007.pdf', folder: 'Woodworking/Magazines/Fine Woodworking 1-220' }).title, 'Fine Woodworking #7');
  const b = describe({ name: 'Shaker Furniture - Christian Becksvoort.pdf', folder: 'Woodworking/Books and Guides' });
  assert.equal(b.title, 'Shaker Furniture'); assert.equal(b.author, 'Christian Becksvoort'); assert.equal(b.kind, 'book');
});

let srcId, shelfId;
test('a Drive folder syncs into the library, with its catalogue contents', async () => {
  srcId = await S.addSource({ folder: 'https://drive.google.com/drive/folders/ROOTFOLDER01', sheet: 'https://docs.google.com/spreadsheets/d/SHEETID00001/edit' });
  const r = await S.syncSource(srcId, job);
  assert.equal(r.added, 5); // 4 magazines + 1 book; .DS_Store skipped
  assert.equal(r.topics, 3); // the orphan row matches no file
  const fww1 = getDb().prepare("SELECT * FROM books WHERE drive_id = 'FWWFILE0001'").get();
  assert.equal(fww1.title, 'Fine Woodworking #1'); assert.equal(fww1.series_index, 1); assert.equal(fww1.pages, 60); assert.equal(fww1.kind, 'magazine');
  const topics = Q.bookTopics(fww1.id);
  assert.equal(topics.find(t => t.topic === 'Letters').kind, 'column');
  assert.equal(topics.find(t => /blanket chest/.test(t.topic)).kind, 'project');
  // Drive items count as the digital collection and link back to Drive
  const card = books.publicBook(fww1, []);
  assert.ok(card.links.some(l => l.kind === 'drive'));
  assert.equal(books.queryBooks({ collection: 'digital' }).length, 5);
});

test('an existing smart digital bookcase does not fill up with Drive files', () => {
  const ebook = books.createBook({ title: 'An E-book', authors: 'Someone', abs_url: 'http://abs/1' });
  const id = shelves.createShelf({ name: 'Digital Library', kind: 'smart', collection: 'digital', rules: {} });
  const ids = () => shelves.shelfItems(shelves.getShelf(id)).filter(i => i.kind === 'book').map(i => i.book_id ?? i.book?.id);
  assert.deepEqual(ids(), [ebook]);
  shelves.updateShelf(id, { rules: { includeDrive: '1' } });
  assert.ok(ids().length > 1);
});

test('contents search, filters and Surprise me', () => {
  const r = Q.searchAll('blanket chests', { hideColumns: true });
  assert.equal(r.groups[0].book.drive, true);
  assert.match(r.groups[0].topics[0].topic, /blanket chest/);
  assert.equal(Q.searchAll('letters', { hideColumns: true }).topicTotal, 0); // regular columns hidden by default
  assert.equal(Q.searchAll('letters', { hideColumns: false }).topicTotal, 1);
  const s = Q.surprise({ skill: 'Beginner' });
  assert.ok(s.count >= 1 && s.topic.kind === 'project');
});

test('a folder bookcase gets issue plaques and is fed new files; removals are flagged, not deleted', async () => {
  shelfId = S.createFolderShelf(srcId, 'Woodworking/Magazines/Fine Woodworking 1-220', { labelEvery: 50, theme: 'mahogany' });
  const items = shelves.shelfItems(shelves.getShelf(shelfId));
  assert.deepEqual(items.filter(i => i.kind === 'label').map(i => i.text), ['Fine Woodworking 1–50', 'Fine Woodworking 51–100']);
  tree.FWWFOLDER001.kids.push({ id: 'FWWFILE00053', name: 'Fine Woodworking 53.pdf', mimeType: 'application/pdf' });
  tree.FWWFOLDER001.kids = tree.FWWFOLDER001.kids.filter(k => k.id !== 'FWWFILE0002');
  const r = await S.syncSource(srcId, job);
  assert.equal(r.added, 1); assert.equal(r.missing, 1); assert.equal(r.shelved, 1);
  const after = shelves.shelfItems(shelves.getShelf(shelfId)).filter(i => i.kind === 'book').map(i => i.book.title);
  assert.equal(after.at(-1), 'Fine Woodworking #53');
  assert.ok(!after.includes('Fine Woodworking #2')); // missing files drop off the shelves…
  assert.ok(getDb().prepare("SELECT 1 FROM books WHERE drive_id = 'FWWFILE0002'").get()); // …but are not deleted
});

test('removing a source removes its Drive-only entries', () => {
  const r = S.removeSource(srcId);
  assert.equal(r.removed, 6);
  assert.equal(getDb().prepare('SELECT COUNT(*) n FROM book_topics').get().n, 0);
});
