// Can't Stop: rules checks + bot self-play.
const assert = require('assert');
const C = require('./engine.js');
const rngs = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const P = (n, lv) => Array.from({ length: n }, (_, i) => ({ name: 'b' + i, bot: true, level: lv ? lv[i % lv.length] : 'normal' }));
const keys = g => C.options(g).map(o => o.cols.slice().sort((a, b) => a - b).join('+')).sort();

// pairings: 1,2,3,4 -> 3+7, 4+6, 5+5
{ const g = C.newGame(P(2)); g.dice = [1, 2, 3, 4]; assert.deepStrictEqual(keys(g), ['3+7', '4+6', '5+5']); }
// three climbers max: with three out, only those columns move
{ const g = C.newGame(P(2)); g.temp = { 2: 1, 7: 1, 12: 1 }; g.dice = [1, 1, 3, 4]; assert.deepStrictEqual(keys(g), ['2+7']);
  g.dice = [3, 3, 4, 4]; assert.deepStrictEqual(keys(g), ['7+7']);
  g.dice = [3, 3, 5, 5]; assert.deepStrictEqual(keys(g), [], 'bust: only 6, 8, 10 showing'); }
// two climbers out and a pairing of two new columns: choose one of them
{ const g = C.newGame(P(2)); g.temp = { 2: 1, 12: 1 }; g.dice = [2, 3, 4, 4];
  const k = keys(g); assert(k.includes('5') && k.includes('8') && !k.includes('5+8'), k.join()); }
// claimed columns are closed; a column topped this turn can't go further
{ const g = C.newGame(P(2)); g.claimed[7] = 1; g.temp = { 2: 3, 3: 1, 9: 1 }; g.dice = [1, 1, 3, 4]; assert.deepStrictEqual(keys(g), [], '2 is topped, 7 claimed, no climbers left'); }
// doubles in one column move two steps
{ const g = C.newGame(P(2)); g.dice = [1, 1, 1, 1]; assert.deepStrictEqual(keys(g), ['2+2']); C.newGame(P(2));
  g.phase = 'choose'; C.choose(g, [2, 2]); assert.strictEqual(g.temp[2], 2); }
// stopping banks progress and claims a column; others lose their markers there; bust loses the turn
{ const g = C.newGame(P(2)); g.players[1].pos[12] = 2; g.players[0].pos[12] = 2; g.phase = 'choose'; g.dice = [6, 6, 1, 1];
  C.choose(g, [12, 2]); C.stop(g); assert.strictEqual(g.claimed[12], 0); assert.deepStrictEqual(g.players[0].won, [12]); assert(!g.players[1].pos[12]); assert.strictEqual(g.turn, 1);
  g.temp = { 3: 2, 4: 1, 5: 1 }; g.players[1].pos = {}; let r = C.roll(g, () => 0.99); // all sixes: 12 is claimed, 3/4/5 can't be made
  assert(r.bust); assert.deepStrictEqual(g.temp, {}); assert.strictEqual(g.turn, 0); }
// three columns wins
{ const g = C.newGame(P(2)); g.players[0].won = [2, 12]; g.claimed = { 2: 0, 12: 0 }; g.players[0].pos[3] = 4; g.phase = 'choose'; g.dice = [1, 2, 1, 2];
  C.choose(g, [3]); assert(C.stopWins(g)); C.stop(g); assert(g.over); assert.strictEqual(g.winner, 0); }
// odds helper: a 7 shows up in most rolls
assert(Math.abs(C.hitChance([7]) - 0.644) < 0.01); assert.strictEqual(C.hitChance([]), 1);

// self-play
function play(lv, seed) {
  const rng = rngs(seed), g = C.newGame(P(lv.length, lv));
  let guard = 0;
  while (!g.over && guard++ < 5000) {
    if (C.roll(g, rng).bust) continue;
    C.choose(g, C.botChoose(g, rng));
    if (C.botAgain(g, rng)) C.again(g); else C.stop(g);
  }
  assert(g.over, 'game finished');
  return g;
}
const wins = {}; let rolls = 0;
const N = 900;
for (let s = 0; s < N; s++) {
  const lv = [['hard', 'easy', 'normal'], ['normal', 'hard', 'easy'], ['easy', 'normal', 'hard']][s % 3];
  const g = play(lv, 50 + s); rolls += g.rolls; wins[lv[g.winner]] = (wins[lv[g.winner]] || 0) + 1;
}
console.log(`cantstop: ${N} games, ${(rolls / N).toFixed(0)} rolls/game, wins ${JSON.stringify(wins)}`);
assert(wins.hard > wins.normal && wins.normal > wins.easy, 'harder bots win more');
