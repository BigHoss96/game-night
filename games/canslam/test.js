// Can Slam checks: stacks, hits and misses, cans falling from above, heavy cans, clearing rounds, game over.
const CS = require('./engine.js'); const assert = require('assert');
let n = 0; const ok = (name, fn) => { try { fn(); n++; } catch (e) { console.error('FAILED:', name); throw e; } };
ok('round 1 is a 6-can pyramid with 3 balls', () => { const g = CS.newGame({ seed: 1 }); assert.strictEqual(g.cans.length, 6); assert.strictEqual(g.balls, 3); });
ok('a miss knocks nothing and uses a ball', () => { const g = CS.newGame({ seed: 2 }); const r = CS.toss(g, 3.8, 0.5, 1); assert.strictEqual(r.hit, false); assert.strictEqual(r.knocked.length, 0); assert.strictEqual(g.balls, 2); });
ok('knocking out a bottom can drops what sits on it', () => {
  const g = CS.newGame({ seed: 3 }); g.rand = () => 0.99;   // no random spread
  const r = CS.toss(g, -1, 0.6, 0.2);
  const ids = r.knocked.map(k => k.id); assert.ok(ids.includes(0));
  assert.ok(!g.cans[3].up, 'the can resting on it falls'); assert.strictEqual(g.score, r.knocked.length * 10);
});
ok('a hard hit in the middle of the pyramid clears it with the bonus', () => {
  let cleared = 0;
  for (let s = 1; s <= 40; s++) { const g = CS.newGame({ seed: s }); const r = CS.toss(g, 0, 0.6, 1); if (r.cleared) { cleared++; assert.strictEqual(r.bonus, 50 + 2 * 50); assert.ok(r.roundOver); } }
  assert.ok(cleared >= 10, 'often clears in one: ' + cleared);
});
ok('the heavy can only moves on a strong throw', () => {
  const g = CS.newGame({ seed: 5 }); for (let k = 0; k < 4; k++) { g.cans = []; CS.nextRound(g); }
  assert.strictEqual(g.round, 5); const heavy = g.cans.find(c => c.heavy);
  const r = CS.toss(g, heavy.x, CS.canY(heavy) + 0.6, 0.5); assert.strictEqual(r.wobble, heavy.id); assert.ok(heavy.up);
  const r2 = CS.toss(g, heavy.x, CS.canY(heavy) + 0.6, 0.95); assert.ok(!heavy.up);
});
ok('running out of balls with cans standing ends the game; random play is always consistent', () => {
  const g = CS.newGame({ seed: 6 }); CS.toss(g, 3.9, 5, 1); CS.toss(g, -3.9, 5, 1); const r = CS.toss(g, 3.9, 5, 1);
  assert.strictEqual(g.over, true); assert.ok(r.roundOver);
  const R = CS.rng(7);
  for (let k = 0; k < 300; k++) {
    const h = CS.newGame({ seed: k + 10 });
    while (!h.over && h.round < 20) { const res = CS.toss(h, R() * 8 - 4, R() * 5, R()); const up = CS.standing(h).length; assert.ok(up >= 0 && h.score >= 0); if (res.cleared) CS.nextRound(h); }
  }
  console.log(`canslam: ${n + 1} checks ok`);
});
