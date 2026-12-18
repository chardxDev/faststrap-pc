'use strict';
// One play session: prepare the PC, launch Roblox, tune it while it runs, then put everything back.
// All outside actions are injected so the flow can be tested without Windows.

async function runSession(deps, opts) {
  const { sys, log, launch, isRunning, sleep, saveState, getState } = deps;
  const st = getState();
  const restore = async () => {
    const s = getState();
    if (s.savedPowerPlan) { await sys.setPowerPlan(s.savedPowerPlan); log('Power plan put back.'); s.savedPowerPlan = null; }
    if (s.savedDisplay) {
      const d = s.savedDisplay;
      const ok = await sys.displaySet(d.w, d.h, d.f);
      log(ok ? `Screen put back to ${d.w}x${d.h}.` : 'Could not put the screen back. Use Restore screen in System.');
      if (ok) s.savedDisplay = null;
    }
    saveState(s);
  };

  if (st.sys.killEnabled && st.sys.killList.length) {
    const r = await sys.killProcesses(st.sys.killList);
    log(`Kill list: closed ${r.killed.length}${r.skipped.length ? ', skipped ' + r.skipped.length + ' protected or invalid' : ''}.`);
  }
  if (st.sys.powerPlan && !st.savedPowerPlan) {
    const cur = await sys.getPowerPlan();
    if (cur && cur !== sys.HIGH_PERF) { st.savedPowerPlan = cur; saveState(st); }
    await sys.setPowerPlan(sys.HIGH_PERF);
    log('Power plan: High performance.');
  }
  if (st.stretch.enabled && !st.savedDisplay) {
    const cur = await sys.displayCurrent();
    const list = cur ? await sys.displayList() : [];
    const mode = cur ? sys.chooseMode(list, st.stretch.ratio, cur) : null;
    if (!mode) log(`Stretch ${st.stretch.ratio}: no matching screen mode found, skipped.`);
    else if (mode.w === cur.w && mode.h === cur.h) log('Stretch: the screen already has that ratio.');
    else {
      st.savedDisplay = cur; saveState(st);
      const ok = await sys.displaySet(mode.w, mode.h, mode.f);
      log(ok ? `Stretch: screen set to ${mode.w}x${mode.h}.` : 'Stretch: Windows refused that mode.');
      if (!ok) { st.savedDisplay = null; saveState(st); }
    }
  }

  await launch();

  // Wait for Roblox to start.
  let started = false;
  for (let i = 0; i < (opts.startWaitSec || 120) / 2; i++) { if (await isRunning()) { started = true; break; } await sleep(2000); }
  if (!started) { log('Roblox did not start within 2 minutes. Putting things back.'); await restore(); return { started: false }; }
  log('Roblox is running.');
  if (st.sys.highPriority) {
    for (let i = 0; i < 6; i++) { await sleep(opts.priorityDelayMs === undefined ? 5000 : opts.priorityDelayMs); await sys.setHighPriority(); }
    log('Process priority set to High.');
  }
  while (await isRunning()) await sleep(opts.pollMs || 3000);
  log('Roblox closed.');
  await restore();
  return { started: true };
}

async function recover(deps) {
  const { sys, log, isRunning, saveState, getState } = deps;
  const s = getState();
  if (!s.savedPowerPlan && !s.savedDisplay) return;
  if (await isRunning()) return;
  if (s.savedPowerPlan) { await sys.setPowerPlan(s.savedPowerPlan); s.savedPowerPlan = null; log('Recovered: power plan put back.'); }
  if (s.savedDisplay) {
    const d = s.savedDisplay;
    if (await sys.displaySet(d.w, d.h, d.f)) { s.savedDisplay = null; log(`Recovered: screen put back to ${d.w}x${d.h}.`); }
  }
  saveState(s);
}

module.exports = { runSession, recover };
