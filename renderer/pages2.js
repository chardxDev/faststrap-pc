'use strict';
// Games, System, Mods and Settings pages.

// ---------------- Games ----------------
async function selectGame(g) {
  FS.S.tweaks = {};
  g.tweaks.forEach((id) => { FS.S.tweaks[id] = true; });
  const r = await api.invoke('game:pack', g.id);
  FS.S.packs.forEach((p) => { if (p.gameId && p.gameId !== g.id) p.on = false; });
  if (r.flags) {
    const ex = FS.S.packs.find((p) => p.gameId === g.id);
    if (ex) { ex.on = true; ex.flags = r.flags; } else FS.S.packs.push({ id: uid(), name: 'Game: ' + g.name, gameId: g.id, on: true, flags: r.flags });
  }
  FS.S.selectedGame = g.id;
  save();
}

function pageGames() {
  const el = h('div', { class: 'page' }, h('h1', {}, T('nav:Games')), h('div', { class: 'sub' }, T('Pick a game to switch on a recommended setup, then launch it straight from here.')));
  const grid = h('div', { class: 'grid' });
  const detail = h('div', {});
  function drawDetail() {
    detail.replaceChildren();
    const g = FS.D.games.find((x) => x.id === FS.S.selectedGame);
    if (!g) return;
    const pid = (FS.S.gameLinks || {})[g.id] || g.placeId;
    detail.append(card(h('h2', {}, g.name), h('p', {}, tr(g.about)),
      h('p', { class: 'sub small' }, `${T('Tweaks')}: ${g.tweaks.join(', ') || '-'}${g.flagsAsset ? '  ·  ' + T('Flag pack included') : ''}  ·  ${pid ? T('Game link set') : T('No game link yet')}`),
      h('div', { class: 'row wrap' },
        btn(T('Select setup'), async () => { await selectGame(g); toast(`${g.name}: ${T('setup selected. Press Apply.')}`); drawGrid(); }),
        btn(T('Apply and launch game'), async () => { await selectGame(g); await doLaunch(g.id, true); }, 'pri'),
        btn(T('Set game link'), async () => {
          const t = await askText(T('Roblox place ID or game link'), pid ? String(pid) : '');
          if (t === null) return;
          const m = /(\d{5,})/.exec(t);
          if (m) { FS.S.gameLinks[g.id] = Number(m[1]); save(); drawDetail(); } else toast(T('No place ID found in that text.'));
        }))));
  }
  function drawGrid() {
    grid.replaceChildren(...FS.D.games.map((g) => h('div', { class: 'tile' + (FS.S.selectedGame === g.id ? ' on' : ''), style: { background: g.color }, onclick: () => { FS.S.selectedGame = g.id; save(); drawGrid(); drawDetail(); } },
      h('div', { class: 'big' }, g.name.slice(0, 1)),
      h('img', { src: `../assets/games/${g.id}.png`, alt: '', onerror: (e) => e.target.remove() }),
      h('span', {}, g.name))));
  }
  drawGrid(); drawDetail();
  el.append(card(grid), detail);
  return el;
}

// ---------------- System ----------------
function pageSystem() {
  const el = h('div', { class: 'page' }, h('h1', {}, T('System tools')), h('div', { class: 'sub' }, T('Windows tweaks that run with Roblox. Everything is put back when Roblox closes, except the two registry options.')));
  const sys = FS.S.sys;
  el.append(card(h('h2', {}, T('Performance')),
    item(T('High process priority'), T('Gives Roblox more CPU time while it runs.'), sw(sys.highPriority, (on) => { sys.highPriority = on; save(); })),
    item(T('High performance power plan'), T('Switches Windows to High performance while Roblox runs, then puts your old plan back.'), sw(sys.powerPlan, (on) => { sys.powerPlan = on; save(); })),
    item(T('Use the fast graphics card'), T('Tells Windows to run Roblox on your high-performance GPU. Written on Apply.'), sw(sys.gpuPref, (on) => { sys.gpuPref = on; save(); })),
    item(T('Turn off fullscreen optimizations'), T('Can help with stutter or input lag in fullscreen. Written on Apply.'), sw(sys.noFullscreenOpt, (on) => { sys.noFullscreenOpt = on; save(); }))));

  const kill = h('input', { type: 'text', class: 'full', placeholder: 'chrome, discord, spotify', value: sys.killList.join(', '),
    onchange: (e) => { sys.killList = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); save(); } });
  el.append(card(h('h2', {}, T('Kill list')),
    item(T('Close these apps before every launch'), T('Type program names (without .exe). Windows programs and Roblox are protected and skipped.'), sw(sys.killEnabled, (on) => { sys.killEnabled = on; save(); })), kill));

  const resBox = h('div', { class: 'chips' });
  const status = h('div', { class: 'sub small' });
  el.append(card(h('h2', {}, T('Stretched screen')),
    item(T('Stretch while Roblox runs'), T('Changes your screen to a narrower ratio when you launch from FastStrap and puts it back when Roblox closes.'), sw(FS.S.stretch.enabled, (on) => { FS.S.stretch.enabled = on; save(); })),
    resBox, status,
    h('div', { class: 'row', style: { marginTop: '8px' } }, btn(T('Restore screen now'), async () => { const r = await api.invoke('sys:restoreScreen'); toast(r.nothing ? T('Nothing to restore.') : r.ok ? T('Screen restored.') : T('Could not restore the screen.')); loadDisplay(); }))));
  let info = null;
  function drawRatios() {
    resBox.replaceChildren(...FS.I.ratios.map((r) => chip(r + (info && info.ratios && info.ratios[r] ? '  →  ' + info.ratios[r] : ''), FS.S.stretch.ratio === r, () => { FS.S.stretch.ratio = r; save(); drawRatios(); })));
  }
  async function loadDisplay() {
    info = await api.invoke('sys:displayInfo');
    drawRatios();
    status.textContent = info && info.cur ? `${T('Current screen')}: ${info.cur.w}x${info.cur.h} @ ${info.cur.f} Hz${info.pending ? '  ·  ' + T('A saved screen is waiting to be restored.') : ''}` : T('Could not read the screen modes.');
  }
  drawRatios(); loadDisplay();

  el.append(card(h('h2', {}, T('Maintenance')), h('div', { class: 'row wrap' },
    btn(T('Clear Roblox cache'), async () => { const r = await api.invoke('sys:clearCache'); toast(`${T('Cache cleared')} (${r.mb} MB)`); }),
    btn(T('Put power plan back'), async () => { const r = await api.invoke('sys:powerReset'); toast(r.nothing ? T('Nothing to restore.') : r.ok ? T('Power plan restored.') : T('Could not change the power plan.')); }))));

  const logEl = h('div', { class: 'log mono' }, FS.logLines.slice(-100).join('\n'));
  FS.logEl = logEl;
  el.append(card(h('h2', {}, T('Command log')), logEl, h('div', { class: 'row', style: { marginTop: '8px' } },
    btn(T('Copy'), () => { api.invoke('clipboard:write', FS.logLines.join('\n')); toast(T('Copied')); }, 'sm'),
    btn(T('Clear'), async () => { await api.invoke('log:clear'); FS.logLines = []; logEl.textContent = ''; }, 'sm'),
    btn(T('Diagnostic report'), async () => { const t = await api.invoke('report', FS.S); modal((close) => h('div', {}, h('h2', {}, T('Diagnostic report')), h('textarea', { readonly: true, value: t }),
      h('div', { class: 'row sp', style: { marginTop: '10px' } }, btn(T('Copy'), () => { api.invoke('clipboard:write', t); toast(T('Copied')); }), btn(T('Close'), close, 'pri')))); }, 'sm'))));
  return el;
}

// ---------------- Mods ----------------
function pageMods() {
  const m = FS.S.mods;
  const el = h('div', { class: 'page' }, h('h1', {}, T('Mods')), h('div', { class: 'sub' }, T('A custom font and a custom death sound. Applied with Apply and put back with Remove. A Roblox update resets them, so FastStrap applies them again on your next Apply.')));
  const sample = h('div', { style: { fontSize: '26px', margin: '10px 0' } }, 'The quick brown fox jumps over the lazy dog');
  const fontChips = h('div', { class: 'chips' }), deathChips = h('div', { class: 'chips' });
  const fontStatus = h('div', { class: 'sub small' }), deathStatus = h('div', { class: 'sub small' });
  let audio = null;
  async function previewFont(url) {
    if (typeof FontFace === 'undefined') return;
    try { const ff = new FontFace('FsPreview' + uid(), `url("${url}")`); await ff.load(); document.fonts.add(ff); sample.style.fontFamily = ff.family; } catch (e) { /* keep sample as is */ }
  }
  function drawFonts() {
    fontChips.replaceChildren(chip(T('None'), m.font.kind === 'none', () => { m.font = { kind: 'none', value: '' }; save(); sample.style.fontFamily = ''; drawFonts(); }),
      ...FS.I.fontPresets.map((p) => chip(p.label, m.font.kind === 'preset' && m.font.value === p.id, () => { m.font = { kind: 'preset', value: p.id }; save(); previewFont('../assets/mods/fonts/' + p.file); drawFonts(); })),
      chip(m.font.kind === 'file' ? m.font.value.split(/[\\/]/).pop() : T('Choose a .ttf or .otf'), m.font.kind === 'file', async () => {
        const f = await api.invoke('dialog:openPath', 'font'); if (f) { m.font = { kind: 'file', value: f }; save(); previewFont('file:///' + f.replace(/\\/g, '/')); drawFonts(); }
      }));
    fontStatus.textContent = m.font.kind === 'none' ? T('Roblox uses its own fonts.') : T('Font picked. Press Apply mods.');
  }
  function drawDeath() {
    deathChips.replaceChildren(chip(T('None'), m.death.kind === 'none', () => { m.death = { kind: 'none', value: '' }; save(); drawDeath(); }),
      ...FS.I.deathPresets.map((p) => chip(p.label, m.death.kind === 'preset' && m.death.value === p.id, () => {
        m.death = { kind: 'preset', value: p.id }; save();
        try { if (audio) audio.pause(); audio = new Audio('../assets/mods/death/' + p.file); audio.play(); } catch (e) { /* no audio */ }
        drawDeath();
      })),
      chip(m.death.kind === 'file' ? m.death.value.split(/[\\/]/).pop() : T('Choose an audio file'), m.death.kind === 'file', async () => {
        const f = await api.invoke('dialog:openPath', 'sound'); if (f) { m.death = { kind: 'file', value: f }; save(); try { if (audio) audio.pause(); audio = new Audio('file:///' + f.replace(/\\/g, '/')); audio.play(); } catch (e) { /* no audio */ } drawDeath(); }
      }));
    deathStatus.textContent = m.death.kind === 'none' ? T('Roblox plays its own sound.') : T('Sound picked. Press Apply mods.');
  }
  drawFonts(); drawDeath();
  el.append(card(h('h2', {}, T('Custom font')), fontChips, sample, fontStatus), card(h('h2', {}, T('Custom death sound')), deathChips, deathStatus));
  const out = h('div', {});
  const show = (r) => { out.replaceChildren(r.ok ? note((r.notes || []).join('\n') || T('Done.'), 'ok') : note(r.error, 'bad')); };
  el.append(card(h('div', { class: 'row wrap' },
    btn(T('Apply mods'), async () => show(await api.invoke('mods:apply', FS.S)), 'pri'),
    btn(T('Remove all mods'), async () => { m.font = { kind: 'none', value: '' }; m.death = { kind: 'none', value: '' }; save(); drawFonts(); drawDeath(); show(await api.invoke('mods:remove', FS.S)); })), out));
  return el;
}

// ---------------- Settings ----------------
const PROFILE_KEYS = ['tweaks', 'choices', 'fpsTarget', 'customFlags', 'packs', 'sys', 'stretch', 'mods'];
const clone = (o) => JSON.parse(JSON.stringify(o));
const encodeCode = (o) => 'FSP1:' + btoa(unescape(encodeURIComponent(JSON.stringify(o))));
function decodeCode(t) {
  const s = String(t).trim();
  if (!s.startsWith('FSP1:')) throw new Error(T('That is not a FastStrap share code.'));
  return JSON.parse(decodeURIComponent(escape(atob(s.slice(5)))));
}

function pageSettings() {
  const el = h('div', { class: 'page' }, h('h1', {}, T('nav:Settings')));
  const S = FS.S;
  const sws = h('div', { class: 'sw6' }, ACCENTS.map((c, i) => h('i', { class: S.accent === i ? 'on' : '', style: { background: c }, onclick: () => { S.accent = i; save(); applyTheme(); redraw(); } })));
  const langSel = h('select', { value: S.lang, onchange: async (e) => { S.lang = e.target.value; await saveNow(); await reloadLang(); } },
    h('option', { value: 'auto' }, T('Auto (device language)')), FS.I.langs.map(([c, n]) => h('option', { value: c }, n)));
  el.append(card(h('h2', {}, T('Appearance')),
    item(T('Accent color'), '', sws),
    item(T('Dark mode'), '', sw(S.dark, (on) => { S.dark = on; save(); applyTheme(); api.invoke('win:toggleDark', on); })),
    item(T('Compact spacing'), '', sw(S.compact, (on) => { S.compact = on; save(); applyTheme(); })),
    item(T('Language'), '', langSel),
    item(T('Hide tweaks not on Roblox\'s official flag allowlist'), T('Roblox on Windows only honors an allowlist of flags. This hides tweaks that may be ignored.'), sw(S.hideNonAllowlisted, (on) => { S.hideNonAllowlisted = on; save(); }))));

  const pathInput = h('input', { type: 'text', class: 'full', readonly: true, value: S.robloxPath || T('Automatic'), style: { maxWidth: '320px' } });
  el.append(card(h('h2', {}, T('Launching')),
    item(T('Confirm before Apply'), '', sw(S.confirmApply, (on) => { S.confirmApply = on; save(); })),
    item(T('Always write flags when launching'), T('The Launch button also writes your flags first, so a Roblox update never loses them.'), sw(S.autoApplyOnLaunch, (on) => { S.autoApplyOnLaunch = on; save(); })),
    item(T('Clear Roblox cache on Apply'), '', sw(S.clearCacheOnApply, (on) => { S.clearCacheOnApply = on; save(); })),
    item(T('Close FastStrap after launching'), T('Ignored while a System tool needs to put something back.'), sw(S.closeAfterLaunch, (on) => { S.closeAfterLaunch = on; save(); })),
    item(T('Roblox folder'), T('Normally found by itself. Choose the "Versions" folder only if Roblox is installed somewhere else.'), h('div', { class: 'row' }, pathInput,
      btn(T('Choose'), async () => { const f = await api.invoke('dialog:openPath', 'folder'); if (f) { S.robloxPath = f; await saveNow(); await refreshInfo(); redraw(); } }, 'sm'),
      btn(T('Auto'), async () => { S.robloxPath = ''; await saveNow(); await refreshInfo(); redraw(); }, 'sm')))));

  // Profiles
  const pbox = h('div', {});
  function drawProfiles() {
    pbox.replaceChildren();
    const names = Object.keys(S.profiles);
    if (!names.length) pbox.append(h('p', { class: 'sub' }, T('No profiles yet. Save your current setup under a name.')));
    for (const n of names) pbox.append(item(n, `${Object.keys(S.profiles[n].customFlags || {}).length} ${T('custom flags')} · ${Object.keys(S.profiles[n].tweaks || {}).filter((k) => S.profiles[n].tweaks[k]).length} ${T('tweaks')}`, h('div', { class: 'row wrap' },
      btn(T('Load'), () => { Object.assign(S, clone(S.profiles[n])); save(); toast(`${T('Loaded')} ${n}`); redraw(); }, 'sm pri'),
      btn(T('Duplicate'), () => { S.profiles[n + ' copy'] = clone(S.profiles[n]); save(); drawProfiles(); }, 'sm'),
      btn(T('Rename'), async () => { const x = await askText(T('New name'), n); if (x && x !== n) { S.profiles[x] = S.profiles[n]; delete S.profiles[n]; save(); drawProfiles(); } }, 'sm'),
      btn(T('Share code'), () => { api.invoke('clipboard:write', encodeCode(S.profiles[n])); toast(T('Share code copied')); }, 'sm'),
      btn('🗑', async () => { if (await confirmBox(`${T('Delete profile')} "${n}"?`, T('Delete'), true)) { delete S.profiles[n]; save(); drawProfiles(); } }, 'sm bad'))));
  }
  drawProfiles();
  el.append(card(h('h2', {}, T('Profiles')), pbox, h('div', { class: 'row wrap', style: { marginTop: '8px' } },
    btn(T('Save current setup'), async () => { const n = await askText(T('Profile name'), T('My setup')); if (n) { const p = {}; PROFILE_KEYS.forEach((k) => { p[k] = clone(S[k]); }); S.profiles[n] = p; save(); drawProfiles(); } }, 'pri'),
    btn(T('Import share code'), async () => {
      const t = await askText(T('Paste a share code'), '', true); if (!t) return;
      try {
        const p = decodeCode(t);
        const n = await askText(`${T('Name this profile')} (${Object.keys(p.customFlags || {}).length} ${T('custom flags')}, ${(p.packs || []).length} ${T('packs')})`, T('Imported'));
        if (n) { S.profiles[n] = p; save(); drawProfiles(); }
      } catch (e) { toast(T('That code could not be read.')); }
    }))));

  el.append(card(h('h2', {}, T('Backup')), h('div', { class: 'row wrap' },
    btn(T('Back up settings'), () => api.invoke('dialog:saveText', 'FastStrap-PC-settings.json', JSON.stringify(S, null, 2))),
    btn(T('Restore settings'), async () => {
      const f = await api.invoke('dialog:openText', T('Restore settings')); if (!f) return;
      try { const o = JSON.parse(f.text); if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('bad'); Object.assign(S, o); await saveNow(); const i = await api.invoke('init'); FS.S = i.state; applyTheme(); toast(T('Settings restored')); redraw(); } catch (e) { toast(T('That file is not a FastStrap backup.')); }
    }),
    btn(T('Reset FastStrap settings'), async () => { if (await confirmBox(T('Reset every setting to its default? Your flags in Roblox stay until the next Apply.'), T('Reset'), true)) { const r = await api.invoke('state:reset'); FS.S = r.state; applyTheme(); redraw(); } }, 'bad'))));

  el.append(card(h('h2', {}, T('About')),
    h('p', {}, `FastStrap PC ${FS.I.version}`),
    h('p', { class: 'sub small' }, T('FastStrap is not made by or connected to Roblox. Flags can change or stop working whenever Roblox updates. Use at your own risk.')),
    h('div', { class: 'row wrap' }, btn(T('Join our Discord'), () => link(DISCORD)), btn(T('Follow us on TikTok'), () => link(TIKTOK)))));
  return el;
}
