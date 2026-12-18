'use strict';
// Builds the flag set that gets written to Roblox. Pure functions, no Electron needed.

const PREFIX_RX = /^(FFlag|DFFlag|SFFlag|FInt|DFInt|SFInt|FString|DFString|FLog|DFLog)[A-Za-z0-9_]+$/;

function normalizeValue(v) {
  if (typeof v === 'boolean' || typeof v === 'number') return v;
  const s = String(v).trim();
  if (/^true$/i.test(s)) return true;
  if (/^false$/i.test(s)) return false;
  if (/^-?\d+$/.test(s) && Math.abs(Number(s)) <= 2147483647) return Number(s);
  return String(v).trim();
}

function stripForeign(flags) {
  // Android-only flags do nothing on Windows, so packs made on the phone are cleaned on load.
  const out = {};
  for (const [k, v] of Object.entries(flags || {})) if (!/android/i.test(k)) out[k] = v;
  return out;
}

function buildFlags(state, data) {
  const out = {};
  const merge = (f) => { for (const [k, v] of Object.entries(f || {})) if (k.trim()) out[k.trim()] = normalizeValue(v); };
  for (const p of state.packs || []) if (p.on) merge(stripForeign(p.flags));
  for (const s of data.sections) for (const t of s.tweaks) if (state.tweaks && state.tweaks[t.id]) merge(t.flags);
  for (const c of data.choices) {
    const i = state.choices && state.choices[c.id];
    if (i > 0 && c.options[i]) merge(c.options[i].flags);
  }
  const fps = Number(state.fpsTarget);
  if (fps > 0) { merge({ DFIntTaskSchedulerTargetFps: Math.min(fps, 99999), FFlagTaskSchedulerLimitTargetFpsTo2402: false }); }
  for (const [k, c] of Object.entries(state.customFlags || {})) if (c && c.enabled !== false) merge({ [k]: c.value });
  return out;
}

function validateFlag(name, value) {
  const w = [];
  const n = String(name || '').trim();
  if (!n) return ['Flag name is empty.'];
  if (/\s/.test(n)) w.push('The name has spaces.');
  if (!PREFIX_RX.test(n)) w.push('Roblox flags start with FFlag, DFFlag, FInt, DFInt, FString, DFString, FLog or DFLog.');
  const v = normalizeValue(value);
  if (/^(F|DF|SF)Flag/.test(n) && typeof v !== 'boolean') w.push('Flags starting with FFlag/DFFlag should be True or False.');
  if (/^(F|DF|SF)Int/.test(n) && typeof v !== 'number') w.push('Flags starting with FInt/DFInt should be a whole number.');
  return w;
}

function diffFlags(a, b) {
  a = a || {}; b = b || {};
  const added = [], removed = [], changed = [];
  for (const k of Object.keys(b)) {
    if (!(k in a)) added.push([k, b[k]]);
    else if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) changed.push([k, a[k], b[k]]);
  }
  for (const k of Object.keys(a)) if (!(k in b)) removed.push([k, a[k]]);
  return { added, removed, changed };
}

function activeConflicts(state, data) {
  const on = (id) => !!(state.tweaks && state.tweaks[id]) || (state.choices && state.choices[id] > 0);
  const title = {};
  for (const s of data.sections) for (const t of s.tweaks) title[t.id] = t.title;
  for (const c of data.choices) title[c.id] = c.title;
  return data.conflicts.filter(([a, b]) => on(a) && on(b)).map(([a, b]) => ({ a, b, text: `${title[a]} and ${title[b]} change the same thing. One of them wins.` }));
}

function packConflicts(packs) {
  const seen = {}, out = [];
  for (const p of packs || []) {
    if (!p.on) continue;
    for (const [k, v] of Object.entries(stripForeign(p.flags))) {
      const nv = JSON.stringify(normalizeValue(v));
      if (k in seen && seen[k].v !== nv) out.push({ flag: k, a: seen[k].pack, b: p.name });
      seen[k] = { v: nv, pack: p.name };
    }
  }
  return out;
}

function parseFlagJson(text) {
  let o;
  try { o = JSON.parse(text); } catch (e) { throw new Error('That is not valid JSON: ' + e.message); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('A flag file must be a JSON object like {"FFlagName": "True"}.');
  const flags = {};
  for (const [k, v] of Object.entries(o)) {
    if (v !== null && typeof v === 'object') continue;
    flags[k] = String(v);
  }
  return flags;
}

module.exports = { normalizeValue, stripForeign, buildFlags, validateFlag, diffFlags, activeConflicts, packConflicts, parseFlagJson, PREFIX_RX };
