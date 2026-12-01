import { backfillPalettes } from './spines.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { config, ensureDirs } from './config.js';
import { openDb } from './db.js';
import { applyEnvPassword } from './auth.js';
import { publicRouter } from './routes/public.js';
import { adminRouter } from './routes/admin.js';
import { publicPage } from './views.js';
import { startJob } from './jobs.js';
import { scanLibrary } from './ingest.js';
import { queueAutoEnrich } from './auto.js';
import { listSources, syncSource, fetchDriveCovers } from './sources.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback, linklocal, uniquelocal');
  app.use((req, res, next) => {
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });
  app.use(express.static(path.join(root, 'public'), { maxAge: '1h', index: false }));
  app.use('/admin-js', express.static(path.join(root, 'admin'), { maxAge: '1h' }));
  // Spine fonts (from @fontsource), by package and file name only.
  app.get('/fonts/:pkg/:file', (req, res, next) => {
    const { pkg, file } = req.params;
    if (!/^[a-z-]+$/.test(pkg) || !/^[a-z0-9-]+\.woff2$/.test(file)) return next();
    res.sendFile(path.join(root, 'node_modules/@fontsource', pkg, 'files', file), { maxAge: '365d', immutable: true }, err => err && next());
  });
  app.get('/vendor/sortable.js', (req, res) => res.sendFile(path.join(root, 'node_modules/sortablejs/modular/sortable.core.esm.js'), { maxAge: '7d' }));
  app.use('/admin', adminRouter);
  app.use(publicRouter);
  app.use((req, res) => res.status(404).send(publicPage({ title: 'Not found', body: '<section class="notfound"><h1>This page is not on any shelf.</h1><p><a href="/">Back to the library</a></p></section>', data: { page: 'none' } })));
  app.use((err, req, res, next) => { console.error(err); res.status(500).send('Something went wrong. Check the server log.'); });
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  ensureDirs();
  openDb();
  applyEnvPassword();
  const app = createApp();
  app.listen(config.port, config.host, () => {
    console.log(`Ex Libris listening on http://${config.host}:${config.port}`);
    console.log(`Data: ${config.dataDir}  Library folders: ${config.libraryDirs.join(', ')}`);
  });
  const scanThenEnrich = label => startJob('scan', label, async j => { const r = await scanLibrary(j); setTimeout(() => queueAutoEnrich('library scan'), 1000); return r; });
  if (config.scanOnStart) setTimeout(() => scanThenEnrich('Scan library folders (startup)'), 2000);
  else setTimeout(() => queueAutoEnrich('startup'), 5000);
  if (config.scanIntervalMinutes > 0) setInterval(() => scanThenEnrich('Scheduled library scan'), config.scanIntervalMinutes * 60e3);
  setInterval(() => queueAutoEnrich('scheduled'), 6 * 3600e3);
  // Google Drive folders: re-read every hour (new files, renames, removals), then fetch any missing covers.
  const syncDrive = () => startJob('drive-sync', 'Scheduled Google Drive sync', async j => {
    const out = {};
    for (const s of listSources().filter(x => x.auto_sync)) {
      try { const r = await syncSource(s.id, j); out[s.name] = `${r.added} new, ${r.missing} missing`; } catch (e) { out[s.name] = `error: ${e.message}`; }
    }
    await fetchDriveCovers(j, {});
    return out;
  });
  // Cover colours for designed spines: worked out for any cover that doesn't have them yet.
  let palBusy = false;
  const palettes = async () => { if (palBusy) return; palBusy = true; try { while (await backfillPalettes(200) === 200) { /* keep going */ } } catch (e) { console.warn('palettes:', e.message); } finally { palBusy = false; } };
  setTimeout(palettes, 3000);
  setInterval(palettes, 60e3);
  setTimeout(syncDrive, 60e3);
  setInterval(syncDrive, 3600e3);
}
