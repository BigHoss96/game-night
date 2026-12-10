// Azul: rules checks + bot self-play.
const assert = require('assert');
const A = require('./engine.js');
const rngs = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const P = (n, lv) => Array.from({ length: n }, (_, i) => ({ name: 'b' + i, bot: true, level: lv ? lv[i % lv.length] : 'normal' }));

// setup: factories by player count, 4 tiles each, 100 tiles in all
for (const [n, f] of [[2, 5], [3, 7], [4, 9]]) { const g = A.newGame(P(n), rngs(n)); assert.strictEqual(g.factories.length, f); assert(g.factories.every(x => x.length === 4)); assert.strictEqual(A.tileCount(g), 100); }

// the wall pattern: each colour once per row and column
for (let r = 0; r < 5; r++) assert.strictEqual(new Set([0, 1, 2, 3, 4].map(c => A.wallColor(r, c))).size, 5);
for (let c = 0; c < 5; c++) assert.strictEqual(new Set([0, 1, 2, 3, 4].map(r => A.wallColor(r, c))).size, 5);
for (let col = 0; col < 5; col++) for (let r = 0; r < 5; r++) assert.strictEqual(A.wallColor(r, A.wallCol(col, r)), col);

// placement scoring: alone 1, a line across, both directions add up
{ const w = [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0, 0]);
  w[2][2] = 1; assert.strictEqual(A.placeScore(w, 2, 2), 1);
  w[2][1] = 1; w[2][3] = 1; assert.strictEqual(A.placeScore(w, 2, 3), 3);
  w[1][2] = 1; w[0][2] = 1; assert.strictEqual(A.placeScore(w, 2, 2), 3 + 3);
  w[4][2] = 1; assert.strictEqual(A.placeScore(w, 4, 2), 1, 'a gap breaks the line'); }

// taking: rest of the factory slides to the centre; first from the centre takes the marker
{ const g = A.newGame(P(2), rngs(5)); g.factories[0] = [0, 0, 1, 2];
  A.take(g, { src: 0, color: 0, line: 1 });
  assert.deepStrictEqual(g.center.sort(), [1, 2]); assert.deepStrictEqual(g.players[0].lines[1], { c: 0, n: 2 }); assert.strictEqual(g.turn, 1);
  const r = A.take(g, { src: 'c', color: 1, line: 0 });
  assert(r.first); assert.deepStrictEqual(g.players[1].floor, [A.FIRST]); assert(!g.centerFirst); assert.strictEqual(g.startNext, 1); }

// overflow and floor; illegal lines
{ const g = A.newGame(P(2), rngs(6)); g.factories[0] = [3, 3, 3, 3];
  A.take(g, { src: 0, color: 3, line: 1 }); assert.deepStrictEqual(g.players[0].floor, [3, 3]);
  const p = g.players[1]; p.lines[2] = { c: 4, n: 1 }; assert(!A.canLine(p, 3, 2), 'line holds one colour');
  p.wall[0][A.wallCol(2, 0)] = 1; assert(!A.canLine(p, 2, 0), 'colour already on that wall row');
  g.factories[1] = [2, 1, 1, 1]; assert.throws(() => A.take(g, { src: 1, color: 2, line: 0 }), /illegal/); }

// round end: full lines go to the wall and score, floor costs, extra tiles to the lid, the marker holder starts
{ const g = A.newGame(P(2), rngs(7)); const p = g.players[0];
  p.lines[0] = { c: 1, n: 1 }; p.lines[2] = { c: 0, n: 3 }; p.lines[3] = { c: 2, n: 2 }; p.score = 4; p.floor = [A.FIRST, 4, 4];
  g.factories = g.factories.map(() => []); g.center = [3]; g.centerFirst = false; g.startNext = 1; g.turn = 0;
  A.take(g, { src: 'c', color: 3, line: 4 });
  assert(p.wall[0][A.wallCol(1, 0)] && p.wall[2][A.wallCol(0, 2)], 'full lines tiled'); assert.deepStrictEqual(p.lines[3], { c: 2, n: 2 }, 'partial line stays');
  assert.strictEqual(p.score, 4 + 1 + 1 - 4); assert.deepStrictEqual(p.floor, []);
  assert.strictEqual(g.turn, 1); assert.strictEqual(g.round, 2); assert(g.centerFirst);
  }

// score never drops below 0
{ const g = A.newGame(P(2), rngs(8)); const p = g.players[0]; p.floor = [1, 1, 1, 1, 1, 1, 1];
  g.factories = g.factories.map(() => []); g.center = [0]; g.centerFirst = false; A.take(g, { src: 'c', color: 0, line: 0 }); assert.strictEqual(p.score, 0); }

// end-game bonuses
{ const p = { wall: [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0, 0]) };
  p.wall[1] = [1, 1, 1, 1, 1]; for (let r = 0; r < 5; r++) { p.wall[r][0] = 1; p.wall[r][A.wallCol(3, r)] = 1; }
  assert.deepStrictEqual(A.bonuses(p), { rows: 1, cols: 1, colors: 1, pts: 2 + 7 + 10 }); }

// self-play: games end, tiles are conserved, hard beats easy
function play(lv, seed) {
  const rng = rngs(seed), g = A.newGame(P(lv.length, lv), rng);
  let guard = 0;
  while (!g.over && guard++ < 600) { const m = A.botMove(g, rng); assert(m, 'bot always has a move'); A.take(g, m, rng); }
  assert(g.over, 'game ended'); assert.strictEqual(A.tileCount(g), 100);
  return g;
}
const wins = {}, avg = {}, n = {}; let rounds = 0;
const N = 150;
for (let s = 0; s < N; s++) {
  const lv = [['hard', 'easy', 'normal'], ['normal', 'hard', 'easy'], ['easy', 'normal', 'hard']][s % 3];
  const g = play(lv, 300 + s); rounds += g.round;
  A.winners(g).forEach(i => { wins[lv[i]] = (wins[lv[i]] || 0) + 1; });
  g.players.forEach((p, i) => { avg[lv[i]] = (avg[lv[i]] || 0) + p.score; n[lv[i]] = (n[lv[i]] || 0) + 1; });
}
Object.keys(avg).forEach(k => avg[k] = Math.round(avg[k] / n[k]));
console.log(`azul: ${N} games, ${(rounds / N).toFixed(1)} rounds/game, avg score ${JSON.stringify(avg)}, wins ${JSON.stringify(wins)}`);
assert(wins.hard > wins.easy && avg.hard > avg.easy, 'hard beats easy');
