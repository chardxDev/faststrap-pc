'use strict';
// Windows system tools: power plan, process priority, kill list, GPU preference, cache, display stretch.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { runCmd } = require('./roblox');

const HIGH_PERF = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';
const PROTECTED = new Set(['system', 'idle', 'csrss', 'wininit', 'winlogon', 'services', 'lsass', 'svchost', 'smss', 'explorer',
  'dwm', 'fontdrvhost', 'registry', 'memory compression', 'taskmgr', 'powershell', 'cmd', 'conhost', 'faststrap pc', 'robloxplayerbeta', 'robloxplayerlauncher']);

const ps = (script) => runCmd('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script]);
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";

function cleanProcessName(n) {
  const s = String(n || '').trim().replace(/\.exe$/i, '');
  if (!/^[A-Za-z0-9._ -]{1,60}$/.test(s)) return null;
  if (PROTECTED.has(s.toLowerCase())) return null;
  return s;
}

async function getPowerPlan() {
  const r = await runCmd('powercfg', ['/getactivescheme']);
  const m = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(r.out);
  return m ? m[1].toLowerCase() : null;
}
const setPowerPlan = (guid) => /^[0-9a-f-]{36}$/i.test(guid) ? runCmd('powercfg', ['/setactive', guid]) : Promise.resolve({ ok: false, err: 'bad plan id' });

const setHighPriority = () => ps("Get-Process -Name RobloxPlayerBeta -ErrorAction SilentlyContinue | ForEach-Object { $_.PriorityClass = 'High' }");

async function killProcesses(names) {
  const killed = [], skipped = [];
  for (const n of names || []) {
    const c = cleanProcessName(n);
    if (!c) { skipped.push(n); continue; }
    const r = await ps(`Stop-Process -Name ${q(c)} -Force -ErrorAction SilentlyContinue`);
    if (r.ok) killed.push(c);
  }
  return { killed, skipped };
}

const GPU_KEY = 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences';
const LAYERS_KEY = 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers';
const setGpuPref = (exe, on) => on ? runCmd('reg', ['add', GPU_KEY, '/v', exe, '/t', 'REG_SZ', '/d', 'GpuPreference=2;', '/f']) : runCmd('reg', ['delete', GPU_KEY, '/v', exe, '/f']);
const setNoFullscreenOpt = (exe, on) => on ? runCmd('reg', ['add', LAYERS_KEY, '/v', exe, '/t', 'REG_SZ', '/d', '~ DISABLEDXMAXIMIZEDWINDOWEDMODE', '/f']) : runCmd('reg', ['delete', LAYERS_KEY, '/v', exe, '/f']);

function clearCache() {
  const base = path.join(process.env.TEMP || os.tmpdir(), 'Roblox');
  let freed = 0;
  for (const d of ['http', 'sounds']) {
    const p = path.join(base, d);
    try {
      const walk = (x) => { for (const e of fs.readdirSync(x, { withFileTypes: true })) { const f = path.join(x, e.name); e.isDirectory() ? walk(f) : (freed += fs.statSync(f).size); } };
      walk(p);
      fs.rmSync(p, { recursive: true, force: true });
    } catch (e) { /* folder missing */ }
  }
  return freed;
}

// ---------- display stretch ----------
const DISPLAY_PS = `param([string]$Mode,[int]$W=0,[int]$H=0,[int]$F=0)
$code = @"
using System; using System.Runtime.InteropServices;
public class FsDisp {
 [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
 public struct DEVMODE {
  [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
  public short dmSpecVersion; public short dmDriverVersion; public short dmSize; public short dmDriverExtra; public int dmFields;
  public int dmPositionX; public int dmPositionY; public int dmDisplayOrientation; public int dmDisplayFixedOutput;
  public short dmColor; public short dmDuplex; public short dmYResolution; public short dmTTOption; public short dmCollate;
  [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
  public short dmLogPixels; public int dmBitsPerPel; public int dmPelsWidth; public int dmPelsHeight; public int dmDisplayFlags;
  public int dmDisplayFrequency; public int dmICMMethod; public int dmICMIntent; public int dmMediaType; public int dmDitherType;
  public int dmReserved1; public int dmReserved2; public int dmPanningWidth; public int dmPanningHeight;
 }
 [DllImport("user32.dll", CharSet = CharSet.Ansi)] public static extern bool EnumDisplaySettings(string dev, int mode, ref DEVMODE dm);
 [DllImport("user32.dll", CharSet = CharSet.Ansi)] public static extern int ChangeDisplaySettings(ref DEVMODE dm, int flags);
 public static DEVMODE Blank() { DEVMODE dm = new DEVMODE(); dm.dmDeviceName = new string((char)0, 32); dm.dmFormName = new string((char)0, 32); dm.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE)); return dm; }
}
"@
Add-Type -TypeDefinition $code
$dm = [FsDisp]::Blank()
if ($Mode -eq 'current') {
  [void][FsDisp]::EnumDisplaySettings($null, -1, [ref]$dm)
  Write-Output ("{0},{1},{2}" -f $dm.dmPelsWidth, $dm.dmPelsHeight, $dm.dmDisplayFrequency)
} elseif ($Mode -eq 'list') {
  $i = 0; $seen = @{}
  while ([FsDisp]::EnumDisplaySettings($null, $i, [ref]$dm)) {
    if ($dm.dmBitsPerPel -eq 32) { $k = "{0},{1},{2}" -f $dm.dmPelsWidth, $dm.dmPelsHeight, $dm.dmDisplayFrequency; if (-not $seen.ContainsKey($k)) { $seen[$k] = 1; Write-Output $k } }
    $i++
  }
} elseif ($Mode -eq 'set') {
  [void][FsDisp]::EnumDisplaySettings($null, -1, [ref]$dm)
  $dm.dmPelsWidth = $W; $dm.dmPelsHeight = $H
  $dm.dmFields = 0x80000 -bor 0x100000
  if ($F -gt 0) { $dm.dmDisplayFrequency = $F; $dm.dmFields = $dm.dmFields -bor 0x400000 }
  $t = [FsDisp]::ChangeDisplaySettings([ref]$dm, 2)
  if ($t -ne 0) { Write-Output "FAIL:$t"; exit 1 }
  $r = [FsDisp]::ChangeDisplaySettings([ref]$dm, 0)
  Write-Output "RESULT:$r"
}
`;

async function displayRun(mode, w, h, f) {
  const file = path.join(os.tmpdir(), 'faststrap_display.ps1');
  fs.writeFileSync(file, DISPLAY_PS, 'utf8');
  return runCmd('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file, '-Mode', mode, '-W', String(w || 0), '-H', String(h || 0), '-F', String(f || 0)], { timeout: 20000 });
}

const parseMode = (line) => { const m = /^(\d+),(\d+),(\d+)$/.exec(String(line).trim()); return m ? { w: +m[1], h: +m[2], f: +m[3] } : null; };

async function displayCurrent() { const r = await displayRun('current'); return r.ok ? parseMode(r.out.split(/\r?\n/)[0]) : null; }
async function displayList() { const r = await displayRun('list'); return r.ok ? r.out.split(/\r?\n/).map(parseMode).filter(Boolean) : []; }
async function displaySet(w, h, f) { const r = await displayRun('set', w, h, f); return r.ok && /RESULT:0/.test(r.out); }

const RATIOS = { '4:3': [4, 3], '5:4': [5, 4], '16:10': [16, 10], '1:1': [1, 1], '3:2': [3, 2] };

// Picks the biggest mode with the wanted ratio that fits on the current screen, keeping the refresh rate if it can.
function chooseMode(list, ratio, cur) {
  const r = RATIOS[ratio];
  if (!r || !cur) return null;
  const cand = list.filter((m) => Math.abs(m.w / m.h - r[0] / r[1]) < 0.01 && m.w <= cur.w && m.h <= cur.h);
  if (!cand.length) return null;
  cand.sort((a, b) => (b.w * b.h) - (a.w * a.h) || (Math.abs(a.f - cur.f) - Math.abs(b.f - cur.f)));
  const best = cand[0];
  const sameSize = cand.filter((m) => m.w === best.w && m.h === best.h);
  sameSize.sort((a, b) => Math.abs(a.f - cur.f) - Math.abs(b.f - cur.f));
  return sameSize[0];
}

module.exports = { HIGH_PERF, PROTECTED, cleanProcessName, getPowerPlan, setPowerPlan, setHighPriority, killProcesses, setGpuPref, setNoFullscreenOpt, clearCache,
  displayCurrent, displayList, displaySet, chooseMode, parseMode, RATIOS, DISPLAY_PS };
