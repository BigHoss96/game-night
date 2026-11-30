// Bananagrams rules + bots. Pure functions over a plain game object; no DOM.
// Tiles: { id, l: 'A'..'Z' }. 144 tiles. Each player builds their own crossword grid:
// grid = { "x,y": tile }. Everyone plays at once; the UI runs the clock and calls botAct when a bot is due.
// Words come from words.js (BG_WORDS etc.) via setWords().
(function (root) {
'use strict';
const DIST = { A: 13, B: 3, C: 3, D: 6, E: 18, F: 3, G: 4, H: 3, I: 12, J: 2, K: 2, L: 5, M: 3, N: 8, O: 11, P: 3, Q: 2, R: 9, S: 6, T: 9, U: 6, V: 3, W: 3, X: 2, Y: 3, Z: 2 };
// how awkward a letter is to place — bots try to unload these first and dump them when stuck
const HARD = { Q: 6, Z: 5, X: 5, J: 5, K: 3, V: 3, W: 2, Y: 2, F: 2, B: 2, H: 1, M: 1, P: 1, C: 1, G: 1 };
const LEVELS = ['easy', 'normal', 'hard'];

function makeTiles() { const t = []; let id = 0; for (const l in DIST) for (let k = 0; k < DIST[l]; k++) t.push({ id: id++, l }); return t; }
function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const startCount = n => n <= 4 ? 21 : n <= 6 ? 15 : 11;

// ---------- words ----------
let DICT = new Set();
const VOCAB = {};        // level -> { w: [words], m: Int32Array letter masks }
const maskOf = w => { let m = 0; for (let i = 0; i < w.length; i++) m |= 1 << (w.charCodeAt(i) - 65); return m; };
function vocab(list) { const w = list.filter(x => x.length >= 2), m = new Int32Array(w.length); w.forEach((x, i) => m[i] = maskOf(x)); return { w, m }; }
const split = s => (Array.isArray(s) ? s : String(s || '').split(' ')).map(x => x.toUpperCase()).filter(x => /^[A-Z]+$/.test(x));
function setWords(all, easy, normal) {
  const A = split(all); DICT = new Set(A);
  VOCAB.hard = vocab(A);
  VOCAB.normal = vocab(split(normal || all).filter(w => DICT.has(w)));
  VOCAB.easy = vocab(split(easy || normal || all).filter(w => DICT.has(w)));
}
const isWord = w => DICT.has(String(w).toUpperCase());

// ---------- grid helpers ----------
const key = (x, y) => x + ',' + y;
const parse = k => { const i = k.indexOf(','); return [+k.slice(0, i), +k.slice(i + 1)]; };
// every run of 2+ letters, across and down: [{ w, cells: ["x,y", ...], dir: 'H'|'V' }]
function words(grid) {
  const out = [];
  for (const k in grid) {
    const [x, y] = parse(k);
    for (const [dx, dy, dir] of [[1, 0, 'H'], [0, 1, 'V']]) {
      if (grid[key(x - dx, y - dy)] || !grid[key(x + dx, y + dy)]) continue;      // only start at the first letter of a run
      let w = '', cells = [], cx = x, cy = y;
      while (grid[key(cx, cy)]) { w += grid[key(cx, cy)].l; cells.push(key(cx, cy)); cx += dx; cy += dy; }
      out.push({ w, cells, dir });
    }
  }
  return out;
}
// groups of touching tiles; a finished grid is exactly one
function islands(grid) {
  const seen = new Set(), out = [];
  for (const k in grid) {
    if (seen.has(k)) continue;
    const grp = [], q = [k]; seen.add(k);
    while (q.length) {
      const c = q.pop(); grp.push(c); const [x, y] = parse(c);
      for (const n of [key(x + 1, y), key(x - 1, y), key(x, y + 1), key(x, y - 1)]) if (grid[n] && !seen.has(n)) { seen.add(n); q.push(n); }
    }
    out.push(grp);
  }
  return out;
}
// what Bananas checks: one connected grid, and (when strict) every word is in the dictionary
function checkGrid(grid, strict) {
  const n = Object.keys(grid).length, ws = words(grid), isl = islands(grid);
  const bad = strict === false ? [] : ws.filter(w => !DICT.has(w.w));
  const connected = isl.length === 1 && n >= 2;
  return { ok: connected && !bad.length, connected, islands: isl.length, words: ws, bad, tiles: n };
}

// ---------- game ----------
function newGame(players, opts, rng) {
  rng = rng || Math.random;
  const g = {
    players: players.map(p => ({ name: p.name, bot: !!p.bot, level: LEVELS.includes(p.level) ? p.level : 'normal', hand: [], grid: {}, out: false, nextAt: 0 })),
    opts: Object.assign({ strict: true, hints: false }, opts || {}),
    bunch: shuffle(makeTiles(), rng), clock: 0, over: false, winner: null, log: [], peels: 0,
  };
  const n = startCount(g.players.length);
  for (let k = 0; k < n; k++) g.players.forEach(p => p.hand.push(g.bunch.pop()));
  g.players.forEach(p => { if (p.bot) p.nextAt = firstDelay(p, rng); });
  return g;
}
function log(g, e) { e.t = Math.round(g.clock); g.log.push(e); if (g.log.length > 200) g.log.splice(0, g.log.length - 200); }
const active = g => g.players.filter(p => !p.out);
const placed = p => Object.keys(p.grid).length;
// Peel when your rack is empty and there are enough tiles for everyone; otherwise it's time for Bananas
const canPeel = (g, pi) => !g.over && !g.players[pi].out && !g.players[pi].hand.length && g.bunch.length >= active(g).length;
const canBananas = (g, pi) => !g.over && !g.players[pi].out && !g.players[pi].hand.length && g.bunch.length < active(g).length;
const canDump = (g, pi) => !g.over && !g.players[pi].out && g.bunch.length >= 3;

// everyone still in takes one tile. Returns { i: tile } for each player who drew.
function peel(g, pi) {
  if (!canPeel(g, pi)) return null;
  const drawn = {};
  g.players.forEach((p, i) => { if (!p.out) { const t = g.bunch.pop(); p.hand.push(t); drawn[i] = t; } });
  g.peels++; log(g, { a: 'peel', pi });
  return drawn;
}
// put one tile back (from the rack or the grid) and take three
function dump(g, pi, id, rng) {
  if (!canDump(g, pi)) return null;
  const p = g.players[pi];
  let t = null, hi = p.hand.findIndex(x => x.id === id);
  if (hi >= 0) t = p.hand.splice(hi, 1)[0];
  else { const k = Object.keys(p.grid).find(k => p.grid[k].id === id); if (k) { t = p.grid[k]; delete p.grid[k]; } }
  if (!t) return null;
  const got = [g.bunch.pop(), g.bunch.pop(), g.bunch.pop()];
  p.hand.push(...got);
  g.bunch.splice(Math.floor((rng || Math.random)() * (g.bunch.length + 1)), 0, t);
  log(g, { a: 'dump', pi, l: t.l });
  return { gave: t, got };
}
// call Bananas: a good grid wins; a rotten one puts that player out and their tiles go back in the bunch
function bananas(g, pi, rng) {
  if (!canBananas(g, pi)) return null;
  const p = g.players[pi], res = checkGrid(p.grid, g.opts.strict);
  log(g, { a: 'bananas', pi, ok: res.ok });
  if (res.ok) { g.over = true; g.winner = pi; return res; }
  p.out = true;
  const back = p.hand.splice(0).concat(Object.values(p.grid)); p.grid = {};
  p.rotten = res.bad.map(w => w.w);
  back.forEach(t => g.bunch.splice(Math.floor((rng || Math.random)() * (g.bunch.length + 1)), 0, t));
  const left = active(g);
  if (left.length === 1) { g.over = true; g.winner = g.players.indexOf(left[0]); res.lastStanding = true; }
  return res;
}
// standings when a game is ended early: fewest unplaced tiles first
function standings(g) {
  return g.players.map((p, i) => ({ i, name: p.name, left: p.out ? Infinity : p.hand.length, out: p.out, placed: placed(p) }))
    .sort((a, b) => (a.i === g.winner ? -1 : b.i === g.winner ? 1 : 0) || a.left - b.left || b.placed - a.placed);
}

// ---------- moving your own tiles (the human's rack and grid) ----------
function place(g, pi, id, x, y) {
  const p = g.players[pi], k = key(x, y), i = p.hand.findIndex(t => t.id === id);
  if (i < 0 || p.grid[k]) return false;
  p.grid[k] = p.hand.splice(i, 1)[0]; return true;
}
function unplace(g, pi, x, y) { const p = g.players[pi], k = key(x, y), t = p.grid[k]; if (!t) return null; delete p.grid[k]; p.hand.push(t); return t; }
// move a grid tile to another cell; swaps if that cell is taken
function moveCell(g, pi, a, b) {
  const p = g.players[pi], ka = key(a[0], a[1]), kb = key(b[0], b[1]);
  if (!p.grid[ka] || ka === kb) return false;
  const t = p.grid[kb]; p.grid[kb] = p.grid[ka]; if (t) p.grid[ka] = t; else delete p.grid[ka]; return true;
}
// a rack tile takes a grid tile's place; the grid tile goes back to the rack where the rack tile was
function swapIn(g, pi, id, x, y) {
  const p = g.players[pi], k = key(x, y), i = p.hand.findIndex(t => t.id === id);
  if (i < 0 || !p.grid[k]) return false;
  const old = p.grid[k]; p.grid[k] = p.hand[i]; p.hand[i] = old; return true;
}
function recall(g, pi) { const p = g.players[pi]; const ts = Object.keys(p.grid).map(k => p.grid[k]); p.grid = {}; p.hand.push(...ts); return ts.length; }

// ---------- bots ----------
// A bot only ever adds a word that crosses one letter already on its grid and touches nothing else,
// or adds a letter to either end of a word, so its grid is always valid.
const empty = (grid, x, y) => !grid[key(x, y)];
function fits(grid, w, i, ax, ay, dir) {
  const dx = dir === 'H' ? 1 : 0, dy = 1 - dx, sx = ax - i * dx, sy = ay - i * dy;
  if (!empty(grid, sx - dx, sy - dy) || !empty(grid, sx + w.length * dx, sy + w.length * dy)) return null;
  const cells = [];
  for (let k = 0; k < w.length; k++) {
    const x = sx + k * dx, y = sy + k * dy;
    if (k === i) continue;
    if (!empty(grid, x, y) || !empty(grid, x + dy, y + dx) || !empty(grid, x - dy, y - dx)) return null;
    cells.push({ x, y, l: w[k] });
  }
  return cells;
}
const pop = m => { let c = 0; while (m) { m &= m - 1; c++; } return c; };
const hardScore = s => { let v = 0; for (let i = 0; i < s.length; i++) v += HARD[s[i]] || 0; return v; };

// best next word for this grid + hand: { word, cells:[{x,y,l}] } or null
function bestMove(grid, hand, level, rng, extra) {
  const V = VOCAB[level] || VOCAB.normal; if (!V || !V.w.length) return null;
  const cnt = new Int8Array(26); let hmask = 0;
  hand.forEach(t => { const c = t.l.charCodeAt(0) - 65; cnt[c]++; hmask |= 1 << c; });
  const keys = Object.keys(grid), first = !keys.length;
  // anchors: letters on the grid a new word could cross (nothing beside them in that direction)
  const anchors = {}; let amask = 0;
  if (!first) for (const k of keys) {
    const [x, y] = parse(k), l = grid[k].l;
    const H = empty(grid, x - 1, y) && empty(grid, x + 1, y), Vv = empty(grid, x, y - 1) && empty(grid, x, y + 1);
    if (!H && !Vv) continue;
    (anchors[l] = anchors[l] || []).push({ x, y, H, V: Vv }); amask |= 1 << (l.charCodeAt(0) - 65);
  }
  const maxLen = hand.length + (first ? 0 : 1), cands = [];
  const jitter = (level === 'hard' ? 0.3 : level === 'normal' ? 2 : 5) + (extra || 0);
  for (let i = 0; i < V.w.length; i++) {
    const w = V.w[i]; if (w.length > maxLen) continue;
    const miss = V.m[i] & ~hmask;
    if (miss && (first || pop(miss) > 1 || !(miss & amask))) continue;
    // exact count check: how many letters must come from the grid
    let need = -1, short = 0;
    for (let j = 0; j < w.length; j++) { const c = w.charCodeAt(j) - 65; if (--cnt[c] < 0) { short++; need = c; } }
    for (let j = 0; j < w.length; j++) cnt[w.charCodeAt(j) - 65]++;
    if (short > (first ? 0 : 1)) continue;
    if (short === 1 && !(amask & (1 << need))) continue;
    if (first && w.length < 2) continue;
    const used = first ? w.length : w.length - 1;
    cands.push({ w, need: short ? String.fromCharCode(65 + need) : null, s: used + hardScore(w) * 0.6 + rng() * jitter });
  }
  cands.sort((a, b) => b.s - a.s);
  if (first) {
    const c = cands[0]; if (!c) return null;
    return { word: c.w, cells: Array.from(c.w, (l, k) => ({ x: k, y: 0, l })) };
  }
  const tryOne = c => {
    for (let i = 0; i < c.w.length; i++) {
      const l = c.w[i]; if (c.need ? l !== c.need : !anchors[l]) continue;
      for (const a of anchors[l] || []) for (const d of ['H', 'V']) {
        if (!a[d]) continue;
        const cells = fits(grid, c.w, i, a.x, a.y, d);
        if (cells) return { word: c.w, cells };
      }
    }
    return null;
  };
  for (let k = 0; k < cands.length && k < 600; k++) { const m = tryOne(cands[k]); if (m) return m; }
  // hooks: one letter on either end of a word already down (CAT → CATS)
  const ok = level === 'hard' ? DICT : (V.set = V.set || new Set(V.w));
  const letters = [...new Set(hand.map(t => t.l))].sort((a, b) => (HARD[b] || 0) - (HARD[a] || 0));
  for (const wd of words(grid)) {
    const [x0, y0] = parse(wd.cells[0]), [x1, y1] = parse(wd.cells[wd.cells.length - 1]);
    const dx = wd.dir === 'H' ? 1 : 0, dy = 1 - dx;
    for (const l of letters) for (const [nw, x, y, bx, by] of [[wd.w + l, x1 + dx, y1 + dy, x1 + 2 * dx, y1 + 2 * dy], [l + wd.w, x0 - dx, y0 - dy, x0 - 2 * dx, y0 - 2 * dy]]) {
      if (!ok.has(nw) || !empty(grid, x, y) || !empty(grid, bx, by) || !empty(grid, x + dy, y + dx) || !empty(grid, x - dy, y - dx)) continue;
      return { word: nw, cells: [{ x, y, l }], hook: true };
    }
  }
  return null;
}
function apply(p, move) {
  for (const c of move.cells) { const i = p.hand.findIndex(t => t.l === c.l); p.grid[key(c.x, c.y)] = p.hand.splice(i, 1)[0]; }
}
// start over from every tile the bot has; keep the attempt that leaves the fewest in hand
function rebuild(p, rng, tries) {
  const all = p.hand.concat(Object.values(p.grid));
  let best = null;
  for (let t = 0; t < (tries || 3); t++) {
    const q = { hand: shuffle(all.slice(), rng), grid: {} };
    for (let guard = 0; guard < 40; guard++) { const m = bestMove(q.grid, q.hand, p.level, rng, t * 3); if (!m) break; apply(q, m); }
    if (!best || q.hand.length < best.hand.length) best = q;
    if (!best.hand.length) break;
  }
  return best;
}
const worstTile = hand => hand.slice().sort((a, b) => (HARD[b.l] || 0) - (HARD[a.l] || 0) || (DIST[a.l] - DIST[b.l]))[0];

// One bot action, applied to g. A bot first spots its next word ('think'), then lays it when the thinking
// time is up, so words land at a human-ish pace. Returns what happened:
// { a: 'think' } | { a: 'place', word, cells } | { a: 'rebuild' } | { a: 'dump', gave, got } | { a: 'peel', drawn } | { a: 'bananas', res } | { a: 'wait' }
function botAct(g, pi, rng) {
  rng = rng || Math.random;
  const p = g.players[pi];
  if (g.over || p.out) return { a: 'wait' };
  let ev;
  if (p.plan) {
    const plan = p.plan; p.plan = null;
    if (plan.rebuild) {
      // only if the tiles still match (a peel can add tiles; those just stay in hand)
      const ids = new Set(p.hand.concat(Object.values(p.grid)).map(t => t.id));
      if (plan.ids.every(id => ids.has(id))) {
        const extra = p.hand.filter(t => !plan.ids.includes(t.id));
        const all = Object.fromEntries(p.hand.concat(Object.values(p.grid)).map(t => [t.id, t]));
        p.grid = Object.fromEntries(Object.entries(plan.grid).map(([k, id]) => [k, all[id]]));
        p.hand = plan.hand.map(id => all[id]).concat(extra);
        ev = { a: 'rebuild' };
      } else ev = { a: 'wait' };
    } else if (plan.cells.every(c => empty(p.grid, c.x, c.y)) && canPay(p.hand, plan.cells)) { apply(p, plan); ev = { a: 'place', word: plan.word, cells: plan.cells }; }
    else ev = { a: 'wait' };
    p.nextAt = g.clock + 150;        // look for the next word right away
    return ev;
  }
  if (!p.hand.length) {
    if (canBananas(g, pi)) ev = { a: 'bananas', res: bananas(g, pi, rng) };
    else if (canPeel(g, pi)) ev = { a: 'peel', drawn: peel(g, pi) };
    else ev = { a: 'wait' };
  } else {
    const m = bestMove(p.grid, p.hand, p.level, rng);
    if (m) { p.plan = m; ev = { a: 'think', cells: m.cells }; }
    else {
      p.stuck = (p.stuck || 0) + 1;
      const r = rebuild(p, rng, 2 + Math.min(4, p.stuck));
      if (r && r.hand.length < p.hand.length) {
        p.plan = { rebuild: true, ids: p.hand.concat(Object.values(p.grid)).map(t => t.id), hand: r.hand.map(t => t.id), grid: Object.fromEntries(Object.entries(r.grid).map(([k, t]) => [k, t.id])) };
        ev = { a: 'think', rebuild: true };
      } else if (canDump(g, pi)) ev = Object.assign({ a: 'dump' }, dump(g, pi, worstTile(p.hand).id, rng));
      else ev = { a: 'wait' };
    }
    if (ev.a !== 'wait') p.stuck = 0;
  }
  p.nextAt = g.clock + botDelay(p, ev, rng);
  return ev;
}
function canPay(hand, cells) { const c = {}; hand.forEach(t => c[t.l] = (c[t.l] || 0) + 1); return cells.every(x => c[x.l]-- > 0); }
// how long a bot "thinks" before its next action (ms of game clock): a pause to spot each word, plus time per tile laid.
// Tuned so a normal bot clears its opening 21 tiles in about two minutes, like a steady casual player.
const PACE = { easy: { word: 9500, tile: 6500 }, normal: { word: 6000, tile: 4300 }, hard: { word: 3600, tile: 2600 } };
function botDelay(p, ev, rng) {
  const P = PACE[p.level] || PACE.normal, j = 0.8 + rng() * 0.4;
  if (ev.a === 'think') return ev.rebuild ? P.word * 3 * j : (P.word + ev.cells.length * P.tile) * j;
  if (ev.a === 'peel') return P.word * 0.4 * j;      // grabbing the new tile
  if (ev.a === 'dump') return P.word * 0.8 * j;
  if (ev.a === 'bananas') return P.word;
  return P.word * 0.5 * j;                           // waiting for a peel or a better hand
}
const firstDelay = (p, rng) => (PACE[p.level] || PACE.normal).word * (0.4 + rng() * 0.4);   // turning the tiles over
// the bot whose turn to act has come, if any
function dueBot(g) {
  let best = -1;
  g.players.forEach((p, i) => { if (p.bot && !p.out && p.nextAt <= g.clock && (best < 0 || p.nextAt < g.players[best].nextAt)) best = i; });
  return best;
}

const api = { DIST, HARD, makeTiles, startCount, setWords, isWord, key, parse, words, islands, checkGrid, newGame, active, placed,
  canPeel, canBananas, canDump, peel, dump, bananas, standings, place, unplace, moveCell, swapIn, recall,
  bestMove, rebuild, botAct, botDelay, dueBot, fits, PACE };
if (typeof module !== 'undefined') module.exports = api; else root.BG = api;
})(this);
