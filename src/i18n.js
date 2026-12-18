'use strict';
const fs = require('fs');
const path = require('path');

const LANGS = [
  ['en', 'English'], ['es', 'Español'], ['pt', 'Português'], ['fr', 'Français'], ['de', 'Deutsch'], ['it', 'Italiano'],
  ['ru', 'Русский'], ['tr', 'Türkçe'], ['id', 'Bahasa Indonesia'], ['vi', 'Tiếng Việt'], ['fil', 'Filipino'],
  ['ja', '日本語'], ['ko', '한국어'], ['zh', '中文(简体)'], ['ar', 'العربية']
];

function pickLang(setting, locale) {
  if (setting && setting !== 'auto') return setting;
  const l = String(locale || 'en').toLowerCase();
  if (l.startsWith('fil') || l.startsWith('tl')) return 'fil';
  const two = l.slice(0, 2);
  return LANGS.some(([c]) => c === two) ? two : 'en';
}

function loadLang(dir, code) {
  const map = {};
  if (code === 'en') return map;
  try {
    for (const line of fs.readFileSync(path.join(dir, code + '.tsv'), 'utf8').split(/\r?\n/)) {
      const i = line.indexOf('\t');
      if (i > 0) map[line.slice(0, i)] = line.slice(i + 1);
    }
  } catch (e) { /* missing file: stay English */ }
  return map;
}

module.exports = { LANGS, pickLang, loadLang };
