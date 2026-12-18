'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, clipboard, nativeTheme } = require('electron');
const fs = require('fs');
const path = require('path');
const { Store } = require('./src/store');
const { createActions } = require('./src/actions');
const { runSession, recover } = require('./src/session');
const { pickLang, loadLang, LANGS } = require('./src/i18n');
const system = require('./src/system');
const roblox = require('./src/roblox');
const mods = require('./src/mods');
const flagsLib = require('./src/flags');

const assetsDir = path.join(__dirname, 'assets');
const data = Object.assign(JSON.parse(fs.readFileSync(path.join(assetsDir, 'tweaks.json'), 'utf8')), { games: JSON.parse(fs.readFileSync(path.join(assetsDir, 'games.json'), 'utf8')) });

let win = null, store = null, actions = null, sessionActive = false;
const logLines = [];
function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  logLines.push(line); if (logLines.length > 500) logLines.shift();
  if (win && !win.isDestroyed()) win.webContents.send('log', line);
}

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1120, height: 780, minWidth: 940, minHeight: 640, backgroundColor: '#121214', title: 'FastStrap PC', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

const EXTERNAL_OK = [/^https:\/\/discord\.gg\//, /^https:\/\/www\.tiktok\.com\//, /^roblox:\/\//, /^https:\/\/github\.com\//];

const deps = () => ({
  sys: system, log, isRunning: roblox.isRunning, sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  saveState: (s) => store.save(s), getState: () => store.state
});

app.whenReady().then(async () => {
  store = new Store(path.join(app.getPath('userData'), 'settings.json'));
  actions = createActions({ userData: app.getPath('userData'), assetsDir, data, log });
  createWindow();
  recover(deps()).catch(() => {});
  setInterval(async () => { if (win && !win.isDestroyed()) win.webContents.send('status', { running: await roblox.isRunning(), session: sessionActive }); }, 5000);
});
app.on('window-all-closed', () => app.quit());

const saveR = (s) => { s.savedDisplay = store.state.savedDisplay; s.savedPowerPlan = store.state.savedPowerPlan; return store.save(s); };
const H = (ch, fn) => ipcMain.handle(ch, async (_e, ...a) => { try { return await fn(...a); } catch (e) { log('Error in ' + ch + ': ' + e.message); return { ok: false, error: e.message }; } });

H('init', async () => {
  const st = store.state;
  const lang = pickLang(st.lang, app.getLocale());
  return {
    state: st, data, langs: LANGS, lang, map: loadLang(path.join(assetsDir, 'lang'), lang), version: app.getVersion(),
    roblox: await actions.info(st), platform: process.platform, fontPresets: mods.FONT_PRESETS, deathPresets: mods.DEATH_PRESETS,
    ratios: Object.keys(system.RATIOS), assetsUrl: 'file:///' + assetsDir.replace(/\\/g, '/') + '/'
  };
});
H('state:save', (s) => { saveR(s); return { ok: true }; });
H('state:reset', () => ({ ok: true, state: store.reset() }));
H('roblox:info', () => actions.info(store.state));
H('apply', async (s) => { saveR(s); const r = await actions.apply(store.state, {}); if (r.ok) store.save(r.state); return r; });
H('undo', async (s) => { saveR(s); const r = actions.undo(store.state); if (r.ok) store.save(r.state); return r; });
H('safe', (s) => { saveR(s); return actions.safeMode(store.state); });
H('check', (s) => { saveR(s); return actions.check(store.state); });
H('mods:apply', (s) => { saveR(s); return actions.modsApplyNow(store.state); });
H('mods:remove', (s) => { saveR(s); return actions.modsRemoveAll(store.state); });
H('test:flag', (name, value) => {
  const v = actions.latest(store.state);
  if (!v) return { ok: false, error: 'Roblox was not found.' };
  roblox.writeFlags(v.dir, { [name]: flagsLib.normalizeValue(value) });
  log(`Flag test: only ${name} is applied now. Open Roblox to check it, then press Apply to go back to your setup.`);
  return { ok: true };
});
H('flags:preview', (s) => ({ ok: true, flags: actions.compute(s) }));
H('flags:validate', (name, value) => flagsLib.validateFlag(name, value));
H('game:pack', (id) => { const g = data.games.find((x) => x.id === id); return { ok: !!g, flags: g ? actions.gamePack(g) : null }; });
H('asset:text', (rel) => { if (/\.\./.test(rel)) throw new Error('bad path'); return fs.readFileSync(path.join(assetsDir, rel), 'utf8'); });
H('i18n:load', (code) => loadLang(path.join(assetsDir, 'lang'), code));
H('log:get', () => logLines.slice());
H('log:clear', () => { logLines.length = 0; return true; });
H('report', async (s) => { saveR(s); return actions.diagnostic(store.state, logLines); });
H('clipboard:read', () => clipboard.readText());
H('clipboard:write', (t) => { clipboard.writeText(String(t)); return true; });
H('win:toggleDark', (dark) => { nativeTheme.themeSource = dark ? 'dark' : 'light'; return true; });
H('open:external', (url) => { if (EXTERNAL_OK.some((rx) => rx.test(url))) { shell.openExternal(url); return true; } return false; });

H('dialog:openText', async (title) => {
  const r = await dialog.showOpenDialog(win, { title, properties: ['openFile'], filters: [{ name: 'JSON or text', extensions: ['json', 'txt'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  return { name: path.basename(r.filePaths[0]).replace(/\.[^.]+$/, ''), text: fs.readFileSync(r.filePaths[0], 'utf8') };
});
H('dialog:openPath', async (kind) => {
  const filters = kind === 'font' ? [{ name: 'Fonts', extensions: ['ttf', 'otf'] }] : kind === 'sound' ? [{ name: 'Audio', extensions: ['ogg', 'mp3', 'wav', 'm4a', 'flac'] }] : [{ name: 'All', extensions: ['*'] }];
  const props = kind === 'folder' ? ['openDirectory'] : ['openFile'];
  const r = await dialog.showOpenDialog(win, { properties: props, filters: kind === 'folder' ? undefined : filters });
  return r.canceled ? null : r.filePaths[0];
});
H('dialog:saveText', async (name, text) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: name });
  if (r.canceled || !r.filePath) return { ok: false };
  fs.writeFileSync(r.filePath, text, 'utf8');
  return { ok: true, path: r.filePath };
});

H('sys:clearCache', () => { const b = system.clearCache(); log(`Roblox cache cleared (${(b / 1048576).toFixed(1)} MB).`); return { ok: true, mb: +(b / 1048576).toFixed(1) }; });
H('sys:displayInfo', async () => {
  if (process.platform !== 'win32') return { ok: false, error: 'Windows only.' };
  const cur = await system.displayCurrent();
  const list = cur ? await system.displayList() : [];
  const ratios = {};
  for (const r of Object.keys(system.RATIOS)) { const m = system.chooseMode(list, r, cur); ratios[r] = m ? `${m.w}x${m.h}` : null; }
  return { ok: !!cur, cur, ratios, pending: store.state.savedDisplay };
});
H('sys:restoreScreen', async () => {
  const d = store.state.savedDisplay;
  if (!d) return { ok: true, nothing: true };
  const ok = await system.displaySet(d.w, d.h, d.f);
  if (ok) { const s = store.state; s.savedDisplay = null; store.save(s); log(`Screen put back to ${d.w}x${d.h}.`); }
  return { ok };
});
H('sys:powerReset', async () => {
  const s = store.state;
  if (!s.savedPowerPlan) return { ok: true, nothing: true };
  const r = await system.setPowerPlan(s.savedPowerPlan);
  if (r.ok) { s.savedPowerPlan = null; store.save(s); log('Power plan put back.'); }
  return { ok: r.ok };
});

H('launch', async (s, gameId, forceApply) => {
  if (sessionActive) return { ok: false, error: 'A session is already running.' };
  saveR(s);
  const state = store.state;
  if (state.autoApplyOnLaunch || forceApply) {
    const r = await actions.apply(state, {});
    if (!r.ok) return r;
    store.save(r.state);
  }
  const game = gameId && data.games.find((g) => g.id === gameId);
  const pid = game ? ((state.gameLinks || {})[game.id] || game.placeId) : null;
  const url = pid ? `roblox://experiences/start?placeId=${pid}` : 'roblox://';
  const needsSession = state.sys.powerPlan || state.sys.highPriority || state.stretch.enabled || (state.sys.killEnabled && state.sys.killList.length);
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    sessionActive = true;
    if (win) win.webContents.send('session', true);
    runSession(deps(), {
      launch: async () => {
        log(pid ? `Launching ${game.name}.` : 'Launching Roblox.');
        await shell.openExternal(url);
        finish({ ok: true, session: !!needsSession, state: store.state });
        if (store.state.closeAfterLaunch && !needsSession) setTimeout(() => app.quit(), 1500);
      }
    }).catch((e) => { log('Session error: ' + e.message); finish({ ok: false, error: e.message }); })
      .finally(() => { sessionActive = false; if (win && !win.isDestroyed()) win.webContents.send('session', false); });
  });
});
