// Turns a Drive file name + folder path into a tidy title, author, series and issue.
// Ported from the Woodshop Library site (js/data.js describe()); the woodworking rules are kept, and anything
// that doesn't match them falls back to a cleaned-up file name, so it works for any kind of collection.

const EXT = /\.(pdf|epub|mobi|azw3?|cbz|cbr|djvu|zip|docx?|txt|rtf|jpe?g|png|gif|webp|svg|dxf|ai|stl|crv|step|stp|skp|mp3|m4b|mp4)$/i;

/** book | magazine | manual | poster | plan | cnc | other — from words in the folder path. */
export function kindOf(folder) {
  const f = `/${String(folder || '').toLowerCase()}`;
  if (f.includes('/manuals')) return 'manual';
  if (f.includes('/posters') || f.includes('/charts') || f.includes('/maps')) return 'poster';
  if (f.includes('/magazines') || f.includes('magazine')) return 'magazine';
  if (f.includes('plans')) return 'plan';
  if (f.includes('cnc')) return 'cnc';
  if (f.includes('book') || f.includes('textbooks') || f.includes('guides')) return 'book';
  return 'other';
}

/** The "binding" shown on the card for each kind (none of these count as a print copy at home). */
export const KIND_BINDING = { book: 'Ebook', magazine: 'Magazine', manual: 'Manual', poster: 'Poster', plan: 'Plan', cnc: 'CNC file', other: 'Digital file' };
export const KIND_LABEL = { book: 'Books & guides', magazine: 'Magazines', manual: 'Manuals', poster: 'Posters & charts', plan: 'Plans', cnc: 'CNC files', other: 'Other' };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * @param {{name: string, folder: string}} file
 * @returns {{title, author, series, issue, seriesIndex, kind, sort}}
 */
export function describe(file) {
  const base = String(file.name || '').replace(EXT, '');
  const kind = kindOf(file.folder);
  let title = base, author = '', series = '', issue = '', seriesIndex = null, sort = base.toLowerCase();
  let m;
  if ((m = /^Fine Woodworking\s+0*(\d+)$/i.exec(base))) {
    series = 'Fine Woodworking'; seriesIndex = Number(m[1]); issue = `#${m[1]}`; title = `Fine Woodworking ${issue}`; sort = `fww ${m[1].padStart(4, '0')}`;
  } else if ((m = /^Popular Woodworking\s+(\d{4})-(\d{2})\s+No\.?\s*(\d+)/i.exec(base))) {
    series = 'Popular Woodworking'; seriesIndex = Number(m[3]); issue = `No. ${m[3]}`;
    title = `Popular Woodworking ${issue} · ${MONTHS[Number(m[2]) - 1] || m[2]} ${m[1]}`; sort = `pw ${m[1]}-${m[2]}`;
  } else if (kind === 'magazine') {
    title = base.replace(/[._,]+/g, ' ').replace(/\bTrue\s?PDF\b|\bFRENCH\b|\bHQ\b/gi, '').replace(/\s{2,}/g, ' ').trim();
    const sm = /^(.*?)[\s(–-]*\b((?:January|February|March|April|May|June|July|August|September|October|November|December|Spring|Summer|Fall|Autumn|Winter|Issue|No|Vol|\d{1,4})\b.*)$/i.exec(title);
    if (sm && sm[1]) {
      series = sm[1].replace(/[\s(–-]+$/, '').trim();
      issue = sm[2].replace(/[()]/g, '').replace(/\s{2,}/g, ' ').trim();
      const n = /(?:No\.?|Issue|#)\s*(\d+)/i.exec(issue);
      if (n) seriesIndex = Number(n[1]);
    }
  } else if (kind === 'book') {
    const parts = base.split(/\s+-\s+/);
    const last = parts.length > 1 ? parts[parts.length - 1].trim() : '';
    const nameLike = /^by\s/i.test(last) || (last.split(/\s+/).length <= 4 && !/\d|,|&|\band\b|\b(construction|projects?|guide|furniture|woodworking|plans?|press|editors?)\b/i.test(last));
    if (last && nameLike) { parts.pop(); author = last.replace(/^by\s+/i, '').trim(); }
    title = parts.join(' – ').replace(/_+/g, ' ');
  } else if (kind === 'poster' && (m = /^CWHI_([A-Za-z]{3})([A-Za-z]{3})(\d{2})_(.+)$/i.exec(base))) {
    title = m[4].replace(/[_-]+/g, ' ').replace(/\bposter\b/i, '').replace(/routerbits/i, 'router bits').replace(/\s{2,}/g, ' ').trim();
    title = title.charAt(0).toUpperCase() + title.slice(1);
    author = `Canadian Woodworking, ${m[1]}/${m[2]} 20${m[3]}`;
  } else if (kind === 'manual') {
    title = base.replace(/_+/g, ' ').replace(/Chordless/g, 'Cordless').replace(/\s{2,}/g, ' ').trim();
  } else {
    title = base.replace(/_+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s{2,}/g, ' ').trim();
  }
  // Generic magazines elsewhere (e.g. "National Geographic 2019-05"): pull a year-month issue out of the name.
  if (!series && kind === 'magazine' && (m = /^(.*?)[\s_-]+((?:19|20)\d{2})[-_ ](\d{2})\b/.exec(base))) {
    series = m[1].replace(/[_]+/g, ' ').trim(); issue = `${MONTHS[Number(m[3]) - 1] || m[3]} ${m[2]}`;
  }
  return { title: title || base, author, series, issue, seriesIndex, kind, sort };
}

/** Spine colours the Woodshop site used for the two big magazine runs (applied as series colours if none chosen). */
export const SERIES_LOOKS = {
  'fine woodworking': { color: '#efe8da', text: '#3b2a1a' },
  'popular woodworking': { color: '#9c2f1f', text: '#f6ead6' },
};
