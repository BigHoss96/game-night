// Pinball engine: table geometry, physics and rules. Pure JS, no DOM — src.html draws it, test.js checks it.
//
// Table "Gridiron" (an original football table). Units are table pixels: 520 wide × 980 tall, y grows downward
// (gravity pulls toward the flippers). Physics runs in small fixed steps (1/600 s) so a fast ball can't tunnel
// through a flipper or a wall.
//
// Rules in one breath: every shot gains yards. Reach the end zone (100) for a TOUCHDOWN, then kick the extra point
// through the goal post while it's lit. Knock down P-A-S-S to light a long pass on the ramp. Roll R-U-N lanes to
// raise the bonus multiplier. The second touchdown (and every third after) starts the TWO-MINUTE DRILL: 2-ball
// multiball with ramp jackpots. Ball save at the start of every ball; 3 balls per player.
(function (root) {
'use strict';
const W = 520, H = 980, R = 11;                     // table size, ball radius
const G = 1700, STEP = 1 / 600, MAXV = 2700;          // gravity (px/s²), physics step, speed cap
const CX = 241;                                       // playfield centre line (between the flipper pivots)

// ---------------- the table ----------------
const seg = (ax, ay, bx, by, o) => Object.assign({ a: [ax, ay], b: [bx, by], e: 0.5 }, o || {});
function arc(cx, cy, r, a0, a1, n, o) {
  const out = []; let px = cx + r * Math.cos(a0), py = cy + r * Math.sin(a0);
  for (let i = 1; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a); out.push(seg(px, py, x, y, o)); px = x; py = y; }
  return out;
}
const poly = (pts, o) => pts.slice(1).map((p, i) => seg(pts[i][0], pts[i][1], p[0], p[1], o));
function buildTable() {
  const walls = [].concat(
    seg(20, 990, 20, 260, { e: 0.45 }),                                   // left outer wall
    arc(260, 260, 240, Math.PI, 2 * Math.PI, 48, { e: 0.35 }),            // the top arch
    seg(500, 260, 500, 990, { e: 0.45 }),                                 // right outer wall (shooter lane side)
    seg(462, 990, 462, 300, { e: 0.45 }),                                 // shooter lane divider
    seg(462, 952, 500, 952, { e: 0.2, plunger: true }),                   // plunger tip
    // left orbit inner wall, top curl
    poly([[58, 560], [58, 330], [84, 270]], { e: 0.45 }),
    // top lane posts (R U N)
    [171, 221, 271, 321].map(x => seg(x, 72, x, 124, { e: 0.4, post: true })),
    // right ramp mouth: two side walls and a back wall
    seg(378, 452, 378, 350, { e: 0.45 }), seg(430, 452, 430, 350, { e: 0.45 }), seg(378, 350, 430, 350, { e: 0.3 }),
    // inlane / outlane guides
    poly([[52, 700], [52, 800], [150, 857]], { e: 0.4 }),
    poly([[430, 700], [430, 800], [332, 857]], { e: 0.4 }),
    // slingshot bodies (the kicking faces are in `slings`)
    poly([[88, 705], [88, 790], [130, 818]], { e: 0.4 }),
    poly([[394, 705], [394, 790], [352, 818]], { e: 0.4 }),
  ).flat();
  // one-way gates: pass only in direction `pass` (ball moving against it bounces)
  const gates = [
    seg(462, 300, 500, 272, { e: 0.3, pass: [0, -1], id: 'shooter' }),   // out of the shooter lane, never back in
    seg(20, 556, 60, 602, { e: 0.3, pass: [0, -1], id: 'orbit' }),       // into the left orbit from below only; tips returning balls into the field
  ];
  const slings = [
    seg(88, 705, 130, 818, { e: 0.6, kick: 820, id: 'slingL' }),
    seg(394, 705, 352, 818, { e: 0.6, kick: 820, id: 'slingR' }),
  ];
  const bumpers = [
    { id: 'b1', x: 196, y: 245, r: 26, kick: 950 },
    { id: 'b2', x: 286, y: 245, r: 26, kick: 950 },
    { id: 'b3', x: 241, y: 318, r: 26, kick: 950 },
  ];
  const posts = [{ x: 52, y: 700, r: 5 }, { x: 430, y: 700, r: 5 }, { x: 378, y: 452, r: 5 }, { x: 430, y: 452, r: 5 }];
  // P-A-S-S drop targets on the face of the orbit wall
  const drops = [0, 1, 2, 3].map(k => seg(63, 402 + k * 25, 63, 424 + k * 25, { e: 0.35, id: 'drop' + k, k }));
  const goal = seg(223, 176, 259, 176, { e: 0.55, id: 'goal' });           // goal post standup target (hit from below)
  const lanes = [196, 246, 296].map((x, k) => ({ id: 'lane' + k, k, x, y: 100, r: 13 }));
  const flippers = [
    { side: 'L', px: 153, py: 872, len: 78, r1: 11, r2: 6, rest: 0.49, up: -0.45 },
    { side: 'R', px: 329, py: 872, len: 78, r1: 11, r2: 6, rest: Math.PI - 0.49, up: Math.PI + 0.45 },
  ];
  // the ramp: enter its mouth moving up, ride the plastic over the top, drop into the left inlane
  const rampPath = [[404, 390], [412, 300], [420, 200], [400, 120], [340, 78], [241, 66], [150, 80], [96, 140], [70, 230], [62, 330], [70, 470], [72, 600], [70, 690]];
  const field = Array.from({ length: 10 }, (_, k) => ({ x: CX, y: 792 - k * 30 }));   // yard-line lights: own 10 … 100
  return { walls, gates, slings, bumpers, posts, drops, goal, lanes, flippers, rampPath, field,
    rampSensor: { x0: 380, x1: 428, y0: 360, y1: 430 }, orbitSensor: { x0: 20, x1: 58, y: 430 }, shooter: { x: 481, y: 940 } };
}
const T = buildTable();

// ---------------- game state ----------------
function newGame(players, rng) {
  return {
    rng: rng ? 1 : 0,
    players: players.map(p => ({ name: p.name, score: 0, ball: 1, tds: 0, extra: 0 })),
    cur: 0, ballNo: 1, maxBalls: 3, over: false, t: 0,
    balls: [], flip: { L: { a: T.flippers[0].rest, w: 0, held: false }, R: { a: T.flippers[1].rest, w: 0, held: false } },
    yards: 25, gained: 0, tds: 0, mult: 1, runLit: [false, false, false], skill: 1, skillLive: true, drops: [false, false, false, false], dropsReset: 0,
    passLit: false, goalUntil: 0, drill: 0, drillUntil: 0, jackpot: 25000, save: 0, saveUsed: false, extraLit: false,
    plunger: 0, bumpFlash: {}, slingFlash: {}, events: [], msgs: [], phase: 'serve', lockQueue: 0, endBonus: null, lastTD: 0,
  };
}
const P = g => g.players[g.cur];
function award(g, pts, why) { const m = g.drill ? 2 : 1; P(g).score += pts * m; if (why) g.events.push({ t: 'score', pts: pts * m, why }); }
function say(g, text, sub, ms) { g.msgs.push({ text, sub: sub || '', at: g.t, until: g.t + (ms || 1800) / 1000 }); }
// Put a fresh ball on the plunger
function serve(g) {
  g.balls = [{ x: T.shooter.x, y: T.shooter.y, vx: 0, vy: 0, lane: true, ramp: null, still: 0 }];
  g.phase = 'serve'; g.skillLive = true; g.skill = Math.floor(Math.random() * 3); g.saveUsed = false;
  g.save = 0; g.plunger = 0;
}
function startBall(g) {
  g.yards = 25; g.gained = 0; g.mult = 1; g.runLit = [false, false, false]; g.drops = [false, false, false, false]; g.passLit = false; g.goalUntil = 0;
  g.drill = 0; g.lockQueue = 0; g.endBonus = null;
  serve(g);
  say(g, P(g).name.toUpperCase(), 'BALL ' + g.ballNo, 1500);
}
// Launch the ball in the lane with plunger power 0..1
function launch(g, power) {
  const b = g.balls.find(x => x.lane && Math.abs(x.vy) < 40 && x.y > 900);
  if (!b) return false;
  b.vy = -(1300 + 1250 * Math.max(0, Math.min(1, power)));
  b.vx = 0;
  if (g.phase === 'serve') { g.phase = 'play'; g.save = g.t + 12; }
  g.events.push({ t: 'launch' });
  return true;
}
// Flipper buttons. Pressing also rotates the lit R-U-N lanes (and the skill-shot lane before launch).
function press(g, side, down) {
  const f = g.flip[side];
  if (down && !f.held) {
    g.events.push({ t: 'flip', side });
    if (g.phase === 'serve' && g.skillLive) g.skill = (g.skill + (side === 'R' ? 1 : 2)) % 3;
    else { const L = g.runLit; g.runLit = side === 'R' ? [L[2], L[0], L[1]] : [L[1], L[2], L[0]]; }
  }
  f.held = down;
}
function nudge(g, dx) { g.balls.forEach(b => { if (!b.ramp && !b.lane) { b.vx += dx * 140; b.vy -= 90; } }); g.events.push({ t: 'nudge' }); }

// ---------------- physics ----------------
function closest(p, a, b) {
  const abx = b[0] - a[0], aby = b[1] - a[1], L2 = abx * abx + aby * aby;
  let u = L2 ? ((p.x - a[0]) * abx + (p.y - a[1]) * aby) / L2 : 0; u = Math.max(0, Math.min(1, u));
  return { x: a[0] + abx * u, y: a[1] + aby * u, u };
}
// Bounce ball b off a point q (with the surface moving at sv) — returns the impact speed or 0
function bounce(b, qx, qy, rad, e, svx, svy, fric) {
  let dx = b.x - qx, dy = b.y - qy; const d = Math.hypot(dx, dy);
  if (d >= R + rad || d === 0) return 0;
  dx /= d; dy /= d;
  b.x = qx + dx * (R + rad); b.y = qy + dy * (R + rad);
  const rvx = b.vx - (svx || 0), rvy = b.vy - (svy || 0), vn = rvx * dx + rvy * dy;
  if (vn >= 0) return 0.0001;
  let nvx = rvx - (1 + e) * vn * dx, nvy = rvy - (1 + e) * vn * dy;
  // a little rolling friction along the surface
  const tvx = nvx - (nvx * dx + nvy * dy) * dx, tvy = nvy - (nvx * dx + nvy * dy) * dy, f = fric == null ? 0.01 : fric;
  nvx -= tvx * f; nvy -= tvy * f;
  b.vx = nvx + (svx || 0); b.vy = nvy + (svy || 0);
  return -vn;
}
function flipperGeom(f, a) { return { tx: f.px + f.len * Math.cos(a), ty: f.py + f.len * Math.sin(a) }; }
function stepFlippers(g, dt) {
  for (const f of T.flippers) {
    const s = g.flip[f.side], target = s.held ? f.up : f.rest;
    const dir = Math.sign(target - s.a), speed = s.held ? 30 : 18;       // rad/s
    if (!dir) { s.w = 0; continue; }
    const da = dir * speed * dt;
    if (Math.abs(da) >= Math.abs(target - s.a)) { s.w = (target - s.a) / dt; s.a = target; }
    else { s.a += da; s.w = dir * speed; }
  }
}
function hitFlipper(g, b, f) {
  const s = g.flip[f.side], { tx, ty } = flipperGeom(f, s.a);
  const q = closest(b, [f.px, f.py], [tx, ty]);
  const rad = f.r1 + (f.r2 - f.r1) * q.u;
  const rx = q.x - f.px, ry = q.y - f.py;
  const imp = bounce(b, q.x, q.y, rad, 0.45, -s.w * ry, s.w * rx, 0.02);
  return imp;
}
function stepBall(g, b, dt) {
  if (b.ramp) {
    const path = T.rampPath; b.ramp.s += b.ramp.speed * dt;
    let s = b.ramp.s, k = 0;
    while (k < path.length - 1) { const L = Math.hypot(path[k + 1][0] - path[k][0], path[k + 1][1] - path[k][1]); if (s <= L) break; s -= L; k++; }
    if (k >= path.length - 1) { const e = path[path.length - 1]; b.x = e[0]; b.y = e[1]; b.vx = 30; b.vy = 380; b.ramp = null; g.events.push({ t: 'rampDone' }); return; }
    const L = Math.hypot(path[k + 1][0] - path[k][0], path[k + 1][1] - path[k][1]), u = s / L;
    b.x = path[k][0] + (path[k + 1][0] - path[k][0]) * u; b.y = path[k][1] + (path[k + 1][1] - path[k][1]) * u;
    return;
  }
  const px = b.x, py = b.y;
  b.vy += G * dt;
  const sp = Math.hypot(b.vx, b.vy); if (sp > MAXV) { b.vx *= MAXV / sp; b.vy *= MAXV / sp; }
  b.x += b.vx * dt; b.y += b.vy * dt;
  // walls
  for (const w of T.walls) { const q = closest(b, w.a, w.b); bounce(b, q.x, q.y, 0, w.e); }
  for (const p of T.posts) bounce(b, p.x, p.y, p.r, 0.5);
  for (const w of T.gates) {
    const q = closest(b, w.a, w.b), dx = b.x - q.x, dy = b.y - q.y;
    if (Math.hypot(dx, dy) >= R) continue;
    if (b.vx * w.pass[0] + b.vy * w.pass[1] > 0) continue;      // moving the allowed way: pass through
    // moving against `pass`: block it only if it's coming from the far side (it already went through)
    if (dx * w.pass[0] + dy * w.pass[1] < 0) continue;
    bounce(b, q.x, q.y, 0, w.e);
  }
  for (const w of T.slings) {
    const q = closest(b, w.a, w.b), imp = bounce(b, q.x, q.y, 0, w.e);
    if (imp > 60 && q.u > 0.08 && q.u < 0.92) {
      const nx = w.b[1] - w.a[1], ny = -(w.b[0] - w.a[0]), L = Math.hypot(nx, ny);   // face normal pointing into the field
      const s = w.id === 'slingL' ? 1 : -1;
      b.vx += s * nx / L * w.kick; b.vy += s * ny / L * w.kick;
      g.slingFlash[w.id] = g.t; award(g, 110); g.events.push({ t: 'sling', id: w.id });
    }
  }
  for (const m of T.bumpers) {
    const imp = bounce(b, m.x, m.y, m.r, 0.4);
    if (imp > 0) {
      if ((g.bumpFlash[m.id] || -1) < g.t - 0.06) {
        const dx = b.x - m.x, dy = b.y - m.y, d = Math.hypot(dx, dy) || 1;
        b.vx += dx / d * m.kick; b.vy += dy / d * m.kick;
        g.bumpFlash[m.id] = g.t; award(g, 1000); gain(g, 1); g.events.push({ t: 'bumper', id: m.id });
      }
    }
  }
  T.drops.forEach((w, k) => {
    if (g.drops[k]) return;
    const q = closest(b, w.a, w.b), imp = bounce(b, q.x, q.y, 0, w.e);
    if (imp > 120 && b.x > w.a[0]) { g.drops[k] = true; award(g, 2500); g.events.push({ t: 'drop', k }); dropsCheck(g); gain(g, 5); }
  });
  { const w = T.goal, q = closest(b, w.a, w.b), imp = bounce(b, q.x, q.y, 0, w.e);
    if (imp > 150 && b.y > w.a[1]) goalHit(g); }
  for (const f of T.flippers) hitFlipper(g, b, f);
  // sensors
  for (const L of T.lanes) {
    const inside = Math.hypot(b.x - L.x, b.y - L.y) < L.r, was = Math.hypot(px - L.x, py - L.y) < L.r;
    if (inside && !was) laneHit(g, L.k);
  }
  const rs = T.rampSensor;
  if (b.x > rs.x0 && b.x < rs.x1 && b.y > rs.y0 && b.y < rs.y1 && b.vy < -150) { b.ramp = { s: 0, speed: Math.max(900, Math.min(1500, -b.vy)) }; rampHit(g); }
  const os = T.orbitSensor;
  if (b.x > os.x0 && b.x < os.x1 && py >= os.y && b.y < os.y && b.vy < 0) orbitHit(g);
  if (b.lane && b.x < 462) b.lane = false;
  if (!b.lane && b.x > 462 && b.y > 300) b.lane = true;          // back in the shooter lane (only from a weak launch)
}
// Ball against ball (multiball)
function collideBalls(g) {
  const bs = g.balls.filter(b => !b.ramp);
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    const a = bs[i], b = bs[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d >= 2 * R || d === 0) continue;
    const nx = dx / d, ny = dy / d, o = (2 * R - d) / 2;
    a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (vn < 0) { a.vx += vn * nx * 0.95; a.vy += vn * ny * 0.95; b.vx -= vn * nx * 0.95; b.vy -= vn * ny * 0.95; }
  }
}
// Advance the whole table by dt seconds (call once per frame)
function step(g, dt) {
  if (g.over || g.phase === 'bonus' || g.phase === 'over') { g.t += dt; return; }
  const n = Math.max(1, Math.min(40, Math.round(dt / STEP)));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    g.t += h;
    stepFlippers(g, h);
    for (const b of g.balls) stepBall(g, b, h);
    if (g.balls.length > 1) collideBalls(g);
  }
  // timers
  if (g.dropsReset && g.t > g.dropsReset) { g.drops = [false, false, false, false]; g.dropsReset = 0; }
  if (g.drill && g.t > g.drillUntil && g.balls.length <= 1) { g.drill = 0; say(g, 'DRILL OVER', '', 1500); }
  // stuck-ball rescue: barely moving off the flippers for a while
  for (const b of g.balls) {
    if (b.ramp || b.lane) { b.still = 0; continue; }
    const onFlip = b.y > 820;
    b.still = Math.hypot(b.vx, b.vy) < 25 && !onFlip ? b.still + dt : 0;
    if (b.still > 2.5) { b.vx += (Math.random() - 0.5) * 300; b.vy -= 250; b.still = 0; }
  }
  // queued multiball balls
  if (g.lockQueue > 0 && !g.balls.some(b => b.lane)) { g.lockQueue--; g.balls.push({ x: T.shooter.x, y: T.shooter.y - 40, vx: 0, vy: -2300, lane: true, ramp: null, still: 0 }); }
  // drains
  const out = g.balls.filter(b => !b.ramp && b.y > H + 20);
  if (out.length) {
    g.balls = g.balls.filter(b => !out.includes(b));
    out.forEach(() => g.events.push({ t: 'drain' }));
    if (!g.balls.length) {
      if (g.t < g.save && g.phase === 'play') {        // ball save
        say(g, 'BALL SAVED', '', 1600); g.events.push({ t: 'saved' });
        g.balls.push({ x: T.shooter.x, y: T.shooter.y - 40, vx: 0, vy: -2300, lane: true, ramp: null, still: 0 });
        g.save = g.t + 3;
      } else endBall(g);
    }
  }
}

// ---------------- rules ----------------
function gain(g, yds) {
  g.yards += yds; g.gained += yds;
  if (g.yards >= 100) touchdown(g);
}
function touchdown(g) {
  g.yards = 25; g.tds++; P(g).tds++;
  const pts = 50000 * Math.min(g.tds, 5);
  award(g, pts, 'td'); say(g, 'TOUCHDOWN!', pts.toLocaleString(), 2600);
  g.goalUntil = g.t + 20; g.events.push({ t: 'td', n: g.tds });
  if (g.tds === 2 || (g.tds > 2 && (g.tds - 2) % 3 === 0)) startDrill(g);
  if (g.tds === 4) { g.extraLit = true; say(g, 'EXTRA BALL LIT', 'SHOOT THE RAMP', 2000); }
}
function startDrill(g) {
  g.drill = 1; g.drillUntil = g.t + 30; g.lockQueue += 1; g.save = Math.max(g.save, g.t + 10);
  say(g, 'TWO-MINUTE DRILL', 'JACKPOTS ON THE RAMP', 2600); g.events.push({ t: 'drill' });
}
function laneHit(g, k) {
  award(g, 500);
  if (g.skillLive && g.phase === 'play' && k === g.skill && g.t < g.save - 12 + 6) { award(g, 25000, 'skill'); say(g, 'SKILL SHOT', '25,000', 1800); g.events.push({ t: 'skill' }); }
  g.skillLive = false;
  g.runLit[k] = true; g.events.push({ t: 'lane', k }); gain(g, 5);
  if (g.runLit.every(Boolean)) {
    g.runLit = [false, false, false];
    if (g.mult < 5) { g.mult++; say(g, 'BONUS ' + g.mult + 'X', '', 1600); } else { award(g, 20000); say(g, 'RUN COMPLETE', '20,000', 1500); }
    g.events.push({ t: 'run' });
  }
}
function dropsCheck(g) {
  if (g.drops.every(Boolean)) {
    g.passLit = true; award(g, 10000); say(g, 'PASS IS LIT', 'SHOOT THE RAMP', 2000); g.events.push({ t: 'pass' });
    g.dropsReset = g.t + 2.5;
  }
}
function rampHit(g) {
  const long = g.passLit;
  award(g, long ? 25000 : 10000);
  g.events.push({ t: 'ramp', long });
  if (g.drill) { award(g, g.jackpot, 'jackpot'); say(g, 'JACKPOT', (g.jackpot * 2).toLocaleString(), 2000); g.jackpot += 10000; g.events.push({ t: 'jackpot' }); }
  if (g.extraLit) { g.extraLit = false; P(g).extra++; say(g, 'EXTRA BALL', '', 2000); g.events.push({ t: 'extra' }); }
  g.passLit = false;
  if (!g.drill) say(g, long ? 'LONG BOMB!' : 'COMPLETE', '+' + (long ? 40 : 20) + ' YARDS', 1400);
  gain(g, long ? 40 : 20);
}
function orbitHit(g) { award(g, 5000); say(g, 'END AROUND', '+10 YARDS', 1200); g.events.push({ t: 'orbit' }); gain(g, 10); }
function goalHit(g) {
  if (g.t < g.goalUntil) { award(g, 10000, 'xp'); say(g, 'EXTRA POINT', 'IT\u2019S GOOD!', 1800); g.goalUntil = 0; g.events.push({ t: 'xp' }); }
  else { award(g, 1500); gain(g, 3); g.events.push({ t: 'goal' }); }
}
function endBall(g) {
  const yb = g.gained * 100, tdb = g.tds * 5000;
  g.endBonus = { yards: g.gained, tds: g.tds, mult: g.mult, total: (yb + tdb) * g.mult };
  P(g).score += g.endBonus.total;
  g.phase = 'bonus'; g.drill = 0; g.balls = [];
  g.events.push({ t: 'endball' });
}
// Called by the UI after showing the bonus: next ball / next player / game over
function nextBall(g) {
  const p = P(g);
  if (p.extra > 0) { p.extra--; g.tds = 0; say(g, 'SHOOT AGAIN', '', 1500); startBall(g); return; }
  p.ball++;
  // next player who still has balls
  for (let k = 1; k <= g.players.length; k++) {
    const i = (g.cur + k) % g.players.length;
    if (g.players[i].ball <= g.maxBalls) { g.cur = i; g.ballNo = g.players[i].ball; g.tds = 0; startBall(g); return; }
  }
  g.over = true; g.phase = 'over';
}
// Plain data for saving between balls (physics state isn't saved: a resumed game starts the current ball fresh)
function snapshot(g) { return { players: g.players, cur: g.cur, ballNo: g.ballNo, maxBalls: g.maxBalls }; }
function restore(s) { const g = newGame(s.players.map(p => ({ name: p.name }))); g.players = s.players; g.cur = s.cur; g.ballNo = s.ballNo; g.maxBalls = s.maxBalls; startBall(g); return g; }

const api = { W, H, R, T, CX, newGame, startBall, serve, launch, press, nudge, step, nextBall, snapshot, restore, flipperGeom, closest };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.PB = api;
})(typeof window !== 'undefined' ? window : globalThis);
