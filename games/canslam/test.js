// Can Slam checks with real physics: stacks stand still, a good hit topples cans, misses don't, heavy cans resist, rounds and game over.
const path = require('path'); const assert = require('assert');
const CS = require('./engine.js');
let n = 0; const ok = async (name, fn) => { try { await fn(); n++; } catch (e) { console.error('FAILED:', name); throw e; } };
(async () => {
  const { CANNON } = await import(path.join(__dirname, '../../site/arcade3d.js'));
  const L = CS.L, S = L.shelf;
  const settle = sim => { let t = 0; while (sim.state === 'flying' && t < 6) { sim.step(1 / 60); t += 1 / 60; } };
  const aim = (x, row) => [x, S.top + L.canH * (row + 0.5), S.z];

  await ok('every stack stands perfectly still until it is hit', () => {
    for (let r = 1; r <= CS.STACKS.length; r++) {
      const sim = CS.create(CANNON); sim.stack(r);
      for (const c of sim.cans) c.body.wakeUp();                  // awake, too: a stack must hold on its own
      for (let i = 0; i < 180; i++) sim.world.step(1 / 60);
      assert.strictEqual(sim.standing().length, sim.cans.length, `round ${r} stack holds`);
    }
  });
  await ok('a hard throw at the middle of the pyramid knocks most of it down', () => {
    let total = 0;
    for (const x of [-0.02, 0, 0.02]) { const sim = CS.create(CANNON); sim.toss(aim(x, 0.5), 1); settle(sim); total += sim.cans.length - sim.standing().length; }
    assert.ok(total >= 9, 'knocked ' + total + ' of 18');
  });
  await ok('a throw wide of the shelf knocks nothing', () => {
    const sim = CS.create(CANNON); sim.toss([0.6, S.top + 0.5, S.z], 0.8); settle(sim);
    assert.strictEqual(sim.standing().length, 6);
  });
  await ok('knocking out a bottom can brings down what rests on it', () => {
    const sim = CS.create(CANNON); sim.toss(aim(-L.canR * 2, 0), 0.7); settle(sim);
    const left = sim.cans[0], upper = sim.cans[3];
    assert.ok(sim.isDown(left), 'hit can down'); assert.ok(sim.isDown(upper), 'the can on top came down');
  });
  await ok('a heavy can is much harder to shift than a normal one', () => {
    const moved = heavy => {
      const sim = CS.create(CANNON); sim.stack(5); const c = sim.cans.find(k => heavy ? k.heavy : k.row === 0 && !k.heavy);
      for (const k of sim.cans) if (k.row > 0) { sim.world.removeBody(k.body); }
      sim.cans = sim.cans.filter(k => k.row === 0);
      // how hard the can gets knocked: its top speed in the moment after the hit (the ball's spin is fixed so runs match)
      const rand = Math.random; Math.random = () => 0.5;
      sim.toss([c.body.position.x, c.body.position.y, S.z], 0.3); Math.random = rand;
      let top = 0; for (let k = 0; k < 120; k++) { sim.step(1 / 60); top = Math.max(top, c.body.velocity.length()); }
      return top;
    };
    const h = moved(true), nrm = moved(false);
    assert.ok(h < nrm * 0.6, `heavy knocked to ${h.toFixed(2)} m/s, normal ${nrm.toFixed(2)} m/s`);
  });
  await ok('the game: 10 a can, clear bonus, next round, game over with cans standing', () => {
    const sim = CS.create(CANNON), g = CS.newGame();
    sim.toss([0.6, S.top + 0.5, S.z], 0.8); settle(sim); let r = CS.afterThrow(g, sim);
    assert.strictEqual(r.knocked, 0); assert.strictEqual(g.balls, 2);
    // knock everything over by hand, then count
    sim.cans.forEach(c => c.body.position.y = -1); r = CS.afterThrow(g, sim);
    assert.ok(r.cleared); assert.strictEqual(r.bonus, 50 + 1 * 50); assert.strictEqual(g.score, 60 + 100);
    CS.nextRound(g, sim); assert.strictEqual(g.round, 2); assert.strictEqual(sim.cans.length, 10); assert.strictEqual(g.balls, 3);
    for (let k = 0; k < 3; k++) { sim.toss([0.6, S.top + 0.5, S.z], 0.5); settle(sim); r = CS.afterThrow(g, sim); }
    assert.ok(g.over);
  });
  await ok('random throws always settle and never launch cans into orbit', () => {
    let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 25; i++) {
      const sim = CS.create(CANNON); sim.stack(1 + (i % 6));
      sim.toss([(rnd() - 0.5) * 0.5, S.top + rnd() * 0.5, S.z], rnd()); settle(sim);
      assert.strictEqual(sim.state, 'settled');
      for (const c of sim.cans) { const p = c.body.position; assert.ok(Number.isFinite(p.x) && p.y > -0.5 && p.y < 3 && Math.abs(p.x) < 3, 'can in the booth'); }
    }
    console.log(`canslam: ${n + 1} checks ok (physics)`);
  });
})().catch(e => { console.error(e); process.exit(1); });
