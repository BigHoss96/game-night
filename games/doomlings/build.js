// Builds games/doomlings/index.html from the sources in src/ and the card data in data/.
//
//   node games/doomlings/build.js           write index.html
//   node games/doomlings/build.js --check   fail if index.html is out of date (npm test runs this)
//
// index.html is generated: edit src/ or data/, then re-run this.
const fs = require('fs');
const path = require('path');
const here = __dirname;
const read = (p) => fs.readFileSync(path.join(here, p), 'utf8');

/* ---- card data ---------------------------------------------------------- */
function parseCSV(text) {
  text = text.replace(/^﻿/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += ch;
      continue;
    }
    if (ch === '"') q = true;
    else if (ch === ',') { row.push(f); f = ''; }
    else if (ch === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else f += ch;
  }
  if (f.length || row.length) { row.push(f); rows.push(row); }
  const head = rows.shift().map((h) => h.trim());
  return rows.filter((r) => r.some((c) => c.trim()))
    .map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

const releases = (r) => (r.release || '').split('|').map((s) => s.trim());

/* Each playable set: which rows of all_cards.csv belong to it. The `set` field is
   added to every card so the game can build a deck from the sets a player picks. */
const SETS = [
  { id: 'base', test: (r) => releases(r).includes('Base Game') },
  // The retail Overlush collection (traits, ages, catastrophes). Kickstarter-only
  // extras (Signs, Meaning of Life) aren't part of the retail set.
  { id: 'overlush', test: (r) => releases(r).includes('Overlush') && /(^|\|)\s*Overlush\s*($|\|)/.test(r.collection) },
  // The rest of the retail expansions. Only traits, ages and catastrophes: the
  // side decks (Meaning of Life, Treasures, Merchants and Trinkets) are left out.
  { id: 'upgrade', test: (r) => playable(r) && releases(r).includes('Upgrade Pack') },
  { id: 'enderas', test: (r) => playable(r) && r.release === 'Legends of Enderas' },
  { id: 'ancientfates', test: (r) => playable(r) && releases(r).includes('Ancient Fates') },
  { id: 'imaginary', test: (r) => playable(r) && r.release === 'Imaginary Ends' },
  { id: 'shadow', test: (r) => playable(r) && r.release === 'Shadow Puppets' },
  { id: 'mokoko', test: (r) => playable(r) && r.release === 'Mokoko Village' },
  { id: 'nightflower', test: (r) => playable(r) && r.release === 'Nightflower Island' },
  { id: 'castleglass', test: (r) => playable(r) && r.release === 'Castle Glass' },
];
function playable(r) { return r.card_type === 'Trait' || r.card_type === 'Age'; }
/* Two printings share a name across sets; the later one gets its own key. */
const KEYS = { 'mokoko:steady': 'steady@mokoko' };

function cards() {
  const all = parseCSV(read('data/all_cards.csv'));
  const out = [];
  for (const s of SETS) {
    const rows = all.filter(s.test);
    if (!rows.length) throw new Error(`no cards found for set "${s.id}"`);
    for (const r of rows) {
      const raw = r.name.trim();
      // Printed cards don't carry the number in "KIDNEY (3)" or "FEY (2)": show the
      // plain name, keep the numbered one as the rules key.
      const shown = raw.replace(/\s*\(\d+\)$/, '');
      const key = KEYS[`${s.id}:${raw.toLowerCase()}`] || (shown !== raw ? raw.toLowerCase() : null);
      out.push({ ...r, name: shown, set: s.id, ...(key ? { key } : {}) });
    }
  }
  return out;
}

/* ---- bundle ------------------------------------------------------------- */
const MODULES = ['engine/ages.js', 'engine/core.js', 'engine/effects.js', 'engine/overlush.js', 'engine/xshared.js', 'engine/xbolster.js', 'engine/xlegends.js', 'engine/ximaginary.js', 'engine/bots.js', 'mobile/motion.js', 'mobile/ui.js'];
// GSAP (standard no-charge licence, https://gsap.com/standard-license) is inlined so the game works offline.
const VENDOR = ['vendor/gsap.min.js', 'vendor/Flip.min.js'];

function build() {
  const bundle = [
    '<script>',
    `window.__DOOMLINGS_CARDS__ = ${JSON.stringify(cards())};`,
    '</script>',
    '<script>',
    // only in a real browser (the test harness's stand-in DOM can't host GSAP)
    ...VENDOR.map((m) => `if (typeof document !== "undefined" && typeof document.createElementNS === "function") {\n${read('src/' + m)}\n}`),
    '</script>',
    '<script>',
    ...MODULES.map((m) => `/* ---- ${m} ---- */\n${read('src/' + m)}`),
    '</script>',
    '',
  ].join('\n');
  return read('src/shell.html').replace('<!--BUNDLE-->\n', () => bundle);
}

if (require.main === module) {
  const html = build();
  const target = path.join(here, 'index.html');
  if (process.argv.includes('--check')) {
    if (fs.readFileSync(target, 'utf8') !== html) {
      console.error('games/doomlings/index.html is out of date — run: node games/doomlings/build.js');
      process.exit(1);
    }
    console.log('Doomlings: index.html is up to date with src/');
  } else {
    fs.writeFileSync(target, html);
    console.log(`games/doomlings/index.html written (${(html.length / 1024).toFixed(0)} KB)`);
  }
}

module.exports = { build, cards, SETS };
