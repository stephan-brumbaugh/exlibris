// Designed spines: for books without a spine photo, a spine that looks like a real one — a strip of the
// cover's own art, a lettering style that suits the genre, accent colours taken from the cover and a
// publisher mark. Books in a series always share one design, so a series reads as a set on the shelf.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { getDb } from './db.js';
import { config } from './config.js';
import { hashString } from './util.js';

// Lettering by genre. The names are keys into SPINE_FONTS in public/js/shelf-render.js.
const GENRES = [
  ['children', /\b(juvenile|children|kids|picture book|middle grade|early reader|young readers)\b/i, ['fredoka', 'josefin']],
  ['horror', /\b(horror|haunt|ghost|vampire|zombie|occult|demon|gothic|ouija)\w*/i, ['pirata', 'oswald', 'special']],
  ['scifi', /\b(science fiction|sci-?fi|space ?(opera|ship)?|galax|robot|cyberpunk|dystopi|alien|android|time travel|starship|interstellar)\w*/i, ['orbitron', 'oswald', 'bebas']],
  ['fantasy', /\b(fantasy|dragon|magic|wizard|fae|faerie|witch|sorcer|myth|elves|elven|kingdom|throne|court of|sword|realm|quest|prophecy|spell)\w*/i, ['cinzel', 'uncial', 'cormorant', 'cinzel']],
  ['romance', /\b(romance|romantic|love stor|regency|courtship|rom-?com|bride|duke)\w*/i, ['playfair', 'dancing', 'abril']],
  ['mystery', /\b(mystery|mysteries|detective|crime|murder|thriller|suspense|spy|noir|whodunit|killer|heist)\w*/i, ['special', 'oswald', 'bebas', 'baskerville']],
  ['classic', /\b(classic|histor|biograph|memoir|war|philosoph|poetry|literary|antiquit|ancient|victorian)\w*/i, ['cormorant', 'baskerville', 'playfair']],
  ['nonfiction', /\b(business|science|self-help|cook|recipe|psycholog|computer|technolog|programming|guide|handbook|manual|woodwork|craft|garden|health|finance|education|teaching)\w*/i, ['josefin', 'oswald', 'baskerville', 'bebas']],
];
const GENERAL = ['baskerville', 'playfair', 'josefin', 'oswald', 'cormorant', 'abril', 'baskerville'];

export function genreOf(text) {
  for (const [name, re] of GENRES) if (re.test(text)) return name;
  return 'general';
}
function fontsFor(genre) { return (GENRES.find(g => g[0] === genre) || [, , GENERAL])[2]; }

// A series' genre comes from every book in it, so all of them get the same lettering.
// A series' accent colour comes from its first book with a cover, so every book in it matches.
let seriesGenres = null, seriesAccents = null, seriesGenresAt = 0;
function loadSeries() {
  if (seriesGenres && Date.now() - seriesGenresAt < 5 * 60_000) return;
  const text = new Map();
  seriesAccents = new Map();
  for (const r of getDb().prepare("SELECT series, title, tags, cover_palette FROM books WHERE COALESCE(series,'') <> '' ORDER BY series_index IS NULL, series_index, id").all()) {
    const k = r.series.toLowerCase().trim();
    text.set(k, `${text.get(k) || r.series} ${r.title} ${r.tags || ''}`);
    if (!seriesAccents.has(k) && r.cover_palette) { try { const a = JSON.parse(r.cover_palette).accent; if (a) seriesAccents.set(k, a); } catch { /* ignore */ } }
  }
  seriesGenres = new Map([...text].map(([k, t]) => [k, genreOf(t)]));
  seriesGenresAt = Date.now();
}
function seriesGenre(series) { loadSeries(); return seriesGenres.get(String(series).toLowerCase().trim()) || 'general'; }
function seriesAccent(series) { loadSeries(); return seriesAccents.get(String(series).toLowerCase().trim()) || null; }
export function invalidateSpineCache() { seriesGenres = null; }

const WITH_ART = ['art', 'split', 'band', 'art', 'cloth', 'stripe'];
const NO_ART = ['band', 'cloth', 'stripe', 'band'];

/** The design for a book's generated spine. Everything is deterministic, so a spine never changes by itself. */
export function spineDesign(b) {
  const setKey = b.series ? `series:${String(b.series).toLowerCase().trim()}` : `${b.id}:${b.title}`;
  const set = hashString(`design:${setKey}`);
  const genre = b.series ? seriesGenre(b.series) : genreOf(`${b.title} ${b.subtitle || ''} ${b.tags || ''}`);
  const fonts = fontsFor(genre);
  let pal = null;
  try { pal = b.cover_palette ? JSON.parse(b.cover_palette) : null; } catch { /* ignore */ }
  const binding = String(b.binding || '').toLowerCase();
  const list = b.cover ? WITH_ART : NO_ART;
  let tpl = list[set % list.length];
  if (binding === 'magazine') tpl = b.cover ? 'art' : 'stripe';
  return {
    tpl,
    font: fonts[(set >> 7) % fonts.length],
    genre,
    mark: b.publisher ? hashString(String(b.publisher).toLowerCase()) % 6 : (set >> 13) % 6,
    accent: (b.series ? seriesAccent(b.series) : null) || pal?.accent || null,
    art: b.cover ? `/covers/strip/${b.cover}` : null,
  };
}

/* ───────── Cover strips and palettes ───────── */

function hex(r, g, b) { return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }

/** Accent, light and dark colours from a cover: the accent is the most vivid colour that covers a fair area. */
export async function coverPalette(buf) {
  const { data, info } = await sharp(buf).resize(24, 36, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const buckets = new Map();
  for (let i = 0; i < data.length; i += info.channels) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const e = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += r; e.g += g; e.b += b; buckets.set(key, e);
  }
  const cols = [...buckets.values()].map(e => {
    const r = e.r / e.n, g = e.g / e.n, b = e.b / e.n;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 510, s = max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255));
    return { r, g, b, n: e.n, l, s };
  });
  const by = f => cols.slice().sort((a, b) => f(b) - f(a))[0];
  const accent = by(c => (c.n >= 6 ? 1 : 0.3) * c.s * (1 - Math.abs(c.l - 0.55)) * Math.sqrt(c.n));
  const light = by(c => (c.l > 0.7 ? 1 : 0) * Math.sqrt(c.n) + c.l * 0.1);
  const dark = by(c => (c.l < 0.25 ? 1 : 0) * Math.sqrt(c.n) + (1 - c.l) * 0.1);
  return { accent: hex(accent.r, accent.g, accent.b), light: hex(light.r, light.g, light.b), dark: hex(dark.r, dark.g, dark.b) };
}

/** Fill in palettes for covers that don't have one yet (a few hundred at a time; cheap). */
export async function backfillPalettes(limit = 300) {
  const db = getDb();
  const rows = db.prepare("SELECT id, cover FROM books WHERE COALESCE(cover,'') <> '' AND cover_palette IS NULL LIMIT ?").all(limit);
  const upd = db.prepare('UPDATE books SET cover_palette = ? WHERE id = ?');
  for (const r of rows) {
    let pal = '{}';
    try { pal = JSON.stringify(await coverPalette(fs.readFileSync(path.join(config.coversDir, r.cover)))); } catch { /* missing file */ }
    upd.run(pal, r.id);
  }
  return rows.length;
}

const STRIP_DIR = () => path.join(config.coversDir, 'strips');

/** The left edge of a cover (where the art wraps round to the spine), made once and kept. */
export async function coverStrip(file) {
  if (!/^[a-z0-9]+\.jpg$/i.test(file)) return null;
  const out = path.join(STRIP_DIR(), file);
  if (fs.existsSync(out)) return out;
  const src = path.join(config.coversDir, file);
  if (!fs.existsSync(src)) return null;
  fs.mkdirSync(STRIP_DIR(), { recursive: true });
  const meta = await sharp(src).metadata();
  const w = Math.max(8, Math.round(meta.width * 0.16));
  await sharp(src).extract({ left: 0, top: 0, width: w, height: meta.height }).resize({ width: 72 }).jpeg({ quality: 78 }).toFile(out);
  return out;
}
