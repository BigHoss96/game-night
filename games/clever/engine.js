// That's Pretty Clever (Ganz schön clever) rules engine + bots. Pure JS, no DOM.
//
// Six dice: white, yellow, blue, green, orange, purple. On your turn roll and choose one die up to three times;
// every die showing a LOWER value than your pick goes to the silver platter, and the picked die is entered on your
// sheet. After your three picks the other players each take one die from the platter. Entering dice fills five
// areas that score differently and trigger bonuses (rerolls, +1 actions, foxes, free crosses), which chain.
// White is wild: it can be entered in any area. Blue always uses the blue + white total.
// Rounds: 6 (2 players), 5 (3), 4 (4). Score: yellow columns, blue and green by count, orange and purple sums,
// and each fox is worth your lowest area's score.
(function (root) {
'use strict';
const DICE = ['white', 'yellow', 'blue', 'green', 'orange', 'purple'];
const AREAS = ['yellow', 'blue', 'green', 'orange', 'purple'];
// yellow: 4x4 printed numbers, 0 = already crossed
const YELLOW = [[3, 6, 5, 0], [2, 1, 0, 5], [1, 0, 2, 4], [0, 3, 4, 6]];
const Y_ROW_BONUS = [{ t: 'x', area: 'blue' }, { t: 'num', area: 'orange', v: 4 }, { t: 'x', area: 'green' }, { t: 'fox' }];
const Y_COL_PTS = [10, 14, 16, 20];
const Y_DIAG_BONUS = { t: 'plus' };
// blue: totals 2–12 in a 3x4 grid (top-left is a blank start box)
const BLUE = [[0, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]];
const B_ROW_BONUS = [{ t: 'num', area: 'orange', v: 5 }, { t: 'x', area: 'yellow' }, { t: 'fox' }];
const B_COL_BONUS = [{ t: 'reroll' }, { t: 'x', area: 'green' }, { t: 'num', area: 'purple', v: 6 }, { t: 'plus' }];
const B_PTS = [0, 1, 2, 4, 7, 11, 16, 22, 29, 37, 46, 56];
const G_MIN = [1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 6];
const G_PTS = [0, 1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66];
const G_BONUS = { 3: { t: 'plus' }, 5: { t: 'x', area: 'blue' }, 6: { t: 'fox' }, 8: { t: 'num', area: 'purple', v: 6 }, 9: { t: 'reroll' } };       // by box index (0-based)
const O_MULT = [1, 1, 1, 2, 1, 1, 2, 1, 2, 1, 3];
const O_BONUS = { 2: { t: 'reroll' }, 4: { t: 'x', area: 'yellow' }, 5: { t: 'plus' }, 7: { t: 'fox' }, 9: { t: 'num', area: 'purple', v: 6 } };
const P_BONUS = { 2: { t: 'reroll' }, 3: { t: 'x', area: 'blue' }, 4: { t: 'plus' }, 5: { t: 'x', area: 'yellow' }, 6: { t: 'fox' }, 7: { t: 'reroll' }, 8: { t: 'x', area: 'green' }, 9: { t: 'num', area: 'orange', v: 6 }, 10: { t: 'plus' } };
const ROUNDS = { 1: 6, 2: 6, 3: 5, 4: 4 };
// bonus at the start of rounds 1–4: reroll, +1, reroll, a free 6 in any area you choose
const ROUND_BONUS = [{ t: 'reroll' }, { t: 'plus' }, { t: 'reroll' }, { t: 'six' }];

function sheet() {
  return { yellow: YELLOW.map(r => r.map(v => v === 0)), blue: BLUE.map(r => r.map(v => v === 0)), green: [], orange: [], purple: [], reroll: 0, plus: 0, fox: 0 };
}
function newGame(players) {
  const g = {
    players: players.map(p => Object.assign({}, p, { s: sheet(), pending: [] })),
    round: 1, turn: 0, first: 0, dice: Object.fromEntries(DICE.map(d => [d, 1])),
    cup: [], platter: [], used: [], picks: 0, rolled: false, phase: 'roll', passiveDone: [], plusDone: [], plusUsed: {}, over: false, log: [],
  };
  roundBonus(g);
  return g;
}
function roundBonus(g) {
  const b = ROUND_BONUS[g.round - 1];
  if (b) g.players.forEach((p, i) => give(g, i, b));
}
// ---- marking ----
const lastOf = a => a.length ? a[a.length - 1] : null;
// Where can player pi enter a die of colour `c` showing `v`? Returns [{area, r?, c?, v?}] (each a distinct spot)
function targets(g, pi, c, v) {
  const s = g.players[pi].s, out = [];
  const areas = c === 'white' ? AREAS : [c];
  for (const a of areas) {
    if (a === 'yellow') YELLOW.forEach((row, r) => row.forEach((n, k) => { if (n === v && !s.yellow[r][k]) out.push({ area: 'yellow', r, c: k }); }));
    if (a === 'blue') {
      const sum = g.dice.blue + g.dice.white;
      BLUE.forEach((row, r) => row.forEach((n, k) => { if (n === sum && !s.blue[r][k]) out.push({ area: 'blue', r, c: k }); }));
    }
    if (a === 'green' && s.green.length < 11 && v >= G_MIN[s.green.length]) out.push({ area: 'green' });
    if (a === 'orange' && s.orange.length < 11) out.push({ area: 'orange', v });
    if (a === 'purple' && s.purple.length < 11 && (lastOf(s.purple) === null || lastOf(s.purple) === 6 || v > lastOf(s.purple))) out.push({ area: 'purple', v });
  }
  return out;
}
// Put a mark down; returns the bonuses it triggered (already given)
function mark(g, pi, t) {
  const p = g.players[pi], s = p.s, got = [];
  if (t.area === 'yellow') {
    s.yellow[t.r][t.c] = true;
    if (s.yellow[t.r].every(Boolean)) got.push(Y_ROW_BONUS[t.r]);
    if (t.r === t.c && [0, 1, 2, 3].every(k => s.yellow[k][k])) got.push(Y_DIAG_BONUS);
  } else if (t.area === 'blue') {
    s.blue[t.r][t.c] = true;
    if (s.blue[t.r].every(Boolean)) got.push(B_ROW_BONUS[t.r]);
    if ([0, 1, 2].every(r => s.blue[r][t.c])) got.push(B_COL_BONUS[t.c]);
  } else if (t.area === 'green') {
    const i = s.green.length; s.green.push(1); if (G_BONUS[i]) got.push(G_BONUS[i]);
  } else if (t.area === 'orange') {
    const i = s.orange.length; s.orange.push(t.v); if (O_BONUS[i]) got.push(O_BONUS[i]);
  } else if (t.area === 'purple') {
    const i = s.purple.length; s.purple.push(t.v); if (P_BONUS[i]) got.push(P_BONUS[i]);
  }
  g.log.push({ pi, mark: t });
  got.forEach(b => give(g, pi, b));
  return got;
}
// Give a bonus. Free crosses with a choice (yellow, blue, the round-4 six) wait in p.pending until resolved.
function give(g, pi, b) {
  const p = g.players[pi], s = p.s;
  if (b.t === 'reroll') s.reroll = Math.min(7, s.reroll + 1);
  else if (b.t === 'plus') s.plus = Math.min(7, s.plus + 1);
  else if (b.t === 'fox') s.fox++;
  else if (b.t === 'num') {
    if (b.area === 'orange' && s.orange.length < 11) mark(g, pi, { area: 'orange', v: b.v });
    if (b.area === 'purple' && s.purple.length < 11) mark(g, pi, { area: 'purple', v: b.v });
  } else if (b.t === 'x' && b.area === 'green') { if (s.green.length < 11) mark(g, pi, { area: 'green' }); }
  else if (b.t === 'x' || b.t === 'six') { if (bonusTargets(g, pi, b).length) p.pending.push(b); }
}
// Spots a pending bonus can go
function bonusTargets(g, pi, b) {
  const s = g.players[pi].s, out = [];
  if (b.t === 'x' && b.area === 'yellow') YELLOW.forEach((row, r) => row.forEach((n, k) => { if (!s.yellow[r][k]) out.push({ area: 'yellow', r, c: k }); }));
  if (b.t === 'x' && b.area === 'blue') BLUE.forEach((row, r) => row.forEach((n, k) => { if (!s.blue[r][k]) out.push({ area: 'blue', r, c: k }); }));
  if (b.t === 'six') {
    YELLOW.forEach((row, r) => row.forEach((n, k) => { if (n === 6 && !s.yellow[r][k]) out.push({ area: 'yellow', r, c: k }); }));
    if (s.green.length < 11) out.push({ area: 'green' });
    if (s.orange.length < 11) out.push({ area: 'orange', v: 6 });
    if (s.purple.length < 11) out.push({ area: 'purple', v: 6 });
  }
  return out;
}
function resolve(g, pi, t) {
  const p = g.players[pi], b = p.pending[0];
  if (!b) throw new Error('nothing pending');
  const ok = bonusTargets(g, pi, b).some(x => x.area === t.area && x.r === t.r && x.c === t.c);
  if (!ok) throw new Error('not a spot for that bonus');
  p.pending.shift();
  mark(g, pi, Object.assign({}, t, b.t === 'six' && (t.area === 'orange' || t.area === 'purple') ? { v: 6 } : {}));
  // drop pending bonuses that can no longer go anywhere
  p.pending = p.pending.filter(x => bonusTargets(g, pi, x).length);
}
const same = (a, b) => a.area === b.area && a.r === b.r && a.c === b.c;

// ---- the active turn ----
function roll(g, rng) {
  if (g.phase !== 'roll') throw new Error('not time to roll');
  const r = rng || Math.random;
  if (!g.rolled) { g.cup = DICE.slice(); g.platter = []; g.used = []; g.picks = 0; }
  g.cup.forEach(d => { g.dice[d] = 1 + Math.floor(r() * 6); });
  g.rolled = true; g.phase = 'pick';
}
function reroll(g, rng) {
  if (g.phase !== 'pick') throw new Error('roll first');
  const s = g.players[g.turn].s; if (s.reroll < 1) throw new Error('no rerolls');
  s.reroll--; const r = rng || Math.random; g.cup.forEach(d => { g.dice[d] = 1 + Math.floor(r() * 6); });
}
// Active player picks die d and enters it at target t (t may be null if it can't go anywhere)
function pick(g, d, t) {
  if (g.phase !== 'pick') throw new Error('not time to pick');
  if (!g.cup.includes(d)) throw new Error('that die is not in the cup');
  const pi = g.turn, v = g.dice[d];
  const ts = targets(g, pi, d, v);
  if (t && !ts.some(x => same(x, t))) throw new Error('cannot enter it there');
  if (!t && ts.length) throw new Error('choose where it goes');
  g.cup = g.cup.filter(x => x !== d);
  const low = g.cup.filter(x => g.dice[x] < v);
  g.platter.push(...low); g.cup = g.cup.filter(x => !low.includes(x));
  g.used.push(d); g.picks++;
  if (t) mark(g, pi, Object.assign({}, t, (t.area === 'orange' || t.area === 'purple') ? { v } : {}));
  g.log.push({ pi, pick: d, v });
  if (g.picks >= 3 || !g.cup.length) { g.platter.push(...g.cup); g.cup = []; g.phase = 'passive'; g.passiveDone = [g.turn]; maybeEndPassive(g); }
  else g.phase = 'roll';
}
// A passive player takes one platter die (or null to skip)
function passive(g, pi, d, t) {
  if (g.phase !== 'passive' || g.passiveDone.includes(pi)) throw new Error('not your pick');
  if (d) {
    if (!g.platter.includes(d)) throw new Error('not on the platter');
    const ts = targets(g, pi, d, g.dice[d]);
    if (t && !ts.some(x => same(x, t))) throw new Error('cannot enter it there');
    if (t) mark(g, pi, Object.assign({}, t, (t.area === 'orange' || t.area === 'purple') ? { v: g.dice[d] } : {}));
  }
  g.passiveDone.push(pi);
  maybeEndPassive(g);
}
function maybeEndPassive(g) { if (g.passiveDone.length >= g.players.length) { g.phase = 'plus'; g.plusDone = []; g.plusUsed = {}; } }
// +1 action: any player uses one more die (any of the six, once each per turn) for a +1 token
function plus(g, pi, d, t) {
  if (g.phase !== 'plus' || g.plusDone.includes(pi)) throw new Error('not now');
  const p = g.players[pi]; if (p.s.plus < 1) throw new Error('no +1');
  const usedNow = g.plusUsed[pi] = g.plusUsed[pi] || [];
  if (usedNow.includes(d)) throw new Error('already used that die');
  const ts = targets(g, pi, d, g.dice[d]);
  if (!ts.some(x => same(x, t))) throw new Error('cannot enter it there');
  p.s.plus--; usedNow.push(d);
  mark(g, pi, Object.assign({}, t, (t.area === 'orange' || t.area === 'purple') ? { v: g.dice[d] } : {}));
}
function plusDone(g, pi) {
  if (g.phase !== 'plus' || g.plusDone.includes(pi)) return;
  g.plusDone.push(pi);
  if (g.plusDone.length >= g.players.length) nextTurn(g);
}
function nextTurn(g) {
  g.turn = (g.turn + 1) % g.players.length; g.rolled = false; g.phase = 'roll'; g.cup = []; g.platter = []; g.used = []; g.picks = 0;
  if (g.turn === g.first) {
    if (g.round >= ROUNDS[g.players.length]) { g.over = true; g.phase = 'over'; return; }
    g.round++; roundBonus(g);
  }
}
// dice a player could use with a +1 right now
function plusDice(g, pi) { const u = g.plusUsed[pi] || []; return DICE.filter(d => !u.includes(d) && targets(g, pi, d, g.dice[d]).length); }

// ---- scoring ----
function score(p) {
  const s = p.s;
  const yellow = Y_COL_PTS.reduce((a, pts, k) => a + ([0, 1, 2, 3].every(r => s.yellow[r][k]) ? pts : 0), 0);
  const nb = s.blue.flat().filter(Boolean).length - 1;   // minus the blank start box
  const blue = B_PTS[nb];
  const green = G_PTS[s.green.length];
  const orange = s.orange.reduce((a, v, i) => a + v * O_MULT[i], 0);
  const purple = s.purple.reduce((a, v) => a + v, 0);
  const areas = { yellow, blue, green, orange, purple };
  const fox = s.fox * Math.min(yellow, blue, green, orange, purple);
  return Object.assign(areas, { fox, total: yellow + blue + green + orange + purple + fox });
}
function winners(g) {
  const t = g.players.map(p => score(p).total), top = Math.max(...t);
  return t.map((v, i) => v === top ? i : -1).filter(i => i >= 0);
}

// ---------------- bots ----------------
const LEVELS = { easy: { noise: 3, platter: 0.2, tokens: 0.3 }, normal: { noise: 0.8, platter: 0.6, tokens: 0.8 }, hard: { noise: 0, platter: 0.9, tokens: 1 } };
const lv = p => LEVELS[p.level || p.skill] || LEVELS.normal;
const BONUS_VAL = { reroll: 1.6, plus: 2.6, fox: 3.2, x: 3, num: 3, six: 3 };
// How much does entering this spot (with value v) improve player pi's sheet? (clones the sheet and scores it)
function value(g, pi, t, v) {
  const p = g.players[pi], before = score(p).total;
  const h = { players: g.players.map(q => q === p ? Object.assign({}, q, { s: JSON.parse(JSON.stringify(q.s)), pending: [] }) : q), log: [] };
  const got = mark(h, pi, Object.assign({}, t, (t.area === 'orange' || t.area === 'purple') ? { v } : {}));
  const q = h.players[pi], after = score(q).total;
  let val = after - before;
  got.forEach(b => { val += BONUS_VAL[b.t] || 2; });
  // future-facing adjustments: progress that doesn't score yet
  if (t.area === 'yellow') { val += 2.4; const k = t.c, done = [0, 1, 2, 3].filter(r => q.s.yellow[r][k]).length; val += done * 0.8; }
  if (t.area === 'blue') val += 1.2;
  if (t.area === 'green') val += 1.6 - Math.max(0, v - G_MIN[p.s.green.length]) * 0.35;   // don't waste a high die on a low box
  if (t.area === 'orange') val -= O_MULT[p.s.orange.length] * 3.2;                         // average-ish value expected anyway
  if (t.area === 'purple') { const last = lastOf(p.s.purple); val += v === 6 ? 0.5 : -(v - 1) * 0.55 - (last !== null && last !== 6 ? (v - last - 1) * 0.4 : 0); val -= 2.5; }
  return val;
}
function bestSpot(g, pi, d, v) {
  let best = null;
  for (const t of targets(g, pi, d, v)) { const x = value(g, pi, t, v); if (!best || x > best.v) best = { t, v: x }; }
  return best;
}
// active pick: {d, t} (t null = take a die that can't go anywhere)
function botPick(g, rng) {
  const r = rng || Math.random, pi = g.turn, L = lv(g.players[pi]);
  let best = null;
  for (const d of g.cup) {
    const v = g.dice[d], b = bestSpot(g, pi, d, v);
    let x = b ? b.v : -6;
    const lost = g.cup.filter(e => e !== d && g.dice[e] < v).length;
    x -= lost * L.platter * (3 - g.picks) * 0.6;                    // lower dice leave the cup (fewer choices later)
    x += (r() - 0.5) * L.noise * 2;
    if (!best || x > best.x) best = { d, t: b ? b.t : null, x };
  }
  return best;
}
function botWantsReroll(g, rng) {
  const p = g.players[g.turn], L = lv(p);
  if (p.s.reroll < 1 || L.tokens < 0.5) return false;
  const b = botPick(g, rng);
  return b.x < 0.5;
}
function botPassive(g, pi, rng) {
  const r = rng || Math.random, L = lv(g.players[pi]);
  let best = null;
  for (const d of g.platter) { const b = bestSpot(g, pi, d, g.dice[d]); if (b && (!best || b.v + (r() - 0.5) * L.noise > best.v)) best = { d, t: b.t, v: b.v }; }
  return best && best.v > -4 ? best : null;
}
function botPlus(g, pi) {
  const p = g.players[pi], L = lv(p);
  if (p.s.plus < 1) return null;
  let best = null;
  for (const d of plusDice(g, pi)) { const b = bestSpot(g, pi, d, g.dice[d]); if (b && (!best || b.v > best.v)) best = { d, t: b.t, v: b.v }; }
  // spend +1s when the use is good, or freely in the last round
  const lastRound = g.round >= ROUNDS[g.players.length];
  return best && (best.v > 2.5 - L.tokens || lastRound) ? best : null;
}
function botResolve(g, pi) {
  const b = g.players[pi].pending[0];
  let best = null;
  for (const t of bonusTargets(g, pi, b)) { const x = value(g, pi, t, t.v || 6); if (!best || x > best.x) best = { t, x }; }
  return best.t;
}

const api = { DICE, AREAS, YELLOW, BLUE, G_MIN, O_MULT, ROUNDS, ROUND_BONUS, Y_COL_PTS, B_PTS, G_PTS, Y_ROW_BONUS, B_ROW_BONUS, B_COL_BONUS, G_BONUS, O_BONUS, P_BONUS, LEVELS,
  newGame, targets, mark, give, bonusTargets, resolve, roll, reroll, pick, passive, plus, plusDone, plusDice, score, winners, botPick, botWantsReroll, botPassive, botPlus, botResolve, same };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.GC = api;
})(typeof window !== 'undefined' ? window : globalThis);
