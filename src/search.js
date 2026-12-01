// Search across book titles and catalogued contents (topics), plus "Surprise me" — ported from the Woodshop Library.
import { getDb } from './db.js';
import { queryBooks, withFiles } from './books.js';

/** Words and "quoted phrases" -> an FTS5 query where every term must match (prefix match on words). */
export function ftsQuery(q) {
  const phrases = [];
  const rest = String(q || '').replace(/"([^"]+)"/g, (_, p) => { phrases.push(p); return ' '; });
  const clean = s => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const words = clean(rest).split(' ').filter(w => w.length > 1 || /\d/.test(w));
  const parts = [...phrases.map(p => clean(p)).filter(Boolean).map(p => `"${p}"`), ...words.map(w => `"${w}"*`)];
  return parts.join(' AND ');
}

const filterSql = (f, args) => {
  const w = ['b.hidden = 0'];
  if (f.skill) { w.push('t.skill = @skill'); args.skill = f.skill; }
  if (f.kind) { w.push('b.kind = @kind'); args.kind = f.kind; }
  if (f.hideColumns) w.push("t.kind <> 'column'");
  return w.join(' AND ');
};

/**
 * Returns { groups: [{ book, topics: [...], topicCount, titleMatch }], total, topicTotal }.
 * Groups are scored: projects count most, regular columns least, a title match adds a little.
 */
export function searchAll(q, f = {}, { limit = 60 } = {}) {
  const db = getDb();
  const fq = ftsQuery(q);
  const groups = new Map();
  const ensure = id => { if (!groups.has(id)) groups.set(id, { bookId: id, topics: [], topicCount: 0, score: 0, titleMatch: false }); return groups.get(id); };
  if (fq || f.skill || f.kind) {
    const args = {};
    const where = filterSql(f, args);
    const sql = fq
      ? `SELECT t.*, b.id AS bid FROM topics_fts JOIN book_topics t ON t.id = topics_fts.rowid JOIN books b ON b.id = t.book_id WHERE topics_fts MATCH @fq AND ${where} LIMIT 5000`
      : `SELECT t.*, b.id AS bid FROM book_topics t JOIN books b ON b.id = t.book_id WHERE ${where} LIMIT 5000`;
    if (fq) args.fq = fq;
    let rows = [];
    try { rows = db.prepare(sql).all(args); } catch { rows = []; } // a malformed query just finds nothing
    for (const r of rows) {
      const g = ensure(r.bid);
      g.topicCount++;
      g.score += r.kind === 'project' ? 3 : r.kind === 'column' ? 0.5 : 1.5;
      if (g.topics.length < 8) g.topics.push(topicOut(r));
    }
  }
  if (q && q.trim() && !f.skill) {
    for (const b of queryBooks({ q: q.trim() }, { sort: 'title', limit: 300 })) {
      if (f.kind && b.kind !== f.kind) continue;
      const g = ensure(b.id); g.titleMatch = true; g.score += 2;
    }
  }
  const sorted = [...groups.values()].sort((a, b) => b.score - a.score);
  const page = sorted.slice(0, limit);
  const books = new Map(withFiles(queryBooks({ ids: page.map(g => g.bookId) }, {})).map(b => [b.id, b]));
  return {
    total: sorted.length,
    topicTotal: sorted.reduce((n, g) => n + g.topicCount, 0),
    groups: page.map(g => ({ ...g, book: books.get(g.bookId) })).filter(g => g.book),
  };
}

export function topicOut(r) {
  return { id: r.id, topic: r.topic, printed: r.printed_page, pdf: r.pdf_page, contentsPdf: r.contents_pdf_page, kind: r.kind, skill: r.skill || '', estimated: !!r.skill_estimated };
}

export function bookTopics(bookId) {
  return getDb().prepare('SELECT * FROM book_topics WHERE book_id = ? ORDER BY position, id LIMIT 3000').all(bookId).map(topicOut);
}

/** A random project, optionally by skill level and kind of publication. */
export function surprise(f = {}) {
  const db = getDb();
  const args = {};
  const where = [`t.kind = 'project'`, filterSql({ ...f, hideColumns: false }, args)].join(' AND ');
  const count = db.prepare(`SELECT COUNT(*) n FROM book_topics t JOIN books b ON b.id = t.book_id WHERE ${where}`).get(args).n;
  if (!count) return { count: 0 };
  const r = db.prepare(`SELECT t.*, b.id AS bid FROM book_topics t JOIN books b ON b.id = t.book_id WHERE ${where} LIMIT 1 OFFSET ${Math.floor(Math.random() * count)}`).get(args);
  const book = withFiles(queryBooks({ ids: [r.bid] }, {}))[0];
  return { count, topic: topicOut(r), book };
}

/** What the search filters can offer: kinds of publication present and whether any topics exist. */
export function searchFacets() {
  const db = getDb();
  return {
    kinds: db.prepare("SELECT kind, COUNT(*) n FROM books WHERE kind IS NOT NULL AND hidden = 0 GROUP BY kind ORDER BY n DESC").all(),
    topics: db.prepare('SELECT COUNT(*) n FROM book_topics').get().n,
    projects: db.prepare("SELECT COUNT(*) n FROM book_topics WHERE kind = 'project'").get().n,
  };
}
