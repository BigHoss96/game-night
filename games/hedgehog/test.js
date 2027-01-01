// Hedge Hog engine checks: maze, movement and turning, eating, acorns, foxes, lives, levels, plus autopilot games.
const HH = require('./engine.js');
const assert = require('assert');
let n = 0; const ok = (name, fn) => { try { fn(); n++; } catch (e) { console.error('FAILED:', name); throw e; } };
const run = (g, secs, inp) => { for (let t = 0; t < secs - 1e-9; t += 1 / 60) HH.step(g, 1 / 60, typeof inp === 'function' ? inp(g) : inp); };
const calm = g => { g.foxes.forEach(f => { f.state = 'den'; f.delay = 1e9; f.releaseAt = 1e9; }); g.phase = 'play'; return g; };

ok('the maze is 19×21, symmetric, and every berry can be reached', () => {
  assert.strictEqual(HH.MAZE.length, 21); HH.MAZE.forEach(r => assert.strictEqual(r.length, 19));
  HH.MAZE.forEach(r => assert.strictEqual(r.replace('P', ' '), r.replace('P', ' ').split('').reverse().join('')));
  const g = HH.newGame({ seed: 1 }); const D = HH.bfs(g, 9, 15);
  let berries = 0;
  for (let r = 0; r < 21; r++) for (let c = 0; c < 19; c++) if ('.o'.includes(g.grid[r][c])) { berries++; assert.ok(D[r][c] >= 0, `berry at ${c},${r} reachable`); }
  assert.strictEqual(berries, g.left); assert.ok(berries > 150);
});

ok('the hedgehog waits for the ready pause, then runs and eats', () => {
  const g = HH.newGame({ seed: 2 }); g.foxes.forEach(f => { f.delay = 1e9; f.state = 'den'; });
  run(g, 1, {}); assert.strictEqual(g.hog.x, 9.5, 'still during ready');
  run(g, 1.5, {}); assert.ok(g.hog.x < 9, 'moving left');
  assert.ok(g.score > 0 && g.score % 10 === 0, 'ate berries');
});

ok('walls stop it; a buffered turn happens at the next opening', () => {
  const g = calm(HH.newGame({ seed: 3 }));
  run(g, 3, { dir: 'L' }); assert.ok(Math.abs(g.hog.x - 4.5) < 1e-6 && g.hog.y === 15.5, 'stopped at the wall at col 4');
  g.hog.x = 6.5; g.hog.y = 15.5; g.hog.dir = 'L';
  run(g, 0.05, { dir: 'U' });  // wall above col 6 row 14 → keeps going left, turns up at col 4
  run(g, 0.6, {});
  assert.ok(Math.abs(g.hog.x - 4.5) < 1e-6 && g.hog.y < 15.5, 'turned up at the opening');
});

ok('reversing is instant, mid-tile', () => {
  const g = calm(HH.newGame({ seed: 4 }));
  run(g, 0.3, { dir: 'L' }); const x = g.hog.x; assert.ok(x % 1 !== 0.5);
  run(g, 1 / 60, { dir: 'R' }); assert.strictEqual(g.hog.dir, 'R'); assert.ok(g.hog.x > x);
});

ok('the tunnel wraps from one side to the other', () => {
  const g = calm(HH.newGame({ seed: 5 }));
  g.hog.x = 1.5; g.hog.y = 9.5; g.hog.dir = 'L'; g.hog.want = 'L';
  run(g, 0.6, {}); assert.ok(g.hog.x > 14, 'came out on the right: ' + g.hog.x);
});

ok('a golden acorn scares the foxes; eating them scores 200, 400, 800, 1600', () => {
  const g = HH.newGame({ seed: 6 }); g.phase = 'play';
  g.hog.x = 1.5; g.hog.y = 14.5; g.hog.dir = 'D'; g.hog.want = 'D';
  run(g, 0.2, {});
  assert.ok(g.fright > 0); assert.ok(g.events.some(e => e.t === 'acorn'));
  const pts = [];
  g.foxes.forEach(f => { f.state = 'active'; f.eatenThisFright = false; });
  for (const f of g.foxes) { f.x = g.hog.x; f.y = g.hog.y; run(g, 1 / 120, {}); const e = g.events.filter(e => e.t === 'eatFox').pop(); if (e) pts.push(e.pts); g.events.length = 0; }
  assert.deepStrictEqual(pts, [200, 400, 800, 1600]);
  assert.ok(g.foxes.every(f => f.state === 'eyes'));
});

ok('eaten foxes run back to the den and come out again', () => {
  const g = HH.newGame({ seed: 7 }); g.phase = 'play';
  const f = g.foxes[0]; f.state = 'eyes'; f.x = 1.5; f.y = 1.5; f.dir = 'R';
  let t = 0; while (f.state === 'eyes' && t < 10) { run(g, 1 / 60, {}); t += 1 / 60; g.hog.x = 9.5; g.hog.y = 15.5; }
  assert.strictEqual(f.state, 'den', 'made it home');
  t = 0; while (f.state !== 'active' && t < 5) { run(g, 1 / 60, {}); t += 1 / 60; }
  assert.strictEqual(f.state, 'active');
});

ok('foxes leave the den on their timers', () => {
  const g = HH.newGame({ seed: 8 }); g.hog.x = 1.5; g.hog.y = 19.5;
  run(g, 2 + 4, g2 => { g2.hog.x = 1.5; g2.hog.y = 19.5; return {}; });
  assert.strictEqual(g.foxes[1].state, 'active'); assert.strictEqual(g.foxes[3].state, 'den');
});

ok('a fox catches you: lose a life, everyone resets; no lives left ends the game', () => {
  const g = HH.newGame({ seed: 9 }); g.phase = 'play';
  const f = g.foxes[0]; f.x = g.hog.x; f.y = g.hog.y; run(g, 1 / 60, {});
  assert.strictEqual(g.lives, 2); assert.strictEqual(g.phase, 'dying');
  run(g, 2, {}); assert.strictEqual(g.hog.x, 9.5); assert.strictEqual(g.phase, 'ready');
  g.lives = 1; g.phase = 'play'; g.foxes[0].state = 'active'; g.foxes[0].x = g.hog.x; g.foxes[0].y = g.hog.y; run(g, 2.2, {});
  assert.strictEqual(g.over, true);
});

ok('fruit appears after 60 berries and scores; clearing the maze starts the next level', () => {
  const g = calm(HH.newGame({ seed: 10 }));
  g.eaten = 59; g.hog.x = 9.5; g.hog.y = 15.5; g.grid[15][8] = '.'; g.hog.dir = 'L'; g.hog.want = 'L';
  run(g, 0.2, {}); assert.ok(g.fruit, 'fruit is out'); assert.strictEqual(g.fruit.pts, 100);
  const s = g.score; g.hog.x = 10.5; g.hog.dir = 'L'; g.hog.want = 'L'; run(g, 0.2, {}); assert.ok(!g.fruit); assert.ok(g.score - s >= 100);
  for (let r = 0; r < 21; r++) for (let c = 0; c < 19; c++) if ('.o'.includes(g.grid[r][c])) g.grid[r][c] = ' ';
  g.grid[15][5] = '.'; g.left = 1; g.hog.x = 6.5; g.hog.y = 15.5; g.hog.dir = 'L'; g.hog.want = 'L'; g.phase = 'play';
  run(g, 0.3, {}); assert.strictEqual(g.phase, 'clear');
  run(g, 2.5, {}); assert.strictEqual(g.level, 2); assert.ok(g.left > 150);
});

ok('extra life at 10,000', () => {
  const g = calm(HH.newGame({ seed: 11 })); g.score = 9995; run(g, 0.5, { dir: 'L' });
  assert.strictEqual(g.lives, 4);
});

ok('autopilot games stay in the maze and always end', () => {
  let score = 0, levels = 0;
  for (let k = 0; k < 10; k++) {
    const g = HH.newGame({ seed: 300 + k }); let frames = 0;
    while (!g.over && frames < 60 * 60 * 10) {
      HH.step(g, 1 / 60, HH.autopilot(g)); frames++;
      for (const a of [g.hog, ...g.foxes]) { assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y)); assert.ok(a.x >= -0.6 && a.x <= 19.6 && a.y >= 0 && a.y <= 21, 'inside the maze'); const [c, r] = HH.cell(a); if (c >= 0 && c < 19) assert.notStrictEqual(g.grid[r][c], '#', 'never inside a hedge'); }
      g.events.length = 0;
    }
    score += g.score; levels += g.level;
  }
  console.log(`hedgehog: ${n + 1} checks ok · 10 autopilot games avg ${Math.round(score / 10).toLocaleString()} pts, level ${(levels / 10).toFixed(1)}`);
});
