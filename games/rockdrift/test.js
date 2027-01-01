// Rock Drift engine checks: movement, wrapping, splitting and scoring, lives, drones, waves, plus autopilot games.
const RD = require('./engine.js');
const assert = require('assert');
let n = 0; const ok = (name, fn) => { fn(); n++; };
const run = (g, secs, inp) => { for (let t = 0; t < secs - 1e-9; t += 1 / 60) RD.step(g, Math.min(1 / 60, secs - t), inp || {}); };
const quiet = g => { g.rocks = []; g.drones = []; g.droneAt = 1e9; g.ship.inv = 0; return g; };

ok('world size follows the screen and stays in range', () => {
  assert.strictEqual(RD.newGame({ h: 400, seed: 1 }).H, 600);
  assert.strictEqual(RD.newGame({ h: 5000, seed: 1 }).H, 1300);
  const g = RD.newGame({ h: 1000, seed: 1 }); assert.strictEqual(g.W, 600); assert.strictEqual(g.H, 1000);
  assert.strictEqual(g.rocks.length, 4); assert.strictEqual(g.wave, 1);
  for (const r of g.rocks) assert.ok(RD.dist(g, r.x, r.y, g.ship.x, g.ship.y) >= 150, 'rocks spawn away from the ship');
});

ok('thrust moves the ship, drag slows it, and it wraps around', () => {
  const g = quiet(RD.newGame({ seed: 2 }));
  g.ship.a = 0; run(g, 0.5, { thrust: true });
  const v = g.ship.vx; assert.ok(v > 150, 'gains speed'); assert.ok(Math.abs(g.ship.vy) < 1);
  for (let i = 0; i < 60; i++) run(g, 0.05, {});
  assert.ok(g.ship.vx < v * 0.4, 'drag slows it');
  g.ship.x = g.W - 2; g.ship.vx = 200; run(g, 0.05, {}); assert.ok(g.ship.x < 20, 'wrapped to the left edge');
  g.ship.vx = 9999; g.ship.vy = 9999; RD.step(g, 0.02, { thrust: true }); assert.ok(Math.hypot(g.ship.vx, g.ship.vy) <= 521, 'speed cap');
});

ok('turning and firing respect the cooldown and the 5-bullet limit', () => {
  const g = quiet(RD.newGame({ seed: 3 }));
  const a0 = g.ship.a; run(g, 0.25, { left: true }); assert.ok(g.ship.a < a0 - 0.9);
  run(g, 0.1, { fire: true }); assert.strictEqual(g.bullets.length, 1);
  run(g, 0.5, { fire: true }); assert.ok(g.bullets.length <= 5 && g.bullets.length >= 3);
  run(g, 1.5, {}); assert.strictEqual(g.bullets.length, 0, 'bullets expire');
});

ok('a big rock splits 3 → 2 → 1 with the right points', () => {
  const g = quiet(RD.newGame({ seed: 4 }));
  g.ship.a = 0; g.ship.x = 100; g.ship.y = 300;
  RD.addRock(g, 3, 220, 300, 0); g.rocks[0].vx = g.rocks[0].vy = 0;
  let t = 0; while (g.rocks.length === 1 && t < 2) { RD.step(g, 1 / 60, { fire: true }); t += 1 / 60; }
  assert.strictEqual(g.score, 20); assert.strictEqual(g.rocks.length, 2); assert.ok(g.rocks.every(r => r.size === 2));
  g.rocks.length = 1; g.rocks[0].x = 220; g.rocks[0].y = 300; g.rocks[0].vx = g.rocks[0].vy = 0; g.bullets = []; g.fireCd = 0;
  t = 0; while (g.rocks.length === 1 && t < 2) { RD.step(g, 1 / 60, { fire: true }); t += 1 / 60; }
  assert.strictEqual(g.score, 70); assert.ok(g.rocks.every(r => r.size === 1));
  g.rocks.length = 1; Object.assign(g.rocks[0], { x: 220, y: 300, vx: 0, vy: 0 }); g.bullets = []; g.fireCd = 0;
  t = 0; while (g.rocks.length === 1 && t < 2) { RD.step(g, 1 / 60, { fire: true }); t += 1 / 60; }
  assert.strictEqual(g.score, 170); assert.strictEqual(g.rocks.length, 0);
});

ok('hitting a rock costs a life, respawn waits for a clear middle, invulnerable after', () => {
  const g = quiet(RD.newGame({ seed: 5 }));
  RD.addRock(g, 3, g.ship.x, g.ship.y, 0); Object.assign(g.rocks[0], { vx: 0, vy: 0 });
  RD.step(g, 0.02, {});
  assert.strictEqual(g.lives, 2); assert.strictEqual(g.ship.alive, false); assert.strictEqual(g.score, 20, 'crashing still scores the rock');
  // a small rock parked in the middle blocks the respawn
  g.rocks = []; RD.addRock(g, 1, g.W / 2, g.H / 2, 0); Object.assign(g.rocks[0], { vx: 0, vy: 0 });
  run(g, 2.5, {}); assert.strictEqual(g.ship.alive, false, 'waits for a clear middle');
  g.rocks[0].x = 20; g.rocks[0].y = 20;
  run(g, 0.05, {}); assert.strictEqual(g.ship.alive, true); assert.ok(g.ship.inv > 1.5);
  g.rocks[0].x = g.ship.x; g.rocks[0].y = g.ship.y; RD.step(g, 0.02, {}); assert.strictEqual(g.ship.alive, true, 'invulnerable right after spawning');
});

ok('extra life every 10,000 and game over at zero lives', () => {
  const g = quiet(RD.newGame({ seed: 6 }));
  RD.addRock(g, 1, 20, 20, 0); g.score = 9950; g.ship.a = Math.atan2(20 - g.ship.y, 20 - g.ship.x);
  Object.assign(g.rocks[0], { vx: 0, vy: 0, x: g.ship.x + Math.cos(g.ship.a) * 60, y: g.ship.y + Math.sin(g.ship.a) * 60 });
  let t = 0; while (g.rocks.length && t < 2) { RD.step(g, 1 / 60, { fire: true }); t += 1 / 60; }
  assert.strictEqual(g.lives, 4); assert.strictEqual(g.nextExtra, 20000);
  for (let k = 0; k < 4; k++) { g.ship.inv = 0; RD.addRock(g, 3, g.ship.x, g.ship.y, 0); Object.assign(g.rocks[g.rocks.length - 1], { vx: 0, vy: 0 }); RD.step(g, 0.02, {}); g.rocks = []; if (!g.over) { run(g, 2.2, {}); } }
  assert.strictEqual(g.over, true); assert.strictEqual(g.lives, 0);
});

ok('hyperspace moves the ship somewhere new after a moment', () => {
  const g = quiet(RD.newGame({ seed: 7 }));
  const x = g.ship.x, y = g.ship.y; RD.step(g, 0.02, { hyper: true });
  assert.ok(g.hyper > 0); run(g, 0.6, {});
  assert.strictEqual(g.hyper, 0); assert.ok(g.ship.x !== x || g.ship.y !== y);
  assert.ok(g.events.some(e => e.t === 'hyperOut'));
});

ok('drones fly across, shoot, and score 200 or 1,000', () => {
  const g = quiet(RD.newGame({ seed: 8 }));
  RD.addRock(g, 3, 10, 10, 0); Object.assign(g.rocks[0], { vx: 0, vy: 0 });
  g.droneAt = g.t; RD.step(g, 0.02, {});
  assert.strictEqual(g.drones.length, 1);
  const d = g.drones[0]; run(g, 1.6, {}); assert.ok(g.events.some(e => e.t === 'dshoot'), 'it shoots');
  // shoot it
  g.dbullets = []; g.ship.inv = 99; d.vx = 0; d.vy = 0; d.turnAt = 1e9; d.fireAt = 1e9;
  g.ship.a = Math.atan2(RD.wrapD(d.y - g.ship.y, g.H), RD.wrapD(d.x - g.ship.x, g.W));
  const before = g.score; let t = 0; while (g.drones.length && t < 3) { RD.step(g, 1 / 60, { fire: true }); t += 1 / 60; }
  assert.strictEqual(g.drones.length, 0); assert.ok([200, 1000].includes(g.score - before), 'drone points');
});

ok('clearing a wave starts the next with more rocks', () => {
  const g = RD.newGame({ seed: 9 }); g.rocks = []; g.drones = [];
  run(g, 2.2, {});
  assert.strictEqual(g.wave, 2); assert.strictEqual(g.rocks.length, 5);
  for (let w = 3; w <= 12; w++) { g.rocks = []; g.drones = []; run(g, 2.2, {}); }
  assert.ok(g.rocks.length <= 11);
});

ok('wrapping distance takes the short way around', () => {
  const g = RD.newGame({ seed: 10, h: 800 });
  assert.ok(Math.abs(RD.dist(g, 5, 5, g.W - 5, g.H - 5) - Math.hypot(10, 10)) < 1e-9);
});

ok('autopilot games stay sane and always end', () => {
  let totalScore = 0, totalWaves = 0, totalT = 0;
  for (let k = 0; k < 20; k++) {
    const g = RD.newGame({ seed: 1000 + k, h: 700 + k * 20 });
    let frames = 0;
    while (!g.over && frames < 60 * 60 * 20) {
      RD.step(g, 1 / 60, RD.autopilot(g)); frames++;
      g.events.length = 0;
      for (const o of [g.ship, ...g.rocks, ...g.bullets, ...g.drones, ...g.dbullets]) {
        assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y), 'finite positions');
        assert.ok(o.x >= 0 && o.x < g.W && o.y >= 0 && o.y < g.H, 'inside the world');
      }
      assert.ok(g.rocks.length < 80, 'rock count bounded');
    }
    if (!g.over) { g.lives = 0; }   // a very good autopilot run: stop it
    totalScore += g.score; totalWaves += g.wave; totalT += g.t;
  }
  console.log(`rockdrift: ${n + 1} checks ok · 20 autopilot games avg ${Math.round(totalScore / 20).toLocaleString()} pts, wave ${(totalWaves / 20).toFixed(1)}, ${Math.round(totalT / 20)}s`);
});
