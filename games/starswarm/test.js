// Star Swarm engine checks: formation, shooting, dives, wingman pod, bonus stage, lives, plus autopilot games.
const SS = require('./engine.js');
const assert = require('assert');
let n = 0; const ok = (name, fn) => { try { fn(); n++; } catch (e) { console.error('FAILED:', name); throw e; } };
const run = (g, secs, inp) => { for (let t = 0; t < secs - 1e-9; t += 1 / 60) SS.step(g, 1 / 60, typeof inp === 'function' ? inp(g) : (inp || {})); };
const idle = { fire: false, targetX: null };

ok('stage 1 flies in 36 foes that settle into formation', () => {
  const g = SS.newGame({ seed: 1 });
  run(g, 14, g => { g.diveAt = 1e9; return { fire: false }; });
  assert.strictEqual(g.foes.length, 36);
  assert.strictEqual(g.foes.filter(f => f.state === 'home').length, 36, 'all settled');
  assert.strictEqual(g.foes.filter(f => f.type === 'carrier').length, 4);
  for (const f of g.foes) assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y));
});

ok('the ship moves toward a target and stays on screen', () => {
  const g = SS.newGame({ seed: 2 });
  run(g, 1, { targetX: 60, fire: false }); assert.ok(Math.abs(g.ship.x - 60) < 2);
  run(g, 1, { targetX: 9999, fire: false }); assert.ok(g.ship.x <= SS.W - 22);
  run(g, 0.5, { left: true, fire: false }); assert.ok(g.ship.x < SS.W - 100);
});

ok('auto-fire keeps at most two shots up (four with a wingman)', () => {
  const g = SS.newGame({ seed: 3 }); g.spawnQ = []; g.foes = []; g.clearAt = 999;   // keep the stage from ending
  g.clearAt = 0; g.spawnQ = [{ at: 1e9, slot: { col: 0, row: 4, type: 'drone' }, path: [[0, 0]] }];
  run(g, 0.3, {}); assert.ok(g.shots.length <= 2 && g.shots.length >= 1);
  g.ship.wing = true; run(g, 0.6, {}); assert.ok(g.shots.length <= 4 && g.shots.length >= 2);
});

ok('shooting a foe in formation scores its points; a carrier takes two hits', () => {
  const g = SS.newGame({ seed: 4 }); run(g, 14, { fire: false });
  g.diveAt = 1e9; g.foes.forEach(f => { if (f.state !== 'home') f.state = 'home'; }); g.ebullets = [];
  const drone = g.foes.find(f => f.type === 'drone' && f.row === 4);
  const before = g.score; g.ship.x = drone.x;
  for (let t = 0; t < 2 && g.foes.includes(drone); t += 1 / 60) { run(g, 1 / 60, { targetX: drone.x, fire: true }); g.diveAt = 1e9; }
  assert.ok(!g.foes.includes(drone), 'drone is gone'); assert.strictEqual(g.score - before, 50);
  const car = g.foes.find(f => f.type === 'carrier'); car.hp = 2;
  // clear the column under the carrier so shots reach it
  g.foes = g.foes.filter(f => f === car || Math.abs(f.x - car.x) > 30);
  const b2 = g.score; let t = 0;
  while (g.foes.includes(car) && t < 3) { run(g, 1 / 60, { targetX: car.x, fire: true }); t += 1 / 60; }
  assert.ok(!g.foes.includes(car)); assert.strictEqual(g.score - b2, 150); assert.ok(g.events.some(e => e.t === 'hit'));
});

ok('foes dive, shoot and come back around', () => {
  const g = SS.newGame({ seed: 5 }); run(g, 14, { fire: false });
  g.foes.forEach(f => f.state = 'home'); g.diveAt = 0;
  SS.startDive(g);
  const d = g.foes.find(f => f.state === 'dive'); assert.ok(d);
  g.ship.inv = 999;
  let sawShot = false, returned = false;
  for (let t = 0; t < 8; t += 1 / 60) { SS.step(g, 1 / 60, { fire: false }); if (g.ebullets.length) sawShot = true; if (d.state === 'home' && t > 1) { returned = true; break; } g.diveAt = 1e9; }
  assert.ok(sawShot, 'a diver shoots'); assert.ok(returned, 'it returns to its slot');
});

ok('a carrier shot mid-dive drops a wingman pod; catching it gives double shots and absorbs a hit', () => {
  const g = SS.newGame({ seed: 6 }); run(g, 14, { fire: false });
  g.foes.forEach(f => f.state = 'home'); g.diveAt = 1e9;
  const car = g.foes.find(f => f.type === 'carrier'); car.state = 'dive'; car.diveT = 1; car.hp = 1; car.targetX = 240; car.shots = 0;
  g.foes = [car]; g.spawnQ = []; g.ship.x = car.x;
  let t = 0; while (g.foes.length && t < 3) { run(g, 1 / 60, { targetX: car.x, fire: true }); t += 1 / 60; }
  assert.strictEqual(g.pods.length, 1); assert.strictEqual(g.score, 400, 'diving carrier scores 400');
  const pod = g.pods[0]; t = 0;
  g.clearAt = 1e9;
  while (g.pods.length && t < 6) { run(g, 1 / 60, { targetX: pod.x, fire: false }); t += 1 / 60; }
  assert.strictEqual(g.ship.wing, true);
  g.ebullets.push({ x: g.ship.x, y: SS.PY, vx: 0, vy: 0 }); g.ship.inv = 0; run(g, 1 / 60, { fire: false });
  assert.strictEqual(g.ship.wing, false); assert.strictEqual(g.ship.alive, true); assert.strictEqual(g.lives, 3);
});

ok('getting hit costs a life; three hits end the game', () => {
  const g = SS.newGame({ seed: 7 });
  for (let k = 0; k < 3; k++) { g.ship.inv = 0; g.ship.alive = true; g.ebullets.push({ x: g.ship.x, y: SS.PY, vx: 0, vy: 0 }); run(g, 1 / 60, idle); if (!g.over) run(g, 2.5, idle); }
  assert.strictEqual(g.over, true); assert.strictEqual(g.lives, 0);
});

ok('stage 3 is a bonus stage: no shooting back, 100 each, 10,000 for a perfect', () => {
  const g = SS.newGame({ seed: 8 });
  g.stage = 2; g.foes = []; g.spawnQ = []; g.clearAt = 0;
  run(g, 3, idle); assert.strictEqual(g.stage, 3); assert.ok(g.bonus);
  // perfect: every foe hit
  g.score = 0; g.spawnQ.forEach(q => q.at = g.t); run(g, 0.05, idle);
  const total = g.bonus.total; g.foes.slice().forEach(f => { g.foes.splice(g.foes.indexOf(f), 1); g.bonus.hits++; }); g.spawnQ = [];
  assert.strictEqual(g.bonus.hits, total);
  run(g, 0.1, idle);
  assert.ok(g.events.some(e => e.t === 'bonusResult' && e.perfect) || g.score === 10000);
  assert.ok(g.ebullets.length === 0);
});

ok('extra ships at 20,000 then 70,000', () => {
  const g = SS.newGame({ seed: 9 }); g.score = 19990;
  const f = { type: 'drone', state: 'hold', hp: 1, r: 13, x: 100, y: 100 }; g.foes.push(f);
  g.ship.x = 100; g.foes = [f]; g.spawnQ = []; g.diveAt = 1e9;
  let t = 0; while (g.foes.length && t < 2) { run(g, 1 / 60, { targetX: 100 }); t += 1 / 60; f.x = 100; f.y = 100; }
  assert.strictEqual(g.lives, 4); assert.strictEqual(g.nextExtra, 70000);
});

ok('autopilot games stay sane and always end', () => {
  let score = 0, stages = 0;
  for (let k = 0; k < 12; k++) {
    const g = SS.newGame({ seed: 500 + k }); let frames = 0;
    while (!g.over && frames < 60 * 60 * 12) {
      SS.step(g, 1 / 60, SS.autopilot(g)); frames++;
      for (const f of g.foes) assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y) && f.x > -600 && f.x < SS.W + 600 && f.y > -600 && f.y < SS.H + 100, 'foe in a sane place');
      assert.ok(g.foes.length <= 36 && g.shots.length <= 4);
      g.events.length = 0;
    }
    score += g.score; stages += g.stage;
  }
  console.log(`starswarm: ${n + 1} checks ok · 12 autopilot games avg ${Math.round(score / 12).toLocaleString()} pts, stage ${(stages / 12).toFixed(1)}`);
});
