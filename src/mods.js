'use strict';
// Custom font and custom death sound for Roblox on Windows.
// Roblox keeps these inside its version folder: content/fonts/families/*.json and content/sounds/ouch.ogg.
// Originals are copied to a backup folder first, and Remove puts them back. A Roblox update installs a fresh
// version folder, so mods are applied again on the next Apply.
const fs = require('fs');
const path = require('path');

const FONT_FILE = 'FastStrapFont.ttf';
const FONT_ASSET = 'rbxasset://fonts/' + FONT_FILE;

const FONT_PRESETS = [
  { id: 'bangers', label: 'Bangers', file: 'Bangers-Regular.ttf' },
  { id: 'pressstart', label: 'Press Start 2P', file: 'PressStart2P-Regular.ttf' },
  { id: 'pacifico', label: 'Pacifico', file: 'Pacifico-Regular.ttf' },
  { id: 'bebas', label: 'Bebas Neue', file: 'BebasNeue-Regular.ttf' },
  { id: 'creepster', label: 'Creepster', file: 'Creepster-Regular.ttf' }
];
const DEATH_PRESETS = [
  { id: 'trombone', label: 'Sad trombone', file: 'sad_trombone.ogg' },
  { id: 'gameover', label: 'Retro game over', file: 'retro_game_over.ogg' },
  { id: 'glass', label: 'Glass shatter', file: 'glass_shatter.ogg' },
  { id: 'powerdown', label: 'Power down', file: 'power_down.ogg' },
  { id: 'bonk', label: 'Cartoon bonk', file: 'cartoon_bonk.ogg' }
];

const famDir = (v) => path.join(v, 'content', 'fonts', 'families');
const fontDir = (v) => path.join(v, 'content', 'fonts');
const ouch = (v) => path.join(v, 'content', 'sounds', 'ouch.ogg');

function applyFont(versionDir, backupDir, fontSrc) {
  const fam = famDir(versionDir);
  if (!fs.existsSync(fam)) throw new Error('Roblox font folder not found: ' + fam);
  if (!fs.existsSync(fontSrc)) throw new Error('Font file not found: ' + fontSrc);
  const bdir = path.join(backupDir, 'families');
  fs.mkdirSync(bdir, { recursive: true });
  let n = 0;
  for (const f of fs.readdirSync(fam).filter((x) => x.toLowerCase().endsWith('.json'))) {
    const src = path.join(fam, f), bak = path.join(bdir, f);
    if (!fs.existsSync(bak)) fs.copyFileSync(src, bak);
    const o = JSON.parse(fs.readFileSync(bak, 'utf8'));
    if (Array.isArray(o.faces)) o.faces.forEach((face) => { face.assetId = FONT_ASSET; });
    fs.writeFileSync(src, JSON.stringify(o, null, 2), 'utf8');
    n++;
  }
  fs.copyFileSync(fontSrc, path.join(fontDir(versionDir), FONT_FILE));
  return n;
}

function restoreFont(versionDir, backupDir) {
  const bdir = path.join(backupDir, 'families');
  let n = 0;
  if (fs.existsSync(bdir)) {
    for (const f of fs.readdirSync(bdir)) {
      const dst = path.join(famDir(versionDir), f);
      if (fs.existsSync(path.dirname(dst))) { fs.copyFileSync(path.join(bdir, f), dst); n++; }
    }
  }
  try { fs.unlinkSync(path.join(fontDir(versionDir), FONT_FILE)); } catch (e) { /* not there */ }
  return n;
}

function applyDeath(versionDir, backupDir, soundSrc) {
  const target = ouch(versionDir);
  if (!fs.existsSync(path.dirname(target))) throw new Error('Roblox sounds folder not found.');
  if (!fs.existsSync(soundSrc)) throw new Error('Sound file not found: ' + soundSrc);
  fs.mkdirSync(backupDir, { recursive: true });
  const bak = path.join(backupDir, 'ouch.ogg.orig');
  if (!fs.existsSync(bak) && fs.existsSync(target)) fs.copyFileSync(target, bak);
  fs.copyFileSync(soundSrc, target);
}

function restoreDeath(versionDir, backupDir) {
  const bak = path.join(backupDir, 'ouch.ogg.orig');
  if (fs.existsSync(bak)) { fs.copyFileSync(bak, ouch(versionDir)); return true; }
  return false;
}

module.exports = { FONT_PRESETS, DEATH_PRESETS, FONT_FILE, FONT_ASSET, applyFont, restoreFont, applyDeath, restoreDeath };
