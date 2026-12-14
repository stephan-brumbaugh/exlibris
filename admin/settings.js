import { api, el, guard, toast, pageData, app } from './common.js';
import { OCCASIONS, SEASONAL_DEFAULTS, occasionFor } from '/js/seasonal.js';

const root = app();
let { site, autoMetadata } = await api('GET', '/settings');
const presets = pageData.presets;

const title = el('input', { value: site.title });
const tagline = el('input', { value: site.tagline || '' });
const intro = el('textarea', {}); intro.value = site.homeIntro || '';
let preset = site.theme?.preset || 'walnut';
const sw = el('div', { class: 'swatches' });
function drawSwatches() {
  sw.replaceChildren(...Object.entries(presets).map(([k, p]) => el('button', { class: `swatch${preset === k ? ' on' : ''}`, onclick: () => { preset = k; drawSwatches(); } },
    el('div', { class: 'sw', style: { background: p.back === 'transparent' ? p.page : p.back, borderBottom: `6px solid ${p.plank.startsWith('rgba') ? '#9fb0b5' : p.plank}` } },
      ...[p.wood, '#8c3b2b', '#2f4858', p.accent, '#3d5a40'].map((c, i) => el('i', { style: { background: c, height: `${18 + (i * 7) % 14}px` } }))),
    el('div', { class: 'lb' }, p.label))));
}
drawSwatches();
const auto = el('input', { type: 'checkbox', checked: autoMetadata });
const pubLib = el('input', { type: 'checkbox', checked: site.publicLibrary !== false });
const pubDl = el('input', { type: 'checkbox', checked: site.publicDownloads !== false });
const media = await api('GET', '/media');
const logo = el('select', {}, el('option', { value: '' }, '❦ (the built-in mark)'), ...media.map(m => el('option', { value: m.id, selected: Number(site.logo) === m.id }, m.original_name || `Image ${m.id}`)));
const rowH = el('input', { type: 'number', min: 160, max: 380, step: 10, value: site.theme?.rowHeight || 250 });
const lighting = el('select', {}, ...[['', 'Preset default'], ['none', 'Even'], ['warm', 'Warm lamp'], ['cool', 'Cool daylight'], ['spot', 'Shelf spotlights']].map(([v, l]) => el('option', { value: v, selected: (site.theme?.lighting || '') === v }, l)));
const layout = el('select', {}, el('option', { value: 'fixed', selected: (site.theme?.layout || 'fixed') === 'fixed' }, 'Keep arrangements exactly; scale bookcases to fit'), el('option', { value: 'fluid', selected: site.theme?.layout === 'fluid' }, 'Let books re-flow to fill each screen'));
// Holidays & seasons
const sea = { ...SEASONAL_DEFAULTS, ...(site.seasonal || {}) };
const seaOn = el('input', { type: 'checkbox', checked: sea.enabled });
const groupBox = Object.fromEntries(['holidays', 'school', 'seasons'].map(g => [g, el('input', { type: 'checkbox', checked: sea[g] })]));
const occBox = Object.fromEntries(OCCASIONS.map(o => [o.key, el('input', { type: 'checkbox', checked: !(sea.off || []).includes(o.key) })]));
const mmdd = v => { const d = el('input', { type: 'date' }); d.value = `${new Date().getFullYear()}-${v}`; return d; };
const schoolStart = mmdd(sea.schoolStart), schoolEnd = mmdd(sea.schoolEnd);
const amount = el('select', {}, ...[['lights', 'Just the garlands and string lights'], ['some', 'Garlands plus a few ornaments'], ['lots', 'Garlands plus ornaments on most shelves'], ['none', 'Nothing (seasonal decorations off)']].map(([v, l]) => el('option', { value: v, selected: sea.amount === v }, l)));
const effects = el('input', { type: 'checkbox', checked: sea.effects });
const fmt = d => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
function seasonalPanel() {
  const y = new Date().getFullYear();
  const now = occasionFor(new Date(), sea);
  const groupLabels = { holidays: 'Holidays', school: 'School calendar', seasons: 'Seasons (between holidays)' };
  return el('section', { class: 'panel stack' }, el('h2', {}, 'Holidays & seasons'),
    el('p', { class: 'muted small' }, 'Every bookcase is decorated for the time of year — string lights or a garland along each shelf, and ornaments in the free space at the ends of shelves. Your own decorations stay where you put them. A bookcase can opt out in its Look tab.'),
    el('p', {}, 'Showing today: ', el('b', {}, now ? now.label : 'nothing'), now ? el('a', { href: `/?season=${now.key}`, target: '_blank', style: { marginLeft: '8px' } }, 'see it ↗') : null),
    el('label', { class: 'inline' }, seaOn, 'Decorate for holidays and seasons'),
    el('label', {}, 'How much', amount),
    el('label', { class: 'inline' }, effects, 'Falling snow, leaves, hearts or confetti (skipped for visitors who turn motion down)'),
    ...['holidays', 'school', 'seasons'].map(g => el('div', { class: 'stack' },
      el('label', { class: 'inline' }, groupBox[g], el('b', {}, groupLabels[g])),
      g === 'school' ? el('div', { class: 'row' }, el('label', {}, 'First day of school', schoolStart), el('label', {}, 'Last day of school', schoolEnd)) : null,
      el('div', { class: 'season-list' }, ...OCCASIONS.filter(o => o.group === g).map(o => {
        const [a, b] = o.when(y, { schoolStart: sea.schoolStart, schoolEnd: sea.schoolEnd });
        return el('label', { class: 'inline' }, occBox[o.key], `${o.label} `, el('span', { class: 'small muted' }, `${fmt(a)} – ${fmt(b)}`), ' ', el('a', { class: 'small', href: `/?season=${o.key}`, target: '_blank' }, 'preview'));
      })))),
    el('p', { class: 'small muted' }, 'Preview any time of year by adding ?season=halloween (or ?date=2027-10-31) to a page address; ?season=none hides them.'));
}

const heights = el('select', {}, ...[['true', 'All the same height'], ['false', 'Varied, like real books']].map(([v, l]) => el('option', { value: v, selected: String(site.theme?.evenHeights !== false && site.theme?.evenHeights !== 'false') === v }, l)));
const seriesShelf = el('select', {}, ...[[3, 'with 3 or more books'], [4, 'with 4 or more books'], [6, 'with 6 or more books'], [10, 'with 10 or more books'], [0, 'never (series stay with their author)']].map(([v, l]) => el('option', { value: v, selected: Number(site.librarySeriesShelf ?? 4) === v }, l)));
const font = el('select', {}, ...[['serif', 'Book serif'], ['classic', 'Garamond'], ['sans', 'Modern sans'], ['typewriter', 'Typewriter']].map(([v, l]) => el('option', { value: v, selected: (site.theme?.font || 'serif') === v }, l)));

root.append(
  el('section', { class: 'panel stack' }, el('h2', {}, 'Library'),
    el('div', { class: 'form-grid' }, el('label', {}, 'Name', title), el('label', {}, 'Tagline', tagline), el('label', { class: 'wide' }, 'Welcome text on the home page (optional)', intro))),
  el('section', { class: 'panel stack' }, el('h2', {}, 'Default look'),
    el('p', { class: 'muted small' }, 'Used by the home page and by every shelf that has not picked its own style.'), sw,
    el('div', { class: 'form-grid' }, el('label', {}, 'Shelf height (px)', rowH), el('label', {}, 'Lighting', lighting), el('label', {}, 'Page font', font), el('label', {}, 'Book heights', heights), el('label', {}, 'Library order: a series gets its own shelf', seriesShelf), el('label', {}, 'On different screens', layout))),
  seasonalPanel(),
  el('section', { class: 'panel stack' }, el('h2', {}, 'Visitors'),
    el('label', { class: 'inline' }, pubLib, 'Anyone can browse the library without signing in'),
    el('label', { class: 'inline' }, pubDl, 'Visitors can download e-books and PDFs (you always can when signed in)'),
    el('label', {}, 'Logo beside the library name (upload images on the Decorations page)', logo)),
  el('section', { class: 'panel stack' }, el('h2', {}, 'Covers & details'),
    el('label', { class: 'inline' }, auto, 'Automatically look up covers, descriptions and page counts for new books'),
    el('p', { class: 'small muted' }, 'Runs after imports, uploads and scans, and every few hours for anything still missing. Each book is looked up once, slowly, on Open Library and Google Books. Page counts prefer the most common hardcover edition, then paperback, and set how thick each spine is drawn.')),
  el('div', { class: 'row' }, el('button', { class: 'btn primary', onclick: guard(async () => {
    const theme = { preset, rowHeight: Number(rowH.value) || 250, font: font.value, layout: layout.value, evenHeights: heights.value === 'true' };
    if (lighting.value) theme.lighting = lighting.value;
    site = (await api('PUT', '/settings', { title: title.value, tagline: tagline.value, homeIntro: intro.value, theme, autoMetadata: auto.checked,
      publicLibrary: pubLib.checked, publicDownloads: pubDl.checked, logo: logo.value || null, librarySeriesShelf: Number(seriesShelf.value),
      seasonal: { enabled: seaOn.checked, holidays: groupBox.holidays.checked, school: groupBox.school.checked, seasons: groupBox.seasons.checked,
        off: OCCASIONS.filter(o => !occBox[o.key].checked).map(o => o.key), schoolStart: schoolStart.value.slice(5) || '08-20', schoolEnd: schoolEnd.value.slice(5) || '06-05',
        amount: amount.value, effects: effects.checked } })).site;
    toast('Saved');
  }) }, 'Save settings')),
  el('section', { class: 'panel stack', style: { marginTop: '18px' } }, el('h2', {}, 'Admin password'),
    (() => {
      const cur = el('input', { type: 'password', autocomplete: 'current-password' }), next = el('input', { type: 'password', autocomplete: 'new-password', minlength: 8 });
      return el('div', { class: 'row' }, el('label', {}, 'Current', cur), el('label', {}, 'New (8+ characters)', next),
        el('button', { class: 'btn', style: { alignSelf: 'flex-end' }, onclick: guard(async () => { await api('POST', '/password', { current: cur.value, next: next.value }); cur.value = next.value = ''; toast('Password changed. Other sessions were signed out.'); }) }, 'Change'));
    })(),
    el('p', { class: 'small muted' }, 'If you ever get locked out, set ADMIN_PASSWORD in the app’s environment and restart it.')),
);
