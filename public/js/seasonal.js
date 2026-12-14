// Seasonal decorations: string lights and garlands along every shelf, and little ornaments standing in the
// free space at the ends of shelves — chosen automatically from the date (holidays, the school year and
// the seasons). Everything here is drawn as SVG, so there are no image files to manage.

/* ───────────── The calendar ───────────── */

const D = (y, m, d) => new Date(y, m - 1, d);
const addDays = (dt, n) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);
function nthWeekday(y, m, weekday, n) { // weekday 0 = Sunday
  const first = D(y, m, 1);
  return D(y, m, 1 + ((weekday - first.getDay() + 7) % 7) + (n - 1) * 7);
}
function easter(y) { // Anonymous Gregorian algorithm
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return D(y, month, day);
}
const thanksgiving = y => nthWeekday(y, 11, 4, 4);
function md(s, y, fallback) { const m = /^(\d{1,2})-(\d{1,2})$/.exec(String(s || '')); return m ? D(y, Number(m[1]), Number(m[2])) : D(y, ...fallback); }

/** Every occasion: when it runs (for a given year), and how it decorates. Listed in priority order. */
export const OCCASIONS = [
  { key: 'newyear', label: 'New Year', group: 'holidays', when: y => [D(y, 12, 31), D(y + 1, 1, 2)], garland: 'stars', decor: ['clock', 'champagne', 'sparklers', 'sign:Happy|New Year', 'candle'], effect: 'confetti' },
  { key: 'valentine', label: "Valentine's Day", group: 'holidays', when: y => [D(y, 2, 7), D(y, 2, 14)], garland: 'hearts', decor: ['heartJar', 'roses', 'loveLetter', 'candle', 'sign:Be mine'], effect: 'hearts' },
  { key: 'stpatrick', label: "St Patrick's Day", group: 'holidays', when: y => [D(y, 3, 10), D(y, 3, 17)], garland: 'shamrocks', decor: ['potOfGold', 'shamrockPot', 'rainbow', 'greenHat'] },
  { key: 'easter', label: 'Easter', group: 'holidays', when: y => { const e = easter(y); return [addDays(e, -7), addDays(e, 1)]; }, garland: 'eggs', decor: ['eggBasket', 'bunny', 'tulips', 'chick'] },
  { key: 'july4', label: 'Fourth of July', group: 'holidays', when: y => [D(y, 6, 29), D(y, 7, 5)], garland: 'bunting', decor: ['flagPot', 'sparklers', 'starLantern', 'flagPot'] },
  { key: 'halloween', label: 'Halloween', group: 'holidays', when: y => [D(y, 10, 15), D(y, 10, 31)], garland: 'spooky', decor: ['jackOLantern', 'blackCat', 'cauldron', 'ghost', 'candle', 'jackOLantern', 'sign:Happy|Halloween'], corner: 'web' },
  { key: 'thanksgiving', label: 'Thanksgiving', group: 'holidays', when: y => { const t = thanksgiving(y); return [addDays(t, -6), addDays(t, 1)]; }, garland: 'leaves', decor: ['cornucopia', 'pumpkins', 'pie', 'sign:Give|thanks', 'candle'], effect: 'leaves' },
  { key: 'christmas', label: 'Christmas', group: 'holidays', when: y => [addDays(thanksgiving(y), 2), D(y, 12, 30)], garland: 'xmas', decor: ['tree', 'snowglobe', 'gift', 'candle', 'gingerbread', 'lantern', 'gift', 'tree'], effect: 'snow' },
  { key: 'teachers', label: 'Teacher Appreciation Week', group: 'school', when: y => { const m = nthWeekday(y, 5, 1, 1); return [m, addDays(m, 4)]; }, garland: 'school', decor: ['apple', 'sign:Thank you,|teachers!', 'flowerVase', 'crayons'] },
  { key: 'endofyear', label: 'End of the school year', group: 'school', when: (y, c) => { const e = md(c.schoolEnd, y, [6, 5]); return [addDays(e, -10), addDays(e, 3)]; }, garland: 'grad', decor: ['gradCap', 'diploma', 'sign:Have a great|summer!', 'apple'], effect: 'confetti' },
  { key: 'backtoschool', label: 'Back to school', group: 'school', when: (y, c) => { const s = md(c.schoolStart, y, [8, 20]); return [addDays(s, -7), addDays(s, 13)]; }, garland: 'school', decor: ['apple', 'crayons', 'globe', 'sign:Welcome|back!', 'pencilCup'] },
  { key: 'winter', label: 'Winter', group: 'seasons', when: y => [D(y, 12, 21), D(y + 1, 3, 19)], garland: 'pine', decor: ['snowman', 'cocoa', 'pinecones', 'candle', 'lantern'], effect: 'snow' },
  { key: 'spring', label: 'Spring', group: 'seasons', when: y => [D(y, 3, 20), D(y, 6, 20)], garland: 'flowers', decor: ['tulips', 'seedling', 'wateringCan', 'birdhouse', 'flowerVase'] },
  { key: 'summer', label: 'Summer', group: 'seasons', when: y => [D(y, 6, 21), D(y, 9, 21)], garland: 'pennants', decor: ['shells', 'lemonade', 'cactus', 'beachBall', 'sunglasses'] },
  { key: 'autumn', label: 'Autumn', group: 'seasons', when: y => [D(y, 9, 22), D(y, 12, 20)], garland: 'leaves', decor: ['pumpkins', 'acorns', 'leafVase', 'candle', 'appleBasket'], effect: 'leaves' },
];

export const SEASONAL_DEFAULTS = { enabled: true, holidays: true, school: true, seasons: true, off: [], schoolStart: '08-20', schoolEnd: '06-05', amount: 'some', effects: true };

/** The occasion for a date (holidays first, then the school calendar, then the season), or null. */
export function occasionFor(date, cfg = {}) {
  const c = { ...SEASONAL_DEFAULTS, ...cfg };
  if (!c.enabled) return null;
  const day = D(date.getFullYear(), date.getMonth() + 1, date.getDate());
  for (const o of OCCASIONS) {
    if (!c[o.group] || (c.off || []).includes(o.key)) continue;
    for (const y of [day.getFullYear() - 1, day.getFullYear()]) {
      const [a, b] = o.when(y, c);
      if (day >= a && day <= b) return o;
    }
  }
  return null;
}

/** ?season=halloween or ?date=2026-10-31 in the address previews another time of year. */
export function currentOccasion(cfg) {
  const p = new URLSearchParams(location.search);
  if (p.get('season') === 'none') return null;
  const forced = OCCASIONS.find(o => o.key === p.get('season'));
  if (forced) return forced;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p.get('date') || '');
  return occasionFor(m ? D(+m[1], +m[2], +m[3]) : new Date(), cfg);
}

/* ───────────── Garlands (one tile, repeated along every shelf) ───────────── */

const TILE_W = 240, TILE_H = 44;
const SAGS = [[0, 1, 60, 15, 120, 1], [120, 1, 180, 15, 240, 1]];
function along(n) { // points spread evenly along the two sags
  const pts = [];
  for (const [x0, y0, x1, y1, x2, y2] of SAGS) for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, u = 1 - t;
    pts.push([u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2]);
  }
  return pts;
}
const wire = (color = '#2b2b22', w = 1.6) => `<path d="M0 1 Q60 15 120 1 Q180 15 240 1" fill="none" stroke="${color}" stroke-width="${w}"/>`;
const twinkle = (i, dur = 2.6) => `<animate attributeName="opacity" values="1;.35;1" dur="${dur}s" begin="-${(i * 0.53) % dur}s" repeatCount="indefinite"/>`;
function bulb(x, y, color, i, size = 1) {
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${size})"><circle cy="9" r="10" fill="${color}" opacity=".35" filter="url(#gl)">${twinkle(i)}</circle>` +
    `<rect x="-2.2" y="-1" width="4.4" height="4" rx="1" fill="#3a3a30"/><ellipse cy="8.5" rx="3.6" ry="5.6" fill="${color}">${twinkle(i)}</ellipse><ellipse cx="-1.2" cy="6.5" rx="1" ry="2" fill="#fff" opacity=".7"/></g>`;
}
const GLOW_DEF = '<defs><filter id="gl" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="3"/></filter></defs>';
const MULTI = ['#ff4a3d', '#ffd23f', '#3ddc84', '#3da5ff', '#ff7ad9', '#ff9f1c'];
const WARM = ['#ffd98a', '#ffe7b0', '#ffcf70'];

function tile(inner, h = TILE_H) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_W}" height="${h}" viewBox="0 0 ${TILE_W} ${h}" preserveAspectRatio="xMidYMin meet">${GLOW_DEF}${inner}</svg>`;
}
const flag = (x, y, color, i, letter) => `<g transform="translate(${x.toFixed(1)} ${(y - 1).toFixed(1)}) rotate(${(i % 3) * 3 - 3})"><path d="M-9 0 H9 L0 20 Z" fill="${color}"/><path d="M-9 0 H9" stroke="rgba(0,0,0,.25)"/>${letter ? `<text y="11" text-anchor="middle" font-family="Fredoka, Arial Rounded MT Bold, sans-serif" font-weight="700" font-size="9" fill="#fff">${letter}</text>` : ''}</g>`;
const heart = (c) => `<path d="M0 4 C-6 -3 -13 4 0 13 C13 4 6 -3 0 4Z" fill="${c}"/>`;
const leaf = c => `<path d="M0 0 L3 4 L7 3 L6 7 L10 9 L5 11 L6 15 L1 13 L0 17 L-1 13 L-6 15 L-5 11 L-10 9 L-6 7 L-7 3 L-3 4 Z" fill="${c}"/><path d="M0 2 V17" stroke="rgba(0,0,0,.25)" stroke-width=".8"/>`;
const star = (r, c) => { let d = ''; for (let i = 0; i < 10; i++) { const a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; d += `${i ? 'L' : 'M'}${(Math.cos(a) * rr).toFixed(1)} ${(Math.sin(a) * rr).toFixed(1)}`; } return `<path d="${d}Z" fill="${c}"/>`; };
const shamrock = c => `<g fill="${c}"><circle cx="-4" cy="3" r="4.2"/><circle cx="4" cy="3" r="4.2"/><circle cy="-3.5" r="4.2"/><path d="M0 4 Q1 10 3 13" stroke="${c}" stroke-width="1.5" fill="none"/></g>`;
const egg = (c, s) => `<ellipse cy="9" rx="6" ry="8" fill="${c}"/><path d="M-6 8 Q-3 5 0 8 T6 8" stroke="${s}" stroke-width="1.6" fill="none"/><circle cx="-2" cy="13" r="1.2" fill="${s}"/><circle cx="2.5" cy="13" r="1.2" fill="${s}"/>`;
const flower = (c, i) => `<g>${[0, 72, 144, 216, 288].map(a => `<ellipse rx="3.2" ry="5.5" cy="-5" fill="${c}" transform="rotate(${a + i * 9})"/>`).join('')}<circle r="2.8" fill="#ffcf3f"/></g>`;
const bat = '<path d="M0 3 C-3 -1 -7 -1 -14 2 C-11 3 -10 6 -10 6 C-8 4 -5 5 -4 7 C-3 5 -1 5 0 6 C1 5 3 5 4 7 C5 5 8 4 10 6 C10 6 11 3 14 2 C7 -1 3 -1 0 3Z" fill="#1c1420"/><circle cx="-1" cy="2" r=".6" fill="#ffb347"/><circle cx="1" cy="2" r=".6" fill="#ffb347"/>';

export const GARLANDS = {
  warm: () => tile(wire('#3b3326') + along(5).map(([x, y], i) => bulb(x, y, WARM[i % 3], i, 0.8)).join('')),
  multi: () => tile(wire() + along(5).map(([x, y], i) => bulb(x, y, MULTI[i % MULTI.length], i, 0.8)).join('')),
  xmas: () => tile(wire('#1f3a1f', 2) + along(6).map(([x, y], i) => i % 3 === 1
    ? `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><path d="M0 0 V${6 + (i % 3) * 3}" stroke="#c9a45c" stroke-width=".8"/><g transform="translate(0 ${12 + (i % 3) * 3})"><rect x="-2" y="-8" width="4" height="3" fill="#c9a45c"/><circle r="7" fill="${['#c62828', '#c9a45c', '#1e6b3a', '#2f5fb3'][i % 4]}"/><circle cx="-2.5" cy="-2.5" r="2" fill="#fff" opacity=".5"/></g></g>`
    : bulb(x, y, MULTI[i % MULTI.length], i, 0.85)).join('')),
  spooky: () => tile(wire('#221a26') + along(6).map(([x, y], i) => i % 3 === 2
    ? `<g transform="translate(${x.toFixed(1)} ${(y + 8).toFixed(1)}) scale(1.2)">${bat}<animateTransform attributeName="transform" type="translate" additive="sum" values="0 0;0 3;0 0" dur="3s" begin="-${i * 0.4}s" repeatCount="indefinite"/></g>`
    : bulb(x, y, ['#ff8a1c', '#a35cff'][i % 2], i, 0.85)).join('')),
  stars: () => tile(wire('#8a7440', 1.2) + along(6).map(([x, y], i) => i % 2
    ? `<g transform="translate(${x.toFixed(1)} ${(y + 9).toFixed(1)})"><path d="M0 -9 V-2" stroke="#c9a45c" stroke-width=".8"/>${star(7, i % 4 === 1 ? '#f6d365' : '#e8e8f0')}<animateTransform attributeName="transform" type="rotate" additive="sum" values="-8;8;-8" dur="4s" begin="-${i}s" repeatCount="indefinite"/></g>`
    : bulb(x, y, WARM[i % 3], i, 0.75)).join('')),
  pine: () => tile(`<path d="M0 1 Q60 15 120 1 Q180 15 240 1" fill="none" stroke="#1f4a2c" stroke-width="9" stroke-linecap="round" stroke-dasharray="2 2"/><path d="M0 1 Q60 15 120 1 Q180 15 240 1" fill="none" stroke="#2e6b3f" stroke-width="6" stroke-dasharray="1 3"/>` +
    along(4).map(([x, y], i) => i % 2 ? `<g transform="translate(${x.toFixed(1)} ${(y + 4).toFixed(1)})"><ellipse cy="5" rx="4" ry="6" fill="#7a4e2a"/><path d="M-4 3 H4 M-4 6 H4 M-3 9 H3" stroke="#4e3019" stroke-width="1"/></g>` : bulb(x, y + 2, WARM[i % 3], i, 0.8)).join('')),
  leaves: () => tile(wire('#7a5a34', 1.4) + along(6).map(([x, y], i) => `<g transform="translate(${x.toFixed(1)} ${(y + 1).toFixed(1)}) rotate(${(i * 37) % 50 - 25})">${i % 4 === 3 ? '<ellipse cy="6" rx="4" ry="5" fill="#9b6a2f"/><path d="M-5 2 Q0 -2 5 2 Z" fill="#5e3e1d"/>' : leaf(['#d9622b', '#b8321f', '#e0a526', '#c4471d'][i % 4])}</g>`).join('')),
  hearts: () => tile(wire('#b0405a', 1.2) + along(5).map(([x, y], i) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(i % 3) * 6 - 6})"><path d="M0 0 V3" stroke="#b0405a"/><g transform="translate(0 2) scale(1.1)">${heart(['#e0315a', '#ff8fb1', '#c2185b', '#ffffff'][i % 4])}</g></g>`).join('')),
  shamrocks: () => tile(wire('#3c6b2f', 1.2) + along(5).map(([x, y], i) => `<g transform="translate(${x.toFixed(1)} ${(y + 7).toFixed(1)}) rotate(${(i % 3) * 10 - 10})">${i % 3 === 2 ? '<circle r="5" fill="#e8b923"/><circle r="3.5" fill="none" stroke="#b08910"/>' : shamrock(['#2e9e4f', '#57c26e'][i % 2])}</g>`).join('')),
  eggs: () => tile(wire('#b89a6a', 1.2) + along(5).map(([x, y], i) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(i % 3) * 8 - 8})">${egg(['#ffd6e8', '#c9f0ff', '#fff3b0', '#d8f5c4', '#e3d4ff'][i % 5], ['#ff86b4', '#4fb3e8', '#e6b800', '#6cc24a', '#9a7be0'][i % 5])}</g>`).join('')),
  flowers: () => tile(`<path d="M0 1 Q60 15 120 1 Q180 15 240 1" fill="none" stroke="#5b8a3a" stroke-width="2"/>` + along(6).map(([x, y], i) => `<g transform="translate(${x.toFixed(1)} ${(y + 2).toFixed(1)})">${i % 3 === 1 ? '<ellipse rx="3" ry="6" fill="#6aa84f" transform="rotate(40)"/>' : flower(['#ff9ec7', '#ffffff', '#b8a4ff', '#ffd35c'][i % 4], i)}</g>`).join('')),
  bunting: () => tile(wire('#5a5a5a', 1) + along(6).map(([x, y], i) => i % 3 === 1 ? `<g transform="translate(${x.toFixed(1)} ${(y + 6).toFixed(1)})">${star(6, '#2c4aa8')}</g>` : flag(x, y, ['#c8102e', '#f4f4f4', '#1d3f8f'][i % 3], i)).join('')),
  pennants: () => tile(wire('#6b5a44', 1) + along(6).map(([x, y], i) => flag(x, y, ['#ff6b6b', '#ffd93d', '#4ecdc4', '#ff9f43', '#6c8cff', '#7bd389'][i % 6], i)).join('')),
  school: () => tile(wire('#6b5a44', 1) + along(6).map(([x, y], i) => i % 3 === 2
    ? `<g transform="translate(${x.toFixed(1)} ${(y + 3).toFixed(1)}) rotate(80)"><rect x="-1" y="-3" width="20" height="6" fill="#f5c518"/><rect x="-4" y="-3" width="3" height="6" fill="#e8a0a0"/><path d="M19 -3 L25 0 L19 3Z" fill="#f2d7a6"/><path d="M23.3 -1 L25 0 L23.3 1Z" fill="#333"/></g>`
    : flag(x, y, ['#d64545', '#2f7ed8', '#f2b705', '#3aa655'][i % 4], i, 'ABCDEFGHIJKL'[i % 12])).join('')),
  grad: () => tile(wire('#3b3b3b', 1) + along(6).map(([x, y], i) => i % 3 === 1
    ? `<g transform="translate(${x.toFixed(1)} ${(y + 8).toFixed(1)}) scale(.7)"><path d="M-12 -2 L0 -8 L12 -2 L0 4Z" fill="#1f1f1f"/><rect x="-7" y="0" width="14" height="6" fill="#1f1f1f"/><path d="M8 -1 V8" stroke="#e8b923" stroke-width="1.5"/></g>`
    : flag(x, y, ['#1f1f1f', '#e8b923'][i % 2], i)).join('')),
};
const garlandUrl = {};
export function garlandImage(key) {
  if (!GARLANDS[key]) return null;
  return (garlandUrl[key] ||= `url("data:image/svg+xml,${encodeURIComponent(GARLANDS[key]())}")`);
}

/* ───────────── Ornaments that stand on the shelves ───────────── */
// vb: [width, height] of the drawing; s: height as a share of the space above a shelf; glow: flickering light.

const pot = (c = '#b5603a') => `<path d="M14 70 H46 L42 98 H18 Z" fill="${c}"/><rect x="11" y="64" width="38" height="9" rx="2" fill="${c}"/><rect x="11" y="64" width="38" height="3" fill="rgba(255,255,255,.2)"/>`;
const shade = '<ellipse cx="50%" cy="98%" rx="45%" ry="3%" fill="rgba(0,0,0,.25)"/>';
function signArt(text) {
  const lines = text.split('|');
  const longest = Math.max(...lines.map(l => l.length));
  const w = Math.max(90, longest * 9 + 30), h = 34 + lines.length * 20;
  return { vb: [w, h + 14], s: 0.36 + lines.length * 0.06, svg:
    `<path d="M${w * 0.3} ${h} L${w * 0.24} ${h + 14} M${w * 0.7} ${h} L${w * 0.76} ${h + 14}" stroke="#5a3a20" stroke-width="4"/>` +
    `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="4" fill="#2f3a33" stroke="#8a5a2f" stroke-width="5"/>` +
    lines.map((l, i) => `<text x="${w / 2}" y="${30 + i * 20}" text-anchor="middle" font-family="'Dancing Script', 'Segoe Script', cursive" font-weight="700" font-size="19" fill="#f4f1e6">${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`).join('') };
}

export const DECOR = {
  tree: { vb: [80, 120], s: 0.82, svg: `<rect x="34" y="96" width="12" height="14" fill="#6b4226"/><path d="M40 4 L70 46 H58 L76 74 H62 L80 100 H0 L18 74 H4 L22 46 H10 Z" fill="#1f6b3a"/><path d="M40 4 L70 46 H58 L76 74 H62 L80 100 H40 Z" fill="#185a30"/>
    <path d="M18 44 Q40 56 62 44 M12 72 Q40 86 68 72" stroke="#e8c45c" stroke-width="2" fill="none"/>${[[28, 58, '#e53935'], [52, 62, '#ffd23f'], [40, 38, '#3da5ff'], [22, 86, '#ff7ad9'], [58, 88, '#e53935'], [40, 78, '#ffd23f']].map(([x, y, c], i) => `<circle cx="${x}" cy="${y}" r="3.4" fill="${c}">${twinkle(i, 2)}</circle>`).join('')}<g transform="translate(40 6)">${star(8, '#ffd23f')}</g><rect x="26" y="106" width="28" height="12" rx="2" fill="#a33"/>` },
  snowglobe: { vb: [70, 80], s: 0.42, svg: `<path d="M12 62 H58 L62 78 H8 Z" fill="#7a3b2a"/><rect x="8" y="74" width="54" height="5" rx="2" fill="#5b2a1d"/><circle cx="35" cy="34" r="30" fill="rgba(200,230,255,.35)" stroke="rgba(255,255,255,.7)" stroke-width="1.5"/>
    <path d="M10 48 Q35 40 60 48 L58 56 Q35 62 12 56Z" fill="#fff"/><path d="M35 14 L45 34 H40 L48 48 H22 L30 34 H25Z" fill="#2e7d4a"/>${[[20, 22], [46, 18], [30, 30], [52, 36], [16, 38], [40, 26]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#fff"><animate attributeName="cy" values="${y};${y + 10};${y}" dur="${3 + i * 0.4}s" repeatCount="indefinite"/></circle>`).join('')}<ellipse cx="24" cy="18" rx="6" ry="10" fill="#fff" opacity=".25" transform="rotate(30 24 18)"/>` },
  gift: { vb: [60, 56], s: 0.3, svg: `<rect x="4" y="18" width="52" height="38" fill="#c62828"/><rect x="2" y="12" width="56" height="10" fill="#e53935"/><rect x="26" y="12" width="8" height="44" fill="#ffd23f"/><path d="M30 12 C20 0 8 6 16 12 M30 12 C40 0 52 6 44 12" stroke="#ffd23f" stroke-width="4" fill="none"/>` },
  candle: { glow: true, vb: [40, 90], s: 0.42, svg: `<ellipse cx="20" cy="86" rx="18" ry="4" fill="#8a6a35"/><rect x="9" y="36" width="22" height="50" rx="3" fill="#f3e7cf"/><rect x="9" y="36" width="6" height="50" fill="#fff" opacity=".4"/><path d="M20 36 V29" stroke="#333" stroke-width="1.5"/>
    <g class="sx-flame"><ellipse cx="20" cy="22" rx="11" ry="14" fill="#ffcf70" opacity=".35"/><path d="M20 8 C26 18 26 26 20 30 C14 26 14 18 20 8Z" fill="#ffb627"/><path d="M20 16 C23 22 23 26 20 28 C17 26 17 22 20 16Z" fill="#fff3c4"/></g>` },
  lantern: { glow: true, vb: [50, 96], s: 0.55, svg: `<path d="M25 2 a8 8 0 0 1 8 8" stroke="#2b2b2b" stroke-width="3" fill="none"/><path d="M12 20 L25 8 L38 20Z" fill="#2b2b2b"/><rect x="10" y="20" width="30" height="62" rx="2" fill="rgba(255,220,150,.25)" stroke="#2b2b2b" stroke-width="4"/>
    <path d="M25 20 V82" stroke="#2b2b2b" stroke-width="1.5"/><g class="sx-flame"><ellipse cx="25" cy="58" rx="10" ry="16" fill="#ffd98a" opacity=".6"/><path d="M25 46 C29 54 29 60 25 64 C21 60 21 54 25 46Z" fill="#ffb627"/></g><rect x="6" y="82" width="38" height="8" fill="#2b2b2b"/>` },
  gingerbread: { vb: [60, 66], s: 0.3, svg: `<g fill="#b5713a"><circle cx="30" cy="12" r="11"/><path d="M22 22 H38 L50 30 L46 36 L38 32 V44 L46 62 H38 L30 48 L22 62 H14 L22 44 V32 L14 36 L10 30Z"/></g><path d="M23 30 Q30 32 37 30 M18 58 h4 M38 58 h4" stroke="#fff" stroke-width="1.6" fill="none"/><circle cx="26" cy="10" r="1.5" fill="#fff"/><circle cx="34" cy="10" r="1.5" fill="#fff"/><path d="M25 16 Q30 19 35 16" stroke="#fff" stroke-width="1.4" fill="none"/><circle cx="30" cy="36" r="2" fill="#e53935"/><circle cx="30" cy="42" r="2" fill="#3ddc84"/>` },
  clock: { vb: [60, 70], s: 0.4, svg: `<rect x="8" y="58" width="44" height="10" rx="2" fill="#7a5a2a"/><circle cx="30" cy="32" r="27" fill="#c9a45c"/><circle cx="30" cy="32" r="22" fill="#fbf6ea"/>${Array.from({ length: 12 }, (_, i) => `<rect x="29.2" y="12" width="1.6" height="4" fill="#333" transform="rotate(${i * 30} 30 32)"/>`).join('')}<path d="M30 32 V16 M30 32 L33 18" stroke="#222" stroke-width="2" stroke-linecap="round"/>` },
  champagne: { vb: [70, 90], s: 0.42, svg: `<g transform="rotate(-8 22 60)"><path d="M10 10 H34 L30 42 Q22 50 14 42Z" fill="rgba(255,240,190,.5)" stroke="#d8d0b8"/><path d="M12 22 H32 L30 42 Q22 50 14 42Z" fill="#f6d365"/><path d="M22 48 V80 M12 82 H32" stroke="#d8d0b8" stroke-width="3"/></g><g transform="rotate(8 48 60)"><path d="M36 10 H60 L56 42 Q48 50 40 42Z" fill="rgba(255,240,190,.5)" stroke="#d8d0b8"/><path d="M38 22 H58 L56 42 Q48 50 40 42Z" fill="#f6d365"/><path d="M48 48 V80 M38 82 H58" stroke="#d8d0b8" stroke-width="3"/></g>${[[20, 30], [26, 36], [48, 32], [52, 26]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="1.3" fill="#fff"><animate attributeName="cy" values="${y + 8};${y - 6}" dur="${1.5 + i * 0.3}s" repeatCount="indefinite"/></circle>`).join('')}` },
  sparklers: { glow: true, vb: [50, 110], s: 0.58, svg: `${pot('#5a6f8a')}${[-14, 0, 14].map((a, i) => `<g transform="rotate(${a} 30 66)"><path d="M30 66 V24" stroke="#777" stroke-width="2"/><g transform="translate(30 22)" class="sx-flame">${star(10, '#fff3b0')}${star(5, '#ffffff')}<animateTransform attributeName="transform" type="rotate" additive="sum" values="0;36;0" dur="${0.8 + i * 0.2}s" repeatCount="indefinite"/></g></g>`).join('')}` },
  heartJar: { vb: [56, 76], s: 0.38, svg: `<rect x="14" y="2" width="28" height="8" rx="2" fill="#c9a45c"/><path d="M10 12 H46 Q52 14 52 24 V66 Q52 74 44 74 H12 Q4 74 4 66 V24 Q4 14 10 12Z" fill="rgba(220,240,255,.35)" stroke="rgba(255,255,255,.7)"/>${[[16, 60, '#e0315a'], [32, 62, '#ff8fb1'], [24, 46, '#c2185b'], [40, 48, '#e0315a'], [16, 32, '#ff8fb1'], [34, 30, '#c2185b']].map(([x, y, c]) => `<g transform="translate(${x} ${y - 6}) scale(.8)">${heart(c)}</g>`).join('')}` },
  roses: { vb: [56, 110], s: 0.62, svg: `<path d="M16 62 H40 L36 106 H20Z" fill="rgba(200,230,255,.45)" stroke="rgba(255,255,255,.7)"/>${[[28, 18, 0], [16, 30, -14], [40, 28, 14]].map(([x, y, a]) => `<path d="M28 100 Q${x} 60 ${x} ${y + 8}" stroke="#2e7d32" stroke-width="2.5" fill="none"/><ellipse cx="${x - 6}" cy="${y + 30}" rx="6" ry="3" fill="#3f9a45" transform="rotate(${a - 30} ${x - 6} ${y + 30})"/><g transform="translate(${x} ${y})"><circle r="9" fill="#c2183a"/><path d="M-5 -2 Q0 -8 5 -2 Q0 4 -5 -2Z M-7 3 Q0 9 7 3" stroke="#8e0f29" stroke-width="1.4" fill="none"/></g>`).join('')}` },
  loveLetter: { vb: [70, 50], s: 0.26, svg: `<rect x="2" y="6" width="66" height="42" rx="2" fill="#fbeff2"/><path d="M2 8 L35 30 L68 8" stroke="#e2b9c3" stroke-width="2" fill="none"/><g transform="translate(35 22) scale(.9)">${heart('#e0315a')}</g>` },
  potOfGold: { vb: [70, 70], s: 0.36, svg: `${[[20, 14], [30, 8], [40, 12], [50, 16], [26, 20], [44, 22]].map(([x, y]) => `<circle cx="${x}" cy="${y + 8}" r="7" fill="#f2c230" stroke="#b08910"/>`).join('')}<path d="M8 26 H62 Q66 26 64 32 Q70 54 52 66 H18 Q0 54 6 32 Q4 26 8 26Z" fill="#2b2b2b"/><rect x="4" y="24" width="62" height="8" rx="4" fill="#3a3a3a"/>` },
  shamrockPot: { vb: [60, 100], s: 0.5, svg: `${pot('#e8e0cf')}${[[30, 22], [18, 38], [42, 36], [28, 48]].map(([x, y]) => `<path d="M30 66 Q${x} 56 ${x} ${y + 6}" stroke="#2e7d32" stroke-width="1.6" fill="none"/><g transform="translate(${x} ${y}) scale(1.3)">${shamrock('#2e9e4f')}</g>`).join('')}` },
  rainbow: { vb: [90, 56], s: 0.34, svg: `${['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa'].map((c, i) => `<path d="M${6 + i * 5} 50 A${39 - i * 5} ${39 - i * 5} 0 0 1 ${84 - i * 5} 50" stroke="${c}" stroke-width="5" fill="none"/>`).join('')}<g fill="#fff"><circle cx="8" cy="48" r="7"/><circle cx="16" cy="50" r="6"/><circle cx="82" cy="48" r="7"/><circle cx="74" cy="50" r="6"/></g>` },
  greenHat: { vb: [70, 60], s: 0.32, svg: `<ellipse cx="35" cy="52" rx="34" ry="7" fill="#1f7a3a"/><path d="M16 50 L20 6 H50 L54 50Z" fill="#2e9e4f"/><rect x="18" y="34" width="34" height="8" fill="#1a1a1a"/><rect x="29" y="32" width="12" height="12" fill="none" stroke="#f2c230" stroke-width="3"/>` },
  eggBasket: { vb: [80, 64], s: 0.34, svg: `<path d="M10 26 Q40 -10 70 26" stroke="#a87b4f" stroke-width="4" fill="none"/>${[[22, 22, '#ffd6e8', '#ff86b4'], [36, 18, '#c9f0ff', '#4fb3e8'], [50, 20, '#fff3b0', '#e6b800'], [60, 26, '#d8f5c4', '#6cc24a']].map(([x, y, c, s]) => `<g transform="translate(${x} ${y})">${egg(c, s)}</g>`).join('')}<path d="M6 30 H74 L66 62 H14Z" fill="#c99a5b"/><path d="M8 38 H72 M10 46 H70 M12 54 H68" stroke="#a87b4f" stroke-width="2"/><path d="M6 30 Q14 36 22 30 Q30 36 38 30 Q46 36 54 30 Q62 36 74 30" stroke="#8fd16a" stroke-width="3" fill="none"/>` },
  bunny: { vb: [60, 90], s: 0.45, svg: `<ellipse cx="24" cy="12" rx="6" ry="16" fill="#e9e2d8" transform="rotate(-10 24 12)"/><ellipse cx="38" cy="12" rx="6" ry="16" fill="#e9e2d8" transform="rotate(10 38 12)"/><ellipse cx="24" cy="12" rx="2.5" ry="11" fill="#f4b8c8" transform="rotate(-10 24 12)"/><ellipse cx="38" cy="12" rx="2.5" ry="11" fill="#f4b8c8" transform="rotate(10 38 12)"/><ellipse cx="30" cy="66" rx="22" ry="22" fill="#e9e2d8"/><circle cx="31" cy="38" r="14" fill="#f1ebe3"/><circle cx="26" cy="36" r="1.8" fill="#333"/><circle cx="36" cy="36" r="1.8" fill="#333"/><ellipse cx="31" cy="42" rx="2" ry="1.4" fill="#e88aa2"/><circle cx="52" cy="76" r="6" fill="#fff"/><ellipse cx="22" cy="86" rx="8" ry="4" fill="#f1ebe3"/><ellipse cx="40" cy="86" rx="8" ry="4" fill="#f1ebe3"/>` },
  tulips: { vb: [60, 110], s: 0.58, svg: `${pot('#6f9fd8')}${[[30, 16, '#e84a6f'], [16, 28, '#ffcc33'], [44, 26, '#ff7f50']].map(([x, y, c]) => `<path d="M30 66 Q${x} 50 ${x} ${y + 12}" stroke="#3f8f3a" stroke-width="2.5" fill="none"/><ellipse cx="${x + 5}" cy="${y + 36}" rx="3" ry="11" fill="#4fa84a" transform="rotate(25 ${x + 5} ${y + 36})"/><path d="M${x - 7} ${y} Q${x - 8} ${y + 15} ${x} ${y + 15} Q${x + 8} ${y + 15} ${x + 7} ${y} L${x + 3.5} ${y + 5} L${x} ${y - 2} L${x - 3.5} ${y + 5}Z" fill="${c}"/>`).join('')}` },
  chick: { vb: [50, 46], s: 0.22, svg: `<ellipse cx="25" cy="30" rx="18" ry="15" fill="#ffd93d"/><circle cx="28" cy="16" r="11" fill="#ffe066"/><circle cx="32" cy="14" r="1.8" fill="#333"/><path d="M38 17 L45 19 L38 21Z" fill="#ff9f1c"/><path d="M10 28 Q4 22 12 22" fill="#ffd93d"/><path d="M20 45 V42 M30 45 V42" stroke="#ff9f1c" stroke-width="2"/>` },
  seedling: { vb: [60, 100], s: 0.42, svg: `${pot('#c2703f')}<rect x="14" y="64" width="32" height="4" fill="#5b3a29"/><path d="M30 66 V36" stroke="#4f9a3a" stroke-width="3"/><path d="M30 46 C18 46 12 36 14 30 C24 30 30 38 30 46Z M30 40 C42 40 48 28 46 22 C34 22 30 32 30 40Z" fill="#6cc24a"/>` },
  wateringCan: { vb: [90, 64], s: 0.34, svg: `<path d="M20 18 H58 L62 62 H16Z" fill="#7fb3d5"/><path d="M58 30 L84 10 L88 14 L62 40" fill="#7fb3d5"/><ellipse cx="86" cy="12" rx="5" ry="3" fill="#5f93b5" transform="rotate(-40 86 12)"/><path d="M24 18 Q40 0 54 18" stroke="#5f93b5" stroke-width="5" fill="none"/><path d="M16 30 Q2 34 6 48 Q8 54 16 52" stroke="#5f93b5" stroke-width="4" fill="none"/><rect x="18" y="38" width="42" height="6" fill="rgba(255,255,255,.25)"/>` },
  birdhouse: { vb: [60, 96], s: 0.5, svg: `<rect x="27" y="70" width="6" height="26" fill="#7a5a2a"/><rect x="10" y="30" width="40" height="42" fill="#e9d8b4"/><path d="M4 34 L30 8 L56 34Z" fill="#b5513a"/><circle cx="30" cy="48" r="7" fill="#3b2a1e"/><rect x="28" y="58" width="4" height="7" fill="#7a5a2a"/><g transform="translate(46 22)"><ellipse rx="7" ry="5" fill="#4f8fd6"/><circle cx="5" cy="-4" r="3.5" fill="#4f8fd6"/><path d="M8 -4 L11 -3 L8 -2Z" fill="#f2b705"/></g>` },
  flowerVase: { vb: [60, 100], s: 0.52, svg: `<path d="M18 60 Q10 80 20 98 H40 Q50 80 42 60Z" fill="#4f7cac"/><rect x="18" y="56" width="24" height="6" rx="2" fill="#3d6a99"/>${[[30, 20, '#ff9ec7'], [16, 32, '#ffffff'], [44, 30, '#b8a4ff'], [24, 44, '#ffd35c'], [38, 46, '#ff9ec7']].map(([x, y, c], i) => `<path d="M30 58 Q${x} 50 ${x} ${y}" stroke="#4f9a3a" stroke-width="1.6" fill="none"/><g transform="translate(${x} ${y}) scale(1.2)">${flower(c, i)}</g>`).join('')}` },
  flagPot: { vb: [60, 110], s: 0.55, svg: `${pot('#8a6a4a')}${[[22, 8, -8], [38, 14, 8]].map(([x, y, a]) => `<g transform="rotate(${a} 30 66)"><path d="M${x} 66 V${y}" stroke="#c9a45c" stroke-width="2"/><g transform="translate(${x} ${y + 2})"><rect width="26" height="17" fill="#f4f4f4"/>${[0, 2, 4, 6, 8].map(r => `<rect y="${r * 1.9}" width="26" height="1.9" fill="#c8102e"/>`).join('')}<rect y="${10 * 1.9 - 1.9}" width="26" height="1.9" fill="#c8102e"/><rect width="11" height="9.5" fill="#1d3f8f"/></g></g>`).join('')}` },
  starLantern: { glow: true, vb: [60, 80], s: 0.42, svg: `<rect x="8" y="70" width="44" height="8" rx="2" fill="#2b2b2b"/><g transform="translate(30 40)" class="sx-flame"><circle r="26" fill="#ffd98a" opacity=".25"/>${star(28, '#f6d365')}${star(18, '#fff3c4')}</g>` },
  shells: { vb: [90, 40], s: 0.2, svg: `<g transform="translate(22 22)"><path d="M0 16 L-18 -4 Q0 -22 18 -4Z" fill="#f6c6a8"/>${[-12, -6, 0, 6, 12].map(x => `<path d="M0 16 L${x} -10" stroke="#d9967a" stroke-width="1.5"/>`).join('')}</g><g transform="translate(62 26)"><path d="M-14 12 Q-18 -10 4 -12 Q20 -8 14 8 Q6 16 -14 12Z" fill="#f3e3c9"/><path d="M-8 6 Q-6 -4 6 -4 Q10 2 2 6" stroke="#c9a77d" stroke-width="2" fill="none"/></g>` },
  lemonade: { vb: [50, 90], s: 0.42, svg: `<path d="M8 20 H42 L38 88 H12Z" fill="rgba(255,245,170,.85)" stroke="rgba(255,255,255,.8)"/><path d="M9 30 H41" stroke="rgba(255,255,255,.6)" stroke-width="2"/><circle cx="40" cy="18" r="10" fill="#ffe14d" stroke="#e8c000" stroke-width="2"/><path d="M40 8 V28 M30 18 H50 M33 11 L47 25 M47 11 L33 25" stroke="#e8c000" stroke-width="1"/><path d="M22 0 L26 70" stroke="#ff6b9d" stroke-width="4"/>` },
  cactus: { vb: [60, 100], s: 0.48, svg: `${pot('#e07a5f')}<path d="M24 66 V24 Q24 14 30 14 Q36 14 36 24 V66Z" fill="#5a9e4b"/><path d="M24 44 H16 Q12 44 12 38 V30 Q12 26 16 26 Q20 26 20 30 V38 H24 M36 50 H44 Q48 50 48 44 V36 Q48 32 44 32 Q40 32 40 36 V44 H36" fill="#5a9e4b"/><circle cx="30" cy="12" r="4" fill="#ff7aa8"/>` },
  beachBall: { vb: [56, 56], s: 0.26, svg: `<circle cx="28" cy="28" r="26" fill="#fff"/><path d="M28 2 Q8 28 28 54" fill="#e63946"/><path d="M28 2 Q48 28 28 54" fill="#ffd166"/><path d="M2 28 Q28 18 54 28 Q28 22 2 28" fill="#118ab2"/><circle cx="28" cy="28" r="26" fill="none" stroke="rgba(0,0,0,.15)"/><ellipse cx="18" cy="14" rx="6" ry="3" fill="#fff" opacity=".6" transform="rotate(-30 18 14)"/>` },
  sunglasses: { vb: [80, 30], s: 0.14, svg: `<path d="M4 6 H36 Q36 26 20 26 Q4 26 4 6Z M44 6 H76 Q76 26 60 26 Q44 26 44 6Z" fill="#1f2a44"/><path d="M36 8 Q40 4 44 8" stroke="#1f2a44" stroke-width="3" fill="none"/><path d="M8 9 L16 9" stroke="#fff" stroke-width="2" opacity=".5"/>` },
  apple: { vb: [54, 56], s: 0.28, svg: `<path d="M27 14 C14 6 2 16 4 32 C6 48 18 56 27 50 C36 56 48 48 50 32 C52 16 40 6 27 14Z" fill="#d62828"/><path d="M27 14 Q26 6 30 2" stroke="#5b3a29" stroke-width="3" fill="none"/><path d="M30 8 C36 0 46 2 46 8 C40 12 34 12 30 8Z" fill="#4f9a3a"/><ellipse cx="16" cy="24" rx="4" ry="7" fill="#fff" opacity=".3"/>` },
  crayons: { vb: [60, 96], s: 0.46, svg: `${['#e63946', '#ffb703', '#219ebc', '#8ac926', '#9b5de5'].map((c, i) => `<g transform="rotate(${(i - 2) * 7} 30 70)"><rect x="${22 + i * 2}" y="16" width="7" height="50" fill="${c}"/><path d="M${22 + i * 2} 16 L${25.5 + i * 2} 6 L${29 + i * 2} 16Z" fill="${c}"/><rect x="${22 + i * 2}" y="26" width="7" height="3" fill="rgba(0,0,0,.25)"/></g>`).join('')}<path d="M14 56 H46 L44 94 H16Z" fill="#3a86ff"/><text x="30" y="80" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="12" fill="#fff">ABC</text>` },
  pencilCup: { vb: [50, 90], s: 0.42, svg: `${['#f5c518', '#f5c518', '#e63946', '#f5c518'].map((c, i) => `<g transform="rotate(${(i - 1.5) * 9} 25 60)"><rect x="${20 + i * 3}" y="6" width="6" height="56" fill="${c}"/><path d="M${20 + i * 3} 6 L${23 + i * 3} -2 L${26 + i * 3} 6Z" fill="#f2d7a6"/></g>`).join('')}<rect x="8" y="46" width="34" height="44" rx="3" fill="#5c7a8a"/><rect x="8" y="52" width="34" height="4" fill="rgba(255,255,255,.25)"/>` },
  globe: { vb: [60, 96], s: 0.5, svg: `<rect x="14" y="88" width="32" height="7" rx="2" fill="#5b3a29"/><path d="M30 88 V74" stroke="#5b3a29" stroke-width="5"/><path d="M8 38 A26 26 0 0 0 52 62" stroke="#c9a45c" stroke-width="3" fill="none"/><circle cx="30" cy="40" r="24" fill="#4f9fd6"/><path d="M18 26 Q24 20 30 26 Q34 32 28 36 Q20 38 18 30Z M34 44 Q42 40 46 48 Q42 58 36 56 Q32 50 34 44Z M14 46 Q20 44 22 50 Q18 54 14 50Z" fill="#7cc576"/>` },
  gradCap: { vb: [80, 50], s: 0.24, svg: `<path d="M2 18 L40 4 L78 18 L40 32Z" fill="#1f1f1f"/><path d="M20 26 V40 Q40 50 60 40 V26 L40 32Z" fill="#2b2b2b"/><path d="M40 18 L66 24 V40" stroke="#e8b923" stroke-width="2" fill="none"/><path d="M63 40 L66 50 L69 40Z" fill="#e8b923"/>` },
  diploma: { vb: [90, 30], s: 0.15, svg: `<rect x="6" y="6" width="78" height="18" rx="9" fill="#f6eedc"/><ellipse cx="8" cy="15" rx="5" ry="9" fill="#e8dcc0"/><rect x="38" y="4" width="10" height="22" fill="#c62828"/>` },
  jackOLantern: { glow: true, vb: [70, 64], s: 0.36, svg: `<path d="M34 10 Q34 2 40 0" stroke="#4f6b2a" stroke-width="5" fill="none"/><ellipse cx="22" cy="36" rx="18" ry="24" fill="#e8741c"/><ellipse cx="48" cy="36" rx="18" ry="24" fill="#e8741c"/><ellipse cx="35" cy="36" rx="18" ry="26" fill="#f08a24"/>
    <g fill="#ffd34d" class="sx-flame"><path d="M18 26 L28 26 L23 18Z M42 26 L52 26 L47 18Z M14 40 Q35 58 56 40 L50 44 L46 40 L40 46 L35 41 L30 46 L24 40 L20 44Z"/></g>` },
  blackCat: { vb: [56, 96], s: 0.48, svg: `<path d="M42 92 Q60 70 50 54" stroke="#1c1a1f" stroke-width="5" fill="none"/><path d="M10 92 Q4 60 18 46 L38 46 Q52 60 46 92Z" fill="#1c1a1f"/><circle cx="28" cy="34" r="16" fill="#1c1a1f"/><path d="M14 26 L12 8 L24 20Z M42 26 L44 8 L32 20Z" fill="#1c1a1f"/><ellipse cx="22" cy="33" rx="3" ry="3.6" fill="#ffd34d"/><ellipse cx="34" cy="33" rx="3" ry="3.6" fill="#ffd34d"/><ellipse cx="22" cy="33" rx="1" ry="3" fill="#111"/><ellipse cx="34" cy="33" rx="1" ry="3" fill="#111"/>` },
  cauldron: { vb: [76, 70], s: 0.36, svg: `<ellipse cx="38" cy="20" rx="30" ry="7" fill="#6fdc4b"/>${[[30, 16], [44, 14], [36, 10]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="3" fill="#9cf07b"><animate attributeName="cy" values="${y};${y - 12}" dur="${1.6 + i * 0.4}s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="${1.6 + i * 0.4}s" repeatCount="indefinite"/></circle>`).join('')}<path d="M6 22 Q4 60 38 62 Q72 60 70 22Z" fill="#2a2a2e"/><rect x="2" y="18" width="72" height="8" rx="4" fill="#3a3a40"/><path d="M18 60 L12 70 M58 60 L64 70" stroke="#2a2a2e" stroke-width="5"/>` },
  ghost: { vb: [50, 70], s: 0.34, float: true, svg: `<path d="M6 30 Q6 4 25 4 Q44 4 44 30 V64 L38 58 L32 64 L25 58 L18 64 L12 58 L6 64Z" fill="#f4f4f8" opacity=".92"/><ellipse cx="19" cy="28" rx="3" ry="4.5" fill="#222"/><ellipse cx="31" cy="28" rx="3" ry="4.5" fill="#222"/><ellipse cx="25" cy="40" rx="4" ry="5" fill="#222"/>` },
  pumpkins: { vb: [90, 54], s: 0.28, svg: `<g transform="translate(30 30)"><path d="M0 -20 Q0 -26 4 -28" stroke="#4f6b2a" stroke-width="4" fill="none"/><ellipse cx="-10" rx="14" ry="18" fill="#d9661a"/><ellipse cx="10" rx="14" ry="18" fill="#d9661a"/><ellipse rx="14" ry="20" fill="#ee8a2a"/></g><g transform="translate(66 38)"><path d="M0 -12 Q0 -18 3 -19" stroke="#4f6b2a" stroke-width="3" fill="none"/><ellipse cx="-7" rx="10" ry="12" fill="#e9dcc0"/><ellipse cx="7" rx="10" ry="12" fill="#e9dcc0"/><ellipse rx="10" ry="13" fill="#f5ead2"/></g>` },
  acorns: { vb: [70, 40], s: 0.16, svg: `${[[16, 22, -15], [36, 26, 10], [54, 20, 25]].map(([x, y, a]) => `<g transform="translate(${x} ${y}) rotate(${a})"><ellipse cy="6" rx="8" ry="10" fill="#b0772f"/><path d="M-10 0 Q0 -10 10 0 Q0 4 -10 0Z" fill="#6b4423"/><path d="M0 -6 V-11" stroke="#6b4423" stroke-width="2"/></g>`).join('')}` },
  leafVase: { vb: [60, 100], s: 0.52, svg: `<path d="M18 62 Q10 82 20 98 H40 Q50 82 42 62Z" fill="#b86b3a"/>${[[30, 18, 0, '#d9622b'], [18, 30, -30, '#b8321f'], [42, 28, 30, '#e0a526'], [26, 40, -15, '#c4471d'], [40, 44, 20, '#d9622b']].map(([x, y, a, c]) => `<path d="M30 62 Q${x} 54 ${x} ${y + 8}" stroke="#6b4423" stroke-width="1.3" fill="none"/><g transform="translate(${x} ${y}) rotate(${a}) scale(1.1)">${leaf(c)}</g>`).join('')}` },
  appleBasket: { vb: [80, 56], s: 0.3, svg: `${[[22, 20, '#c62828'], [38, 16, '#d62828'], [54, 20, '#9e1b1b'], [30, 24, '#e53935'], [48, 26, '#c62828']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="9" fill="${c}"/><path d="M${x} ${y - 9} V${y - 13}" stroke="#5b3a29" stroke-width="2"/>`).join('')}<path d="M6 26 H74 L66 54 H14Z" fill="#c99a5b"/><path d="M8 34 H72 M10 42 H70" stroke="#a87b4f" stroke-width="2"/>` },
  cornucopia: { vb: [100, 60], s: 0.3, svg: `<path d="M96 8 Q70 0 50 14 Q30 26 26 48 Q40 56 60 50 Q80 40 96 8Z" fill="#c99a5b"/><path d="M90 14 Q74 10 58 22 M86 22 Q70 22 56 34" stroke="#a87b4f" stroke-width="2" fill="none"/><path d="M96 8 Q100 4 94 2" stroke="#a87b4f" stroke-width="3" fill="none"/>${[[22, 44, '#e8741c', 11], [8, 50, '#c62828', 7], [30, 30, '#7b3f8c', 6], [36, 26, '#7b3f8c', 6], [14, 38, '#e0a526', 8]].map(([x, y, c, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('')}<g transform="translate(44 40) rotate(-20) scale(.9)">${leaf('#d9622b')}</g>` },
  pie: { vb: [80, 34], s: 0.16, svg: `<path d="M4 16 H76 L70 30 H10Z" fill="#c4c4c4"/><ellipse cx="40" cy="16" rx="36" ry="9" fill="#e0a45c"/><ellipse cx="40" cy="15" rx="29" ry="6" fill="#d9661a"/><path d="M24 15 L56 15 M40 10 L40 20" stroke="#e0a45c" stroke-width="3"/>` },
  snowman: { vb: [60, 100], s: 0.5, svg: `<circle cx="30" cy="76" r="22" fill="#fbfbff"/><circle cx="30" cy="42" r="16" fill="#fbfbff"/><rect x="18" y="8" width="24" height="18" fill="#2b2b2b"/><rect x="12" y="24" width="36" height="5" fill="#2b2b2b"/><rect x="18" y="20" width="24" height="4" fill="#c62828"/><circle cx="24" cy="38" r="2" fill="#222"/><circle cx="36" cy="38" r="2" fill="#222"/><path d="M30 43 L42 46 L30 47Z" fill="#ff8c1a"/><path d="M14 54 Q30 62 46 54 L48 60 Q30 68 12 60Z" fill="#c62828"/><circle cx="30" cy="70" r="2" fill="#222"/><circle cx="30" cy="80" r="2" fill="#222"/>` },
  cocoa: { vb: [60, 60], s: 0.26, svg: `<path d="M8 18 H44 V48 Q44 58 34 58 H18 Q8 58 8 48Z" fill="#b33a3a"/><path d="M44 24 Q56 24 54 36 Q52 44 44 44" stroke="#b33a3a" stroke-width="5" fill="none"/><ellipse cx="26" cy="18" rx="18" ry="4" fill="#6b3e26"/><circle cx="20" cy="16" r="4" fill="#fff"/><circle cx="30" cy="15" r="4" fill="#fff"/>${[18, 28].map((x, i) => `<path d="M${x} 10 Q${x - 4} 4 ${x} -2" stroke="rgba(255,255,255,.6)" stroke-width="2" fill="none"><animate attributeName="opacity" values="0;.8;0" dur="${2.5 + i}s" repeatCount="indefinite"/></path>`).join('')}` },
  pinecones: { vb: [70, 40], s: 0.18, svg: `${[[18, 22, -20], [44, 24, 15]].map(([x, y, a]) => `<g transform="translate(${x} ${y}) rotate(${a})">${[0, 1, 2, 3, 4].map(i => `<ellipse cx="0" cy="${-12 + i * 6}" rx="${6 + i * 1.6}" ry="4" fill="${i % 2 ? '#7a4e2a' : '#8f5e34'}"/>`).join('')}</g>`).join('')}<path d="M50 10 Q60 4 66 10" stroke="#2e6b3f" stroke-width="4" fill="none" stroke-dasharray="2 2"/>` },
};
for (const d of Object.values(DECOR)) d.svg = d.svg.replace(/\s*\n\s*/g, ' ');

export function decorArt(key) {
  if (key.startsWith('sign:')) return signArt(key.slice(5));
  return DECOR[key] || null;
}

/** A spider web for a top corner of the bookcase. */
const WEB = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><g stroke="rgba(235,235,245,.65)" stroke-width=".8" fill="none">${[0, 15, 30, 45, 60, 75, 90].map(a => `<path d="M0 0 L${(Math.cos(a * Math.PI / 180) * 100).toFixed(1)} ${(Math.sin(a * Math.PI / 180) * 100).toFixed(1)}"/>`).join('')}${[20, 38, 56, 74].map(r => { let d = ''; for (let a = 0; a <= 90; a += 15) { const x = (Math.cos(a * Math.PI / 180) * r).toFixed(1), y = (Math.sin(a * Math.PI / 180) * r).toFixed(1); d += a ? ` Q${(Math.cos((a - 7.5) * Math.PI / 180) * r * 0.86).toFixed(1)} ${(Math.sin((a - 7.5) * Math.PI / 180) * r * 0.86).toFixed(1)} ${x} ${y}` : `M${x} ${y}`; } return `<path d="${d}"/>`; }).join('')}</g><path d="M56 0 V40" stroke="rgba(235,235,245,.6)" stroke-width=".6"/><g transform="translate(56 44)"><ellipse rx="4" ry="5" fill="#111"/><path d="M-3 -2 L-9 -6 M-3 0 L-10 0 M-3 2 L-9 6 M3 -2 L9 -6 M3 0 L10 0 M3 2 L9 6" stroke="#111" stroke-width="1"/><animateTransform attributeName="transform" type="translate" values="56 44;56 52;56 44" dur="5s" repeatCount="indefinite"/></g></svg>`;

/* ───────────── Putting it on a bookcase ───────────── */

function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

/**
 * Decorate one bookcase.
 * @param rowsEl  the .bc-rows element (already laid out, and padded to whole shelves)
 * @param opts    { theme, occasion, cfg, rowH, seed, small }
 */
export function decorate(rowsEl, { theme = {}, occasion = null, cfg = {}, rowH = 250, seed = '', small = false } = {}) {
  rowsEl.querySelectorAll(':scope > .sx').forEach(n => n.remove());
  const c = { ...SEASONAL_DEFAULTS, ...cfg };
  const occ = theme.seasonal === false ? null : occasion;
  const garland = occ && c.amount !== 'none' ? occ.garland : theme.lights !== 'none' ? theme.lights : null;
  const layers = [];
  if (garland && garlandImage(garland)) {
    const scale = Math.min(1, rowH / 250);
    layers.push(Object.assign(document.createElement('div'), { className: 'sx sx-garland' }));
    layers[0].style.backgroundImage = garlandImage(garland);
    layers[0].style.backgroundSize = `${Math.round(TILE_W * scale)}px ${rowH}px`;
  }
  if (occ?.corner === 'web' && !small) {
    const web = document.createElement('div'); web.className = 'sx sx-web'; web.innerHTML = WEB; layers.push(web);
  }
  rowsEl.append(...layers);
  if (!occ || c.amount === 'none' || c.amount === 'lights') return;

  // Free space at the end of each shelf (and on empty shelves) gets an ornament or two.
  const padL = parseFloat(getComputedStyle(rowsEl).paddingLeft) || 0;
  const inner = rowsEl.clientWidth - padL - (parseFloat(getComputedStyle(rowsEl).paddingRight) || 0);
  const rowCount = Math.round(rowsEl.offsetHeight / rowH);
  const used = new Array(rowCount).fill(0);
  for (const n of rowsEl.children) {
    if (n.classList.contains('sx') || n.classList.contains('break')) continue;
    const r = Math.round(n.offsetTop / rowH);
    if (r >= 0 && r < rowCount) used[r] = Math.max(used[r], n.offsetLeft + n.offsetWidth - padL);
  }
  const avail = rowH - 44;
  const list = occ.decor;
  let k = hash(`${seed}:${occ.key}`);
  const everyRow = c.amount === 'lots';
  const lastUsed = used.reduce((m, u, i) => (u > 0 ? i : m), -1);
  for (let r = 0; r < rowCount; r++) {
    if (!everyRow && r % 2 === 1 && used[r] > 0) continue;
    if (r > lastUsed + 2) break; // the empty shelves further down just get the garland
    let free = inner - used[r] - 10;
    let x = padL + used[r] + 14;
    const max = used[r] === 0 ? (small ? 2 : 3) : everyRow ? 2 : 1;
    for (let placed = 0; placed < max && free > 30; placed++) {
      const key = list[(k++) % list.length];
      const art = decorArt(key);
      if (!art) continue;
      let h = Math.round(avail * art.s * (small ? 0.9 : 1));
      let w = Math.round(h * art.vb[0] / art.vb[1]);
      if (w > free) { h = Math.round(h * free / w); w = free; }
      if (h < avail * 0.12) break;
      const gap = used[r] === 0 ? Math.max(10, (free - w) / (max - placed + 1)) : Math.min(24, Math.max(4, (free - w) / 3));
      const node = document.createElement('div');
      node.className = `sx sx-decor${art.glow ? ' sx-glow' : ''}${art.float ? ' sx-float' : ''}`;
      node.style.left = `${Math.round(x + gap)}px`;
      node.style.top = `${r * rowH + (rowH - 26) - h}px`;
      node.style.width = `${w}px`; node.style.height = `${h}px`;
      node.innerHTML = `<svg viewBox="0 0 ${art.vb[0]} ${art.vb[1]}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${art.svg}</svg>`;
      rowsEl.append(node);
      x += gap + w; free -= gap + w;
    }
  }
}

/** Gently falling snow, leaves, hearts or confetti over the page (skipped when motion is turned down). */
export function fallingEffect(occasion, cfg = {}) {
  document.querySelector('.sx-fall')?.remove();
  const c = { ...SEASONAL_DEFAULTS, ...cfg };
  if (!occasion?.effect || !c.effects || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = `sx-fall sx-fall-${occasion.effect}`;
  box.setAttribute('aria-hidden', 'true');
  const glyph = { snow: () => '<circle cx="10" cy="10" r="8" fill="#fff"/>', leaves: i => `<g transform="translate(10 2)">${leaf(['#d9622b', '#b8321f', '#e0a526'][i % 3])}</g>`, hearts: i => `<g transform="translate(10 3)">${heart(['#e0315a', '#ff8fb1'][i % 2])}</g>`, confetti: i => `<rect width="6" height="10" fill="${MULTI[i % MULTI.length]}"/>` }[occasion.effect];
  const n = occasion.effect === 'snow' ? 36 : 16;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    const size = occasion.effect === 'snow' ? 4 + (i * 7) % 7 : 14 + (i * 5) % 10;
    s.style.cssText = `left:${(i * 37) % 100}%;width:${size}px;height:${size}px;animation-duration:${9 + (i * 13) % 11}s;animation-delay:-${(i * 3.7) % 18}s;opacity:${0.5 + ((i * 7) % 5) / 10}`;
    s.innerHTML = `<svg viewBox="0 0 20 20" width="100%" height="100%">${glyph(i)}</svg>`;
    box.append(s);
  }
  document.body.append(box);
}
