'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const EXE = 'RobloxPlayerBeta.exe';

function robloxRoot(override) {
  if (override) return override;
  const base = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Local');
  return path.join(base, 'Roblox', 'Versions');
}

function findVersions(root) {
  let names = [];
  try { names = fs.readdirSync(root); } catch (e) { return []; }
  const out = [];
  for (const n of names) {
    const dir = path.join(root, n);
    try {
      if (fs.statSync(path.join(dir, EXE)).isFile()) out.push({ name: n, dir, mtime: fs.statSync(path.join(dir, EXE)).mtimeMs });
    } catch (e) { /* not a player folder */ }
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

const flagsPath = (dir) => path.join(dir, 'ClientSettings', 'ClientAppSettings.json');

function readApplied(dir) {
  try { return JSON.parse(fs.readFileSync(flagsPath(dir), 'utf8')); } catch (e) { return null; }
}

function writeFlags(dir, flags) {
  const p = flagsPath(dir);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = p + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(flags, null, 2), 'utf8');
  fs.renameSync(tmp, p);
  return p;
}

function removeFlags(dir) {
  try { fs.unlinkSync(flagsPath(dir)); return true; } catch (e) { return false; }
}

// Other launchers rewrite the same flag file, so warn when one is installed.
function otherLaunchers() {
  const base = process.env.LOCALAPPDATA || '';
  return ['Bloxstrap', 'Fishstrap', 'Voidstrap', 'Froststrap', 'Lunastrap'].filter((n) => base && fs.existsSync(path.join(base, n)));
}

function runCmd(file, args, opts) {
  return new Promise((resolve) => {
    execFile(file, args, Object.assign({ windowsHide: true, timeout: 30000, maxBuffer: 8 * 1024 * 1024 }, opts || {}), (err, stdout, stderr) => {
      resolve({ ok: !err, code: err ? err.code : 0, out: String(stdout || ''), err: String(stderr || (err && err.message) || '') });
    });
  });
}

async function isRunning() {
  const r = await runCmd('tasklist', ['/FI', 'IMAGENAME eq ' + EXE, '/FO', 'CSV', '/NH']);
  return r.ok && r.out.toLowerCase().includes(EXE.toLowerCase());
}

module.exports = { EXE, robloxRoot, findVersions, flagsPath, readApplied, writeFlags, removeFlags, otherLaunchers, isRunning, runCmd };
