// That's Pretty Clever: rules checks + bot self-play.
const assert = require('assert');
const C = require('./engine.js');
const rngs = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const P = (n, lv) => Array.from({ length: n }, (_, i) => ({ name: 'b' + i, bot: true, level: lv ? lv[i % lv.length] : 'normal' }));

// round 1 bonus: everyone starts with a reroll
{ const g = C.newGame(P(2)); assert(g.players.every(p => p.s.reroll === 1)); }

// targets: yellow by printed number, white is wild, blue uses blue+white, green thresholds, purple must climb
{ const g = C.newGame(P(2)); g.dice = { white: 3, yellow: 1, blue: 4, green: 2, orange: 5, purple: 6 };
  const y = C.targets(g, 0, 'yellow', 1); assert.strictEqual(y.length, 2, 'two printed 1s');
  assert(C.targets(g, 0, 'blue', 4).some(t => t.area === 'blue' && C.BLUE[t.r][t.c] === 7));
  const w = C.targets(g, 0, 'white', 3).map(t => t.area); ['yellow', 'blue', 'green', 'orange', 'purple'].forEach(a => assert(w.includes(a), a));
  g.players[0].s.green = [1]; assert(C.targets(g, 0, 'green', 1).length === 0, 'second green box needs 2+'); assert(C.targets(g, 0, 'green', 2).length === 1);
  g.players[0].s.purple = [4]; assert(!C.targets(g, 0, 'purple', 3).length && !C.targets(g, 0, 'purple', 4).length && C.targets(g, 0, 'purple', 5).length);
  g.players[0].s.purple = [6]; assert(C.targets(g, 0, 'purple', 1).length, 'anything after a 6'); }

// picking: lower dice go to the platter; three picks then passive players choose from the platter
{ const g = C.newGame(P(2)); C.roll(g, rngs(1)); g.dice = { white: 2, yellow: 3, blue: 5, green: 4, orange: 6, purple: 1 };
  C.pick(g, 'green', { area: 'green' });
  assert.deepStrictEqual(g.platter.sort(), ['purple', 'white', 'yellow']); assert.deepStrictEqual(g.cup.sort(), ['blue', 'orange']);
  assert.strictEqual(g.phase, 'roll'); assert.deepStrictEqual(g.players[0].s.green, [1]);
  C.roll(g, rngs(2)); g.dice.blue = 6; g.dice.orange = 6;
  C.pick(g, 'orange', { area: 'orange' }); assert.deepStrictEqual(g.players[0].s.orange, [6]);
  C.roll(g, rngs(3)); C.pick(g, 'blue', C.targets(g, 0, 'blue', g.dice.blue)[0] || null);
  assert.strictEqual(g.phase, 'passive');
  C.passive(g, 1, 'yellow', C.targets(g, 1, 'yellow', g.dice.yellow)[0]);
  assert.strictEqual(g.phase, 'plus'); C.plusDone(g, 0); C.plusDone(g, 1); assert.strictEqual(g.turn, 1); assert.strictEqual(g.phase, 'roll'); }

// bonuses chain: green box 4 gives +1, orange box 5 gives a yellow cross (pending), blue column gives a reroll
{ const g = C.newGame(P(2)); const p = g.players[0];
  p.s.green = [1, 1, 1]; C.mark(g, 0, { area: 'green' }); assert.strictEqual(p.s.plus, 1);
  p.s.orange = [1, 1, 1, 1]; C.mark(g, 0, { area: 'orange', v: 3 }); assert.strictEqual(p.pending[0].area, 'yellow');
  C.resolve(g, 0, { area: 'yellow', r: 0, c: 0 }); assert(p.s.yellow[0][0]); assert.strictEqual(p.pending.length, 0);
  p.s.blue[1][0] = true; C.mark(g, 0, { area: 'blue', r: 2, c: 0 }); assert.strictEqual(p.s.reroll, 2, 'round bonus + column bonus'); }

// scoring
{ const p = { s: { yellow: C.YELLOW.map(r => r.map(() => false)), blue: C.BLUE.map(r => r.map(v => v === 0)), green: [1, 1, 1], orange: [5, 5, 5, 5], purple: [2, 5, 6, 1], reroll: 0, plus: 0, fox: 1 } };
  [0, 1, 2, 3].forEach(r => { p.s.yellow[r][3] = true; });
  p.s.blue[1][1] = p.s.blue[1][2] = true;
  const s = C.score(p);
  assert.strictEqual(s.yellow, 20); assert.strictEqual(s.blue, 2); assert.strictEqual(s.green, 6); assert.strictEqual(s.orange, 25); assert.strictEqual(s.purple, 14); assert.strictEqual(s.fox, 2); assert.strictEqual(s.total, 69); }

// self-play
function play(lv, seed) {
  const rng = rngs(seed), g = C.newGame(P(lv.length, lv));
  const settle = pi => { let k = 0; while (g.players[pi].pending.length && k++ < 20) C.resolve(g, pi, C.botResolve(g, pi)); };
  let guard = 0;
  while (!g.over && guard++ < 3000) {
    if (g.phase === 'roll') { C.roll(g, rng); let k = 0; while (C.botWantsReroll(g, rng) && k++ < 2) C.reroll(g, rng); }
    else if (g.phase === 'pick') { const b = C.botPick(g, rng); C.pick(g, b.d, b.t); settle(g.turn); }
    else if (g.phase === 'passive') { for (let i = 0; i < g.players.length; i++) if (!g.passiveDone.includes(i) && g.phase === 'passive') { const b = C.botPassive(g, i, rng); C.passive(g, i, b && b.d, b && b.t); settle(i); } }
    else if (g.phase === 'plus') { for (let i = 0; i < g.players.length; i++) { let b, k = 0; while ((b = C.botPlus(g, i)) && k++ < 7) { C.plus(g, i, b.d, b.t); settle(i); } if (g.phase === 'plus') C.plusDone(g, i); } }
  }
  assert(g.over, 'game finished');
  return g;
}
const wins = {}, avg = {}, n = {};
const N = 240;
for (let s = 0; s < N; s++) {
  const lv = [['hard', 'easy', 'normal'], ['normal', 'hard', 'easy'], ['easy', 'normal', 'hard']][s % 3];
  const g = play(lv, 400 + s);
  C.winners(g).forEach(i => { wins[lv[i]] = (wins[lv[i]] || 0) + 1; });
  g.players.forEach((p, i) => { avg[lv[i]] = (avg[lv[i]] || 0) + C.score(p).total; n[lv[i]] = (n[lv[i]] || 0) + 1; });
}
Object.keys(avg).forEach(k => avg[k] = Math.round(avg[k] / n[k]));
console.log(`clever: ${N} games (3 players), avg score ${JSON.stringify(avg)}, wins ${JSON.stringify(wins)}`);
assert(wins.hard > wins.easy && avg.hard > avg.easy, 'hard beats easy');
