// Can't Stop rules engine + bots. Pure JS, no DOM: the UI (src.html) and the tests (test.js) both use it.
//
// Eleven columns, 2–12, as tall as each total is likely (2 and 12: 3 spaces, 7: 13). On your turn roll four dice and
// split them into two pairs; advance a climber up the column of each pair's total. You have three climbers a turn.
// Keep rolling as long as you like, but if no pairing can move a climber you bust and lose this turn's progress.
// Stop to bank it: your markers move up to your climbers. Reach the top of a column to claim it; nobody else can
// use it again. First to claim three columns wins.
(function (root) {
'use strict';
const HEIGHT = { 2: 3, 3: 5, 4: 7, 5: 9, 6: 11, 7: 13, 8: 11, 9: 9, 10: 7, 11: 5, 12: 3 };
const COLS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const CLIMBERS = 3, TO_WIN = 3;

function newGame(players) {
  return {
    players: players.map(p => Object.assign({}, p, { pos: {}, won: [] })),
    claimed: {},          // column -> player index
    temp: {},             // this turn's climbers: column -> height reached
    dice: [1, 1, 1, 1], turn: 0, phase: 'roll', rolls: 0, busts: 0, over: false, winner: null, log: [],
  };
}
const base = (g, pi, c) => g.players[pi].pos[c] || 0;
const height = (g, c) => g.temp[c] != null ? g.temp[c] : base(g, g.turn, c);   // where the current player's climber is
const open = (g, c) => g.claimed[c] == null;
// Can the current player move up column c by `steps` given the climbers already out (`temp`)?
function canAdvance(g, temp, c, steps) {
  if (!open(g, c)) return false;
  const h = temp[c] != null ? temp[c] : base(g, g.turn, c);
  if (h + steps > HEIGHT[c]) return false;
  if (temp[c] == null && Object.keys(temp).length >= CLIMBERS) return false;
  return true;
}
// All the ways to use the current roll: [{cols: [a] | [a, b]}] (a pairing where only one total can move lists each alone)
function options(g, dice) {
  const d = dice || g.dice, out = [], seen = new Set();
  const add = cols => { const k = cols.slice().sort((a, b) => a - b).join('+'); if (!seen.has(k)) { seen.add(k); out.push({ cols }); } };
  for (const [a, b, c, e] of [[0, 1, 2, 3], [0, 2, 1, 3], [0, 3, 1, 2]]) {
    const s1 = d[a] + d[b], s2 = d[c] + d[e];
    const t = Object.assign({}, g.temp);
    const ok1 = canAdvance(g, t, s1, 1);
    let both = false;
    if (ok1) { const t2 = Object.assign({}, t); t2[s1] = (t2[s1] != null ? t2[s1] : base(g, g.turn, s1)) + 1; both = canAdvance(g, t2, s2, 1); }
    if (both) add([s1, s2]);
    else {
      if (ok1) add([s1]);
      if (canAdvance(g, t, s2, 1)) add([s2]);
    }
  }
  return out;
}
function roll(g, rng) {
  if (g.phase !== 'roll') throw new Error('not time to roll');
  const r = rng || Math.random;
  g.dice = [0, 0, 0, 0].map(() => 1 + Math.floor(r() * 6));
  g.rolls++;
  if (!options(g).length) { bust(g); return { bust: true }; }
  g.phase = 'choose';
  return { bust: false };
}
function choose(g, cols) {
  if (g.phase !== 'choose') throw new Error('not time to choose');
  const key = cols.slice().sort((a, b) => a - b).join('+');
  if (!options(g).some(o => o.cols.slice().sort((a, b) => a - b).join('+') === key)) throw new Error('not a legal choice');
  for (const c of cols) g.temp[c] = (g.temp[c] != null ? g.temp[c] : base(g, g.turn, c)) + 1;
  g.phase = 'decide';
  g.log.push({ pi: g.turn, cols });
}
function again(g) { if (g.phase !== 'decide') throw new Error('choose first'); g.phase = 'roll'; }
function bust(g) { g.log.push({ pi: g.turn, bust: true }); g.busts++; g.temp = {}; next(g); }
// Bank this turn's climbing. Returns the columns claimed.
function stop(g) {
  if (g.phase !== 'decide') throw new Error('choose first');
  const pi = g.turn, p = g.players[pi], won = [];
  for (const [cs, h] of Object.entries(g.temp)) {
    const c = +cs; p.pos[c] = h;
    if (h >= HEIGHT[c]) { g.claimed[c] = pi; p.won.push(c); won.push(c); g.players.forEach((q, i) => { if (i !== pi) delete q.pos[c]; }); }
  }
  g.temp = {};
  g.log.push({ pi, stop: true, won });
  if (p.won.length >= TO_WIN) { g.over = true; g.winner = pi; g.phase = 'over'; return won; }
  next(g);
  return won;
}
function next(g) { g.turn = (g.turn + 1) % g.players.length; g.phase = 'roll'; }
// Would stopping right now win the game?
const stopWins = g => g.players[g.turn].won.length + Object.entries(g.temp).filter(([c, h]) => h >= HEIGHT[c]).length >= TO_WIN;

// ---------------- bots ----------------
// "Rule of 28": every step a climber takes is worth more in the short columns (7 is 1 point, 2 and 12 are 6);
// placing a new climber costs double. Keep rolling until the turn's total passes a threshold.
const WEIGHT = { 2: 6, 3: 5, 4: 4, 5: 3, 6: 2, 7: 1, 8: 2, 9: 3, 10: 4, 11: 5, 12: 6 };
const LEVELS = { easy: { limit: 16, noise: 10, smart: 0 }, normal: { limit: 24, noise: 4, smart: 0.6 }, hard: { limit: 28, noise: 0, smart: 1 } };
const lv = p => LEVELS[p.level || p.skill] || LEVELS.normal;
// Chance that a roll of 4 dice can use at least one of the given columns (exact, by counting all 1296 rolls)
function hitChance(cols) {
  if (!cols.length) return 1;
  let hit = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) for (let d = 1; d <= 6; d++) {
    if (cols.includes(a + b) || cols.includes(c + d) || cols.includes(a + c) || cols.includes(b + d) || cols.includes(a + d) || cols.includes(b + c)) hit++;
  }
  return hit / 1296;
}
// Columns the current player could still use on the next roll
function liveCols(g) {
  const out = [];
  if (Object.keys(g.temp).length < CLIMBERS) return COLS.filter(c => open(g, c) && height(g, c) < HEIGHT[c]);
  for (const [cs, h] of Object.entries(g.temp)) if (h < HEIGHT[+cs] && open(g, +cs)) out.push(+cs);
  return out;
}
function botChoose(g, rng) {
  const r = rng || Math.random, p = g.players[g.turn], L = lv(p);
  let best = null, bv = -Infinity;
  for (const o of options(g)) {
    let v = 0;
    for (const c of o.cols) {
      const h = height(g, c);
      v += (1 / HEIGHT[c]) * 10;                              // progress as a share of the column
      if (g.temp[c] == null) v -= 1.2 * L.smart + 0.4;        // using up a climber
      if (h + 1 >= HEIGHT[c]) v += 3;                         // reaching the top
      // prefer columns other players are also close in (race) only a little; prefer columns near the middle for re-use
      v += (7 - Math.abs(7 - c)) * 0.08 * L.smart;
    }
    if (o.cols.length === 2) v += 0.8;
    v += (r() - 0.5) * L.noise * 0.3;
    if (v > bv) { bv = v; best = o; }
  }
  return best.cols;
}
// true = roll again, false = stop
function botAgain(g, rng) {
  const r = rng || Math.random, p = g.players[g.turn], L = lv(p);
  if (stopWins(g)) return false;
  if (Object.entries(g.temp).some(([c, h]) => h >= HEIGHT[c])) return false;   // just topped a column: bank it
  if (Object.keys(g.temp).length < CLIMBERS) return true;                    // never stop with a climber unused
  let risk = 0;
  for (const [cs, h] of Object.entries(g.temp)) { const c = +cs; risk += (h - base(g, g.turn, c)) * WEIGHT[c]; }
  risk += Object.keys(g.temp).length * 2 * 2;
  if (L.smart) {
    // exact odds of busting on the next roll, weighed against what's at stake
    const pBust = 1 - hitChance(liveCols(g));
    const stake = Object.entries(g.temp).reduce((a, [cs, h]) => a + (h - base(g, g.turn, +cs)) / HEIGHT[+cs], 0);
    const gain = (1 - pBust) * 0.14;
    const behind = Math.max(...g.players.map(q => q.won.length)) - p.won.length;
    if (L.smart >= 1) return gain * (1 + behind * 0.3) > pBust * stake;
    return risk + (r() - 0.5) * L.noise < L.limit + behind * 4 && pBust < 0.5;
  }
  return risk + (r() - 0.5) * L.noise < L.limit;
}

const api = { HEIGHT, COLS, CLIMBERS, TO_WIN, LEVELS, newGame, options, roll, choose, again, stop, height, base, open, stopWins, hitChance, liveCols, botChoose, botAgain };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.CS = api;
})(typeof window !== 'undefined' ? window : globalThis);
