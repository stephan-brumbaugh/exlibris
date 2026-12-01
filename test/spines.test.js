// Designed spines, cover strips/palettes and the holiday calendar.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'exl-spine-test-'));
process.env.DATA_DIR = tmp;
const { ensureDirs } = await import('../src/config.js');
const { openDb } = await import('../src/db.js');
const books = await import('../src/books.js');
const sp = await import('../src/spines.js');
const { saveCover } = await import('../src/covers.js');
const { occasionFor, OCCASIONS, decorArt, GARLANDS } = await import('../public/js/seasonal.js');

before(() => { ensureDirs(); openDb(path.join(tmp, 't.db')); });

test('a series shares one spine design; genres pick suitable lettering', async () => {
  const img = await sharp({ create: { width: 300, height: 450, channels: 3, background: '#1b2a4a' } })
    .composite([{ input: Buffer.from('<svg width="300" height="450"><circle cx="150" cy="200" r="90" fill="#e9b44c"/></svg>') }]).jpeg().toBuffer();
  const c = await saveCover(img);
  const ids = [1, 2, 3].map(n => books.createBook({ title: `Dragon Book ${n}`, authors: 'A. Writer', series: 'Dragon Saga', series_index: n, tags: 'Fantasy', ...(n === 1 ? { cover: c.file } : {}) }));
  assert.equal(await sp.backfillPalettes(), 1);
  books.invalidateSeriesColors();
  const d = ids.map(id => books.publicBook(books.getBook(id), []).spine.d);
  assert.equal(new Set(d.map(x => x.font)).size, 1, 'same lettering across the series');
  assert.equal(new Set(d.map(x => x.accent)).size, 1, 'same accent across the series');
  assert.ok(d[0].accent && /^#[0-9a-f]{6}$/.test(d[0].accent));
  assert.equal(d[0].genre, 'fantasy');
  assert.ok(['cinzel', 'uncial', 'cormorant'].includes(d[0].font));
  assert.equal(sp.genreOf('A Murder at the Manor'), 'mystery');
  assert.equal(sp.genreOf('Starship Odyssey: a science fiction novel'), 'scifi');
  // deterministic
  assert.deepEqual(books.publicBook(books.getBook(ids[1]), []).spine.d, d[1]);
  // the cover's left edge is cut once and kept
  const strip = await sp.coverStrip(c.file);
  assert.ok(fs.existsSync(strip));
  const m = await sharp(strip).metadata();
  assert.ok(m.height > m.width * 3);
  // a new cover resets the palette so it is worked out again
  books.updateBook(ids[0], { cover: c.file });
  assert.equal(books.getBook(ids[0]).cover_palette, null);
});

test('spine photos keep their proportions', () => {
  const id = books.createBook({ title: 'Photo', spine_image: 5, spine_ratio: 0.12 });
  assert.equal(books.publicBook(books.getBook(id), []).spine.ratio, 0.12);
});

test('the calendar: holidays first, then school, then seasons', () => {
  const on = (y, m, d, cfg) => occasionFor(new Date(y, m - 1, d), cfg)?.key ?? null;
  assert.equal(on(2026, 11, 30), 'christmas');
  assert.equal(on(2026, 11, 26), 'thanksgiving');
  assert.equal(on(2027, 1, 1), 'newyear');
  assert.equal(on(2027, 1, 20), 'winter');
  assert.equal(on(2027, 3, 28), 'easter'); // Easter Sunday 2027
  assert.equal(on(2027, 10, 31), 'halloween');
  assert.equal(on(2027, 8, 20), 'backtoschool');
  assert.equal(on(2027, 8, 20, { schoolStart: '09-08' }), 'summer');
  assert.equal(on(2027, 9, 8, { schoolStart: '09-08' }), 'backtoschool');
  assert.equal(on(2027, 7, 4, { off: ['july4'] }), 'summer');
  assert.equal(on(2027, 7, 4, { holidays: false, seasons: false }), null);
  assert.equal(on(2027, 7, 4, { enabled: false }), null);
});

test('every occasion has a garland and drawings', () => {
  for (const o of OCCASIONS) {
    assert.ok(GARLANDS[o.garland], o.key);
    for (const k of o.decor) assert.ok(decorArt(k), `${o.key}: ${k}`);
  }
});
