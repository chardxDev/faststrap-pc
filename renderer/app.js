'use strict';
const NAV = [['home', '🏠', 'nav:Home'], ['tweaks', '🎚️', 'nav:Tweaks'], ['flags', '🚩', 'nav:Flags'], ['games', '🎮', 'nav:Games'], ['system', '🖥️', 'System tools'], ['mods', '🎨', 'Mods'], ['settings', '⚙️', 'nav:Settings']];
const PAGES = { home: pageHome, tweaks: pageTweaks, flags: pageFlags, games: pageGames, system: pageSystem, mods: pageMods, settings: pageSettings };

function render() {
  const app = document.getElementById('app');
  const main = h('div', { class: 'main' });
  const side = h('div', { class: 'side' }, h('div', { class: 'brand' }, 'Fast', h('b', {}, 'Strap'), ' PC'),
    NAV.map(([id, ico, label]) => h('button', { class: 'nav' + (FS.page === id ? ' on' : ''), onclick: () => { FS.page = id; render(); } }, ico + '  ' + tr(label))),
    h('div', { class: 'grow' }),
    FS.session ? h('div', { class: 'pill ok', style: { margin: '6px 10px' } }, T('Session running')) : null,
    h('span', { class: 'pill ' + (FS.roblox && FS.roblox.found ? '' : 'bad'), style: { margin: '6px 10px' } }, FS.roblox && FS.roblox.found ? (FS.running ? T('Roblox is running') : T('Roblox found')) : T('Roblox not found')),
    btn(T('Apply and launch'), () => doLaunch('', true), 'pri'),
    h('div', { class: 'ver' }, 'v' + FS.I.version));
  const scroll = FS.mainEl ? FS.mainEl.scrollTop : 0;
  main.append(PAGES[FS.page]());
  app.replaceChildren(side, main);
  main.scrollTop = scroll;
  FS.mainEl = main;
}
FS.rerender = render;

async function reloadLang() {
  const i = await api.invoke('init');
  FS.map = i.map; FS.I.lang = i.lang;
  render();
}

async function boot() {
  const i = await api.invoke('init');
  FS.I = i; FS.S = i.state; FS.D = Object.assign({}, i.data); FS.map = i.map; FS.roblox = i.roblox; FS.running = i.roblox.running;
  FS.logLines = await api.invoke('log:get');
  applyTheme();
  api.invoke('win:toggleDark', FS.S.dark);
  api.on('log', (line) => { FS.logLines.push(line); if (FS.logEl) { FS.logEl.textContent = FS.logLines.slice(-100).join('\n'); FS.logEl.scrollTop = 1e9; } });
  api.on('status', (s) => { const changed = FS.running !== s.running || FS.session !== s.session; FS.running = s.running; FS.session = s.session; if (FS.roblox) FS.roblox.running = s.running; if (changed && ['home'].includes(FS.page)) render(); });
  api.on('session', (on) => { FS.session = on; refreshInfo().then(render); });
  render();
}
if (typeof document !== 'undefined' && window.api) boot();
