'use strict';
// The app's actions (apply, undo, safe mode, mods, report). No Electron here so tests can run them anywhere.
const fs = require('fs');
const os = require('os');
const path = require('path');
const flagsLib = require('./flags');
const roblox = require('./roblox');
const mods = require('./mods');
const system = require('./system');

function createActions(ctx) {
  const { userData, assetsDir, data, log } = ctx;
  const versionsOf = (st) => roblox.findVersions(roblox.robloxRoot(st.robloxPath || undefined));
  const latest = (st) => versionsOf(st)[0] || null;
  const assetPath = (rel) => path.join(assetsDir, rel);

  function compute(state) { return flagsLib.buildFlags(state, data); }

  async function info(state) {
    const vs = versionsOf(state);
    const applied = vs[0] ? roblox.readApplied(vs[0].dir) : null;
    return {
      found: vs.length > 0, version: vs[0] ? vs[0].name : null, dir: vs[0] ? vs[0].dir : null,
      flagsFile: vs[0] ? roblox.flagsPath(vs[0].dir) : null, appliedCount: applied ? Object.keys(applied).length : 0,
      launchers: roblox.otherLaunchers(), running: await roblox.isRunning(),
      updatedSinceApply: !!(vs[0] && state.lastRobloxVersion && state.lastRobloxVersion !== vs[0].name)
    };
  }

  function snapshot(state, flags, version) {
    state.history = [{ time: Date.now(), version, count: Object.keys(flags).length, flags }].concat(state.history || []).slice(0, 30);
  }

  function modsFor(state, v) {
    const notes = [];
    const backup = path.join(userData, 'mods_backup', v.name);
    const resolve = (m, presets, sub) => {
      if (m.kind === 'preset') { const p = presets.find((x) => x.id === m.value); return p ? assetPath(path.join('mods', sub, p.file)) : null; }
      if (m.kind === 'file') return m.value;
      return null;
    };
    try {
      const f = resolve(state.mods.font, mods.FONT_PRESETS, 'fonts');
      if (f) { const n = mods.applyFont(v.dir, backup, f); notes.push(`Custom font applied (${n} font families).`); }
      else if (fs.existsSync(path.join(backup, 'families'))) { mods.restoreFont(v.dir, backup); notes.push('Custom font removed.'); }
    } catch (e) { notes.push('Font mod failed: ' + e.message); }
    try {
      const d = resolve(state.mods.death, mods.DEATH_PRESETS, 'death');
      if (d) { mods.applyDeath(v.dir, backup, d); notes.push('Custom death sound applied.'); }
      else if (fs.existsSync(path.join(backup, 'ouch.ogg.orig'))) { mods.restoreDeath(v.dir, backup); notes.push('Death sound put back.'); }
    } catch (e) { notes.push('Death sound mod failed: ' + e.message); }
    return notes;
  }

  async function apply(state, opts = {}) {
    const v = latest(state);
    if (!v) return { ok: false, error: 'Roblox was not found. Install Roblox from roblox.com, open it once, then try again. If it is somewhere else, set the Roblox folder in Settings.' };
    const flags = compute(state);
    const notes = [];
    try { roblox.writeFlags(v.dir, flags); } catch (e) { return { ok: false, error: 'Could not write the flags file: ' + e.message }; }
    snapshot(state, flags, v.name);
    state.lastRobloxVersion = v.name;
    log(`Applied ${Object.keys(flags).length} flags to ${v.name}.`);
    const exe = path.join(v.dir, roblox.EXE);
    if (process.platform === 'win32') {
      try {
        await system.setGpuPref(exe, !!state.sys.gpuPref);
        await system.setNoFullscreenOpt(exe, !!state.sys.noFullscreenOpt);
      } catch (e) { notes.push('Registry tools failed: ' + e.message); }
    }
    if (state.mods.font.kind !== 'none' || state.mods.death.kind !== 'none' || opts.forceMods) notes.push(...modsFor(state, v));
    if (opts.clearCache || state.clearCacheOnApply) { const b = system.clearCache(); notes.push(`Cache cleared (${(b / 1048576).toFixed(1)} MB).`); }
    const launchers = roblox.otherLaunchers();
    if (launchers.length) notes.push(`${launchers.join(', ')} is installed. It can overwrite these flags when it launches Roblox, so launch from FastStrap.`);
    if (await roblox.isRunning()) notes.push('Roblox is open. Close and reopen it for the flags to take effect.');
    notes.forEach((n) => log(n));
    return { ok: true, count: Object.keys(flags).length, version: v.name, path: roblox.flagsPath(v.dir), notes, state };
  }

  function undo(state) {
    const v = latest(state);
    if (!v) return { ok: false, error: 'Roblox was not found.' };
    const h = state.history || [];
    if (h.length < 2) return { ok: false, error: 'There is no earlier Apply to go back to.' };
    const prev = h[1].flags;
    roblox.writeFlags(v.dir, prev);
    state.history = h.slice(1);
    log(`Undo: went back to the Apply from ${new Date(h[1].time).toLocaleString()} (${Object.keys(prev).length} flags).`);
    return { ok: true, count: Object.keys(prev).length, state };
  }

  function safeMode(state) {
    const v = latest(state);
    if (!v) return { ok: false, error: 'Roblox was not found.' };
    const removed = roblox.removeFlags(v.dir);
    log(removed ? 'Safe mode: flags file removed. Roblox will run with no flags.' : 'Safe mode: there was no flags file.');
    return { ok: true, removed };
  }

  function check(state) {
    const v = latest(state);
    if (!v) return { ok: false, error: 'Roblox was not found.' };
    const applied = roblox.readApplied(v.dir);
    if (!applied) return { ok: true, match: false, missingFile: true, diff: null };
    const d = flagsLib.diffFlags(compute(state), applied);
    const wanted = compute(state);
    return { ok: true, match: !d.added.length && !d.removed.length && !d.changed.length, missingFile: false,
      // "added" here means present in Roblox's file but not wanted; swap names so the UI reads naturally
      missing: d.removed.map(([k, val]) => [k, val]), different: d.changed.map(([k, w, a]) => [k, w, a]), extra: d.added.map(([k, val]) => [k, val]), wantedCount: Object.keys(wanted).length };
  }

  function modsApplyNow(state) {
    const v = latest(state);
    if (!v) return { ok: false, error: 'Roblox was not found.' };
    return { ok: true, notes: modsFor(state, v) };
  }
  function modsRemoveAll(state) {
    const v = latest(state);
    if (!v) return { ok: false, error: 'Roblox was not found.' };
    const backup = path.join(userData, 'mods_backup', v.name);
    const notes = [];
    try { mods.restoreFont(v.dir, backup); notes.push('Font put back.'); } catch (e) { notes.push('Font: ' + e.message); }
    try { if (mods.restoreDeath(v.dir, backup)) notes.push('Death sound put back.'); } catch (e) { notes.push('Death sound: ' + e.message); }
    return { ok: true, notes };
  }

  function gamePack(game) {
    if (!game.flagsAsset) return null;
    try { return flagsLib.parseFlagJson(fs.readFileSync(assetPath(game.flagsAsset), 'utf8')); } catch (e) { return null; }
  }

  async function diagnostic(state, logLines) {
    const i = await info(state);
    const flags = compute(state);
    return [
      'FastStrap PC diagnostic report',
      `Windows: ${os.type()} ${os.release()} ${os.arch()}  RAM: ${(os.totalmem() / 1073741824).toFixed(1)} GB  CPU: ${(os.cpus()[0] || {}).model || '?'}`,
      `Roblox: ${i.found ? i.version : 'not found'}  Running: ${i.running}`,
      `Flags file: ${i.flagsFile || '-'}  Applied flags in file: ${i.appliedCount}`,
      `Flags FastStrap would write: ${Object.keys(flags).length}`,
      `Other launchers installed: ${i.launchers.join(', ') || 'none'}`,
      `Tweaks on: ${Object.keys(state.tweaks).filter((k) => state.tweaks[k]).join(', ') || 'none'}`,
      `Custom flags: ${Object.keys(state.customFlags).length}  Packs on: ${state.packs.filter((p) => p.on).map((p) => p.name).join(', ') || 'none'}`,
      `System tools: ${JSON.stringify({ ...state.sys, killList: state.sys.killList.length })}  Stretch: ${state.stretch.enabled ? state.stretch.ratio : 'off'}`,
      '', 'Recent log:', ...(logLines || []).slice(-40)
    ].join('\n');
  }

  return { compute, info, apply, undo, safeMode, check, modsApplyNow, modsRemoveAll, gamePack, diagnostic, latest, versionsOf };
}

module.exports = { createActions };
