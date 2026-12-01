// Minimal Google Drive (v3) client: reads folders, file details, thumbnails, downloads and Sheet exports.
// Two ways to connect, chosen in Admin → Google Drive:
//   • a service account (JSON key): works for private folders shared with the service account's email;
//   • an API key: works only for files/folders shared "Anyone with the link".
import crypto from 'node:crypto';
import { getSetting, setSetting } from './db.js';
import { sleep } from './util.js';

const API = 'https://www.googleapis.com/drive/v3';
const FOLDER = 'application/vnd.google-apps.folder';
const SHORTCUT = 'application/vnd.google-apps.shortcut';

export function driveConfig() { return getSetting('drive') || {}; }

/** Pull a Drive id out of a pasted link (folders/<id>, /d/<id>/, ?id=<id>) or accept a bare id. */
export function parseDriveId(input) {
  const s = String(input || '').trim();
  const m = /\/folders\/([\w-]{10,})|\/d\/([\w-]{10,})|[?&]id=([\w-]{10,})/.exec(s);
  if (m) return m[1] || m[2] || m[3];
  return /^[\w-]{10,}$/.test(s) ? s : null;
}

/** Validate and store connection settings. `serviceAccount` is the JSON key file's text. */
export function saveDriveConfig({ serviceAccount, apiKey }) {
  const cur = driveConfig();
  const next = { ...cur };
  if (serviceAccount !== undefined) {
    if (!serviceAccount) delete next.sa;
    else {
      let j; try { j = JSON.parse(serviceAccount); } catch { throw new Error('That is not the JSON key file (it should start with {"type": "service_account" …)'); }
      if (!j.client_email || !j.private_key) throw new Error('The key file is missing client_email or private_key');
      next.sa = { client_email: j.client_email, private_key: j.private_key, token_uri: j.token_uri || 'https://oauth2.googleapis.com/token' };
    }
  }
  if (apiKey !== undefined) { if (apiKey) next.apiKey = String(apiKey).trim(); else delete next.apiKey; }
  setSetting('drive', next);
  tokenCache = null;
  return publicDriveConfig();
}

export function publicDriveConfig() {
  const c = driveConfig();
  return { serviceAccountEmail: c.sa?.client_email || null, hasApiKey: !!c.apiKey, connected: !!(c.sa || c.apiKey) };
}

let tokenCache = null;
async function accessToken() {
  const c = driveConfig();
  if (!c.sa) return null;
  if (tokenCache && tokenCache.exp > Date.now() + 60_000) return tokenCache.token;
  const now = Math.floor(Date.now() / 1000);
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: c.sa.client_email, scope: 'https://www.googleapis.com/auth/drive.readonly', aud: c.sa.token_uri, iat: now, exp: now + 3600 })}`;
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(c.sa.private_key).toString('base64url');
  const res = await fetch(c.sa.token_uri, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
    signal: AbortSignal.timeout(20000),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google refused the service account (${j.error_description || j.error || res.status})`);
  tokenCache = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return tokenCache.token;
}

/** Authorised fetch against Google: bearer token for a service account, ?key= for an API key. */
export async function gfetch(url, opts = {}, tries = 4) {
  const c = driveConfig();
  if (!c.sa && !c.apiKey) throw new Error('Google Drive is not connected yet (Admin → Google Drive)');
  const u = new URL(url);
  const headers = { ...(opts.headers || {}) };
  const tok = await accessToken();
  if (tok) headers.authorization = `Bearer ${tok}`;
  else if (u.hostname === 'www.googleapis.com') u.searchParams.set('key', c.apiKey);
  for (let i = 1; ; i++) {
    const res = await fetch(u, { ...opts, headers, signal: opts.signal || AbortSignal.timeout(opts.timeout || 60000) });
    if ((res.status === 429 || res.status === 403 || res.status >= 500) && i < tries) {
      // 403 is also Google's "rate limit exceeded"; back off and retry a few times.
      const body = res.status === 403 ? await res.clone().text() : '';
      if (res.status !== 403 || /rate|quota|limit/i.test(body)) { await sleep(1500 * i * i); continue; }
    }
    return res;
  }
}

async function gjson(url) {
  const res = await gfetch(url);
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = j.error?.message || `HTTP ${res.status}`;
    if (res.status === 404) throw new Error(`Not found — check the link, and that the folder is shared with ${publicDriveConfig().serviceAccountEmail || '“Anyone with the link”'} (${msg})`);
    throw new Error(msg);
  }
  return j;
}

const FIELDS = 'id,name,mimeType,size,modifiedTime,thumbnailLink,webViewLink,shortcutDetails';

export async function getFile(id) {
  return gjson(`${API}/files/${encodeURIComponent(id)}?supportsAllDrives=true&fields=${FIELDS},parents,driveId`);
}

async function listChildren(folderId) {
  const out = [];
  let pageToken = '';
  do {
    const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
    const j = await gjson(`${API}/files?q=${q}&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=nextPageToken,files(${FIELDS})${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`);
    out.push(...(j.files || []));
    pageToken = j.nextPageToken || '';
  } while (pageToken);
  return out;
}

/**
 * Every file under a folder (recursively), each with `folder` = the path from the top folder's own name,
 * e.g. "Woodworking/Magazines/Fine Woodworking 1-220". Shortcuts to files are followed.
 */
export async function walkFolder(folderId, { onFolder } = {}) {
  const root = await getFile(folderId);
  if (root.mimeType !== FOLDER) throw new Error(`“${root.name}” is a file, not a folder`);
  const files = [], folders = [];
  const queue = [{ id: root.id, path: root.name }];
  const seen = new Set();
  while (queue.length) {
    const f = queue.shift();
    if (seen.has(f.id)) continue;
    seen.add(f.id);
    folders.push(f);
    onFolder?.(f.path);
    for (const c of await listChildren(f.id)) {
      if (c.mimeType === FOLDER) queue.push({ id: c.id, path: `${f.path}/${c.name}` });
      else if (c.mimeType === SHORTCUT) {
        if (c.shortcutDetails?.targetMimeType === FOLDER) queue.push({ id: c.shortcutDetails.targetId, path: `${f.path}/${c.name}` });
        else if (c.shortcutDetails?.targetId) files.push({ ...c, id: c.shortcutDetails.targetId, mimeType: c.shortcutDetails.targetMimeType, folder: f.path });
      } else files.push({ ...c, folder: f.path });
    }
  }
  return { root, files, folders };
}

/** Download a file's bytes (refuses anything bigger than `maxBytes`). */
export async function downloadFile(id, maxBytes = 200 * 1024 * 1024) {
  const res = await gfetch(`${API}/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`, { timeout: 300000 });
  if (!res.ok) throw new Error(`download HTTP ${res.status}`);
  const len = Number(res.headers.get('content-length') || 0);
  if (len && len > maxBytes) { res.body?.cancel(); throw new Error('file too large to fetch for a cover'); }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new Error('file too large to fetch for a cover');
  return buf;
}

/** A Google Sheet as .xlsx bytes (Drive export, so it works for private Sheets shared with the service account). */
export async function exportSheetXlsx(sheetId) {
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const res = await gfetch(`${API}/files/${encodeURIComponent(sheetId)}/export?mimeType=${encodeURIComponent(mime)}`);
  if (res.ok) return Buffer.from(await res.arrayBuffer());
  // Fallback for Sheets shared by link when only an API key is set up.
  const pub = await fetch(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/export?format=xlsx`, { signal: AbortSignal.timeout(60000) });
  if (pub.ok && (pub.headers.get('content-type') || '').includes('spreadsheet')) return Buffer.from(await pub.arrayBuffer());
  throw new Error(`Could not read the catalogue Sheet (HTTP ${res.status}). Share it with the service account, or “Anyone with the link — Viewer”.`);
}

/** Small thumbnail URLs to try for a cover, biggest first. */
export function thumbnailCandidates(file, w = 800) {
  const out = [];
  if (file.drive_thumb) out.push(String(file.drive_thumb).replace(/=s\d+$/, `=s${w}`));
  out.push(`https://drive.google.com/thumbnail?id=${encodeURIComponent(file.drive_id)}&sz=w${w}`);
  out.push(`https://lh3.googleusercontent.com/d/${encodeURIComponent(file.drive_id)}=w${w}`);
  return out;
}
