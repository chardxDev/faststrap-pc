'use strict';
// Small UI helpers shared by every page.
const FS = { S: null, D: null, info: null, roblox: null, running: false, session: false, logLines: [], page: 'home', last: null, lastKind: 'ok', map: {}, lib: null, rerender: null };
const ACCENTS = ['#7B3FF2', '#E4458F', '#2F7BEA', '#D9A100', '#EF7A22', '#2FAF68'];
const api = window.api;

function tr(s) { const v = FS.map[s]; return v === undefined ? String(s).replace(/^nav:/, '') : v; }

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  let value;
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') value = v;
    else if (k === 'checked') e.checked = !!v;
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v);
  }
  const add = (c) => {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) c.forEach(add);
    else e.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  };
  kids.forEach(add);
  if (value !== undefined) e.value = value;
  return e;
}
const T = (s) => tr(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => api.invoke('state:save', FS.S), 350);
}
function saveNow() { clearTimeout(saveTimer); return api.invoke('state:save', FS.S); }
function redraw() { if (FS.rerender) FS.rerender(); }

function sw(on, fn) {
  const e = h('div', { class: 'sw' + (on ? ' on' : ''), role: 'switch', onclick: () => { on = !on; e.classList.toggle('on', on); fn(on); } });
  return e;
}
function chip(label, on, fn) { return h('div', { class: 'chip' + (on ? ' on' : ''), onclick: fn }, label); }
function btn(label, fn, cls) { return h('button', { class: 'btn ' + (cls || ''), onclick: fn }, label); }
function card(...kids) { return h('div', { class: 'card' }, ...kids); }
function note(text, kind) { return h('div', { class: 'note ' + (kind || '') }, text); }
function item(title, desc, right, badge) {
  return h('div', { class: 'item' }, h('div', { class: 't' }, h('b', {}, title, badge || null), desc ? h('span', {}, desc) : null), right || null);
}

let toastEl = null, toastTimer = null;
function toast(msg, actionLabel, action) {
  if (toastEl) toastEl.remove();
  toastEl = h('div', { class: 'toast' }, h('span', {}, msg), actionLabel ? h('button', { onclick: () => { action(); toastEl.remove(); } }, actionLabel) : null);
  document.body.appendChild(toastEl);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { if (toastEl) toastEl.remove(); }, actionLabel ? 7000 : 3500);
}

function modal(build, small) {
  const close = () => ov.remove();
  const ov = h('div', { class: 'overlay', onclick: (e) => { if (e.target === ov) close(); } }, h('div', { class: 'modal' + (small ? ' sm' : '') }, build(close)));
  document.body.appendChild(ov);
  return close;
}
function confirmBox(text, okLabel, danger) {
  return new Promise((resolve) => {
    modal((close) => h('div', {}, h('p', {}, text), h('div', { class: 'row sp' }, btn(T('Cancel'), () => { close(); resolve(false); }),
      btn(okLabel || T('OK'), () => { close(); resolve(true); }, danger ? 'bad' : 'pri'))), true);
  });
}
function askText(title, initial, multiline) {
  return new Promise((resolve) => {
    modal((close) => {
      const inp = multiline ? h('textarea', { value: initial || '' }) : h('input', { type: 'text', class: 'full', value: initial || '' });
      return h('div', {}, h('h2', {}, title), inp, h('div', { class: 'row sp', style: { marginTop: '12px' } },
        btn(T('Cancel'), () => { close(); resolve(null); }), btn(T('OK'), () => { close(); resolve(inp.value); }, 'pri')));
    }, !multiline);
  });
}

function setLast(msg, kind) { FS.last = msg; FS.lastKind = kind || 'ok'; }
function fmtVal(v) { return typeof v === 'string' ? '"' + v + '"' : String(v); }

// Shortcuts into the settings
const S = () => FS.S;
function allTweaks() { return FS.D.sections.flatMap((s) => s.tweaks); }
function setTweak(id, on) { FS.S.tweaks[id] = on; save(); }
function countOn() { return allTweaks().filter((t) => FS.S.tweaks[t.id]).length + FS.D.choices.filter((c) => FS.S.choices[c.id] > 0).length; }
function flagTotal() {
  // mirrors src/flags.js buildFlags just enough to show a count before Apply
  const out = {};
  const merge = (f) => { for (const k of Object.keys(f || {})) if (k.trim()) out[k.trim()] = 1; };
  for (const p of FS.S.packs) if (p.on) merge(p.flags);
  for (const t of allTweaks()) if (FS.S.tweaks[t.id]) merge(t.flags);
  for (const c of FS.D.choices) { const i = FS.S.choices[c.id]; if (i > 0) merge(c.options[i].flags); }
  if (Number(FS.S.fpsTarget) > 0) merge({ DFIntTaskSchedulerTargetFps: 1, FFlagTaskSchedulerLimitTargetFpsTo2402: 1 });
  for (const [k, c] of Object.entries(FS.S.customFlags)) if (c.enabled !== false) merge({ [k]: 1 });
  return Object.keys(out).length;
}

function applyTheme() {
  const root = document.documentElement;
  root.dataset.theme = FS.S.dark ? 'dark' : 'light';
  root.classList.toggle('compact', !!FS.S.compact);
  const a = ACCENTS[FS.S.accent] || ACCENTS[0];
  root.style.setProperty('--accent', a);
  root.style.setProperty('--accent2', a);
}

if (typeof module !== 'undefined') module.exports = { FS, h, tr };
