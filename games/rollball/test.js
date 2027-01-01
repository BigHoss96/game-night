// Roll Ball checks: short rolls, ring scoring, corner cups, walls, nine balls, tickets.
const RB = require('./engine.js'); const assert = require('assert');
let n = 0; const ok = (name, fn) => { try { fn(); n++; } catch (e) { console.error('FAILED:', name); throw e; } };
ok('a soft roll dies on the hump for 0', () => { const r = RB.simulate(0, 0, 0); assert.strictEqual(r.short, true); assert.strictEqual(r.pts, 0); });
ok('aimed rolls land where solve says and score the ring', () => {
  for (const [bx, by, pts] of [[0, 0.45, 50], [0, 0.52, 40], [0.3, 0.45, 30], [0, 0.66, 20], [0.4, 0.2, 10], [0.5, 0.92, 100], [-0.5, 0.92, 100]]) {
    const s = RB.solve(bx, by, 0), r = RB.simulate(s.power, s.aim, 0, 0);
    assert.ok(Math.abs(r.land.x - bx) < 1e-9 && Math.abs(r.land.y - by) < 1e-9, 'lands on target');
    assert.strictEqual(r.pts, pts, `${bx},${by} scores ${pts}`);
  }
});
ok('too hard hits the back and drops to 10; walls bounce the ball back', () => {
  assert.strictEqual(RB.simulate(1.5, 0, 0).pts, 10);
  const r = RB.simulate(0.6, 1.2, 0.5);
  assert.ok(r.lane.every(p => Math.abs(p.x) <= RB.WALL + 1e-9), 'stays between the walls');
});
ok('nine balls a game, then it ends; tickets follow the score', () => {
  const g = RB.newGame({ seed: 1 }); let k = 0;
  while (!g.over) { const s = RB.solve(0, 0.45, 0); RB.roll(g, s.power, s.aim, 0); k++; }
  assert.strictEqual(k, 9); assert.strictEqual(g.rolls.length, 9); assert.ok(g.score >= 9 * 30, 'mostly bullseyes'); assert.strictEqual(RB.roll(g, 1, 0, 0), null);
  assert.strictEqual(RB.tickets(450), 20); assert.strictEqual(RB.tickets(90), 3);
});
ok('random rolls always produce a valid score', () => {
  const g = RB.rng(9);
  for (let i = 0; i < 5000; i++) { const r = RB.simulate(g() * 1.6 - 0.05, g() * 2.6 - 1.3, g() * 2 - 1, (g() - 0.5) * 0.04); assert.ok([0, 10, 20, 30, 40, 50, 100].includes(r.pts)); assert.ok(r.lane.length >= 1); }
  console.log(`rollball: ${n + 1} checks ok`);
});
