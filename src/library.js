// "Library order": every book at home arranged the way a library would shelve it — fiction by author with
// series kept together (big series on a shelf of their own), children's books apart, non-fiction by subject,
// cookbooks in their own case. It is worked out on the fly and never changes where books really are.
import { getDb } from './db.js';
import { PHYSICAL_SQL, withFiles } from './books.js';
import { normTitle } from './util.js';

/** Categories, in the order the library is laid out. `group` is the bookcase each one goes in. */
export const CATEGORIES = [
  { key: 'fiction', label: 'Fiction', group: 'fiction' },
  { key: 'young', label: "Children's & young readers", group: 'young' },
  { key: 'history', label: 'History', group: 'nonfiction' },
  { key: 'biography', label: 'Biography & memoir', group: 'nonfiction' },
  { key: 'science', label: 'Science, space & nature', group: 'nonfiction' },
  { key: 'religion', label: 'Religion & philosophy', group: 'nonfiction' },
  { key: 'arts', label: 'Arts, crafts & hobbies', group: 'nonfiction' },
  { key: 'home', label: 'Home, building & garden', group: 'nonfiction' },
  { key: 'selfhelp', label: 'Business & self-help', group: 'nonfiction' },
  { key: 'travel', label: 'Travel & places', group: 'nonfiction' },
  { key: 'reference', label: 'Reference', group: 'nonfiction' },
  { key: 'nonfiction', label: 'Other non-fiction', group: 'nonfiction' },
  { key: 'cookbook', label: 'Cookbooks', group: 'cookbook' },
  { key: 'unsorted', label: 'Not sorted yet', group: 'unsorted' },
];
const CAT = Object.fromEntries(CATEGORIES.map((c, i) => [c.key, { ...c, rank: i }]));
export const GROUPS = [
  { key: 'fiction', name: 'Fiction', description: 'By author; series stay together, and long series get a shelf of their own' },
  { key: 'young', name: "Children's & Young Readers", description: 'By author; series stay together' },
  { key: 'nonfiction', name: 'Non-fiction', description: 'By subject, then author' },
  { key: 'cookbook', name: 'Cookbooks', description: 'By author' },
  { key: 'unsorted', name: 'Not Sorted Yet', description: 'Give these a category on their edit page (or in bulk on the Books page) and they move to the right case' },
];

const SUBJECTS = [
  ['cookbook', /\b(cook(ing|ery|book)s?|recipes?|baking|culinary|cuisine|grilling|barbecue|canning|desserts?)\b/],
  ['biography', /\b(biograph\w*|autobiograph\w*|memoirs?|diar(y|ies)|letters of)\b/],
  ['history', /\b(history|historical (study|studies)|world war|civil war|ancient (rome|greece|egypt)|military history|archaeolog\w*)\b/],
  ['science', /\b(science|physics|chemistry|biology|astronom\w*|space (flight|exploration)|cosmolog\w*|nature|natural history|animals?|birds?|plants?|botany|geology|mathematics|medicine|universe|evolution|ecology|engineering)\b/],
  ['religion', /\b(religion|bible|christian\w*|theolog\w*|spiritual\w*|philosoph\w*|prayer|church|buddhis\w*|islam|judaism|ethics)\b/],
  ['arts', /\b(art|arts|painting|drawing|music|photograph\w*|crafts?|woodwork\w*|knitting|sewing|quilting|hobb(y|ies)|games?|puzzles?|film|movies?|design|architecture)\b/],
  ['home', /\b(house|houses|home (improvement|repair)|building|construction|carpentry|gardening|garden|landscap\w*|homesteading|tiny houses?|interior)\b/],
  ['selfhelp', /\b(self-help|business|management|leadership|personal finance|finance|money|economics|marketing|career|success|productivity|parenting|relationships|psychology|adulting)\b/],
  ['travel', /\b(travel|guidebooks?|atlas\w*|maps?|geography|voyages?|description and travel)\b/],
  ['reference', /\b(dictionar(y|ies)|encyclop(a)?edias?|reference|thesaurus|almanac|handbooks?|manuals?|field guides?)\b/],
];
const YOUNG = /\b(juvenile|children'?s|middle grade|young adult|picture books?|kids|early readers?|readers? \(|ya fiction|for young readers)\b/;
const FICTION = /\b(fiction|novels?|fantasy|science fiction|mystery|mysteries|thriller|suspense|romance|horror|adventure stories|short stories|detective|westerns?|fairy tales|legends)\b/;
const NONFIC = /\b(non-?fiction|nonfiction)\b/;

/** Best guess at a book's category (a category set by hand always wins). */
export function classify(b) {
  if (b.category && CAT[b.category]) return b.category;
  const tags = String(b.tags || '').toLowerCase();
  const text = `${tags} ${b.title || ''} ${b.subtitle || ''} ${b.series || ''}`.toLowerCase();
  const subject = SUBJECTS.find(([, re]) => re.test(text))?.[0];
  if (subject === 'cookbook') return 'cookbook';
  if (YOUNG.test(tags)) return 'young';
  if (FICTION.test(tags) && !NONFIC.test(tags)) return 'fiction';
  if (/kitchen/i.test(b.room || '') && !FICTION.test(tags)) return 'cookbook';
  if (subject) return subject;
  if (b.series) return 'fiction';
  if (NONFIC.test(tags)) return 'nonfiction';
  return tags ? 'nonfiction' : 'unsorted';
}

const authorsKey = a => String(a || '').toLowerCase().split(/;|&| and /).map(s => s.replace(/[^a-z]+/g, ' ').trim()).filter(Boolean).sort().join('|');
/**
 * Copies of the same edition collapse into one; different editions stay apart. The same title by the same
 * author(s) in the same binding, with no other detail telling them apart, counts as the same edition.
 */
export function editionKey(b) {
  const ed = String(b.isbn || '').replace(/[^0-9x]/gi, '') || String(b.published || '').slice(0, 4);
  return `${normTitle(b.title, { keepSubtitle: true })}|${authorsKey(b.authors)}|${String(b.binding || '').toLowerCase()}|${ed}`;
}

/** Other copies of the same edition as this book (for "you have 2 copies" on its card). */
export function copiesOf(b) {
  const key = editionKey(b);
  return getDb().prepare(`SELECT id, title, authors, binding, isbn, published, location, location_position, room FROM books
    WHERE title = ? COLLATE NOCASE AND hidden = 0`).all(b.title).filter(x => editionKey(x) === key);
}

const surnameSort = b => (b.author_sort || '~').toLowerCase();

/**
 * The library-order bookcases, ready to draw: [{ shelf: {name, slug, description, display}, items }].
 * opts.seriesShelf: a series with at least this many books gets a shelf of its own (0 = never).
 */
export function libraryCases({ seriesShelf = 4, includeHidden = false } = {}) {
  const rows = getDb().prepare(`SELECT * FROM books WHERE ${PHYSICAL_SQL} ${includeHidden ? '' : 'AND hidden = 0'}`).all();
  // Collapse copies of the same edition.
  const byEdition = new Map();
  for (const b of rows) {
    const k = editionKey(b);
    const e = byEdition.get(k);
    if (e) e.copies.push(b); else byEdition.set(k, { book: b, copies: [b] });
  }
  const entries = [...byEdition.values()];
  const pub = new Map(withFiles(entries.map(e => e.book)).map(b => [b.id, b]));
  for (const e of entries) { e.raw = e.book; e.book = pub.get(e.raw.id); e.cat = classify(e.raw); }

  const out = [];
  for (const g of GROUPS) {
    const list = entries.filter(e => CAT[e.cat].group === g.key);
    if (!list.length) continue;
    // Series blocks, then sort: by subject (non-fiction), then author, then series / title.
    const blocks = [], series = new Map();
    for (const e of list) {
      const s = e.raw.series ? `${e.cat}|${e.raw.series.toLowerCase().trim()}` : null;
      if (s) { if (!series.has(s)) { const blk = { series: e.raw.series, cat: e.cat, entries: [] }; series.set(s, blk); blocks.push(blk); } series.get(s).entries.push(e); }
      else blocks.push({ series: null, cat: e.cat, entries: [e] });
    }
    for (const blk of blocks) {
      blk.entries.sort((a, b) => (a.raw.series_index ?? 1e9) - (b.raw.series_index ?? 1e9) || String(a.raw.sort_title).localeCompare(String(b.raw.sort_title)));
      blk.author = surnameSort(blk.entries[0].raw);
      blk.title = (blk.series || blk.entries[0].raw.sort_title || '').toLowerCase();
    }
    blocks.sort((a, b) => CAT[a.cat].rank - CAT[b.cat].rank || a.author.localeCompare(b.author) || a.title.localeCompare(b.title));

    const items = [];
    const bookItem = e => ({ id: `l-${e.book.id}`, kind: 'book', display: 'inherit', book: e.book,
      copies: e.copies.length > 1 ? e.copies.map(c => ({ id: c.id, location: c.location, position: c.location_position })) : undefined });
    let lastCat = null, ownShelf = false;
    for (const blk of blocks) {
      const big = seriesShelf && blk.series && blk.entries.length >= seriesShelf;
      if (g.key === 'nonfiction' && blk.cat !== lastCat) {
        if (items.length) items.push({ kind: 'break' });
        items.push({ kind: 'label', text: CAT[blk.cat].label });
      } else if (big) {
        if (items.length && items.at(-1).kind !== 'break') items.push({ kind: 'break' });
      } else if (ownShelf) {
        items.push({ kind: 'space', width: 40 }); // a little gap after a long series, then on along the same shelf
      }
      if (big) items.push({ kind: 'label', text: blk.series });
      items.push(...blk.entries.map(bookItem));
      lastCat = blk.cat; ownShelf = big;
    }
    items.forEach((it, i) => { if (!it.id) it.id = `l${g.key}-${i}`; });
    const books = list.length, copies = list.reduce((n, e) => n + e.copies.length, 0);
    out.push({
      shelf: { name: g.name, slug: `library-${g.key}`, description: g.description, display: 'mixed', kind: 'library' },
      items, total: books, copies,
    });
  }
  return out;
}
