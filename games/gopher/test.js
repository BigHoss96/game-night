// Gopher Bop checks: popping, bopping, bunnies, combos, escapes, the timer and tickets.
const GB = require('./engine.js'); const assert = require('assert');
let n = 0; const ok = (name, fn) => { try { fn(); n++; } catch (e) { console.error('FAILED:', name); throw e; } };
const run = (g, s) => { for (let t = 0; t < s - 1e-9; t += 1 / 60) GB.step(g, 1 / 60); };
ok('gophers pop up and go back down', () => {
  const g = GB.newGame({ seed: 1 }); run(g, 1); assert.ok(g.holes.some(Boolean));
  const i = g.holes.findIndex(Boolean); run(g, 1.5); assert.ok(!g.holes[i] || g.holes[i].born > 1);
});
ok('bopping scores 10, golden 50, bunny costs 20 and resets the combo', () => {
  const g = GB.newGame({ seed: 2 }); g.holes[0] = { kind: 'gopher', born: 0, upFor: 9, state: 'up' };
  assert.strictEqual(GB.bop(g, 0).pts, 10); assert.strictEqual(g.combo, 1);
  g.holes[1] = { kind: 'gold', born: 0, upFor: 9, state: 'up' }; assert.strictEqual(GB.bop(g, 1).pts, 50);
  g.holes[2] = { kind: 'bunny', born: 0, upFor: 9, state: 'up' }; assert.strictEqual(GB.bop(g, 2).pts, -20); assert.strictEqual(g.combo, 0); assert.strictEqual(g.score, 40);
  assert.strictEqual(GB.bop(g, 2).kind, null, 'an already-bopped hole is a whiff');
  assert.strictEqual(GB.bop(g, 5).pts, 0, 'an empty hole is a whiff');
});
ok('every 5 hits in a row raises the multiplier, up to ×5; an escape resets it', () => {
  const g = GB.newGame({ seed: 3 }); const pts = [];
  for (let k = 0; k < 26; k++) { g.holes[k % 9] = { kind: 'gopher', born: g.t, upFor: 9, state: 'up' }; pts.push(GB.bop(g, k % 9).pts); g.holes[k % 9] = null; }
  assert.strictEqual(pts[3], 10); assert.strictEqual(pts[4], 20); assert.strictEqual(pts[9], 30); assert.strictEqual(pts[25], 50);
  g.holes[0] = { kind: 'gopher', born: g.t, upFor: 0.1, state: 'up' }; run(g, 0.3); assert.strictEqual(g.combo, 0);
});
ok('the round lasts 40 seconds, speeds up, and gives tickets', () => {
  const g = GB.newGame({ seed: 4 }); let pops = 0, maxUp = 0;
  while (!g.over) { GB.step(g, 1 / 60); maxUp = Math.max(maxUp, g.holes.filter(Boolean).length); pops += g.events.filter(e => e.t === 'pop').length; g.events.length = 0; }
  assert.ok(Math.abs(g.t - 40) < 0.02); assert.ok(pops > 40, 'plenty of gophers'); assert.ok(maxUp >= 2, 'several up at once late on');
  assert.strictEqual(GB.tickets(400), 20);
  console.log(`gopher: ${n + 1} checks ok · ${pops} pops in a round`);
});
