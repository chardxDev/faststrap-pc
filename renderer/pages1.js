'use strict';
// Home, Tweaks and Flags pages.

async function refreshInfo() { FS.roblox = await api.invoke('roblox:info'); }

async function doApply() {
  if (FS.S.confirmApply && !(await confirmBox(`${T('Write')} ${flagTotal()} ${T('flags to Roblox?')}`, T('Apply')))) return null;
  const r = await api.invoke('apply', FS.S);
  if (!r.ok) { setLast(r.error, 'bad'); redraw(); return r; }
  FS.S = r.state;
  setLast(`${T('Applied')} ${r.count} ${T('flags to Roblox')} (${r.version}).` + (r.notes.length ? '\n' + r.notes.join('\n') : ''), 'ok');
  await refreshInfo(); redraw();
  return r;
}
async function doLaunch(gameId, forceApply) {
  if (forceApply && FS.S.confirmApply && !(await confirmBox(`${T('Write')} ${flagTotal()} ${T('flags to Roblox?')}`, T('Apply and launch')))) return null;
  const r = await api.invoke('launch', FS.S, gameId || '', !!forceApply);
  if (!r.ok) { setLast(r.error, 'bad'); redraw(); return r; }
  if (r.state) FS.S = r.state;
  setLast(r.session ? T('Roblox is launching. FastStrap stays open to put your PC settings back when Roblox closes.') : T('Roblox is launching.'), 'ok');
  await refreshInfo(); redraw();
  return r;
}
function activeConflictsUI() {
  const on = (id) => !!FS.S.tweaks[id] || FS.S.choices[id] > 0;
  const title = {};
  allTweaks().forEach((t) => { title[t.id] = t.title; });
  FS.D.choices.forEach((c) => { title[c.id] = c.title; });
  return FS.D.conflicts.filter(([a, b]) => on(a) && on(b)).map(([a, b]) => `${tr(title[a])} + ${tr(title[b])}`);
}
function link(url) { api.invoke('open:external', url); }
const DISCORD = 'https://discord.gg/Ey5Wk8a49J';
const TIKTOK = 'https://www.tiktok.com/@faststrap?_r=1&_t=ZS-9CEVsFLJ1sb';

// ---------------- Home ----------------
function pageHome() {
  const r = FS.roblox || {};
  const el = h('div', { class: 'page' }, h('h1', {}, 'FastStrap PC'), h('div', { class: 'sub' }, T('Apply flags, tune Windows and launch Roblox.')));
  const kv = h('div', { class: 'kv' },
    h('b', {}, T('Roblox')), h('span', {}, r.found ? `${T('Found')}: ${r.version}` : T('Not found')),
    h('b', {}, T('Status')), h('span', { class: 'pill ' + (r.running ? 'ok' : '') }, r.running ? T('Running') : T('Closed')),
    h('b', {}, T('Flags in Roblox')), h('span', {}, String(r.appliedCount || 0)),
    h('b', {}, T('Flags to write')), h('span', {}, `${flagTotal()}  (${countOn()} ${T('tweaks on')})`));
  el.append(card(kv));
  if (!r.found) el.append(note(T('Roblox was not found. Install Roblox from roblox.com and open it once. If it lives somewhere else, choose the Roblox folder in Settings.'), 'bad'));
  if (r.launchers && r.launchers.length) el.append(note(`${r.launchers.join(', ')} ${T('is installed. It can overwrite your flags when it launches Roblox, so launch Roblox from FastStrap.')}`));
  if (r.updatedSinceApply) el.append(note(T('Roblox updated since your last Apply. Press Apply and launch to write your flags into the new version.')));
  const conf = activeConflictsUI();
  if (conf.length) el.append(note(`${T('Some tweaks fight each other')}: ${conf.join('; ')}`));
  el.append(card(
    h('div', { class: 'row wrap' },
      btn(T('Apply and launch'), () => doLaunch('', true), 'pri big'),
      btn(T('Apply'), doApply), btn(T('Launch'), () => doLaunch('', false)),
      btn(T('Undo last apply'), async () => { const x = await api.invoke('undo', FS.S); if (x.ok) { FS.S = x.state; setLast(`${T('Went back to the previous Apply')} (${x.count} ${T('flags')}).`); } else setLast(x.error, 'bad'); redraw(); })),
    h('div', { class: 'row wrap', style: { marginTop: '10px' } },
      btn(T('Preview flags'), previewFlags), btn(T('Check flags match'), checkFlags),
      btn(T('Safe mode'), async () => { if (await confirmBox(T('Safe mode removes the flags file so Roblox runs with no flags. Your FastStrap setup is kept.'), T('Remove flags'))) { const x = await api.invoke('safe', FS.S); setLast(x.ok ? (x.removed ? T('Flags file removed. Roblox will run with no flags.') : T('There was no flags file.')) : x.error, x.ok ? 'ok' : 'bad'); await refreshInfo(); redraw(); } }),
      btn(T('Clear Roblox cache'), async () => { const x = await api.invoke('sys:clearCache'); setLast(`${T('Cache cleared')} (${x.mb} MB).`); redraw(); })),
    FS.last ? note(FS.last, FS.lastKind) : null));
  const chips = h('div', { class: 'chips' });
  for (const name of Object.keys(FS.D.presets)) chips.append(chip(tr(name), false, () => {
    FS.S.tweaks = {}; FS.D.presets[name].forEach((id) => { FS.S.tweaks[id] = true; }); save(); setLast(`${T('Preset on')}: ${tr(name)}. ${T('Press Apply and launch.')}`); redraw();
  }));
  chips.append(chip(T('All off'), false, () => { FS.S.tweaks = {}; FS.S.choices = {}; FS.S.fpsTarget = 0; save(); setLast(T('All tweaks off.')); redraw(); }));
  el.append(card(h('h2', {}, T('Quick presets')), chips));
  el.append(card(h('div', { class: 'row wrap' },
    btn(T('Join our Discord'), () => link(DISCORD), 'pri'), btn(T('Follow us on TikTok'), () => link(TIKTOK)),
    h('span', { class: 'sub small' }, T('Tips, flag packs and help.')))));
  return el;
}

async function previewFlags() {
  const r = await api.invoke('flags:preview', FS.S);
  const text = JSON.stringify(r.flags, null, 2);
  modal((close) => h('div', {}, h('h2', {}, `${T('Flags that will be written')} (${Object.keys(r.flags).length})`),
    h('textarea', { readonly: true, style: { minHeight: '320px' }, value: text }),
    h('div', { class: 'row sp', style: { marginTop: '10px' } }, btn(T('Copy'), () => { api.invoke('clipboard:write', text); toast(T('Copied')); }),
      btn(T('Save as file'), () => api.invoke('dialog:saveText', 'ClientAppSettings.json', text)), btn(T('Close'), close, 'pri'))));
}
async function checkFlags() {
  const r = await api.invoke('check', FS.S);
  if (!r.ok) return setLast(r.error, 'bad'), redraw();
  if (r.missingFile) return setLast(T('Roblox has no flags file yet. Press Apply.'), 'bad'), redraw();
  if (r.match) return setLast(T('Roblox has exactly the flags FastStrap wants.'), 'ok'), redraw();
  modal((close) => h('div', {}, h('h2', {}, T('Flags in Roblox do not match')),
    h('div', { class: 'mono' },
      r.missing.map(([k, v]) => h('div', { class: 'diffadd' }, `+ ${k} = ${fmtVal(v)}  (${T('wanted, missing in Roblox')})`)),
      r.different.map(([k, w, a]) => h('div', { class: 'diffchg' }, `~ ${k}: ${T('wanted')} ${fmtVal(w)}, ${T('Roblox has')} ${fmtVal(a)}`)),
      r.extra.map(([k, v]) => h('div', { class: 'diffrem' }, `- ${k} = ${fmtVal(v)}  (${T('in Roblox, not in your setup')})`))),
    h('div', { class: 'row', style: { marginTop: '12px' } }, btn(T('Apply to fix'), () => { close(); doApply(); }, 'pri'), btn(T('Close'), close))));
}

// ---------------- Tweaks ----------------
function pageTweaks() {
  let q = '', cat = 'All';
  const el = h('div', { class: 'page' }, h('h1', {}, T('nav:Tweaks')));
  const counter = h('span', { class: 'pill' });
  const box = h('div', {});
  const chipsBox = h('div', { class: 'chips' });
  const cats = ['All'].concat(FS.D.sections.map((s) => s.name), ['Dropdowns']);
  const vis = (t) => !(FS.S.hideNonAllowlisted && t.allowlisted === false);
  const match = (t) => !q || (t.title + ' ' + t.desc + ' ' + Object.keys(t.flags).join(' ')).toLowerCase().includes(q) || tr(t.title).toLowerCase().includes(q);
  function draw() {
    counter.textContent = `${countOn()} ${T('on')}`;
    chipsBox.replaceChildren(...cats.map((c) => chip(tr(c), c === cat, () => { cat = c; draw(); })));
    box.replaceChildren();
    for (const s of FS.D.sections) {
      if (cat !== 'All' && cat !== s.name) continue;
      const rows = s.tweaks.filter((t) => vis(t) && match(t));
      if (!rows.length) continue;
      box.append(card(h('h2', {}, tr(s.name)), rows.map((t) => item(tr(t.title), tr(t.desc), sw(!!FS.S.tweaks[t.id], (on) => { setTweak(t.id, on); counter.textContent = `${countOn()} ${T('on')}`; }),
        t.risk === 'experimental' ? h('span', { class: 'badge' }, T('Experimental')) : null))));
    }
    if (cat === 'All' || cat === 'Dropdowns') {
      const rows = FS.D.choices.filter((c) => vis(c) && (!q || (c.title + c.desc).toLowerCase().includes(q)));
      if (rows.length) {
        box.append(card(h('h2', {}, T('Dropdowns')), rows.map((c) => item(tr(c.title), tr(c.desc),
          h('select', { onchange: (e) => { FS.S.choices[c.id] = Number(e.target.value); save(); counter.textContent = `${countOn()} ${T('on')}`; }, value: String(FS.S.choices[c.id] || 0) },
            c.options.map((o, i) => h('option', { value: String(i) }, tr(o.label)))),
          c.risk === 'experimental' ? h('span', { class: 'badge' }, T('Experimental')) : null)),
          item(T('Custom FPS target'), T('Sets the FPS cap to this number. 0 leaves it to your tweaks. Wins over Uncap FPS.'),
            h('input', { type: 'number', min: '0', max: '99999', style: { width: '110px' }, value: String(FS.S.fpsTarget || 0), onchange: (e) => { FS.S.fpsTarget = Math.max(0, Math.min(99999, Number(e.target.value) || 0)); save(); counter.textContent = `${countOn()} ${T('on')}`; } }))));
      }
    }
    const conf = activeConflictsUI();
    if (conf.length) box.prepend(note(`${T('Some tweaks fight each other')}: ${conf.join('; ')}`));
  }
  const search = h('input', { type: 'search', class: 'full', placeholder: T('Search tweaks'), oninput: (e) => { q = e.target.value.toLowerCase(); draw(); } });
  el.append(card(h('div', { class: 'row' }, search, counter), chipsBox));
  el.append(box);
  draw();
  return el;
}

// ---------------- Flags ----------------
function parseFlagText(text) {
  let o;
  try { o = JSON.parse(text); } catch (e) { throw new Error(T('That is not valid JSON') + ': ' + e.message); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error(T('A flag file must be a JSON object like {"FFlagName": "True"}.'));
  const out = {};
  for (const [k, v] of Object.entries(o)) if (v === null || typeof v !== 'object') out[k] = String(v);
  return out;
}
const uid = () => Math.random().toString(36).slice(2, 10);

async function addCustomFlag(name, value, noteText) {
  const warn = await api.invoke('flags:validate', name, value);
  if (warn.length && !(await confirmBox(warn.join(' ') + ' ' + T('Add it anyway?'), T('Add anyway')))) return false;
  FS.S.customFlags[name.trim()] = { value: String(value).trim(), note: noteText || '', enabled: true };
  save();
  return true;
}

function pageFlags() {
  let q = '', pq = '';
  const el = h('div', { class: 'page' }, h('h1', {}, T('nav:Flags')));
  const customBox = h('div', {}), packBox = h('div', {});

  const addDialog = () => modal((close) => {
    const n = h('input', { type: 'text', class: 'full', placeholder: 'DFIntTaskSchedulerTargetFps' });
    const v = h('input', { type: 'text', class: 'full', placeholder: '9999' });
    const nt = h('input', { type: 'text', class: 'full', placeholder: T('Note (optional)') });
    return h('div', {}, h('h2', {}, T('Add custom FFlag')), h('div', { class: 'col' }, n, v, nt),
      h('div', { class: 'row sp', style: { marginTop: '12px' } }, btn(T('Cancel'), close), btn(T('Add'), async () => {
        if (await addCustomFlag(n.value, v.value, nt.value)) { close(); drawCustom(); }
      }, 'pri')));
  }, true);

  const importText = async (text, name) => {
    try {
      const flags = parseFlagText(text);
      const nm = (await askText(T('Name this flag pack'), name || T('My pack'))) || null;
      if (!nm) return;
      FS.S.packs.push({ id: uid(), name: nm, on: true, flags });
      save(); drawPacks(); toast(`${Object.keys(flags).length} ${T('flags added as a pack')}`);
    } catch (e) { toast(e.message); }
  };

  const top = card(h('div', { class: 'row wrap' },
    btn(T('Add'), addDialog, 'pri'),
    btn(T('Import JSON'), async () => { const f = await api.invoke('dialog:openText', T('Import a flag file')); if (f) importText(f.text, f.name); }),
    btn(T('Paste JSON'), async () => { const t = await askText(T('Paste your flag JSON'), '', true); if (t) importText(t, ''); }),
    btn(T('Export JSON'), async () => { const r = await api.invoke('flags:preview', FS.S); await api.invoke('dialog:saveText', 'ClientAppSettings.json', JSON.stringify(r.flags, null, 2)); }),
    btn(T('Flag library'), openLibrary),
    btn(T('Clear All'), async () => {
      if (!Object.keys(FS.S.customFlags).length) return;
      if (!(await confirmBox(T('Remove all custom flags?'), T('Clear All'), true))) return;
      const old = FS.S.customFlags; FS.S.customFlags = {}; save(); drawCustom();
      toast(T('Custom flags cleared'), T('Undo'), () => { FS.S.customFlags = old; save(); drawCustom(); });
    }, 'bad')));
  el.append(top);

  function drawCustom() {
    customBox.replaceChildren();
    const names = Object.keys(FS.S.customFlags).sort().filter((k) => !q || k.toLowerCase().includes(q));
    const head = h('div', { class: 'row' }, h('h2', { style: { margin: 0, flex: 1 } }, `${T('Custom flags')} (${Object.keys(FS.S.customFlags).length})`),
      h('input', { type: 'search', placeholder: T('Search flags'), value: q, oninput: (e) => { q = e.target.value.toLowerCase(); drawCustomList(); } }));
    customBox.append(head);
    const listEl = h('div', { class: 'list' });
    customBox.append(listEl);
    function drawCustomList() {
      listEl.replaceChildren();
      const ns = Object.keys(FS.S.customFlags).sort().filter((k) => !q || k.toLowerCase().includes(q));
      if (!ns.length) listEl.append(h('p', { class: 'sub' }, T('No custom flags yet. Use Add, Import JSON or the Flag library.')));
      for (const k of ns) {
        const c = FS.S.customFlags[k];
        listEl.append(h('div', { class: 'item' },
          h('div', { class: 't' }, h('b', { class: 'mono' }, k),
            h('input', { type: 'text', class: 'full', placeholder: T('Note'), value: c.note || '', style: { marginTop: '4px' }, onchange: (e) => { c.note = e.target.value; save(); } })),
          h('input', { type: 'text', style: { width: '130px' }, value: String(c.value), onchange: (e) => { c.value = e.target.value; save(); } }),
          sw(c.enabled !== false, (on) => { c.enabled = on; save(); }),
          btn('🗑', () => { const copy = FS.S.customFlags[k]; delete FS.S.customFlags[k]; save(); drawCustomList(); toast(`${k} ${T('removed')}`, T('Undo'), () => { FS.S.customFlags[k] = copy; save(); drawCustomList(); }); }, 'sm bad')));
      }
    }
    drawCustomList();
    customBox.append(h('div', { class: 'row', style: { marginTop: '8px' } }, btn(T('Check flag names'), async () => {
      const bad = [];
      for (const k of Object.keys(FS.S.customFlags)) { const w = await api.invoke('flags:validate', k, FS.S.customFlags[k].value); if (w.length) bad.push(`${k}: ${w[0]}`); }
      modal((close) => h('div', {}, h('h2', {}, T('Flag check')), bad.length ? h('div', { class: 'mono' }, bad.map((b) => h('div', {}, b))) : h('p', {}, T('No problems found.')), btn(T('Close'), close, 'pri')));
    })));
  }
  el.append(card(customBox));

  function drawPacks() {
    packBox.replaceChildren();
    const rows = FS.S.packs.filter((p) => !pq || p.name.toLowerCase().includes(pq) || Object.keys(p.flags).some((k) => k.toLowerCase().includes(pq)));
    packBox.append(h('div', { class: 'row' }, h('h2', { style: { margin: 0, flex: 1 } }, `${T('Flag packs')} (${FS.S.packs.length})`),
      h('input', { type: 'search', placeholder: T('Search packs'), oninput: (e) => { pq = e.target.value.toLowerCase(); drawPacks(); } }),
      btn(T('New pack'), async () => { const nm = await askText(T('Name this flag pack'), T('My pack')); if (nm) { FS.S.packs.push({ id: uid(), name: nm, on: true, flags: {} }); save(); drawPacks(); } })));
    const seen = {}, conf = [];
    for (const p of FS.S.packs) if (p.on) for (const [k, v] of Object.entries(p.flags)) {
      const nv = String(v).trim().toLowerCase();
      if (k in seen && seen[k].v !== nv) conf.push(`${k} (${seen[k].p} / ${p.name})`);
      seen[k] = { v: nv, p: p.name };
    }
    if (conf.length) packBox.append(note(`${T('Two packs set these flags to different values, the later pack wins')}: ${conf.slice(0, 6).join(', ')}${conf.length > 6 ? '…' : ''}`));
    if (!rows.length) packBox.append(h('p', { class: 'sub' }, T('No packs. Import a JSON file or paste one.')));
    for (const p of rows) packBox.append(item(p.name, `${Object.keys(p.flags).length} ${T('flags')}`, h('div', { class: 'row' },
      btn('✏️', () => editPack(p, drawPacks), 'sm'),
      btn('⧉', () => { FS.S.packs.push({ id: uid(), name: p.name + ' copy', on: false, flags: Object.assign({}, p.flags) }); save(); drawPacks(); }, 'sm'),
      btn('🗑', async () => { if (await confirmBox(`${T('Delete pack')} "${p.name}"?`, T('Delete'), true)) { FS.S.packs = FS.S.packs.filter((x) => x !== p); save(); drawPacks(); } }, 'sm bad'),
      sw(p.on, (on) => { p.on = on; save(); drawPacks(); }))));
  }
  el.append(card(packBox));
  drawPacks(); drawCustom();

  const hist = card(h('h2', {}, T('Flag history')));
  if (!FS.S.history.length) hist.append(h('p', { class: 'sub' }, T('Every Apply is saved here so you can see what changed.')));
  FS.S.history.slice(0, 10).forEach((s, i) => hist.append(item(new Date(s.time).toLocaleString(), `${s.count} ${T('flags')} · ${s.version}`,
    FS.S.history[i + 1] ? btn(T('What changed'), () => showDiff(FS.S.history[i + 1].flags, s.flags, s.time), 'sm') : null)));
  el.append(hist);
  return el;
}

function showDiff(a, b, time) {
  const add = [], rem = [], chg = [];
  for (const k of Object.keys(b)) { if (!(k in a)) add.push(`+ ${k} = ${fmtVal(b[k])}`); else if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) chg.push(`~ ${k}: ${fmtVal(a[k])} → ${fmtVal(b[k])}`); }
  for (const k of Object.keys(a)) if (!(k in b)) rem.push(`- ${k}`);
  modal((close) => h('div', {}, h('h2', {}, `${T('Changes in the Apply from')} ${new Date(time).toLocaleString()}`),
    add.length + rem.length + chg.length === 0 ? h('p', {}, T('Nothing changed.')) : h('div', { class: 'mono' }, add.map((t) => h('div', { class: 'diffadd' }, t)), chg.map((t) => h('div', { class: 'diffchg' }, t)), rem.map((t) => h('div', { class: 'diffrem' }, t))),
    h('div', { style: { marginTop: '12px' } }, btn(T('Close'), close, 'pri'))));
}

function editPack(p, done) {
  modal((close) => {
    let q = '';
    const listEl = h('div', {});
    const name = h('input', { type: 'text', class: 'full', value: p.name });
    function draw() {
      listEl.replaceChildren();
      const ks = Object.keys(p.flags).sort().filter((k) => !q || k.toLowerCase().includes(q));
      ks.slice(0, 200).forEach((k) => listEl.append(h('div', { class: 'item' }, h('div', { class: 't mono' }, k),
        h('input', { type: 'text', style: { width: '130px' }, value: String(p.flags[k]), onchange: (e) => { p.flags[k] = e.target.value; } }),
        btn('🗑', () => { delete p.flags[k]; draw(); }, 'sm bad'))));
      if (ks.length > 200) listEl.append(h('p', { class: 'sub' }, `${ks.length - 200} ${T('more. Use the search box.')}`));
    }
    draw();
    return h('div', {}, h('h2', {}, T('Edit pack')), name,
      h('div', { class: 'row', style: { margin: '10px 0' } }, h('input', { type: 'search', class: 'full', placeholder: T('Search flags'), oninput: (e) => { q = e.target.value.toLowerCase(); draw(); } }),
        btn(T('Add flag'), async () => { const t = await askText(T('Flag name and value, like DFIntName=5'), ''); if (t && t.includes('=')) { const i = t.indexOf('='); p.flags[t.slice(0, i).trim()] = t.slice(i + 1).trim(); draw(); } }),
        btn(T('Paste more'), async () => { const t = await askText(T('Paste flag JSON'), '', true); if (t) { try { Object.assign(p.flags, parseFlagText(t)); draw(); } catch (e) { toast(e.message); } } })),
      listEl,
      h('div', { class: 'row sp', style: { marginTop: '12px' } }, btn(T('Cancel'), close), btn(T('Save'), () => { p.name = name.value || p.name; save(); close(); done(); }, 'pri')));
  });
}

// ---------------- Flag library ----------------
const LIB_RULES = [['Memory', ['memory', 'lmkd', 'freeosmem', 'oom', 'lowmem']], ['Graphics', ['render', 'graphics', 'texture', 'shadow', 'vulkan', 'gles', 'frm', 'drs', 'terrain', 'mesh', 'lod', 'glview']],
  ['Network', ['network', 'http', 'raknet', 'cookie']], ['Input', ['keyboard', 'touch', 'haptic', 'trackpad', 'scroll', 'pointer', 'gesture']], ['Video', ['video', 'stratus', 'capture']]];
const libCat = (n) => { const l = n.toLowerCase(); for (const [c, w] of LIB_RULES) if (w.some((x) => l.includes(x))) return c; return 'Other'; };

async function openLibrary() {
  if (!FS.lib) {
    const o = JSON.parse(await api.invoke('asset:text', 'roblox_flag_list.json'));
    const rx = /^(FFlag|DFFlag|SFFlag|FInt|DFInt|SFInt|FString|DFString|FLog|DFLog)[A-Za-z0-9_]+$/;
    FS.lib = Object.keys(o).filter((k) => rx.test(k)).sort().map((k) => ({ name: k, value: String(o[k]), cat: libCat(k) }));
  }
  modal((close) => {
    let q = '', cat = 'All', limit = 60;
    const cats = ['All', 'Favorites', 'Worked', 'Graphics', 'Network', 'Memory', 'Input', 'Video', 'Other'];
    const listEl = h('div', {}), chipsEl = h('div', { class: 'chips' });
    function draw() {
      chipsEl.replaceChildren(...cats.map((c) => chip(tr(c), c === cat, () => { cat = c; limit = 60; draw(); })));
      listEl.replaceChildren();
      const rows = FS.lib.filter((f) => (!q || f.name.toLowerCase().includes(q)) &&
        (cat === 'All' || (cat === 'Favorites' ? FS.S.favorites.includes(f.name) : cat === 'Worked' ? FS.S.worked.includes(f.name) : f.cat === cat)));
      rows.slice(0, limit).forEach((f) => listEl.append(h('div', { class: 'item' },
        h('span', { class: 'star' + (FS.S.favorites.includes(f.name) ? ' on' : ''), onclick: () => { const i = FS.S.favorites.indexOf(f.name); if (i >= 0) FS.S.favorites.splice(i, 1); else FS.S.favorites.push(f.name); save(); draw(); } }, '★'),
        h('div', { class: 't' }, h('b', { class: 'mono' }, f.name), h('span', {}, `${T('default')}: ${f.value.length > 40 ? f.value.slice(0, 40) + '…' : f.value}${FS.S.worked.includes(f.name) ? '  ✓ ' + T('worked') : ''}`)),
        btn(T('Test'), () => testFlag(f), 'sm'),
        btn(T('Add'), async () => { if (await addCustomFlag(f.name, f.value, '')) toast(`${f.name} ${T('added')}`); }, 'sm pri'))));
      if (rows.length > limit) listEl.append(btn(`${T('Show more')} (${rows.length - limit})`, () => { limit += 80; draw(); }));
      if (!rows.length) listEl.append(h('p', { class: 'sub' }, T('No flags found.')));
    }
    draw();
    return h('div', {}, h('h2', {}, `${T('Flag library')} (${FS.lib.length})`),
      h('p', { class: 'sub small' }, T('This list comes from Roblox\'s mobile app, so some flags may not exist in the Windows client. Use Test to see if Roblox honors one.')),
      h('input', { type: 'search', class: 'full', placeholder: T('Search flags'), oninput: (e) => { q = e.target.value.toLowerCase(); limit = 60; draw(); } }), chipsEl, listEl,
      h('div', { style: { marginTop: '12px' } }, btn(T('Close'), close, 'pri')));
  });
}

function testFlag(f) {
  modal((close) => {
    const val = h('input', { type: 'text', class: 'full', value: f.value });
    return h('div', {}, h('h2', {}, T('Test one flag')), h('p', {}, f.name), val,
      h('p', { class: 'sub small' }, T('FastStrap writes only this flag. Open Roblox, check if it changes anything, then mark the result. Press Apply afterwards to go back to your setup.')),
      h('div', { class: 'row wrap' },
        btn(T('Write this flag only'), async () => { const r = await api.invoke('test:flag', f.name, val.value); toast(r.ok ? T('Written. Open Roblox to check.') : r.error); }, 'pri'),
        btn(T('It worked'), () => { if (!FS.S.worked.includes(f.name)) FS.S.worked.push(f.name); save(); close(); }),
        btn(T('No effect'), () => { FS.S.worked = FS.S.worked.filter((x) => x !== f.name); save(); close(); }),
        btn(T('Close'), close)));
  }, true);
}
