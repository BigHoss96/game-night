// Star Swarm — an original formation shooter. Pure game logic, no drawing.
// Drones fly in along curving paths, settle into a swaying formation, then peel off and dive.
// Shooting down a diving carrier drops a wingman pod: catch it for double shots (and one free hit).
(function (root) {
  'use strict';
  const W = 480, H = 720, PY = H - 64;
  const COLS = 8, ROWS = 5, SLOT_W = 44, SLOT_H = 38, TOP = 110;
  const TYPES = { drone: { pts: 50, dive: 100, r: 13, hp: 1 }, stinger: { pts: 80, dive: 160, r: 14, hp: 1 }, carrier: { pts: 150, dive: 400, r: 17, hp: 2 } };
  const SHIP_SPEED = 430, SHOT_SPEED = 780, SHOT_GAP = 0.26, STEP = 1 / 120;

  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  function newGame(opts) {
    opts = opts || {};
    const g = { W, H, rand: rng(opts.seed || (Date.now() & 0xffffffff)), t: 0, acc: 0, score: 0, lives: 3, nextExtra: 20000, stage: 0, over: false,
      ship: { x: W / 2, alive: true, inv: 0, wing: false }, shotCd: 0, shots: [], foes: [], ebullets: [], pods: [],
      spawnQ: [], diveAt: 0, respawnAt: 0, clearAt: 0, bonus: null, sway: 0, events: [], stats: { kills: 0, carriers: 0, wings: 0, perfect: 0, maxStage: 0 } };
    nextStage(g);
    return g;
  }
  const isBonus = n => n % 4 === 3;          // stages 3, 7, 11 … are bonus stages

  // ---- flight paths: waypoint lists, mirrored for the right side ----
  function entryPath(kind, side) {
    const m = p => side > 0 ? p : [W - p[0], p[1]];
    const P = [
      [[-30, 200], [120, 260], [230, 360], [200, 450], [110, 420], [120, 330], [220, 280]],       // swoop in low and loop
      [[160, -30], [170, 140], [120, 300], [60, 380], [140, 430], [260, 360], [240, 240]],        // drop from the top and curl
      [[-30, 520], [110, 440], [230, 380], [330, 320], [300, 220], [200, 200]],                   // climb in from the lower side
    ][kind % 3];
    return P.map(m);
  }
  function slotPos(g, col, row) {
    const breathe = 1 + Math.sin(g.t * 1.6) * 0.045;
    return { x: W / 2 + ((col - (COLS - 1) / 2) * SLOT_W) * breathe + Math.sin(g.sway) * 18, y: TOP + row * SLOT_H * breathe };
  }
  function layout() {
    // row 0: four carriers in the middle, rows 1-2 stingers, rows 3-4 drones
    const slots = [];
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
      if (row === 0 && (col < 2 || col > 5)) continue;
      slots.push({ col, row, type: row === 0 ? 'carrier' : row <= 2 ? 'stinger' : 'drone' });
    }
    return slots;   // 36 foes
  }
  function nextStage(g) {
    g.stage++; g.stats.maxStage = Math.max(g.stats.maxStage, g.stage);
    g.foes = []; g.ebullets = []; g.pods = []; g.spawnQ = []; g.clearAt = 0;
    const bonus = isBonus(g.stage);
    g.bonus = bonus ? { hits: 0, total: 0 } : null;
    const slots = layout();
    // five groups come in one after another, each along its own path
    const groups = [[], [], [], [], []];
    slots.forEach((s, i) => groups[i % 5].push(s));
    let t = g.t + 1.6;
    groups.forEach((grp, gi) => {
      const side = gi % 2 ? -1 : 1, path = entryPath(gi + (bonus ? 1 : 0), side);
      grp.forEach((s, k) => { g.spawnQ.push({ at: t + k * 0.13, slot: s, path, bonus }); });
      t += bonus ? 1.1 : 1.5;
    });
    if (bonus) g.bonus.total = slots.length;
    g.diveAt = t + 1.5;
    g.events.push({ t: 'stage', n: g.stage, bonus });
  }
  function spawn(g, q) {
    const T = TYPES[q.slot.type];
    g.foes.push({ type: q.slot.type, col: q.slot.col, row: q.slot.row, hp: T.hp, r: T.r, x: q.path[0][0], y: q.path[0][1], vx: 0, vy: 0,
      state: 'enter', path: q.path, wp: 1, speed: q.bonus ? 330 : 290, bonus: q.bonus, fireAt: g.t + 0.6 + g.rand() * 1.5, escort: null });
  }

  // steer toward a point at a given speed; returns distance left
  function steer(f, tx, ty, speed, dt) {
    const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy);
    if (d < 1e-6) return 0;
    const step = Math.min(d, speed * dt); f.vx = dx / d * speed; f.vy = dy / d * speed; f.x += dx / d * step; f.y += dy / d * step;
    return d - step;
  }

  function startDive(g) {
    const home = g.foes.filter(f => f.state === 'home');
    if (!home.length || !g.ship.alive) return;
    // prefer foes on the edges of the formation and on the bottom of their column
    const exposed = home.filter(f => !home.some(o => o.col === f.col && o.row > f.row));
    const pick = (exposed.length ? exposed : home)[Math.floor(g.rand() * (exposed.length || home.length))];
    const divers = [pick];
    if (pick.type === 'carrier') home.filter(f => f.row === 1 && Math.abs(f.col - pick.col) <= 1 && f !== pick).slice(0, 2).forEach(f => divers.push(f));
    divers.forEach((f, i) => {
      f.state = 'dive'; f.diveT = 0; f.dir = f.x < W / 2 ? -1 : 1; f.ox = f.x; f.oy = f.y;
      f.targetX = g.ship.x + (i - (divers.length - 1) / 2) * 40; f.fireAt = g.t + 0.5 + g.rand() * 0.5; f.shots = f.type === 'drone' ? 1 : 2;
      f.escortOf = i ? pick : null;
    });
    g.events.push({ t: 'dive' });
  }

  function addScore(g, n) { g.score += n; while (g.score >= g.nextExtra) { g.lives++; g.nextExtra += g.nextExtra === 20000 ? 50000 : 70000; g.events.push({ t: 'extra' }); } }
  function killFoe(g, f, byShot) {
    const i = g.foes.indexOf(f); if (i < 0) return;
    g.foes.splice(i, 1);
    const T = TYPES[f.type], diving = f.state === 'dive' || f.state === 'return';
    let pts = f.bonus ? 100 : diving ? T.dive : T.pts;
    if (byShot) { addScore(g, pts); g.stats.kills++; if (f.type === 'carrier') g.stats.carriers++; if (g.bonus) g.bonus.hits++; }
    g.events.push({ t: 'boom', x: f.x, y: f.y, type: f.type, pts: byShot ? pts : 0 });
    // a carrier shot down mid-dive drops a wingman pod (when you don't have one)
    if (byShot && f.type === 'carrier' && diving && !g.ship.wing && !g.pods.length) { g.pods.push({ x: f.x, y: f.y, vy: 150 }); g.events.push({ t: 'pod' }); }
  }
  function hitShip(g) {
    const s = g.ship; if (!s.alive || s.inv > 0) return;
    if (s.wing) { s.wing = false; s.inv = 1.2; g.events.push({ t: 'lostwing', x: s.x }); return; }   // the wingman takes the hit
    s.alive = false; g.lives--; g.events.push({ t: 'die', x: s.x, y: PY });
    if (g.lives <= 0) { g.over = true; g.events.push({ t: 'over' }); } else g.respawnAt = g.t + 2.2;
  }

  function step(g, dt, input) {
    if (g.over) return;
    g.acc += Math.min(0.1, dt);
    while (g.acc >= STEP) { g.acc -= STEP; tick(g, STEP, input || {}); if (g.over) break; }
  }
  function tick(g, dt, inp) {
    g.t += dt; g.sway += dt * 0.9;
    const s = g.ship;
    // ---- ship ----
    if (s.alive) {
      if (s.inv > 0) s.inv -= dt;
      let vx = 0;
      if (inp.targetX != null) { const d = inp.targetX - s.x; vx = Math.max(-SHIP_SPEED, Math.min(SHIP_SPEED, d * 12)); }
      else vx = ((inp.right ? 1 : 0) - (inp.left ? 1 : 0)) * SHIP_SPEED;
      s.x = Math.max(22, Math.min(W - 22, s.x + vx * dt));
      g.shotCd -= dt;
      const maxShots = s.wing ? 4 : 2;
      if ((inp.fire !== false) && g.shotCd <= 0 && g.shots.length + (s.wing ? 2 : 1) <= maxShots && !g.clearAt) {
        g.shotCd = SHOT_GAP;
        if (s.wing) { g.shots.push({ x: s.x - 13, y: PY - 14 }, { x: s.x + 13, y: PY - 14 }); } else g.shots.push({ x: s.x, y: PY - 16 });
        g.events.push({ t: 'shoot' });
      }
    } else if (g.t >= g.respawnAt && !g.over) {
      if (!g.foes.some(f => f.state === 'dive')) { s.alive = true; s.x = W / 2; s.inv = 1.6; g.events.push({ t: 'spawn' }); }
    }
    // ---- shots ----
    for (let i = g.shots.length - 1; i >= 0; i--) { const b = g.shots[i]; b.y -= SHOT_SPEED * dt; if (b.y < -20) g.shots.splice(i, 1); }
    for (let i = g.ebullets.length - 1; i >= 0; i--) { const b = g.ebullets[i]; b.x += b.vx * dt; b.y += b.vy * dt; if (b.y > H + 20 || b.x < -20 || b.x > W + 20) g.ebullets.splice(i, 1); }
    // ---- spawning ----
    while (g.spawnQ.length && g.spawnQ[0].at <= g.t) spawn(g, g.spawnQ.shift());
    // ---- foes ----
    const diveSpeed = 240 + Math.min(140, g.stage * 12);
    for (const f of g.foes.slice()) {
      if (f.state === 'enter') {
        const wp = f.path[f.wp];
        if (wp) { if (steer(f, wp[0], wp[1], f.speed, dt) < 4) f.wp++; }
        else if (f.bonus) {   // bonus-stage foes fly off after their path
          if (f.exitX == null) f.exitX = f.x < W / 2 ? -80 : W + 80;
          steer(f, f.exitX, -80, f.speed, dt);
          if (f.y < -40 || f.x < -60 || f.x > W + 60) { g.foes.splice(g.foes.indexOf(f), 1); g.events.push({ t: 'escaped' }); }
        }
        else { const p = slotPos(g, f.col, f.row); if (steer(f, p.x, p.y, f.speed, dt) < 2) f.state = 'home'; }
        // bonus-stage foes fly off screen after their path; others shoot a little on the way in
        if (!f.bonus && f.wp >= 3 && g.t >= f.fireAt && g.stage > 1 && f.y < PY - 200 && g.rand() < 0.5) { f.fireAt = g.t + 3 + g.rand() * 3; fire(g, f); }
      } else if (f.state === 'home') {
        const p = slotPos(g, f.col, f.row); f.x = p.x; f.y = p.y;
      } else if (f.state === 'dive') {
        f.diveT += dt;
        if (f.diveT < 0.55) { // loop up and out
          const a = f.diveT / 0.55 * Math.PI;
          f.x = f.ox + f.dir * Math.sin(a) * 34; f.y = f.oy - Math.sin(a) * 30 + (1 - Math.cos(a)) * 8;
        } else {
          const tx = f.targetX + Math.sin((f.diveT - 0.55) * 3.2) * 70;
          steer(f, tx, f.y + 60, diveSpeed, dt); f.y += 0;
          if (f.shots > 0 && g.t >= f.fireAt && f.y < PY - 170) { f.shots--; f.fireAt = g.t + 0.35; fire(g, f); }
          if (f.y > H + 30) { f.state = 'return'; f.y = -30; f.x = W / 2 + (g.rand() - 0.5) * 200; }
        }
      } else if (f.state === 'return') {
        const p = slotPos(g, f.col, f.row); if (steer(f, p.x, p.y, 260, dt) < 2) f.state = 'home';
      }
    }
    // ---- dives ----
    if (!g.bonus && g.t >= g.diveAt && !g.spawnQ.length) {
      const divers = g.foes.filter(f => f.state === 'dive').length, cap = Math.min(5, 1 + Math.floor(g.stage / 2));
      if (divers < cap) startDive(g);
      g.diveAt = g.t + Math.max(0.7, 2.4 - g.stage * 0.15) * (0.6 + g.rand() * 0.8);
    }
    // ---- pods ----
    for (let i = g.pods.length - 1; i >= 0; i--) {
      const p = g.pods[i]; p.y += p.vy * dt;
      if (s.alive && Math.abs(p.x - s.x) < 26 && Math.abs(p.y - PY) < 22) { g.pods.splice(i, 1); s.wing = true; g.stats.wings++; g.events.push({ t: 'wing' }); }
      else if (p.y > H + 20) g.pods.splice(i, 1);
    }
    collide(g);
    // ---- stage clear ----
    if (!g.foes.length && !g.spawnQ.length) {
      if (!g.clearAt) {
        g.clearAt = g.t + 2.4;
        if (g.bonus) { const perfect = g.bonus.hits === g.bonus.total, pts = perfect ? 10000 : g.bonus.hits * 100; if (perfect) { addScore(g, 10000); g.stats.perfect++; } g.events.push({ t: 'bonusResult', hits: g.bonus.hits, total: g.bonus.total, pts, perfect }); }
      } else if (g.t >= g.clearAt) nextStage(g);
    }
  }
  function fire(g, f) {
    const s = g.ship, a = Math.atan2(PY - f.y, (s.x - f.x) + (g.rand() - 0.5) * 60);
    const sp = 300 + Math.min(120, g.stage * 10);
    g.ebullets.push({ x: f.x, y: f.y + 8, vx: Math.cos(a) * sp * 0.6, vy: Math.max(160, Math.sin(a) * sp) });
    g.events.push({ t: 'eshoot' });
  }
  function collide(g) {
    const s = g.ship;
    for (let i = g.shots.length - 1; i >= 0; i--) {
      const b = g.shots[i];
      for (const f of g.foes) {
        if (Math.abs(b.x - f.x) < f.r + 3 && Math.abs(b.y - f.y) < f.r + 6) {
          g.shots.splice(i, 1); f.hp--;
          if (f.hp <= 0) killFoe(g, f, true); else g.events.push({ t: 'hit', x: f.x, y: f.y });
          break;
        }
      }
    }
    if (!s.alive) return;
    for (let i = g.ebullets.length - 1; i >= 0; i--) { const b = g.ebullets[i]; if (Math.abs(b.x - s.x) < 14 && Math.abs(b.y - PY) < 14) { g.ebullets.splice(i, 1); hitShip(g); if (!s.alive) return; } }
    if (s.inv > 0) return;   // freshly spawned or just lost the wingman: divers pass through
    for (const f of g.foes) if (f.state !== 'home' && Math.abs(f.x - s.x) < f.r + 12 && Math.abs(f.y - PY) < f.r + 10) { killFoe(g, f, true); hitShip(g); return; }
  }

  // autopilot for tests and the attract screen: hover under the nearest foe, dodge close bullets
  function autopilot(g) {
    const s = g.ship; if (!s.alive) return { fire: true };
    let tx = s.x, best = 1e9;
    for (const f of g.foes) { const d = Math.abs(f.x - s.x) + (PY - f.y) * 0.3; if (d < best) { best = d; tx = f.x; } }
    for (const b of g.ebullets) if (b.y > PY - 160 && Math.abs(b.x - s.x) < 30) tx = s.x + (b.x < s.x ? 80 : -80);
    for (const f of g.foes) if (f.state === 'dive' && f.y > PY - 120 && Math.abs(f.x - s.x) < 40) tx = s.x + (f.x < s.x ? 90 : -90);
    for (const p of g.pods) tx = p.x;
    return { targetX: Math.max(22, Math.min(W - 22, tx)), fire: true };
  }

  const api = { W, H, PY, TYPES, newGame, step, nextStage, startDive, autopilot, slotPos, isBonus, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SS = api;
})(typeof window !== 'undefined' ? window : globalThis);
