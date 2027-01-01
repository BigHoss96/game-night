// Roll Ball checks, with the real physics: soft rolls, every ring reachable, corner cups, sane endings, the 9-ball game.
const path = require('path');
const assert = require('assert');
const RB = require('./engine.js');
let n = 0; const ok = async (name, fn) => { try { await fn(); n++; } catch (e) { console.error('FAILED:', name); throw e; } };
(async () => {
  const { CANNON } = await import(path.join(__dirname, '../../site/arcade3d.js'));
  const sim = RB.create(CANNON);
  const roll = (speed, side, x0) => { sim.place(x0 || 0); sim.launch(speed, side || 0); let t = 0; while (sim.state === 'rolling' && t < 10) { sim.step(1 / 60); t += 1 / 60; } return sim.result; };

  await ok('a soft roll dies on the hump and comes back for 0', () => { const r = roll(1.0); assert.strictEqual(r.pts, 0); assert.strictEqual(r.how, 'short'); });
  await ok('a roll just over the hump drops into the trough for 10', () => { assert.strictEqual(roll(1.9).pts, 10); });
  await ok('straight rolls reach every ring from 20 to 50', () => {
    const seen = new Set();
    for (let s = 2.2; s <= 4.6; s += 0.1) seen.add(roll(s).pts);
    for (const p of [20, 30, 40, 50]) assert.ok(seen.has(p), `${p} reachable (saw ${[...seen].sort((a, b) => a - b)})`);
  });
  await ok('an angled, firmer roll can find a 100 cup', () => {
    let hundreds = 0; for (const side of [-0.6, -0.5, -0.4, 0.4, 0.5, 0.6]) for (let s = 3.6; s <= 4.6; s += 0.1) if (roll(s, side).pts === 100) hundreds++;
    assert.ok(hundreds >= 2, 'found ' + hundreds);
  });
  await ok('every roll ends in a real score within 9 seconds, and the ball never escapes', () => {
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 120; i++) {
      const r = roll(1 + rnd() * 6.5, (rnd() - 0.5) * 1.6, (rnd() - 0.5) * 0.3);
      assert.ok([0, 10, 20, 30, 40, 50, 100].includes(r.pts), 'valid score ' + r.pts); assert.ok(r.t < 9);
      const p = sim.ball.position; assert.ok(Math.abs(p.x) < 0.6 && p.y > -0.3 && p.y < 2 && p.z < 0.3, 'ball stayed in the machine');
    }
  });
  await ok('swipes map to sensible launches', () => {
    const soft = RB.swipeToLaunch(0.3, 0), hard = RB.swipeToLaunch(3, 0), left = RB.swipeToLaunch(1.5, -0.3);
    assert.ok(soft.speed < 2 && hard.speed > 4.5 && hard.speed <= 7.5); assert.ok(left.side < 0);
  });
  await ok('nine balls a game; tickets follow the score', () => {
    const g = RB.newGame(); for (let i = 0; i < 9; i++) RB.record(g, 30);
    assert.strictEqual(g.over, true); assert.strictEqual(g.score, 270); RB.record(g, 50); assert.strictEqual(g.score, 270);
    assert.strictEqual(RB.tickets(450), 20); assert.strictEqual(RB.tickets(90), 3);
  });
  console.log(`rollball: ${n} checks ok (physics)`);
})().catch(e => { console.error(e); process.exit(1); });
