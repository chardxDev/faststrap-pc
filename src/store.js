'use strict';
const fs = require('fs');
const path = require('path');

const DEFAULTS = () => ({
  version: 1,
  tweaks: {}, choices: {}, fpsTarget: 0,
  customFlags: {}, packs: [], profiles: {}, history: [],
  favorites: [], worked: [],
  accent: 0, dark: true, lang: 'auto', compact: false,
  confirmApply: false, clearCacheOnApply: false, closeAfterLaunch: false, robloxPath: '', autoApplyOnLaunch: true,
  selectedGame: '', gameLinks: {},
  sys: { highPriority: false, powerPlan: false, gpuPref: false, noFullscreenOpt: false, killList: [], killEnabled: false },
  stretch: { enabled: false, ratio: '4:3' }, savedDisplay: null, savedPowerPlan: null,
  mods: { font: { kind: 'none', value: '' }, death: { kind: 'none', value: '' } },
  hideNonAllowlisted: false, seenWelcome: false, lastRobloxVersion: ''
});

function deepMerge(base, over) {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return over === undefined ? base : over;
  const out = Object.assign({}, base);
  if (over && typeof over === 'object' && !Array.isArray(over)) {
    for (const k of Object.keys(over)) out[k] = (k in base && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) ? deepMerge(base[k], over[k]) : over[k];
  }
  return out;
}

class Store {
  constructor(file) { this.file = file; this.state = this.load(); }
  load() {
    try { return deepMerge(DEFAULTS(), JSON.parse(fs.readFileSync(this.file, 'utf8'))); } catch (e) { return DEFAULTS(); }
  }
  save(state) {
    this.state = deepMerge(DEFAULTS(), state);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
    return this.state;
  }
  reset() { return this.save(DEFAULTS()); }
}

module.exports = { Store, DEFAULTS, deepMerge };
