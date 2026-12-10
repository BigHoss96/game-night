// Azul rules engine + bots. Pure JS, no DOM: the UI (src.html) and the tests (test.js) both use it.
//
// 100 tiles, 20 of each of 5 colours. Each round, factories (5/7/9 for 2/3/4 players) get 4 tiles each.
// On your turn take every tile of one colour from one factory (the rest slide to the centre) or from the
// centre (the first to take from the centre also takes the first-player marker, which goes on the floor).
// Put them in one pattern line (row r holds r+1 tiles, one colour, not a colour already on that wall row);
// extras fall to the floor. When the table is empty, every full line moves one tile to the wall and scores
// for the tiles it touches in a line across and down. Floor tiles cost 1,1,2,2,2,3,3. The game ends after
// the round in which someone fills a wall row: +2 per full row, +7 per full column, +10 per colour done.
(function (root) {
'use strict';
const COLORS = ['blue', 'yellow', 'red', 'black', 'white'];   // index = colour id
const FLOOR = [1, 1, 2, 2, 2, 3, 3];
const FIRST = 'F';                                              // the first-player marker on a floor
const FACTORIES = { 2: 5, 3: 7, 4: 9 };
const wallCol = (color, row) => (color + row) % 5;              // where a colour sits on a wall row
const wallColor = (row, col) => (col - row + 5) % 5;

function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor((rng || Math.random)() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function newGame(players, rng) {
  const bag = shuffle([].concat(...COLORS.map((_, c) => Array(20).fill(c))), rng);
  const g = {
    players: players.map(p => Object.assign({}, p, { lines: [0, 1, 2, 3, 4].map(() => ({ c: -1, n: 0 })), wall: [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0, 0]), floor: [], score: 0, bonus: null })),
    factories: [], center: [], centerFirst: true, bag, lid: [], turn: 0, startNext: 0, round: 0, over: false, log: [], lastRound: null,
  };
  refill(g, rng);
  return g;
}
function draw(g, rng) {
  if (!g.bag.length) { g.bag = shuffle(g.lid, rng); g.lid = []; }
  return g.bag.length ? g.bag.pop() : null;
}
function refill(g, rng) {
  const nf = FACTORIES[g.players.length] || 5;
  g.factories = Array.from({ length: nf }, () => { const f = []; for (let k = 0; k < 4; k++) { const t = draw(g, rng); if (t != null) f.push(t); } return f; });
  g.center = []; g.centerFirst = true; g.round++;
}
const tableEmpty = g => g.factories.every(f => !f.length) && !g.center.length;
// Can player p put colour c in pattern line r?
function canLine(p, c, r) {
  const L = p.lines[r];
  return (L.c === -1 || L.c === c) && L.n < r + 1 && !p.wall[r][wallCol(c, r)];
}
// Every legal move for the player to move: {src: factory index | 'c', color, line: 0..4 | -1 (floor), n}
function moves(g) {
  const p = g.players[g.turn], out = [];
  const srcs = g.factories.map((f, i) => [i, f]).concat([['c', g.center]]);
  for (const [src, tiles] of srcs) {
    const seen = new Set();
    for (const c of tiles) {
      if (seen.has(c)) continue; seen.add(c);
      const n = tiles.filter(t => t === c).length;
      for (let r = 0; r < 5; r++) if (canLine(p, c, r)) out.push({ src, color: c, line: r, n });
      out.push({ src, color: c, line: -1, n });
    }
  }
  return out;
}
function addFloor(g, p, t) { if (p.floor.length < 7) p.floor.push(t); else if (t !== FIRST) g.lid.push(t); }
// Make a move for the player to move. Returns {placed, toFloor, first, roundOver}.
// opts.hold: when the table empties, leave the wall tiling for the caller (sets g.pendingEnd; call endRound)
function take(g, m, rng, opts) {
  if (g.over) throw new Error('game over');
  const pi = g.turn, p = g.players[pi];
  const pool = m.src === 'c' ? g.center : g.factories[m.src];
  if (!pool || !pool.includes(m.color)) throw new Error('no such tiles');
  if (m.line >= 0 && !canLine(p, m.color, m.line)) throw new Error('illegal line');
  const got = pool.filter(t => t === m.color), rest = pool.filter(t => t !== m.color);
  let first = false;
  if (m.src === 'c') { g.center = rest; if (g.centerFirst) { g.centerFirst = false; first = true; g.startNext = pi; addFloor(g, p, FIRST); } }
  else { g.factories[m.src] = []; g.center = g.center.concat(rest); }
  let placed = 0, toFloor = 0;
  if (m.line >= 0) {
    const L = p.lines[m.line], room = m.line + 1 - L.n;
    placed = Math.min(room, got.length); L.c = m.color; L.n += placed;
  }
  for (let k = placed; k < got.length; k++) { addFloor(g, p, m.color); toFloor++; }
  g.log.push({ pi, src: m.src, color: m.color, line: m.line, n: got.length, placed, toFloor, first });
  let roundOver = false;
  if (tableEmpty(g)) { roundOver = true; if (opts && opts.hold) g.pendingEnd = true; else endRound(g, rng); }
  else g.turn = (g.turn + 1) % g.players.length;
  return { placed, toFloor, first, roundOver, n: got.length };
}
// Points for a tile just placed at (r, c) on a wall
function placeScore(wall, r, c) {
  let h = 1, v = 1;
  for (let k = c - 1; k >= 0 && wall[r][k]; k--) h++;
  for (let k = c + 1; k < 5 && wall[r][k]; k++) h++;
  for (let k = r - 1; k >= 0 && wall[k][c]; k--) v++;
  for (let k = r + 1; k < 5 && wall[k][c]; k++) v++;
  return h > 1 && v > 1 ? h + v : h > 1 ? h : v;
}
const floorPenalty = n => FLOOR.slice(0, Math.min(7, n)).reduce((a, b) => a + b, 0);
// Wall tiling for every player. Fills g.lastRound with what happened (for the UI).
function endRound(g, rng) {
  g.pendingEnd = false;
  const report = g.players.map(() => ({ tiles: [], floor: 0 }));
  g.players.forEach((p, pi) => {
    for (let r = 0; r < 5; r++) {
      const L = p.lines[r];
      if (L.n === r + 1) {
        const c = wallCol(L.c, r);
        p.wall[r][c] = 1;
        const pts = placeScore(p.wall, r, c);
        p.score += pts;
        report[pi].tiles.push({ r, c, color: L.c, pts });
        for (let k = 0; k < r; k++) g.lid.push(L.c);
        p.lines[r] = { c: -1, n: 0 };
      }
    }
    const pen = floorPenalty(p.floor.length);
    report[pi].floor = Math.min(pen, p.score);
    p.score = Math.max(0, p.score - pen);
    p.floor.forEach(t => { if (t !== FIRST) g.lid.push(t); });
    p.floor = [];
  });
  g.lastRound = { round: g.round, report };
  if (g.players.some(p => p.wall.some(row => row.every(Boolean)))) { endGame(g); return; }
  g.turn = g.startNext;
  refill(g, rng);
}
function bonuses(p) {
  const rows = p.wall.filter(row => row.every(Boolean)).length;
  let cols = 0, colors = 0;
  for (let c = 0; c < 5; c++) if (p.wall.every(row => row[c])) cols++;
  for (let col = 0; col < 5; col++) if ([0, 1, 2, 3, 4].every(r => p.wall[r][wallCol(col, r)])) colors++;
  return { rows, cols, colors, pts: rows * 2 + cols * 7 + colors * 10 };
}
function endGame(g) {
  g.players.forEach(p => { p.bonus = bonuses(p); p.score += p.bonus.pts; });
  g.over = true;
}
// Winners: highest score; ties broken by most complete rows; still tied = shared
function winners(g) {
  const key = p => p.score * 10 + bonuses(p).rows;
  const top = Math.max(...g.players.map(key));
  return g.players.map((p, i) => key(p) === top ? i : -1).filter(i => i >= 0);
}
const tileCount = g => g.bag.length + g.lid.length + g.center.length + g.factories.reduce((a, f) => a + f.length, 0) +
  g.players.reduce((a, p) => a + p.lines.reduce((b, L) => b + L.n, 0) + p.floor.filter(t => t !== FIRST).length + p.wall.reduce((b, row) => b + row.reduce((x, y) => x + y, 0), 0), 0);

// ---------------- bots ----------------
const LEVELS = { easy: { noise: 6, look: 0 }, normal: { noise: 0.8, look: 0 }, hard: { noise: 0, look: 1 } };   // look: tuned by self-play (2p: beats Normal ~68%)
const LOOK_BY_N = { 2: 1, 3: 0.6, 4: 0.45 };
const lvOf = p => LEVELS[p.level || p.skill] || LEVELS.normal;
// How good is move m for the player to move, judged right now (no lookahead)
function judge(g, m) {
  const p = g.players[g.turn];
  const pool = m.src === 'c' ? g.center : g.factories[m.src];
  const n = pool.filter(t => t === m.color).length;
  let v = 0, over = n;
  const takesFirst = m.src === 'c' && g.centerFirst;
  if (m.line >= 0) {
    const r = m.line, L = p.lines[r], cap = r + 1, room = cap - L.n, put = Math.min(room, n);
    over = n - put;
    const col = wallCol(m.color, r);
    const wall = p.wall.map(row => row.slice()); wall[r][col] = 1;
    const pts = placeScore(wall, r, col);
    // end-game bonus progress for this spot (row +2, column +7, colour +10)
    const rowHave = p.wall[r].filter(Boolean).length, colHave = p.wall.filter(row => row[col]).length;
    const colorHave = [0, 1, 2, 3, 4].filter(k => p.wall[k][wallCol(m.color, k)]).length;
    const bonusish = 0.35 * (rowHave + 1) / 5 * 2 + 0.5 * (colHave + 1) / 5 * 7 + 0.4 * (colorHave + 1) / 5 * 10;
    if (L.n + put === cap) v += pts + bonusish * 0.6 + 0.6;
    else {
      // unfinished: worth part of its value, if the colour can still come back this round
      const need = cap - L.n - put;
      const left = g.factories.reduce((a, f) => a + f.filter(t => t === m.color).length, 0) + g.center.filter(t => t === m.color).length - n;
      const chance = left >= need ? Math.min(1, 0.35 + left / (need * 4)) : 0.12;   // otherwise it waits for next round
      v += (pts + bonusish * 0.6) * (put / cap) * chance * 0.9 - 0.15 * (cap - L.n - put);
    }
    if (r >= 3 && L.n === 0 && put <= 1) v -= 0.8;                 // one tile in a long line ties it up
  }
  const fl = p.floor.length + (takesFirst ? 1 : 0);
  v -= floorPenalty(fl + over) - floorPenalty(p.floor.length);
  if (takesFirst) v += 0.6;                                         // going first next round is worth a little
  return v;
}
function clone(g) { return JSON.parse(JSON.stringify(g)); }
function botMove(g, rng) {
  const r = rng || Math.random, p = g.players[g.turn], L = lvOf(p);
  const ms = moves(g);
  let best = null, bv = -Infinity;
  const scored = ms.map(m => ({ m, v: judge(g, m) + (r() - 0.5) * L.noise }));
  if (L.look) {
    // look one move ahead: what's the best thing the next player could do after this?
    scored.sort((a, b) => b.v - a.v);
    for (const s of scored.slice(0, 14)) {
      const h = clone(g); take(h, s.m, () => 0.5);
      if (h.over || h.round !== g.round) continue;
      const opp = moves(h).reduce((mx, m2) => Math.max(mx, judge(h, m2)), -99);
      s.v -= L.look * LOOK_BY_N[g.players.length] * Math.max(0, opp) * 0.5;   // denying the next player matters most head to head
    }
  }
  for (const s of scored) if (s.v > bv) { bv = s.v; best = s.m; }
  return best;
}

const api = { endRound, COLORS, FLOOR, FIRST, FACTORIES, LEVELS, wallCol, wallColor, newGame, moves, canLine, take, placeScore, floorPenalty, bonuses, winners, tileCount, botMove, judge };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.AZ = api;
})(typeof window !== 'undefined' ? window : globalThis);
