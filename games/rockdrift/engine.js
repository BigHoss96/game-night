// Rock Drift — an original vector-style space rock shooter. Pure game logic, no drawing.
// The world wraps at every edge. Its size follows the screen's shape (width fixed at 600).
(function (root) {
  'use strict';
  const W = 600;
  const SHIP_R = 12, BULLET_SPEED = 640, BULLET_LIFE = 0.85, MAX_BULLETS = 5, FIRE_GAP = 0.17;
  const TURN = 4.4, THRUST = 430, DRAG = 0.55, MAX_SPEED = 520;
  const ROCK = { 3: { r: 46, pts: 20 }, 2: { r: 24, pts: 50 }, 1: { r: 12, pts: 100 } };
  const DRONE = { big: { r: 18, pts: 200, speed: 95 }, small: { r: 10, pts: 1000, speed: 140 } };
  const EXTRA_EVERY = 10000, STEP = 1 / 120;

  // small seeded random generator so tests can replay a game exactly
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  function newGame(opts) {
    opts = opts || {};
    const H = Math.round(Math.max(600, Math.min(1300, opts.h || 900)));
    const g = {
      W, H, rand: rng(opts.seed || (Date.now() & 0xffffffff)), t: 0, acc: 0,
      score: 0, lives: 3, nextExtra: EXTRA_EVERY, wave: 0, over: false,
      ship: null, bullets: [], rocks: [], drones: [], dbullets: [],
      fireCd: 0, hyper: 0, respawnAt: 0, droneAt: 0, waveAt: 0, beat: 1, beatCd: 0,
      events: [], stats: { rocks: 0, drones: 0, smallDrones: 0, hypers: 0, maxWave: 0 },
    };
    g.ship = newShip(g);
    nextWave(g);
    return g;
  }
  function newShip(g) { return { x: g.W / 2, y: g.H / 2, a: -Math.PI / 2, vx: 0, vy: 0, alive: true, inv: 2.2, thrusting: false }; }

  function rockShape(rand) { const n = 9 + Math.floor(rand() * 4), v = []; for (let i = 0; i < n; i++) v.push(0.72 + rand() * 0.36); return v; }
  function addRock(g, size, x, y, baseSpeed) {
    const a = g.rand() * Math.PI * 2, sp = baseSpeed * (0.6 + g.rand() * 0.8) * (size === 1 ? 1.6 : size === 2 ? 1.25 : 1);
    g.rocks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size, r: ROCK[size].r, rot: g.rand() * 6.28, spin: (g.rand() - 0.5) * 1.6, shape: rockShape(g.rand) });
  }
  function nextWave(g) {
    g.wave++; g.stats.maxWave = Math.max(g.stats.maxWave, g.wave);
    const n = Math.min(11, 3 + g.wave), speed = 42 + Math.min(60, g.wave * 6);
    for (let i = 0; i < n; i++) {
      // spawn along the edges, away from the ship
      let x, y, tries = 0;
      do { if (g.rand() < 0.5) { x = g.rand() * g.W; y = g.rand() < 0.5 ? 0 : g.H - 1; } else { x = g.rand() < 0.5 ? 0 : g.W - 1; y = g.rand() * g.H; } tries++; }
      while (g.ship && dist(g, x, y, g.ship.x, g.ship.y) < 180 && tries < 20);
      addRock(g, 3, x, y, speed);
    }
    g.droneAt = g.t + 14 + g.rand() * 8;
    g.beat = 1; g.beatCd = 0;
    g.events.push({ t: 'wave', n: g.wave });
  }

  // shortest distance on a wrapping world
  function wrapD(d, size) { if (d > size / 2) d -= size; else if (d < -size / 2) d += size; return d; }
  function dist(g, x1, y1, x2, y2) { return Math.hypot(wrapD(x2 - x1, g.W), wrapD(y2 - y1, g.H)); }
  function wrap(g, o) { o.x = ((o.x % g.W) + g.W) % g.W; o.y = ((o.y % g.H) + g.H) % g.H; }

  function addScore(g, n) {
    g.score += n;
    while (g.score >= g.nextExtra) { g.lives++; g.nextExtra += EXTRA_EVERY; g.events.push({ t: 'extra' }); }
  }
  function splitRock(g, i, byShip) {
    const r = g.rocks[i];
    g.rocks.splice(i, 1);
    g.events.push({ t: 'boom', x: r.x, y: r.y, size: r.size });
    if (byShip) { addScore(g, ROCK[r.size].pts); g.stats.rocks++; }
    if (r.size > 1) { const sp = Math.hypot(r.vx, r.vy) * 1.15 + 20; for (let k = 0; k < 2; k++) addRock(g, r.size - 1, r.x, r.y, sp); }
  }
  function killShip(g) {
    const s = g.ship; if (!s.alive) return;
    s.alive = false; g.lives--;
    g.events.push({ t: 'die', x: s.x, y: s.y });
    if (g.lives <= 0) { g.over = true; g.events.push({ t: 'over' }); }
    else g.respawnAt = g.t + 2;
  }
  function spawnDrone(g) {
    const small = g.score >= 40000 ? g.rand() < 0.8 : g.score >= 10000 ? g.rand() < 0.45 : g.rand() < 0.15;
    const D = small ? DRONE.small : DRONE.big, dir = g.rand() < 0.5 ? 1 : -1;
    g.drones.push({ small, r: D.r, x: dir > 0 ? 0 : g.W - 1, y: g.H * (0.15 + g.rand() * 0.7), vx: dir * D.speed, vy: 0, turnAt: g.t + 1 + g.rand(), fireAt: g.t + 1, travelled: 0 });
    g.events.push({ t: 'drone', small });
  }

  function hyperspace(g) {
    const s = g.ship; if (!s.alive || g.hyper > 0) return;
    g.hyper = 0.45; s.vx = s.vy = 0; g.stats.hypers++;
    g.events.push({ t: 'hyper', x: s.x, y: s.y });
  }

  function step(g, dt, input) {
    if (g.over) return;
    g.acc += Math.min(0.1, dt);
    while (g.acc >= STEP) { g.acc -= STEP; tick(g, STEP, input || {}); if (g.over) break; }
  }
  function tick(g, dt, inp) {
    g.t += dt;
    const s = g.ship;
    // ---- ship ----
    if (s.alive && g.hyper > 0) {
      g.hyper -= dt;
      if (g.hyper <= 0) { g.hyper = 0; s.x = g.rand() * g.W; s.y = g.rand() * g.H; g.events.push({ t: 'hyperOut', x: s.x, y: s.y }); }
    } else if (s.alive) {
      if (inp.left) s.a -= TURN * dt;
      if (inp.right) s.a += TURN * dt;
      s.thrusting = !!inp.thrust;
      if (inp.thrust) { s.vx += Math.cos(s.a) * THRUST * dt; s.vy += Math.sin(s.a) * THRUST * dt; }
      const k = Math.exp(-DRAG * dt); s.vx *= k; s.vy *= k;
      const sp = Math.hypot(s.vx, s.vy); if (sp > MAX_SPEED) { s.vx *= MAX_SPEED / sp; s.vy *= MAX_SPEED / sp; }
      s.x += s.vx * dt; s.y += s.vy * dt; wrap(g, s);
      if (s.inv > 0) s.inv -= dt;
      g.fireCd -= dt;
      if (inp.fire && g.fireCd <= 0 && g.bullets.length < MAX_BULLETS) {
        g.fireCd = FIRE_GAP;
        g.bullets.push({ x: s.x + Math.cos(s.a) * 14, y: s.y + Math.sin(s.a) * 14, vx: s.vx + Math.cos(s.a) * BULLET_SPEED, vy: s.vy + Math.sin(s.a) * BULLET_SPEED, life: BULLET_LIFE });
        g.events.push({ t: 'shoot' });
      }
      if (inp.hyper) hyperspace(g);
    } else if (!g.over && g.t >= g.respawnAt) {
      // respawn in the middle once it's clear
      const clear = g.rocks.every(r => dist(g, r.x, r.y, g.W / 2, g.H / 2) > r.r + 110) && g.drones.length === 0;
      if (clear || g.t > g.respawnAt + 6) { g.ship = newShip(g); g.events.push({ t: 'spawn' }); }
    }
    // ---- bullets ----
    for (const arr of [g.bullets, g.dbullets]) for (let i = arr.length - 1; i >= 0; i--) {
      const b = arr[i]; b.x += b.vx * dt; b.y += b.vy * dt; wrap(g, b); b.life -= dt; if (b.life <= 0) arr.splice(i, 1);
    }
    // ---- rocks ----
    for (const r of g.rocks) { r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.spin * dt; wrap(g, r); }
    // ---- drones ----
    if (g.t >= g.droneAt && g.drones.length === 0 && g.rocks.length > 0) { spawnDrone(g); g.droneAt = g.t + 12 + g.rand() * 10 - Math.min(6, g.wave * 0.5); }
    for (let i = g.drones.length - 1; i >= 0; i--) {
      const d = g.drones[i];
      if (g.t >= d.turnAt) { d.vy = [-1, 0, 1][Math.floor(g.rand() * 3)] * Math.abs(d.vx) * 0.7; d.turnAt = g.t + 0.8 + g.rand() * 1.2; }
      d.x += d.vx * dt; d.y += d.vy * dt; d.travelled += Math.abs(d.vx * dt);
      wrap(g, d);
      if (d.travelled > g.W) { g.drones.splice(i, 1); continue; }       // flew across and left
      if (g.t >= d.fireAt && g.ship.alive && g.hyper <= 0) {
        d.fireAt = g.t + (d.small ? 1.0 : 1.4);
        let a;
        if (d.small) { // aims, getting sharper as the score climbs
          const err = Math.max(0.05, 0.45 - g.score / 100000);
          a = Math.atan2(wrapD(g.ship.y - d.y, g.H), wrapD(g.ship.x - d.x, g.W)) + (g.rand() - 0.5) * err * 2;
        } else a = g.rand() * Math.PI * 2;
        g.dbullets.push({ x: d.x, y: d.y, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, life: 1.1 });
        g.events.push({ t: 'dshoot' });
      }
    }
    collide(g);
    // ---- heartbeat: faster as the wave thins out ----
    g.beatCd -= dt;
    if (g.rocks.length && g.beatCd <= 0) {
      const left = g.rocks.reduce((n, r) => n + r.size, 0);
      g.beatCd = Math.max(0.22, Math.min(1.0, 0.18 + left * 0.028));
      g.beat = 1 - g.beat; g.events.push({ t: 'beat', hi: g.beat });
    }
    // ---- wave cleared ----
    if (g.rocks.length === 0 && g.drones.length === 0) {
      if (!g.waveAt) g.waveAt = g.t + 2;
      else if (g.t >= g.waveAt) { g.waveAt = 0; nextWave(g); }
    }
  }
  function collide(g) {
    const s = g.ship, shipLive = s.alive && g.hyper <= 0;
    // player bullets vs rocks and drones
    for (let bi = g.bullets.length - 1; bi >= 0; bi--) {
      const b = g.bullets[bi]; let hit = false;
      for (let i = g.rocks.length - 1; i >= 0; i--) { const r = g.rocks[i]; if (dist(g, b.x, b.y, r.x, r.y) < r.r * 0.92) { splitRock(g, i, true); hit = true; break; } }
      if (!hit) for (let i = g.drones.length - 1; i >= 0; i--) {
        const d = g.drones[i];
        if (dist(g, b.x, b.y, d.x, d.y) < d.r + 2) { g.drones.splice(i, 1); addScore(g, d.small ? DRONE.small.pts : DRONE.big.pts); g.stats.drones++; if (d.small) g.stats.smallDrones++; g.events.push({ t: 'boom', x: d.x, y: d.y, size: 2, drone: true }); hit = true; break; }
      }
      if (hit) g.bullets.splice(bi, 1);
    }
    // drone bullets vs rocks (they break rocks too, no points) and the ship
    for (let bi = g.dbullets.length - 1; bi >= 0; bi--) {
      const b = g.dbullets[bi]; let hit = false;
      for (let i = g.rocks.length - 1; i >= 0; i--) { const r = g.rocks[i]; if (dist(g, b.x, b.y, r.x, r.y) < r.r * 0.92) { splitRock(g, i, false); hit = true; break; } }
      if (!hit && shipLive && s.inv <= 0 && dist(g, b.x, b.y, s.x, s.y) < SHIP_R) { killShip(g); hit = true; }
      if (hit) g.dbullets.splice(bi, 1);
    }
    // drones vs rocks
    for (let i = g.drones.length - 1; i >= 0; i--) {
      const d = g.drones[i];
      for (let j = g.rocks.length - 1; j >= 0; j--) { const r = g.rocks[j]; if (dist(g, d.x, d.y, r.x, r.y) < r.r * 0.85 + d.r) { splitRock(g, j, false); g.drones.splice(i, 1); g.events.push({ t: 'boom', x: d.x, y: d.y, size: 2, drone: true }); break; } }
    }
    // ship vs rocks and drones (crashing still scores the rock)
    if (shipLive && s.inv <= 0) {
      for (let i = g.rocks.length - 1; i >= 0; i--) { const r = g.rocks[i]; if (dist(g, s.x, s.y, r.x, r.y) < r.r * 0.82 + SHIP_R * 0.8) { splitRock(g, i, true); killShip(g); return; } }
      for (let i = g.drones.length - 1; i >= 0; i--) { const d = g.drones[i]; if (dist(g, s.x, s.y, d.x, d.y) < d.r + SHIP_R * 0.8) { g.drones.splice(i, 1); addScore(g, d.small ? DRONE.small.pts : DRONE.big.pts); g.events.push({ t: 'boom', x: d.x, y: d.y, size: 2, drone: true }); killShip(g); return; } }
    }
  }

  // a simple autopilot used by the tests and the attract screen: turn toward the nearest threat and shoot
  function autopilot(g) {
    const s = g.ship; if (!s.alive) return {};
    let best = null, bd = 1e9;
    for (const o of g.rocks.concat(g.drones)) { const d = dist(g, s.x, s.y, o.x, o.y); if (d < bd) { bd = d; best = o; } }
    if (!best) return {};
    const want = Math.atan2(wrapD(best.y - s.y, g.H), wrapD(best.x - s.x, g.W));
    let diff = ((want - s.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    return { left: diff < -0.08, right: diff > 0.08, fire: Math.abs(diff) < 0.3, thrust: bd > 260 && Math.abs(diff) < 0.4 && Math.hypot(s.vx, s.vy) < 120, hyper: bd < best.r + 30 && g.rand() < 0.02 };
  }

  const api = { W, SHIP_R, ROCK, DRONE, EXTRA_EVERY, newGame, step, nextWave, hyperspace, autopilot, addRock, dist, wrapD, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RD = api;
})(typeof window !== 'undefined' ? window : globalThis);
