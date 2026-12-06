#!/usr/bin/env node
// tools/build-reference.mjs
//
// Dev-only generator. Reads the *installed* Noto Emoji font's character map
// plus the vendored Unicode/CLDR data, and writes:
//   - emoji-reference.html  (self-contained browsable page)
//   - data/emoji.json       (slim machine-readable list)
//
// The app itself is build-free; only this script needs Node. Run:
//   node tools/build-reference.mjs [--font /path/to/NotoEmoji.ttf]
//
// Override the font path with --font or the NOTO_EMOJI_FONT env var.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'data');

const VS16 = 0xfe0f; // emoji presentation selector
const ZWJ = 0x200d;

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function findFont() {
  const candidates = [
    argValue('--font'),
    process.env.NOTO_EMOJI_FONT,
    path.join(os.homedir(), 'Library/Fonts/NotoEmoji-VariableFont_wght.ttf'),
    path.join(os.homedir(), 'Library/Fonts/NotoEmoji-Regular.ttf'),
    '/Library/Fonts/NotoEmoji-VariableFont_wght.ttf',
    '/Library/Fonts/NotoEmoji-Regular.ttf',
    '/System/Library/Fonts/NotoEmoji-Regular.ttf',
  ].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('Noto Emoji font not found. Pass --font <path> or set NOTO_EMOJI_FONT.');
}

// Minimal TrueType cmap reader (formats 4 and 12). Returns a Set of codepoints.
function readCmap(file) {
  const b = fs.readFileSync(file);
  const numTables = b.readUInt16BE(4);
  let cmapOff = null;
  for (let i = 0; i < numTables; i++) {
    const o = 12 + i * 16;
    if (b.toString('ascii', o, o + 4) === 'cmap') {
      cmapOff = b.readUInt32BE(o + 8);
      break;
    }
  }
  if (cmapOff == null) throw new Error('font has no cmap table');
  const n = b.readUInt16BE(cmapOff + 2);
  const cps = new Set();
  for (let i = 0; i < n; i++) {
    const r = cmapOff + 4 + i * 8;
    const sub = cmapOff + b.readUInt32BE(r + 4);
    const fmt = b.readUInt16BE(sub);
    if (fmt === 12) {
      const ng = b.readUInt32BE(sub + 12);
      for (let g = 0; g < ng; g++) {
        const go = sub + 16 + g * 12;
        const start = b.readUInt32BE(go);
        const end = b.readUInt32BE(go + 4);
        for (let c = start; c <= end; c++) cps.add(c);
      }
    } else if (fmt === 4) {
      const segX2 = b.readUInt16BE(sub + 6);
      const seg = segX2 / 2;
      const endO = sub + 14;
      const startO = endO + segX2 + 2;
      for (let s = 0; s < seg; s++) {
        const end = b.readUInt16BE(endO + s * 2);
        const start = b.readUInt16BE(startO + s * 2);
        if (start === 0xffff) continue;
        for (let c = start; c <= end; c++) cps.add(c);
      }
    }
  }
  return cps;
}

function parseEmojiTest(text) {
  const out = [];
  let group = '';
  let subgroup = '';
  for (const line of text.split('\n')) {
    if (line.startsWith('# group:')) {
      group = line.slice(8).trim();
      continue;
    }
    if (line.startsWith('# subgroup:')) {
      subgroup = line.slice(11).trim();
      continue;
    }
    if (!line || line.startsWith('#')) continue;
    const hash = line.indexOf('#');
    if (hash < 0) continue;
    const left = line.slice(0, hash);
    const right = line.slice(hash + 1).trim();
    const semi = left.indexOf(';');
    if (semi < 0) continue;
    const cpHex = left.slice(0, semi).trim().split(/\s+/);
    const status = left.slice(semi + 1).trim();
    const m = right.match(/^(\S+)\s+E[\d.]+\s+(.+)$/);
    if (!m) continue;
    out.push({
      char: m[1],
      cps: cpHex.map((h) => parseInt(h, 16)),
      status,
      name: m[2].trim(),
      group,
      subgroup,
    });
  }
  return out;
}

function loadCldr() {
  const j = JSON.parse(fs.readFileSync(path.join(dataDir, 'cldr-annotations-en.json'), 'utf8'));
  const map = new Map();
  for (const [char, val] of Object.entries(j.annotations.annotations)) {
    const tts = val.tts && val.tts[0];
    if (!tts) continue;
    const key = [...char]
      .map((c) => c.codePointAt(0))
      .filter((cp) => cp !== VS16)
      .join('-');
    if (!map.has(key)) map.set(key, tts);
  }
  return map;
}

function buildList(font, cldr) {
  const cmap = readCmap(font);
  const entries = parseEmojiTest(fs.readFileSync(path.join(dataDir, 'emoji-test.txt'), 'utf8'));
  const seen = new Set();
  const list = [];
  for (const e of entries) {
    if (e.status !== 'fully-qualified') continue;
    const bases = e.cps.filter((cp) => cp !== VS16);
    if (bases.length !== 1) continue; // skip ZWJ sequences, flags, keycaps
    if (e.cps.includes(ZWJ)) continue;
    const base = bases[0];
    if (base >= 0x1f3fb && base <= 0x1f3ff) continue; // skin-tone modifiers
    if (!cmap.has(base)) continue; // not renderable by the bundled/installed font
    if (seen.has(base)) continue;
    seen.add(base);
    list.push({
      // Base codepoint only: U+FE0F triggers the system colour-emoji fallback,
      // which would break the monochrome look.
      char: String.fromCodePoint(base),
      cp: base,
      name: cldr.get(String(base)) || e.name,
      group: e.group,
      subgroup: e.subgroup,
    });
  }
  return list;
}

function hex(cp) {
  return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
}

function buildHtml(list, fontPath) {
  const data = JSON.stringify(list);
  const groups = [...new Set(list.map((e) => e.group))];
  const generated = new Date().toISOString().slice(0, 10);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Noto Emoji reference</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0; font: 14px/1.4 -apple-system, system-ui, sans-serif;
    background: #faf9f7; color: #1c1b19;
  }
  header {
    position: sticky; top: 0; z-index: 2;
    padding: 12px 16px; background: #fff; border-bottom: 1px solid #e6e2dc;
    display: flex; gap: 12px; align-items: center; flex-wrap: wrap;
  }
  h1 { font-size: 15px; margin: 0 8px 0 0; font-weight: 600; }
  .count { color: #8a857d; font-variant-numeric: tabular-nums; }
  input, select {
    font: inherit; padding: 6px 8px; border: 1px solid #d8d3cc; border-radius: 6px;
    background: #fff; color: inherit;
  }
  input[type=search] { flex: 1; min-width: 180px; }
  main { padding: 16px; }
  .grid {
    display: grid; gap: 10px;
    grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
  }
  .card {
    background: #fff; border: 1px solid #eae6e0; border-radius: 10px;
    padding: 10px; text-align: center; cursor: pointer;
  }
  .card:hover { border-color: #b8b2a8; }
  .glyph {
    font-family: "Noto Emoji", sans-serif;
    font-weight: 600; font-size: 40px; line-height: 1.2;
    color: #1c1b19; display: block; margin-bottom: 6px;
    user-select: none;
  }
  .name { font-size: 12px; overflow-wrap: anywhere; }
  .cp { font-size: 11px; color: #8a857d; font-family: ui-monospace, monospace; }
  .empty { color: #8a857d; padding: 40px 0; text-align: center; }
  .toast {
    position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%);
    background: #1c1b19; color: #fff; padding: 8px 14px; border-radius: 999px;
    font-size: 13px; opacity: 0; transition: opacity .15s; pointer-events: none;
  }
  .toast.show { opacity: .95; }
  @media (prefers-color-scheme: dark) {
    body { background: #1c1b19; color: #f2efe9; }
    header { background: #262421; border-color: #35322e; }
    .card { background: #262421; border-color: #35322e; }
    .glyph { color: #f2efe9; }
    input, select { background: #1c1b19; border-color: #3a3631; }
  }
</style>
</head>
<body>
<header>
  <h1>Noto Emoji</h1>
  <span class="count" id="count"></span>
  <input type="search" id="q" placeholder="Search name or U+ code point…" autocomplete="off">
  <select id="group"></select>
</header>
<main>
  <div class="grid" id="grid"></div>
  <div class="empty" id="empty" hidden>No emojis match.</div>
</main>
<div class="toast" id="toast"></div>
<script>
const EMOJI = ${data};
const GROUPS = ${JSON.stringify(groups)};
const grid = document.getElementById('grid');
const q = document.getElementById('q');
const groupSel = document.getElementById('group');
const count = document.getElementById('count');
const empty = document.getElementById('empty');
const toast = document.getElementById('toast');

groupSel.appendChild(new Option('All groups', ''));
for (const g of GROUPS) {
  groupSel.appendChild(new Option(g, g));
}

const hex = (cp) => 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
let showToast;
function copy(text) {
  navigator.clipboard?.writeText(text).then(() => {
    toast.textContent = 'Copied ' + text;
    toast.classList.add('show');
    clearTimeout(showToast);
    showToast = setTimeout(() => toast.classList.remove('show'), 1200);
  });
}

function render() {
  const term = q.value.trim().toLowerCase();
  const g = groupSel.value;
  const rows = EMOJI.filter((e) =>
    (!g || e.group === g) &&
    (!term || e.name.toLowerCase().includes(term) || hex(e.cp).toLowerCase().includes(term))
  );
  count.textContent = rows.length + ' / ' + EMOJI.length;
  empty.hidden = rows.length > 0;
  const frag = document.createDocumentFragment();
  for (const e of rows) {
    const card = document.createElement('div');
    card.className = 'card';
    card.title = 'Click to copy ' + e.char;
    card.innerHTML =
      '<span class="glyph"></span>' +
      '<div class="name"></div>' +
      '<div class="cp">' + hex(e.cp) + '</div>';
    card.querySelector('.glyph').textContent = e.char;
    card.querySelector('.name').textContent = e.name;
    card.addEventListener('click', () => copy(e.char));
    frag.appendChild(card);
  }
  grid.replaceChildren(frag);
}

q.addEventListener('input', render);
groupSel.addEventListener('change', render);
render();
</script>
</body>
</html>
`;
}

const font = findFont();
const cldr = loadCldr();
const list = buildList(font, cldr);
if (list.length === 0) throw new Error('no emojis found — wrong font?');

fs.writeFileSync(path.join(root, 'emoji-reference.html'), buildHtml(list, font));
fs.writeFileSync(path.join(dataDir, 'emoji.json'), JSON.stringify(list, null, 2) + '\n');

console.log(`font:     ${font}`);
console.log(`emojis:   ${list.length}`);
console.log(`groups:   ${[...new Set(list.map((e) => e.group))].length}`);
console.log(`wrote:    emoji-reference.html, data/emoji.json`);
