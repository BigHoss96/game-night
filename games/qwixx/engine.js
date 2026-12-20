// Qwixx rules engine + bots. Pure JS, no DOM: the UI (src.html) and the tests (test.js) both use it.
//
// Each player's sheet has four rows. Red and yellow run 2→12, green and blue run 12→2.
// Every roll: 1) everyone may cross off the sum of the two white dice in any one row;
//             2) the roller may also cross off one white die + one coloured die in that colour's row.
// Crosses go left to right only (skipped boxes are gone). The last box needs 5 crosses already in the row,
// and crossing it locks the row for everyone (and earns a bonus cross). A roller who crosses nothing takes
// a penalty (−5). The game ends at the end of the roll in which a 4th penalty or a 2nd lock happens.
(function (root) {
'use strict';
const ROWS = ['red', 'yellow', 'green', 'blue'];
const NUMS = { red: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], yellow: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  green: [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2], blue: [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2] };
const LAST = 10, NEED_TO_LOCK = 5, MAX_PEN = 4, PEN_PTS = 5, LOCKS_TO_END = 2;
const tri = n => n * (n + 1) / 2;

function newGame(players, rng) {
  return {
    players: players.map(p => Object.assign({}, p, { rows: { red: [], yellow: [], green: [], blue: [] }, locked: [], pen: 0 })),
    turn: 0, rolls: 0,              // rolls: how many rolls have been made (for stats)
    dice: { w1: 1, w2: 1, red: 1, yellow: 1, green: 1, blue: 1 },
    closed: [],                     // rows locked so far (their dice are out of the game)
    phase: 'roll',                  // 'roll' → 'white' → 'color' → (next turn) 'roll'; 'over' at the end
    acted: [],                      // players who already made their white-sum choice this roll
    marked: false,                  // did the roller cross anything this roll?
    pendingLocks: [],               // rows locked during the white step (closed when the step ends)
    rollerWhite: null,              // the roller's white cross this roll {row, n} (so they can undo it)
    stepLocks: [],                  // rows the white step closed this roll (reopened if that cross is undone)
    passed: [],                     // players who passed on the white sum this roll
    offer: [],                      // players being offered a late lock right now (someone locked a row they could lock too)
    offered: [],                    // players already given that late chance this roll
    over: false, log: [],
  };
}
const rnd = rng => Math.floor((rng || Math.random)() * 6) + 1;
function roll(g, rng) {
  for (const k of ['w1', 'w2'].concat(ROWS)) g.dice[k] = g.closed.includes(k) ? 0 : rnd(rng);
  g.rolls++; g.phase = 'white'; g.acted = []; g.marked = false; g.pendingLocks = []; g.rollerWhite = null; g.stepLocks = [];
  g.passed = []; g.offer = []; g.offered = [];
  return g.dice;
}
const lastIdx = (p, row) => p.rows[row].length ? p.rows[row][p.rows[row].length - 1] : -1;
const idxOf = (row, n) => NUMS[row].indexOf(n);
// Can player p cross the number n in this row right now? (ignores whose turn / which step)
function canMark(g, p, row, n) {
  if (g.closed.includes(row)) return false;
  const i = idxOf(row, n);
  if (i < 0 || i <= lastIdx(p, row)) return false;
  if (i === LAST && p.rows[row].length < NEED_TO_LOCK) return false;
  return true;
}
const whiteSum = g => g.dice.w1 + g.dice.w2;
// Legal white-step crosses for a player: [{row, n}]
function whiteOptions(g, pi) {
  const p = g.players[pi], s = whiteSum(g);
  return ROWS.filter(r => canMark(g, p, r, s)).map(row => ({ row, n: s }));
}
// Legal colour-step crosses for the roller: [{row, n, w}] (w = which white die)
function colorOptions(g) {
  const p = g.players[g.turn], out = [], seen = {};
  for (const row of ROWS) {
    if (g.closed.includes(row)) continue;
    for (const w of ['w1', 'w2']) {
      const n = g.dice[w] + g.dice[row];
      if (!seen[row + n] && canMark(g, p, row, n)) { seen[row + n] = 1; out.push({ row, n, w }); }
    }
  }
  return out;
}
function cross(g, pi, row, n) {
  const p = g.players[pi], i = idxOf(row, n);
  p.rows[row].push(i);
  if (i === LAST) { p.locked.push(row); return true; }
  return false;
}
// Late lock (#61): white choices are made at the same time in the real game, so if someone locks a row with
// the white sum, a player who passed (and could lock that row too) gets a second chance to lock it as well.
function lateOptions(g, pi) {
  return whiteOptions(g, pi).filter(o => (g.pendingLocks || []).includes(o.row) && idxOf(o.row, o.n) === LAST);
}
const lateFor = g => g.players.map((_, i) => i).filter(i => (g.passed || []).includes(i) && !(g.offered || []).includes(i) && lateOptions(g, i).length);
const isOffered = (g, pi) => g.phase === 'white' && (g.offer || []).includes(pi);
function whiteCross(g, pi, row) {
  if (cross(g, pi, row, whiteSum(g)) && !g.pendingLocks.includes(row)) g.pendingLocks.push(row);
  if (pi === g.turn) { g.marked = true; g.rollerWhite = { row, n: whiteSum(g) }; }
  g.log.push({ pi, step: 'white', row, n: whiteSum(g) });
}
// White step: player pi crosses {row} (or passes with null). Every player gets one choice per roll, plus a
// late chance to lock a row someone else just locked if they passed (see lateOptions).
function white(g, pi, choice) {
  if (g.phase !== 'white') throw new Error('not the white step');
  g.passed = g.passed || []; g.offer = g.offer || []; g.offered = g.offered || [];
  if (g.offer.includes(pi)) {
    if (choice) {
      if (!lateOptions(g, pi).some(o => o.row === choice.row)) throw new Error('illegal late lock');
      whiteCross(g, pi, choice.row);
      g.passed = g.passed.filter(x => x !== pi);
    }
    g.offer = g.offer.filter(x => x !== pi);
    if (!g.offer.length) closeWhite(g);
    return;
  }
  if (g.acted.includes(pi)) throw new Error('already chose');
  if (choice) {
    if (!whiteOptions(g, pi).some(o => o.row === choice.row)) throw new Error('illegal white cross');
    whiteCross(g, pi, choice.row);
  } else if (!g.passed.includes(pi)) g.passed.push(pi);
  g.acted.push(pi);
  if (g.acted.length === g.players.length) {
    const late = lateFor(g);
    if (late.length) { g.offer = late; g.offered = g.offered.concat(late); return; }
    closeWhite(g);
  }
}
function closeWhite(g) {
  // rows locked in the white step close now (everyone could still use them during that step)
  g.stepLocks = g.pendingLocks.filter(r => !g.closed.includes(r));
  g.pendingLocks.forEach(r => { if (!g.closed.includes(r)) g.closed.push(r); });
  g.pendingLocks = [];
  if (endNow(g)) return finish(g);
  g.phase = 'color';
}
// Undo (roller only, during their colour step): take back the roller's white cross and ask the white step
// again. Everyone else's white choices stand. Rows that step locked go back to "locked this step", so the
// roller can still use them, and close again once the roller re-chooses.
function canUndoWhite(g) { return g.phase === 'color' && !!g.rollerWhite; }
function undoWhite(g) {
  if (!canUndoWhite(g)) throw new Error('nothing to undo');
  const pi = g.turn, p = g.players[pi], { row, n } = g.rollerWhite, i = idxOf(row, n);
  if (lastIdx(p, row) !== i) throw new Error('nothing to undo');
  p.rows[row].pop();
  if (i === LAST) p.locked = p.locked.filter(r => r !== row);
  const reopen = g.stepLocks || [];
  g.closed = g.closed.filter(r => !reopen.includes(r));
  g.pendingLocks = reopen.filter(r => g.players.some(q => q.locked.includes(r)));   // still locked by someone else
  for (let k = g.log.length - 1; k >= 0; k--) if (g.log[k].pi === pi && g.log[k].step === 'white') { g.log.splice(k, 1); break; }
  g.acted = g.acted.filter(x => x !== pi);
  g.marked = false; g.rollerWhite = null; g.stepLocks = []; g.phase = 'white';
}
// Colour step (roller only): choice {row, n} or null. Then the turn ends.
function color(g, choice) {
  if (g.phase !== 'color') throw new Error('not the colour step');
  const pi = g.turn;
  if (choice) {
    if (!colorOptions(g).some(o => o.row === choice.row && o.n === choice.n)) throw new Error('illegal colour cross');
    if (cross(g, pi, choice.row, choice.n)) g.closed.push(choice.row);
    g.marked = true;
    g.log.push({ pi, step: 'color', row: choice.row, n: choice.n });
  }
  let penalty = false;
  if (!g.marked) { g.players[pi].pen++; penalty = true; g.log.push({ pi, step: 'penalty' }); }
  if (endNow(g)) { finish(g); return { penalty }; }
  g.turn = (g.turn + 1) % g.players.length;
  g.phase = 'roll';
  return { penalty };
}
const endNow = g => g.closed.length >= LOCKS_TO_END || g.players.some(p => p.pen >= MAX_PEN);
function finish(g) { g.phase = 'over'; g.over = true; }

function rowCount(p, row) { return p.rows[row].length + (p.locked.includes(row) ? 1 : 0); }
function score(p) {
  const rows = {}; let total = 0;
  for (const r of ROWS) { rows[r] = tri(rowCount(p, r)); total += rows[r]; }
  const pen = p.pen * PEN_PTS;
  return { rows, pen, total: total - pen };
}
function winners(g) {
  const t = g.players.map(p => score(p).total), top = Math.max(...t);
  return t.map((v, i) => v === top ? i : -1).filter(i => i >= 0);
}

// ---------------- bots ----------------
// A cross is judged by how many boxes it throws away. Crosses near the far end of a row are worth more
// (each one scores more), and locking a row you lead in is great. Each level has its own tolerance.
const LEVELS = {
  easy: { skipWhite: 1, skipColor: 2, noise: 1.2, lockGreed: 0.3, wT: 0.5, cT: 0.6, skipK: 1.2 },
  normal: { skipWhite: 1, skipColor: 3, noise: 0.4, lockGreed: 0.8, wT: 0.15, cT: 0, skipK: 0.85 },
  hard: { skipWhite: 2, skipColor: 4, noise: 0, lockGreed: 1, wT: -0.3, cT: -0.4, skipK: 0.7 },   // tuned by self-play
};
const lv = p => LEVELS[p.level || p.skill] || LEVELS.normal;
// Value of crossing box i in row for player p (higher is better; < 0 means "rather not")
function value(g, p, row, i, o) {
  const L = lv(p), last = lastIdx(p, row), skip = i - last - 1, have = p.rows[row].length;
  const left = LAST - i;                                     // boxes still available after this one
  let v = 1 + have * 0.12;                                   // later crosses in a row score more
  // cost of skipped boxes: harsher early in the game and in rows with lots left
  const late = Math.min(1, g.rolls / (g.players.length * 9 + 8));
  v -= skip * (1.05 - 0.45 * late) * L.skipK;
  // middle numbers (6–8) come up a lot, so skipping past them hurts more than skipping 2/3/11/12
  for (let k = last + 1; k < i; k++) { const num = NUMS[row][k]; if (num >= 5 && num <= 9) v -= 0.25; }
  if (i === LAST) {                                          // locking
    const mine = rowCount(p, row) + 2;
    const others = Math.max(0, ...g.players.filter(q => q !== p).map(q => rowCount(q, row)));
    v += L.lockGreed * (1.5 + (mine - others) * 0.35);
    const lead = score(p).total - Math.max(...g.players.filter(q => q !== p).map(q => score(q).total), -999);
    if (g.closed.length + (o && o.pendingLock ? 1 : 0) >= 1 && lead > 0) v += 3 * L.lockGreed;   // closing the 2nd row while ahead wins
  }
  if (left <= 1 && i !== LAST && have + 1 < NEED_TO_LOCK) v -= 0.6;    // reaching 11/3 without enough crosses to lock
  return v;
}
// Bot's white-step choice for player pi: {row} or null
function botWhite(g, pi, rng) {
  const p = g.players[pi], L = lv(p), r = rng || Math.random;
  const isRoller = pi === g.turn;
  let best = null, bv = -Infinity;
  for (const o of isOffered(g, pi) ? lateOptions(g, pi) : whiteOptions(g, pi)) {
    const i = idxOf(o.row, o.n), skip = i - lastIdx(p, o.row) - 1;
    let v = value(g, p, o.row, i) + (r() - 0.5) * L.noise;
    // the roller also has the colour step to come, so a so-so white cross is less needed
    const tol = isRoller ? L.skipWhite + 1 : L.skipWhite;
    if (skip > tol && i !== LAST) continue;
    if (v > bv) { bv = v; best = o; }
  }
  if (!best) return null;
  return bv > (isRoller ? L.wT - 0.1 : L.wT) ? { row: best.row } : null;
}
// Bot's colour-step choice (roller): {row, n} or null. Avoids penalties sensibly.
function botColor(g, rng) {
  const p = g.players[g.turn], L = lv(p), r = rng || Math.random;
  let best = null, bv = -Infinity;
  for (const o of colorOptions(g)) {
    const i = idxOf(o.row, o.n), skip = i - lastIdx(p, o.row) - 1;
    if (skip > L.skipColor + (g.marked ? 0 : 2) && i !== LAST) continue;
    const v = value(g, p, o.row, i) + (r() - 0.5) * L.noise;
    if (v > bv) { bv = v; best = o; }
  }
  if (g.marked) return best && bv > L.cT ? { row: best.row, n: best.n } : null;
  // nothing crossed yet: a penalty costs 5 points and brings the end closer
  if (!best) return null;
  const penCost = 5 / 3.2 + (p.pen >= 2 ? 1 : 0);
  return bv > -penCost ? { row: best.row, n: best.n } : null;
}

const api = { LEVELS, ROWS, NUMS, LAST, NEED_TO_LOCK, MAX_PEN, newGame, roll, canMark, whiteSum, whiteOptions, lateOptions, isOffered, colorOptions, white, color, canUndoWhite, undoWhite, score, rowCount, winners, botWhite, botColor, idxOf, lastIdx, tri };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.QX = api;
})(typeof window !== 'undefined' ? window : globalThis);
