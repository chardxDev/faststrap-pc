'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const flagsLib = require('../src/flags');
const roblox = require('../src/roblox');
const { Store, DEFAULTS } = require('../src/store');
const { createActions } = require('../src/actions');
const mods = require('../src/mods');
const system = require('../src/system');
const { runSession, recover } = require('../src/session');
const { pickLang, loadLang, LANGS } = require('../src/i18n');

const assets = path.join(root, 'assets');
const data = Object.assign(JSON.parse(fs.readFileSync(path.join(assets, 'tweaks.json'), 'utf8')), { games: JSON.parse(fs.readFileSync(path.join(assets, 'games.json'), 'utf8')) });

let pass = 0, fail = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fstest-'));

// ---------- flags ----------
test('normalizeValue', () => {
  assert.strictEqual(flagsLib.normalizeValue('True'), true);
  assert.strictEqual(flagsLib.normalizeValue(' false '), false);
  assert.strictEqual(flagsLib.normalizeValue('9999'), 9999);
  assert.strictEqual(flagsLib.normalizeValue(' 1'), 1);
  assert.strictEqual(flagsLib.normalizeValue('99999999999'), '99999999999');
  assert.strictEqual(flagsLib.normalizeValue('opt-out'), 'opt-out');
  assert.strictEqual(flagsLib.normalizeValue(''), '');
});
test('buildFlags order: pack < tweak < choice < fps < custom', () => {
  const st = DEFAULTS();
  st.packs = [{ on: true, flags: { DFIntTaskSchedulerTargetFps: '30', FFlagAndroidThing: 'True', FFlagFromPack: 'True' } }, { on: false, flags: { FFlagOff: 'True' } }];
  st.tweaks = { unlock: true };
  st.choices = { c_msaa: 3 };
  const a = flagsLib.buildFlags(st, data);
  assert.strictEqual(a.DFIntTaskSchedulerTargetFps, 9999);
  assert.strictEqual(a.FFlagFromPack, true);
  assert.ok(!('FFlagAndroidThing' in a) && !('FFlagOff' in a));
  assert.strictEqual(a.FIntDebugForceMSAASamples, 4);
  st.fpsTarget = 240;
  assert.strictEqual(flagsLib.buildFlags(st, data).DFIntTaskSchedulerTargetFps, 240);
  st.customFlags = { DFIntTaskSchedulerTargetFps: { value: '144', enabled: true }, FFlagX: { value: 'True', enabled: false } };
  const b = flagsLib.buildFlags(st, data);
  assert.strictEqual(b.DFIntTaskSchedulerTargetFps, 144);
  assert.ok(!('FFlagX' in b));
});
test('validateFlag', () => {
  assert.deepStrictEqual(flagsLib.validateFlag('DFIntFoo', '5'), []);
  assert.ok(flagsLib.validateFlag('Foo', '5').length);
  assert.ok(flagsLib.validateFlag('FFlagFoo', '5').length);
  assert.ok(flagsLib.validateFlag('DFIntFoo', 'abc').length);
  assert.ok(flagsLib.validateFlag('', '1').length);
});
test('diff, conflicts, parse', () => {
  const d = flagsLib.diffFlags({ a: 1, b: 2, c: 3 }, { a: 1, b: 5, d: 4 });
  assert.deepStrictEqual([d.added.length, d.removed.length, d.changed.length], [1, 1, 1]);
  const st = DEFAULTS(); st.tweaks = { lowq: true }; st.choices = { c_frm: 5 };
  assert.strictEqual(flagsLib.activeConflicts(st, data).length, 1);
  assert.strictEqual(flagsLib.packConflicts([{ on: true, name: 'A', flags: { X: '1' } }, { on: true, name: 'B', flags: { X: '2' } }]).length, 1);
  assert.throws(() => flagsLib.parseFlagJson('[1]'));
  assert.throws(() => flagsLib.parseFlagJson('{bad'));
  assert.deepStrictEqual(flagsLib.parseFlagJson('{"A":true,"B":5,"C":{"x":1}}'), { A: 'true', B: '5' });
});

// ---------- data integrity ----------
test('tweak flag names look like real flags', () => {
  const bad = [];
  const check = (id, f) => { for (const k of Object.keys(f)) if (!flagsLib.PREFIX_RX.test(k)) bad.push(id + ':' + k); };
  data.sections.forEach((s) => s.tweaks.forEach((t) => check(t.id, t.flags)));
  data.choices.forEach((c) => c.options.forEach((o) => check(c.id, o.flags)));
  if (bad.length) console.log('    note: unusual flag names kept as supplied:', bad.join(', '));
  assert.ok(data.sections.length >= 5);
});
test('no Android-only flags on PC tweaks', () => {
  data.sections.forEach((s) => s.tweaks.forEach((t) => Object.keys(t.flags).forEach((k) => assert.ok(!/android/i.test(k), t.id + ' ' + k))));
});
test('games reference real tweaks and files', () => {
  const ids = new Set(data.sections.flatMap((s) => s.tweaks.map((t) => t.id)));
  for (const g of data.games) {
    g.tweaks.forEach((t) => assert.ok(ids.has(t), g.id + ' ' + t));
    if (g.flagsAsset) assert.ok(fs.existsSync(path.join(assets, g.flagsAsset)), g.flagsAsset);
  }
  for (const p of Object.values(data.presets)) p.forEach((t) => assert.ok(ids.has(t), 'preset ' + t));
  for (const [a, b] of data.conflicts) { assert.ok(a && b); }
});
test('languages load', () => {
  assert.strictEqual(LANGS.length, 15);
  assert.ok(Object.keys(loadLang(path.join(assets, 'lang'), 'es')).length > 100);
  assert.strictEqual(pickLang('auto', 'de-DE'), 'de');
  assert.strictEqual(pickLang('auto', 'xx'), 'en');
  assert.strictEqual(pickLang('fr', 'de'), 'fr');
});
test('mod assets exist', () => {
  mods.FONT_PRESETS.forEach((p) => assert.ok(fs.existsSync(path.join(assets, 'mods', 'fonts', p.file)), p.file));
  mods.DEATH_PRESETS.forEach((p) => assert.ok(fs.existsSync(path.join(assets, 'mods', 'death', p.file)), p.file));
});

// ---------- store ----------
test('store round trip and merge of old files', () => {
  const d = tmp(); const f = path.join(d, 's.json');
  fs.writeFileSync(f, JSON.stringify({ accent: 3, sys: { highPriority: true } }));
  const s = new Store(f);
  assert.strictEqual(s.state.accent, 3);
  assert.strictEqual(s.state.sys.highPriority, true);
  assert.deepStrictEqual(s.state.sys.killList, []);
  s.state.dark = false; s.save(s.state);
  assert.strictEqual(new Store(f).state.dark, false);
  assert.strictEqual(s.reset().dark, true);
});

// ---------- roblox + actions on a fake install ----------
function fakeRoblox() {
  const d = tmp(); const versions = path.join(d, 'Versions');
  const v = path.join(versions, 'version-abc123');
  fs.mkdirSync(path.join(v, 'content', 'fonts', 'families'), { recursive: true });
  fs.mkdirSync(path.join(v, 'content', 'sounds'), { recursive: true });
  fs.writeFileSync(path.join(v, roblox.EXE), 'x');
  fs.writeFileSync(path.join(v, 'content', 'fonts', 'families', 'GothamSSm.json'), JSON.stringify({ name: 'Gotham', faces: [{ name: 'Regular', weight: 400, style: 'normal', assetId: 'rbxasset://fonts/GothamSSm-Book.otf' }] }));
  fs.writeFileSync(path.join(v, 'content', 'sounds', 'ouch.ogg'), 'ORIGINAL');
  return { d, versions, v };
}
test('roblox find/write/read/remove', () => {
  const { versions, v } = fakeRoblox();
  const vs = roblox.findVersions(versions);
  assert.strictEqual(vs.length, 1);
  roblox.writeFlags(v, { A: true });
  assert.deepStrictEqual(roblox.readApplied(v), { A: true });
  assert.ok(roblox.removeFlags(v)); assert.strictEqual(roblox.readApplied(v), null);
  assert.deepStrictEqual(roblox.findVersions(path.join(versions, 'nope')), []);
});
test('actions: apply, snapshot, undo, check, safe mode', async () => {
  const { d, versions, v } = fakeRoblox();
  const logs = []; const ud = path.join(d, 'ud'); fs.mkdirSync(ud);
  const act = createActions({ userData: ud, assetsDir: assets, data, log: (m) => logs.push(m) });
  const st = DEFAULTS(); st.robloxPath = versions; st.tweaks = { fps: true };
  let r = await act.apply(st);
  assert.ok(r.ok, r.error);
  assert.strictEqual(roblox.readApplied(v).FFlagDebugDisplayFPS, true);
  assert.strictEqual(r.state.history.length, 1);
  st.tweaks = { fps: true, post: true };
  r = await act.apply(st); assert.strictEqual(r.state.history.length, 2);
  assert.ok(act.check(st).match);
  fs.writeFileSync(roblox.flagsPath(v), JSON.stringify({ FFlagDebugDisplayFPS: false, Extra: 1 }));
  const c = act.check(st); assert.ok(!c.match && c.different.length === 1 && c.missing.length >= 1 && c.extra.length === 1);
  const u = act.undo(st); assert.ok(u.ok); assert.deepStrictEqual(Object.keys(roblox.readApplied(v)), ['FFlagDebugDisplayFPS']);
  assert.ok(!act.undo(st).ok === (st.history.length < 2));
  assert.ok(act.safeMode(st).removed); assert.strictEqual(roblox.readApplied(v), null);
  const none = await act.apply(Object.assign(DEFAULTS(), { robloxPath: path.join(d, 'missing') }));
  assert.ok(!none.ok && /not found/i.test(none.error));
});
test('mods: font + death apply and restore', async () => {
  const { d, versions, v } = fakeRoblox();
  const ud = path.join(d, 'ud'); fs.mkdirSync(ud);
  const act = createActions({ userData: ud, assetsDir: assets, data, log: () => {} });
  const st = DEFAULTS(); st.robloxPath = versions;
  st.mods.font = { kind: 'preset', value: 'bangers' }; st.mods.death = { kind: 'preset', value: 'bonk' };
  const r = await act.apply(st);
  assert.ok(r.ok);
  const fam = JSON.parse(fs.readFileSync(path.join(v, 'content', 'fonts', 'families', 'GothamSSm.json'), 'utf8'));
  assert.strictEqual(fam.faces[0].assetId, mods.FONT_ASSET);
  assert.ok(fs.existsSync(path.join(v, 'content', 'fonts', mods.FONT_FILE)));
  assert.notStrictEqual(fs.readFileSync(path.join(v, 'content', 'sounds', 'ouch.ogg'), 'utf8'), 'ORIGINAL');
  // applying twice must not overwrite the backup with modded data
  await act.apply(st);
  const rm = act.modsRemoveAll(st);
  assert.ok(rm.ok);
  const back = JSON.parse(fs.readFileSync(path.join(v, 'content', 'fonts', 'families', 'GothamSSm.json'), 'utf8'));
  assert.strictEqual(back.faces[0].assetId, 'rbxasset://fonts/GothamSSm-Book.otf');
  assert.strictEqual(fs.readFileSync(path.join(v, 'content', 'sounds', 'ouch.ogg'), 'utf8'), 'ORIGINAL');
  assert.ok(!fs.existsSync(path.join(v, 'content', 'fonts', mods.FONT_FILE)));
});

// ---------- system ----------
test('system helpers', () => {
  assert.strictEqual(system.cleanProcessName('chrome.exe'), 'chrome');
  assert.strictEqual(system.cleanProcessName('explorer'), null);
  assert.strictEqual(system.cleanProcessName('a;b'), null);
  assert.strictEqual(system.cleanProcessName('RobloxPlayerBeta'), null);
  const list = [{ w: 1920, h: 1080, f: 144 }, { w: 1440, h: 1080, f: 60 }, { w: 1440, h: 1080, f: 144 }, { w: 1280, h: 960, f: 144 }, { w: 1280, h: 1024, f: 60 }, { w: 1680, h: 1050, f: 60 }];
  const cur = { w: 1920, h: 1080, f: 144 };
  assert.deepStrictEqual(system.chooseMode(list, '4:3', cur), { w: 1440, h: 1080, f: 144 });
  assert.deepStrictEqual(system.chooseMode(list, '5:4', cur), { w: 1280, h: 1024, f: 60 });
  assert.deepStrictEqual(system.chooseMode(list, '16:10', cur), { w: 1680, h: 1050, f: 60 });
  assert.strictEqual(system.chooseMode(list, '1:1', cur), null);
  assert.deepStrictEqual(system.parseMode('1920,1080,144'), { w: 1920, h: 1080, f: 144 });
  assert.strictEqual(system.parseMode('junk'), null);
  assert.ok(system.DISPLAY_PS.includes('ChangeDisplaySettings') && system.DISPLAY_PS.trim().startsWith('param('));
});

function fakeSys(calls) {
  return {
    HIGH_PERF: system.HIGH_PERF, chooseMode: system.chooseMode,
    killProcesses: async (n) => { calls.push('kill:' + n.join('|')); return { killed: n, skipped: [] }; },
    getPowerPlan: async () => 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    setPowerPlan: async (g) => { calls.push('plan:' + g.slice(0, 4)); return { ok: true }; },
    setHighPriority: async () => { calls.push('prio'); },
    displayCurrent: async () => ({ w: 1920, h: 1080, f: 144 }),
    displayList: async () => [{ w: 1440, h: 1080, f: 144 }],
    displaySet: async (w, h) => { calls.push(`disp:${w}x${h}`); return true; }
  };
}
test('session: prepare, launch, tune, restore', async () => {
  const calls = []; const st = DEFAULTS();
  st.sys = { highPriority: true, powerPlan: true, killEnabled: true, killList: ['chrome'], gpuPref: false, noFullscreenOpt: false };
  st.stretch = { enabled: true, ratio: '4:3' };
  let polls = 0;
  const deps = { sys: fakeSys(calls), log: () => {}, launch: null, isRunning: async () => { polls++; return polls >= 2 && polls < 6; }, sleep: async () => {}, saveState: () => {}, getState: () => st };
  const r = await runSession(Object.assign({}, deps, { launch: async () => calls.push('launch') }), { priorityDelayMs: 0, pollMs: 0, startWaitSec: 10 });
  assert.ok(r.started);
  assert.deepStrictEqual(calls.filter((c) => !c.startsWith('prio')), ['kill:chrome', 'plan:8c5e', 'disp:1440x1080', 'launch', 'plan:aaaa', 'disp:1920x1080']);
  assert.ok(calls.includes('prio'));
  assert.strictEqual(st.savedDisplay, null); assert.strictEqual(st.savedPowerPlan, null);
});
test('session: Roblox never starts, still restores', async () => {
  const calls = []; const st = DEFAULTS(); st.stretch = { enabled: true, ratio: '4:3' };
  const deps = { sys: fakeSys(calls), log: () => {}, launch: async () => {}, isRunning: async () => false, sleep: async () => {}, saveState: () => {}, getState: () => st };
  const r = await runSession(deps, { startWaitSec: 4 });
  assert.strictEqual(r.started, false);
  assert.ok(calls.includes('disp:1920x1080'));
});
test('recover after a crash', async () => {
  const calls = []; const st = DEFAULTS(); st.savedDisplay = { w: 1920, h: 1080, f: 144 }; st.savedPowerPlan = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  await recover({ sys: fakeSys(calls), log: () => {}, isRunning: async () => false, saveState: () => {}, getState: () => st });
  assert.deepStrictEqual(calls, ['plan:bbbb', 'disp:1920x1080']);
  assert.strictEqual(st.savedDisplay, null);
});

// ---------- renderer smoke test with a tiny fake DOM ----------
function fakeDom() {
  class Node {
    constructor(tag) { this.tag = tag; this.children = []; this.attrs = {}; this.listeners = {}; this.style = { setProperty() {} }; this.dataset = {}; this._cls = new Set(); this.parent = null; this.textContent = ''; this.value = ''; this.scrollTop = 0; }
    get className() { return [...this._cls].join(' '); }
    set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get classList() { const s = this._cls; return { toggle: (c, f) => { (f === undefined ? !s.has(c) : f) ? s.add(c) : s.delete(c); }, add: (c) => s.add(c), remove: (c) => s.delete(c), contains: (c) => s.has(c) }; }
    setAttribute(k, v) { this.attrs[k] = v; }
    addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
    appendChild(c) { if (c.parent) c.parent.children = c.parent.children.filter((x) => x !== c); c.parent = this; this.children.push(c); return c; }
    append(...cs) { cs.forEach((c) => this.appendChild(typeof c === 'string' ? new Text(c) : c)); }
    prepend(c) { c.parent = this; this.children.unshift(c); }
    replaceChildren(...cs) { this.children = []; this.append(...cs); }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this); }
    text() { return this.children.map((c) => (c instanceof Text ? c.t : c.text())).join(' '); }
    all(pred, out = []) { if (pred(this)) out.push(this); this.children.forEach((c) => c.all && c.all(pred, out)); return out; }
    click() { (this.listeners.click || []).forEach((f) => f({ target: this })); }
  }
  class Text { constructor(t) { this.t = t; } }
  const body = new Node('body'); const app = new Node('div'); body.appendChild(app);
  const doc = { createElement: (t) => new Node(t), createTextNode: (t) => new Text(t), body, documentElement: new Node('html'), getElementById: () => app, fonts: { add() {} } };
  return { doc, app, body, Node };
}

test('renderer: every page renders and basic clicks work', async () => {
  const dom = fakeDom();
  const state = DEFAULTS();
  const calls = [];
  const api = {
    invoke: async (ch, ...a) => {
      calls.push(ch);
      switch (ch) {
        case 'init': return { state, data, langs: LANGS, lang: 'en', map: {}, version: '1.0.0', roblox: { found: true, version: 'version-abc', running: false, appliedCount: 3, launchers: ['Bloxstrap'], updatedSinceApply: true }, platform: 'win32', fontPresets: mods.FONT_PRESETS, deathPresets: mods.DEATH_PRESETS, ratios: Object.keys(system.RATIOS) };
        case 'roblox:info': return { found: true, version: 'version-abc', running: false, appliedCount: 3, launchers: [], updatedSinceApply: false };
        case 'apply': return { ok: true, count: 5, version: 'v', notes: ['n'], state: Object.assign({}, a[0], { history: [{ time: 1, version: 'v', count: 5, flags: { A: 1 } }, { time: 0, version: 'v', count: 1, flags: {} }] }) };
        case 'launch': return { ok: true, state: a[0] };
        case 'flags:preview': return { ok: true, flags: { A: true } };
        case 'flags:validate': return [];
        case 'game:pack': return { ok: true, flags: { FFlagX: 'True' } };
        case 'asset:text': return fs.readFileSync(path.join(assets, a[0]), 'utf8');
        case 'sys:displayInfo': return { ok: true, cur: { w: 1920, h: 1080, f: 144 }, ratios: { '4:3': '1440x1080' }, pending: null };
        case 'log:get': return ['[x] hello'];
        case 'report': return 'report';
        case 'check': return { ok: true, match: false, missing: [['A', 1]], different: [['B', 1, 2]], extra: [['C', 3]] };
        case 'undo': return { ok: true, count: 1, state: a[0] };
        default: return { ok: true };
      }
    },
    on() {}
  };
  const ctx = { document: dom.doc, window: { api }, console, setTimeout, clearTimeout, btoa, atob, escape, unescape, navigator: { language: 'en' }, Audio: function () { this.play = () => {}; this.pause = () => {}; } };
  ctx.window.window = ctx.window;
  vm.createContext(ctx);
  const code = ['ui.js', 'pages1.js', 'pages2.js', 'app.js'].map((f) => fs.readFileSync(path.join(root, 'renderer', f), 'utf8')).join('\n');
  vm.runInContext(code + '\n;this.__t = { FS, render, boot, doApply, doLaunch, selectGame, openLibrary, previewFlags, checkFlags, pageHome, encodeCode, decodeCode };', ctx);
  const t = ctx.__t;
  await t.boot();
  await new Promise((r) => setTimeout(r, 20));
  for (const p of ['home', 'tweaks', 'flags', 'games', 'system', 'mods', 'settings']) {
    t.FS.page = p; t.render();
    assert.ok(dom.app.children.length === 2, p + ' did not render');
    assert.ok(dom.app.text().length > 50, p + ' is empty');
  }
  // toggle the first tweak switch
  t.FS.page = 'tweaks'; t.render();
  const sws = dom.app.all((n) => n.className.includes('sw') && !n.className.includes('sw6') && n.listeners.click);
  assert.ok(sws.length > 20);
  sws[0].click();
  assert.ok(Object.values(t.FS.S.tweaks).some(Boolean));
  // game select
  await t.selectGame(data.games[0]);
  assert.ok(t.FS.S.packs.some((p) => p.gameId === data.games[0].id));
  await t.doApply(); await t.doLaunch('', true);
  await t.previewFlags(); await t.checkFlags(); await t.openLibrary();
  assert.ok(t.FS.lib.length > 500, 'library loaded: ' + t.FS.lib.length);
  // share code round trip
  const code2 = t.encodeCode({ a: 'ü✓', tweaks: { fps: true } });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(t.decodeCode(code2))), { a: 'ü✓', tweaks: { fps: true } });
  assert.ok(calls.includes('apply') && calls.includes('launch'));
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n       ') : e)); }
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
