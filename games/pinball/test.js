// Pinball: physics and rules checks, plus a long simulated session with a simple flipping bot.
const assert = require('assert');
const B = require('./engine.js');
const run = (g, secs, each) => { for (let t = 0; t < secs; t += 1 / 60) { if (each) each(g, t); B.step(g, 1 / 60); } };
const fresh = () => { const g = B.newGame([{ name: 'A' }]); B.startBall(g); g.phase = 'play'; g.save = 0; return g; };
const ball = (g, x, y, vx, vy) => { g.balls = [{ x, y, vx, vy, lane: false, ramp: null, still: 0 }]; return g.balls[0]; };

// 1. full plunger: the ball leaves the lane and reaches the upper playfield
{ const g = B.newGame([{ name: 'A' }]); B.startBall(g); run(g, 0.3);
  assert(B.launch(g, 1), 'launch works with the ball on the plunger');
  let top = 999, left = false; run(g, 1.6, g => { const b = g.balls[0]; if (b) { top = Math.min(top, b.y); if (b.x < 440) left = true; } });
  assert(top < 120 && left, `launched ball reaches the top and enters the field (top ${top.toFixed(0)})`); }
// 2. weak plunger: ball falls back onto the plunger, still servable
{ const g = B.newGame([{ name: 'A' }]); B.startBall(g); run(g, 0.2); B.launch(g, 0); g.balls[0].vy = -500; run(g, 2);
  assert(g.balls[0].lane && g.balls[0].y > 900, 'a weak shot comes back to the plunger'); }
// 3. a held flipper fires a resting ball up the table
{ const g = fresh(); const f = B.T.flippers[0];
  B.press(g, 'L', true); run(g, 0.1);
  const a = g.flip.L.a, nx = Math.sin(a), ny = -Math.cos(a);
  ball(g, f.px + 50 * Math.cos(a) + nx * 20, f.py + 50 * Math.sin(a) + ny * 20, 0, 0); run(g, 0.6);   // cradled
  assert(g.balls[0] && g.balls[0].y < f.py + 10, 'ball cradles on a raised flipper');
  B.press(g, 'L', false); let k = 0; while (g.balls[0] && g.balls[0].x < f.px + 38 && k++ < 120) B.step(g, 1 / 120);   // let it roll down the flipper
  B.press(g, 'L', true);
  let minVy = 0; run(g, 0.2, g => { if (g.balls[0]) minVy = Math.min(minVy, g.balls[0].vy); });
  assert(minVy < -1300, `flipper shot is strong (vy ${minVy.toFixed(0)})`); }
// 4. a fast ball hitting a raised flipper doesn't tunnel through it
{ for (const vy of [1800, 2400, 2700]) {
    const g = fresh(); B.press(g, 'L', true); run(g, 0.1);
    const f = B.T.flippers[0], a = g.flip.L.a, mx = f.px + 40 * Math.cos(a), my = f.py + 40 * Math.sin(a);
    ball(g, mx, my - 120, 0, vy); run(g, 0.15);
    assert(g.balls[0].y < my, `ball at ${vy}px/s bounced off the flipper (y ${g.balls[0].y.toFixed(0)} vs flipper ${my.toFixed(0)})`); } }
// 5. bumper kicks, scores and gains a yard
{ const g = fresh(); const m = B.T.bumpers[2]; ball(g, m.x, m.y - 60, 0, 300); const s0 = g.players[0].score, y0 = g.yards;
  run(g, 0.3); assert(g.players[0].score >= s0 + 1000 && g.yards > y0, 'bumper scored'); assert(g.events.some(e => e.t === 'bumper')); }
// 6. drop targets: all four light the long pass; the ramp then gains 40 yards
{ const g = fresh(); [0, 1, 2].forEach(k => { g.drops[k] = true; });
  const w = B.T.drops[3]; ball(g, w.a[0] + 40, (w.a[1] + w.b[1]) / 2, -900, 0); run(g, 0.2);
  assert(g.drops.every(Boolean) && g.passLit, 'bank down lights the pass');
  g.yards = 30; ball(g, 404, 425, 0, -1200); run(g, 0.1);
  assert(g.yards === 70 && !g.passLit, 'long pass on the ramp: +40'); }
// 7. ramp ride ends in the left inlane
{ const g = fresh(); ball(g, 404, 425, 0, -1200); let rode = false; run(g, 2.5, g => { if (g.balls[0] && g.balls[0].ramp) rode = true; });
  assert(rode, 'ball rode the ramp'); assert(g.events.some(e => e.t === 'rampDone')); }
// 8. touchdown at 100 yards, the extra point while the goal is lit, multiball on the second TD
{ const g = fresh(); g.yards = 95; ball(g, 404, 425, 0, -1200); run(g, 0.05);
  assert.strictEqual(g.tds, 1); assert(g.goalUntil > g.t); assert(g.players[0].score >= 50000);
  const w = B.T.goal; ball(g, 241, w.a[1] + 40, 0, -900); run(g, 0.1); assert(g.events.some(e => e.t === 'xp'), 'extra point');
  g.yards = 99; B.T && (() => { const m = B.T.bumpers[2]; ball(g, m.x, m.y - 60, 0, 300); })(); run(g, 0.3);
  assert.strictEqual(g.tds, 2); assert(g.drill, 'second TD starts the drill'); run(g, 1.5); assert(g.balls.length >= 2, 'multiball adds a ball'); }
// 9. R-U-N lanes raise the multiplier; flippers rotate lit lanes
{ const g = fresh(); g.skillLive = false; g.runLit = [true, false, false]; B.press(g, 'R', true); B.press(g, 'R', false); assert.deepStrictEqual(g.runLit, [false, true, false]);
  g.runLit = [true, true, false]; const L = B.T.lanes[2]; ball(g, L.x, L.y - 30, 0, 200); run(g, 0.1); assert.strictEqual(g.mult, 2); }
// 10. ball save, then end of ball with bonus, then the next ball / game over
{ const g = B.newGame([{ name: 'A' }, { name: 'B' }]); B.startBall(g); run(g, 0.2); B.launch(g, 0.6); run(g, 0.1);
  ball(g, 241, 970, 0, 600); run(g, 0.2); assert(g.events.some(e => e.t === 'saved') && g.balls.length === 1, 'ball save');
  g.save = 0; ball(g, 241, 970, 0, 600); run(g, 0.2); assert.strictEqual(g.phase, 'bonus');
  B.nextBall(g); assert.strictEqual(g.cur, 1, 'next player'); assert.strictEqual(g.ballNo, 1); }

// 11. long simulated sessions: a bot flips when the ball is near a flipper. Nothing escapes the table or goes NaN,
//     every game ends, and shots reach every feature.
const seen = {}; let games = 0, totalScore = 0, secs = 0;
for (let s = 0; s < 30; s++) {
  const g = B.newGame([{ name: 'Bot' }]); B.startBall(g);
  let guard = 0, chargeT = 0; const bot = { L: { hold: 0, rest: 0 }, R: { hold: 0, rest: 0 } };
  while (!g.over && guard++ < 60 * 60 * 15) {
    if (g.phase === 'bonus') { B.nextBall(g); continue; }
    if (g.balls.some(b => b.lane && b.y > 900 && Math.abs(b.vy) < 30)) { chargeT += 1 / 60; if (chargeT > 0.4) { B.launch(g, 0.55 + 0.45 * ((s * 7 + guard) % 10) / 10); chargeT = 0; } }
    for (const side of ['L', 'R']) {
      const f = B.T.flippers[side === 'L' ? 0 : 1], st = bot[side];
      const zone = b => !b.ramp && Math.abs(b.x - (f.px + (side === 'L' ? 42 : -42))) < 40 && b.y > f.py - 60 && b.y < f.py + 20;
      if (st.hold > 0) { st.hold -= 1 / 60; B.press(g, side, true); continue; }
      if (st.rest > 0) { st.rest -= 1 / 60; B.press(g, side, false); continue; }
      if (g.balls.some(b => zone(b) && b.vy > 40)) { st.hold = 0.18; st.rest = 0.25; B.press(g, side, true); }
      else B.press(g, side, false);
    }
    B.step(g, 1 / 60); secs += 1 / 60;
    for (const b of g.balls) { assert(Number.isFinite(b.x) && Number.isFinite(b.y), 'finite'); assert(b.x > 5 && b.x < 515 && b.y > 5, `ball inside the table (${b.x.toFixed(0)},${b.y.toFixed(0)})`); }
    g.events.forEach(e => { seen[e.t] = (seen[e.t] || 0) + 1; }); g.events.length = 0;
  }
  if (!g.over) console.log('stuck at', g.balls.map(b => [b.x.toFixed(0), b.y.toFixed(0), b.vx.toFixed(0), b.vy.toFixed(0)]));
  assert(g.over, 'game ends'); games++; totalScore += g.players[0].score;
}
console.log(`pinball: ${games} bot games, avg ${Math.round(totalScore / games).toLocaleString()} pts, ${(secs / games).toFixed(0)}s/game; events ${JSON.stringify(seen)}`);
['bumper', 'sling', 'lane', 'ramp', 'drop', 'drain'].forEach(k => assert(seen[k] > 0, 'the bot reached ' + k));
