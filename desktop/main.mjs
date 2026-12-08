import { app, BrowserWindow, ipcMain, Menu, nativeImage, net, powerMonitor, protocol, safeStorage, screen, shell, Tray } from 'electron';
import { mkdirSync } from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCollector, deviceRequest, interval, leagueURL, weekStart } from '../collector.mjs';
import { defaultPreferences, isProvider, validPreferences } from '../public/providers.mjs';

const official = 'https://league.tokenfuel.app/';
const local = process.env.LEAGUE_DESKTOP_LOCAL;
const base = leagueURL(/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(local ?? '') ? local : official);
const html = 'league-ui://panel/desktop/panel.html';
const uiFiles = new Set(['/desktop/panel.html', '/desktop/panel.css', '/desktop/panel.js', '/public/providers.mjs']);
const windows = process.platform === 'win32';
const mac = process.platform === 'darwin';
const linux = process.platform === 'linux';
const persistentKey = windows || mac;
const loginOptions = windows ? { args: ['--background'] } : {};
const pattern = /^[a-f0-9]{64}$/;
const downloadKey = 'device-key.encrypted';
app.setName('League of AI');
if (base.protocol === 'http:') {
  // Keep loopback testing separate from production credentials and Chromium state.
  const path = app.commandLine.getSwitchValue('user-data-dir') || join(app.getPath('appData'), 'League of AI Dev ' + base.port);
  mkdirSync(path, { recursive: true, mode: 0o700 });
  app.setPath('userData', path);
}
protocol.registerSchemesAsPrivileged([{ scheme: 'league-ui', privileges: { standard: true, secure: true } }]);

let tray, panel, key, summary, timer;
let status = 'notConnected';
let revision = 0;
let syncing = false;
let editing = false;
let readyToShow = false;
let loadError = false;
let quitting = false;
const readErrors = new Set();
const collect = createCollector({ onReadError: (id) => readErrors.add(id) });

function image(scale) {
  const size = 16 * scale;
  const bitmap = Buffer.alloc(size * size * 4);
  const inside = (x, y) => [[1, 8, 3, 13], [6, 4, 8, 13], [11, 1, 13, 13], [1, 14, 13, 15]]
    .some(([left, top, right, bottom]) => x >= left && x < right && y >= top && y < bottom);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!inside(x / scale, y / scale)) continue;
    const offset = (y * size + x) * 4;
    if (windows) bitmap.fill(255, offset, offset + 3);
    if (linux) bitmap.set([130, 222, 151], offset);
    bitmap[offset + 3] = 255;
  }
  return { buffer: nativeImage.createFromBitmap(bitmap, { width: size, height: size }).toPNG(), scaleFactor: scale };
}

function icon() {
  const result = nativeImage.createEmpty();
  for (const scale of [1, 2]) result.addRepresentation(image(scale));
  if (mac) result.setTemplateImage(true);
  return result;
}

function view() {
  const current = summary?.week?.start === weekStart(new Date()) ? summary : null;
  return {
    status, connected: !!key, loadError, origin: base.origin, loginSupported: persistentKey && app.isPackaged,
    login: persistentKey && app.isPackaged ? app.getLoginItemSettings(loginOptions).openAtLogin : false,
    sessionKeyOnly: linux,
    preferences: summary?.preferences ?? defaultPreferences,
    totals: current?.totals ?? [], ranks: current?.ranks ?? {}, publicLeague: current?.publicLeague,
    readErrors: [...readErrors],
  };
}

function publish() {
  if (panel && readyToShow) panel.webContents.send('league:update', view());
}

function togglePanel() {
  if (!readyToShow) return;
  if (panel.isVisible()) return panel.hide();
  if (linux) {
    // A regular window remains accessible on desktops without notification-area icons.
    publish();
    panel.show();
    panel.focus();
    return;
  }
  if (!tray) return;
  const anchor = tray.getBounds();
  const position = anchor.width && anchor.height
    ? { x: anchor.x + anchor.width / 2, y: anchor.y + anchor.height / 2 }
    : screen.getCursorScreenPoint();
  const { workArea: area } = screen.getDisplayNearestPoint(position);
  const { width, height } = panel.getBounds();
  const clamp = (value, min, max) => Math.round(Math.max(min, Math.min(max, value)));
  const top = position.y < area.y + area.height / 2;
  panel.setPosition(
    clamp(position.x - width / 2, area.x, area.x + area.width - width),
    clamp(top ? anchor.y + anchor.height + 5 : anchor.y - height - 5, area.y, area.y + area.height - height),
  );
  publish();
  panel.show();
  panel.focus();
}

function openSite(id) {
  const page = new URL('/', base);
  if (isProvider(id)) page.searchParams.set('ai', id);
  return shell.openExternal(page.href);
}

async function deviceSummary(deviceKey) {
  const response = await deviceRequest(base, deviceKey, '/api/tokens/device');
  if (response.status === 401) throw new Error('badDevice');
  if (response.status === 404) throw new Error('oldServer');
  if (!response.ok) throw new Error('offline');
  const result = await response.json();
  if (!validPreferences(result.preferences) || !Array.isArray(result.totals) || !result.ranks) throw new Error('oldServer');
  return result;
}

const reason = (error) => ['badDevice', 'oldServer', 'offline', 'credentials', 'storage'].includes(error.message)
  ? error.message : 'offline';

async function sync() {
  if (syncing || !key || editing || status === 'badDevice') return;
  syncing = true;
  const activeKey = key;
  const activeRevision = revision;
  try {
    if (!summary) {
      const next = await deviceSummary(activeKey);
      if (revision !== activeRevision) return;
      summary = next;
    }
    if (revision !== activeRevision) return;
    readErrors.clear();
    const start = new Date();
    const totals = await collect(start);
    if (revision !== activeRevision) return;
    const response = await deviceRequest(base, activeKey, '/api/tokens/sync', { week: weekStart(start), totals });
    if (response.status === 401) throw new Error('badDevice');
    if (!response.ok) throw new Error('offline');
    const next = await deviceSummary(activeKey);
    if (revision !== activeRevision) return;
    summary = next;
    status = readErrors.size ? 'partial' : Object.keys(totals).length ? 'syncing' : 'waiting';
  } catch (error) {
    if (revision === activeRevision) {
      status = reason(error);
      if (status === 'badDevice') summary = null;
    }
  } finally {
    syncing = false;
    publish();
  }
}

const keyPath = () => join(app.getPath('userData'), downloadKey);

async function loadKey() {
  if (!persistentKey) return;
  const encrypted = await readFile(keyPath()).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (!encrypted) return;
  const { result } = await safeStorage.decryptStringAsync(encrypted);
  const existing = JSON.parse(result);
  if (existing.origin !== base.origin || !pattern.test(existing.key)) throw new Error('storage');
  key = existing.key;
}

function handle(action, callback) {
  ipcMain.handle('league:' + action, async (event, value) => {
    if (event.sender !== panel?.webContents || event.senderFrame !== panel.webContents.mainFrame ||
      event.senderFrame.url !== html) return { error: 'offline' };
    try { return await callback(value); } catch (error) { return { error: reason(error) }; }
  });
}

handle('state', view);
handle('open', async (value) => { await openSite(value); return {}; });
handle('hide', () => { panel.hide(); return {}; });
handle('quit', () => { app.quit(); return {}; });
handle('login', (enabled) => {
  if (typeof enabled !== 'boolean' || !persistentKey || !app.isPackaged) return { error: 'loginUnavailable' };
  app.setLoginItemSettings({ ...loginOptions, openAtLogin: enabled });
  publish();
  const updated = view();
  return updated.login === enabled ? updated : { error: 'loginUnavailable' };
});
handle('connect', async (raw) => {
  if (editing || key) return { error: 'credentials' };
  if (typeof raw !== 'string' || !pattern.test(raw.trim())) return { error: 'credentials' };
  const nextKey = raw.trim();
  editing = true;
  try {
    const next = await deviceSummary(nextKey);
    if (persistentKey) {
      try {
        if (!await safeStorage.isAsyncEncryptionAvailable()) throw new Error('storage');
        const encrypted = await safeStorage.encryptStringAsync(JSON.stringify({ key: nextKey, origin: base.origin }));
        await writeFile(keyPath(), encrypted, { mode: 0o600 });
      } catch { throw new Error('storage'); }
    } else if (!linux) throw new Error('storage');
    revision++;
    key = nextKey;
    loadError = false;
    summary = next;
    status = 'waiting';
    publish();
    return view();
  } finally {
    editing = false;
    if (key) void sync();
  }
});
handle('disconnect', async () => {
  if (editing) return { error: 'storage' };
  editing = true;
  try {
    if (persistentKey) await rm(keyPath(), { force: true }).catch(() => { throw new Error('storage'); });
    revision++;
    key = null;
    loadError = false;
    summary = null;
    status = 'notConnected';
    readErrors.clear();
    publish();
    return view();
  } finally { editing = false; }
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (readyToShow && !panel.isVisible()) togglePanel(); });
  app.on('window-all-closed', () => {});
  app.on('before-quit', () => { quitting = true; clearInterval(timer); });
  app.whenReady().then(async () => {
    if (mac) app.setActivationPolicy('accessory');
    protocol.handle('league-ui', (request) => {
      const url = new URL(request.url);
      if (request.method !== 'GET' || url.hostname !== 'panel' || !uiFiles.has(url.pathname)) {
        return new Response(null, { status: 404 });
      }
      return net.fetch(new URL('..' + url.pathname, import.meta.url).href);
    });
    panel = new BrowserWindow({
      width: 360, height: 390, show: false, frame: linux, resizable: false, skipTaskbar: !linux,
      alwaysOnTop: !linux, roundedCorners: true, backgroundColor: '#eef2f5',
      vibrancy: mac ? 'popover' : undefined,
      webPreferences: {
        preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)),
        nodeIntegration: false, contextIsolation: true, sandbox: true, devTools: !app.isPackaged,
      },
    });
    if (!linux) panel.on('blur', () => panel.hide());
    panel.on('close', (event) => {
      if (!quitting) { event.preventDefault(); panel.hide(); }
    });
    panel.webContents.on('will-navigate', (event) => event.preventDefault());
    panel.webContents.on('will-attach-webview', (event) => event.preventDefault());
    panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    panel.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    panel.webContents.session.setPermissionCheckHandler(() => false);
    const korean = app.getLocale().startsWith('ko');
    try { tray = new Tray(icon()); } catch (error) { if (!linux) throw error; }
    if (tray) {
      tray.setToolTip('League of AI');
      tray.on('click', togglePanel);
      const context = Menu.buildFromTemplate([
        { label: korean ? '패널 열기' : 'Open panel', click: () => { if (panel.isVisible()) panel.focus(); else togglePanel(); } },
        { label: korean ? '웹 리그 열기' : 'Open web league', click: () => void openSite() },
        { type: 'separator' },
        { label: korean ? '종료' : 'Quit', click: () => app.quit() },
      ]);
      if (linux) tray.setContextMenu(context);
      else tray.on('right-click', () => { panel.hide(); tray.popUpContextMenu(context); });
    }
    // Load the renderer first so an OS credential prompt cannot prevent showing the tray.
    await panel.loadURL(html);
    readyToShow = true;
    try { await loadKey(); } catch { loadError = true; status = 'storage'; }
    if (!key && !process.argv.includes('--background')) togglePanel();
    publish();
    void sync();
    timer = setInterval(sync, interval);
    powerMonitor.on('resume', () => void sync());
  }).catch(() => { app.exit(1); });
}
