// Home layout (pieces of furniture, house order) and Library order (categories, collapsing copies).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'exl-library-test-'));
process.env.DATA_DIR = tmp;
const { ensureDirs } = await import('../src/config.js');
const { openDb, getDb } = await import('../src/db.js');
const books = await import('../src/books.js');
const I = await import('../src/importer.js');
const L = await import('../src/library.js');
const { listShelves } = await import('../src/shelves.js');

before(() => { ensureDirs(); openDb(path.join(tmp, 't.db')); });

test('a shelf in another room splits off its case; saving follows the house order', () => {
  const db = getDb();
  const add = (title, authors, location, pos, extra = {}) => books.createBook({ title, authors, location, location_position: pos, binding: 'Hardback', ...extra });
  add('Dragon One', 'A. Writer', 'D1', 1, { series: 'Dragons', series_index: 1 });
  add('Dragon Two', 'A. Writer', 'D2', 1, { series: 'Dragons', series_index: 2 });
  add('On the TV', 'B. Writer', 'D4', 1);
  add('By the chair', 'C. Writer', 'D5', 1);
  add('Built-in', 'D. Writer', 'E1', 1);
  add('Pie Recipes', 'Cook', 'I1', 1);
  I.rememberPhysicalShelves(['D1', 'D2', 'D4', 'D5', 'E1', 'I1'], {
    D1: { room: 'Bedroom Right', note: 'Dresser Top' }, D2: { room: 'Bedroom Left', note: 'Stack' },
    D4: { room: 'Livingroom', note: 'Media Center' }, D5: { room: 'Livingroom', note: 'Side Table' },
    E1: { room: 'Bedroom Left' }, I1: { room: 'Kitchen' },
  });
  const lay = I.houseLayout();
  const piece = Object.fromEntries(lay.map(r => [r.code, r.piece]));
  assert.equal(piece.D1, 'Bookcase D');
  assert.equal(piece.D2, 'Bookcase D', 'left/right of the same room stay together');
  assert.equal(piece.D4, 'Media Center');
  assert.equal(piece.D5, 'Side Table');
  // Move the kitchen before the bedroom built-ins and save.
  const order = ['D1', 'D2', 'D4', 'D5', 'I1', 'E1'].map(c => lay.find(r => r.code === c));
  const built = I.saveHouseLayout(order);
  assert.deepEqual(built.map(b => b.name), ['Bookcase D', 'Media Center', 'Side Table', 'Bookcase I', 'Bookcase E']);
  const names = listShelves({}).map(s => s.name).filter(n => n !== 'The Whole House');
  assert.deepEqual(names, ['Bookcase D', 'Media Center', 'Side Table', 'Bookcase I', 'Bookcase E']);
  assert.equal(db.prepare("SELECT room FROM books WHERE location = 'D4'").get().room, 'Livingroom');
  // Renaming a piece keeps its bookcase.
  const before = db.prepare("SELECT id FROM shelves WHERE name = 'Media Center'").get().id;
  I.saveHouseLayout(I.houseLayout().map(r => (r.code === 'D4' ? { ...r, piece: 'TV Shelf' } : r)));
  assert.equal(db.prepare("SELECT name FROM shelves WHERE id = ?").get(before).name, 'TV Shelf');
});

test('categories: hand-set wins, then tags, then hints', () => {
  assert.equal(L.classify({ title: 'X', tags: 'Juvenile fiction, Adventure' }), 'young');
  assert.equal(L.classify({ title: 'X', tags: 'Fantasy fiction' }), 'fiction');
  assert.equal(L.classify({ title: 'The Joy of Cooking', tags: '' }), 'cookbook');
  assert.equal(L.classify({ title: 'Untitled thing', room: 'Kitchen' }), 'cookbook');
  assert.equal(L.classify({ title: 'Team of Rivals', tags: 'United States, History, Civil War' }), 'history');
  assert.equal(L.classify({ title: 'Book Two', series: 'Saga' }), 'fiction');
  assert.equal(L.classify({ title: 'Mystery Object' }), 'unsorted');
  assert.equal(L.classify({ title: 'Mystery Object', category: 'reference' }), 'reference');
});

test('copies of the same edition collapse; different editions do not', () => {
  const k = L.editionKey;
  const a = { title: 'The 39 Clues: The Black Circle', authors: 'Patrick Carman', binding: 'Hardback' };
  assert.equal(k(a), k({ ...a }));
  assert.notEqual(k({ title: 'Joy of Cooking', authors: 'Irma S. Rombauer; Marion Rombauer Becker', binding: 'Hardback' }),
    k({ title: 'Joy of Cooking', authors: 'Irma S. Rombauer; Marion Rombauer Becker; Ethan Becker', binding: 'Hardback' }));
  assert.notEqual(k({ ...a, published: '1997' }), k({ ...a, published: '2006' }));
  assert.notEqual(k(a), k({ ...a, binding: 'Paperback' }));
  // In the library view the two copies show once, with both shelves listed.
  const id1 = books.createBook({ ...a, location: 'B4', location_position: 1 });
  const id2 = books.createBook({ ...a, location: 'B4', location_position: 21 });
  const item = L.libraryCases().flatMap(c => c.items).find(i => i.kind === 'book' && i.book.title === a.title);
  assert.equal(item.copies.length, 2);
  assert.deepEqual(item.copies.map(c => c.id).sort(), [id1, id2].sort());
});

test('the main library starts as shelved at home, keeps your arrangement and adds new books at the end', async () => {
  const M = await import('../src/mainlib.js');
  const { items } = M.arranged();
  const tags = items.filter(i => i.kind === 'label').map(i => i.text);
  assert.ok(tags.some(t => t.startsWith('D4')), 'a tag per shelf code');
  const firstBooks = items.filter(i => i.kind === 'book').map(i => i.book_id);
  // Rearrange: reverse the books, add a gap and a tag.
  const mine = [{ kind: 'label', text: 'Favourites' }, ...firstBooks.slice().reverse().map(id => ({ kind: 'book', book_id: id, display: 'cover' })), { kind: 'space', width: 60 }];
  M.saveArrangement(mine);
  const again = M.arranged().items;
  assert.equal(again[0].text, 'Favourites');
  assert.deepEqual(again.filter(i => i.kind === 'book').map(i => i.book_id), firstBooks.slice().reverse());
  const added = books.createBook({ title: 'Brand New', authors: 'X', location: 'A3', binding: 'Paperback' });
  const later = M.arranged().items;
  assert.equal(later.at(-1).book_id, added);
  assert.match(later.at(-2).text, /New books/);
  // Library order: each section starts with its name.
  const lib = M.libraryOrder({});
  assert.equal(lib[0].kind, 'label');
});
