import { api, el, guard, toast, app, watchJob, pageData, uploadForm } from './common.js';

const root = app();
let state = await api('GET', '/drive');
const jobs = el('div');
const connectBox = el('section', { class: 'panel stack' });
const sourcesBox = el('section', { class: 'panel stack' });
const addBox = el('section', { class: 'panel stack' });
root.append(
  el('p', { class: 'muted', style: { maxWidth: '78ch' } }, 'Bring folders from your Google Drive into the library. Every file becomes a book that opens in Google Drive; nothing is copied to the server except cover pictures. Folders are re-read every hour, so new files show up by themselves. Everything here stays in this library’s own database — it never changes your Drive, your Sheets or any other site.'),
  connectBox, sourcesBox, addBox, jobs);

const ago = t => (t ? new Date(`${t.replace(' ', 'T')}Z`).toLocaleString() : 'never');
const refresh = async () => { state = await api('GET', '/drive'); drawAll(); };

/* ───────── Connection ───────── */
function drawConnect() {
  const c = state.config;
  const sa = el('textarea', { placeholder: 'Paste the whole service-account key file here (it starts with {"type": "service_account" …)', style: { minHeight: '90px', fontFamily: 'ui-monospace, monospace', fontSize: '12px' } });
  const fileIn = el('input', { type: 'file', accept: '.json,application/json', onchange: async e => { const f = e.target.files[0]; if (f) sa.value = await f.text(); } });
  const key = el('input', { placeholder: 'API key (only for folders shared “Anyone with the link”)', style: { minWidth: '320px' } });
  const testIn = el('input', { placeholder: 'Paste a folder link to test', style: { minWidth: '320px' } });
  const testOut = el('span', { class: 'small' });
  connectBox.replaceChildren(...[
    el('h2', {}, '1 · Connect to Google Drive'),
    c.connected
      ? el('p', {}, el('span', { class: 'chip ok' }, 'Connected'), ' ', c.serviceAccountEmail
        ? el('span', {}, 'as ', el('code', {}, c.serviceAccountEmail), el('button', { class: 'btn small', style: { marginLeft: '8px' }, onclick: () => { navigator.clipboard?.writeText(c.serviceAccountEmail); toast('Address copied'); } }, 'Copy address'))
        : 'with an API key')
      : el('p', { class: 'muted' }, 'Not connected yet. Follow the steps in the guide, then paste the key below.'),
    c.serviceAccountEmail ? el('p', { class: 'small' }, 'In Google Drive, share each folder you add (and its catalogue Sheet, if any) with that address as a ', el('b', {}, 'Viewer'), '. Folders already shared “Anyone with the link” work without that.') : null,
    el('details', { open: !c.connected },
      el('summary', {}, c.connected ? 'Change the connection' : 'Connection details'),
      el('div', { class: 'stack', style: { marginTop: '10px' } },
        el('label', {}, 'Service account key (recommended — works for private folders)', sa, fileIn),
        el('label', {}, 'or an API key', key),
        el('div', { class: 'row' }, el('button', { class: 'btn primary', onclick: guard(async () => {
          const body = {};
          if (sa.value.trim()) body.serviceAccount = sa.value.trim();
          if (key.value.trim()) body.apiKey = key.value.trim();
          if (!Object.keys(body).length) return toast('Paste a key first', true);
          await api('PUT', '/drive/config', body); toast('Saved'); refresh();
        }) }, 'Save connection'),
        c.connected ? el('button', { class: 'btn danger', onclick: guard(async () => { if (!confirm('Disconnect Google Drive? Folders stay in the library but stop updating.')) return; await api('PUT', '/drive/config', { serviceAccount: '', apiKey: '' }); refresh(); }) }, 'Disconnect') : null))),
    c.connected ? el('div', { class: 'row' }, testIn, el('button', { class: 'btn', onclick: guard(async () => {
      testOut.textContent = 'Reading…';
      try { const r = await api('POST', '/drive/test', { folder: testIn.value }); testOut.textContent = `✓ “${r.name}”: ${r.files} files in ${r.folders} folders`; }
      catch (e) { testOut.textContent = `✗ ${e.message}`; }
    }) }, 'Test'), testOut) : null].filter(Boolean));
}

/* ───────── Sources ───────── */
function drawSources() {
  const list = state.sources;
  sourcesBox.replaceChildren(...[el('h2', {}, '2 · Folders in this library'),
    list.length ? el('div', { class: 'stack' }, ...list.map(sourceCard)) : el('p', { class: 'muted' }, 'None yet — add one below.'),
    list.length ? el('div', { class: 'row' },
      el('button', { class: 'btn', onclick: guard(async () => { const { job } = await api('POST', '/drive/covers', {}); watchJob(job, jobs, refresh); }) }, 'Fetch missing covers'),
      el('button', { class: 'btn', title: 'Try again for files that had no cover last time', onclick: guard(async () => { const { job } = await api('POST', '/drive/covers', { retry: true }); watchJob(job, jobs, refresh); }) }, 'Retry failed covers')) : null].filter(Boolean));
}

function sourceCard(s) {
  const r = s.last_result || {};
  const tree = el('div');
  const card = el('div', { class: 'panel', style: { margin: 0, background: 'var(--bg)' } },
    el('div', { class: 'row' },
      el('strong', { style: { fontSize: '16px' } }, s.name),
      el('a', { class: 'small', href: `https://drive.google.com/drive/folders/${s.folder_id}`, target: '_blank', rel: 'noopener' }, 'open in Drive ↗'),
      el('span', { class: 'spacer' }),
      el('button', { class: 'btn small primary', onclick: guard(async () => { const { job } = await api('POST', `/sources/${s.id}/sync`); watchJob(job, jobs, refresh); }) }, 'Sync now'),
      el('button', { class: 'btn small', onclick: guard(async () => { tree.childElementCount ? tree.replaceChildren() : await drawTree(s, tree); }) }, 'Bookcases…'),
      el('button', { class: 'btn small', onclick: () => editSource(s) }, 'Settings'),
      el('button', { class: 'btn small danger', onclick: guard(async () => {
        if (!confirm(`Remove “${s.name}”? Its ${s.items} entries are removed from this library (anything that is also a print copy or a local file is kept). Your Google Drive is not touched.`)) return;
        const out = await api('DELETE', `/sources/${s.id}`); toast(`Removed ${out.removed}, kept ${out.kept}`); refresh();
      }) }, 'Remove')),
    el('div', { class: 'small muted', style: { marginTop: '6px' } },
      `${s.items} items · ${s.topics.toLocaleString()} contents entries · ${s.noCover} without a cover${s.missing ? ` · ${s.missing} no longer in Drive` : ''} · last read ${ago(s.last_sync)}`,
      r.added !== undefined ? ` (${r.added} new, ${r.missing || 0} missing)` : '',
      s.types ? ` · only ${s.types}` : '', s.sheet_id ? ' · with catalogue Sheet' : ''),
    s.error ? el('p', { class: 'err small' }, `Last sync failed: ${s.error}`) : null,
    tree);
  return card;
}

function editSource(s) {
  const name = el('input', { value: s.name }), types = el('input', { value: s.types || '', placeholder: 'all files' });
  const sheet = el('input', { value: s.sheet_id ? `https://docs.google.com/spreadsheets/d/${s.sheet_id}` : '', placeholder: 'optional' });
  const hr = el('input', { type: 'number', min: 1, value: s.header_row, style: { width: '70px' } });
  const auto = el('input', { type: 'checkbox', checked: !!s.auto_sync });
  const file = el('input', { type: 'file', accept: '.xlsx' });
  const dlg = el('dialog', { style: { width: 'min(560px, 94vw)' } },
    el('h2', {}, s.name), el('div', { class: 'stack' },
      el('label', {}, 'Name', name), el('label', {}, 'Only these file types (comma list, e.g. pdf, epub)', types),
      el('label', {}, 'Catalogue Google Sheet (Files + Topics tabs)', sheet), el('label', {}, 'Header row in the Sheet', hr),
      el('label', { class: 'inline' }, auto, 'Re-read this folder every hour'),
      el('label', {}, 'Or upload a catalogue export (.xlsx) once', file)),
    el('div', { class: 'row end', style: { marginTop: '12px' } },
      el('button', { class: 'btn', onclick: () => dlg.close() }, 'Cancel'),
      el('button', { class: 'btn primary', onclick: guard(async () => {
        await api('PATCH', `/sources/${s.id}`, { name: name.value, types: types.value, sheet: sheet.value, headerRow: hr.value, auto_sync: auto.checked });
        if (file.files[0]) { const fd = new FormData(); fd.append('file', file.files[0]); const r = await uploadForm(`/sources/${s.id}/catalogue`, fd); toast(`Catalogue: ${r.topics} entries for ${r.topicFiles} files`); }
        dlg.close(); refresh();
      }) }, 'Save')));
  document.body.append(dlg); dlg.showModal(); dlg.addEventListener('close', () => dlg.remove());
}

async function drawTree(s, host) {
  const folders = await api('GET', `/sources/${s.id}/folders`);
  const presets = pageData.presets || {};
  host.replaceChildren(el('p', { class: 'small muted', style: { margin: '10px 0 6px' } }, 'Make a bookcase from any folder. It starts with everything in that folder (and its sub-folders), sorted by series and issue; you can arrange it by hand afterwards, and new files in the folder are added to the end automatically.'),
    el('div', { class: 'table-wrap' }, el('table', {}, el('tbody', {}, ...folders.map(f => {
      const row = el('tr', {});
      const plain = () => row.replaceChildren(
        el('td', { style: { paddingLeft: `${10 + f.depth * 18}px` } }, f.folder.split('/').pop()),
        el('td', { class: 'small muted' }, `${f.n} item${f.n === 1 ? '' : 's'}`),
        el('td', {}, f.shelf ? el('a', { href: `/admin/shelves/${f.shelf.id}` }, `Bookcase: ${f.shelf.name}`) : el('button', { class: 'btn small', onclick: form }, 'Make bookcase')));
      const form = () => {
        const name = el('input', { value: f.folder.split('/').pop() });
        const theme = el('select', {}, ...Object.entries(presets).map(([k, l]) => el('option', { value: k }, l)));
        const display = el('select', {}, el('option', { value: 'cover' }, 'Covers'), el('option', { value: 'spine' }, 'Spines'));
        const every = el('input', { type: 'number', min: 0, value: f.n >= 100 ? 50 : 0, style: { width: '70px' }, title: '0 = no plaques' });
        const section = el('input', { value: s.name, placeholder: 'e.g. Woodworking' });
        row.replaceChildren(el('td', { colspan: 3 }, el('div', { class: 'row' },
          el('label', {}, 'Name', name), el('label', {}, 'Wood', theme), el('label', {}, 'Show as', display),
          el('label', {}, 'Plaque every N issues', every), el('label', {}, 'Home page section', section),
          el('button', { class: 'btn primary', style: { alignSelf: 'flex-end' }, onclick: guard(async () => {
            const r = await api('POST', `/sources/${s.id}/shelves`, { folder: f.folder, name: name.value, theme: theme.value, display: display.value, labelEvery: Number(every.value) || 0, section: section.value });
            toast('Bookcase created'); f.shelf = { id: r.id, name: name.value }; plain();
          }) }, 'Create'),
          el('button', { class: 'btn', style: { alignSelf: 'flex-end' }, onclick: plain }, 'Cancel'))));
      };
      plain();
      return row;
    })))));
}

/* ───────── Add a folder ───────── */
function drawAdd() {
  const folder = el('input', { placeholder: 'https://drive.google.com/drive/folders/…', style: { minWidth: '360px' } });
  const name = el('input', { placeholder: 'e.g. National Geographic' });
  const types = el('input', { placeholder: 'all files (or e.g. pdf, epub)' });
  const sheet = el('input', { placeholder: 'optional: a catalogue Sheet link' });
  addBox.replaceChildren(el('h2', {}, '3 · Add a folder'),
    el('div', { class: 'form-grid' },
      el('label', { class: 'wide' }, 'Google Drive folder link', folder),
      el('label', {}, 'Name (defaults to the folder’s name)', name),
      el('label', {}, 'File types', types),
      el('label', { class: 'wide' }, 'Catalogue Sheet with Files + Topics tabs, like the Woodworking Catalogue (optional)', sheet)),
    el('div', { class: 'row' }, el('button', { class: 'btn primary', disabled: !state.config.connected, onclick: guard(async () => {
      const r = await api('POST', '/sources', { folder: folder.value, name: name.value, types: types.value, sheet: sheet.value });
      toast('Added — reading it now'); folder.value = name.value = types.value = sheet.value = '';
      watchJob(r.job, jobs, refresh); refresh();
    }) }, 'Add and read it'), state.config.connected ? null : el('span', { class: 'small muted' }, 'Connect Google Drive first (step 1).')));
}

function drawAll() { drawConnect(); drawSources(); drawAdd(); }
drawAll();
