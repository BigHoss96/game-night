// Roll Ball — an alley roller with real physics (cannon-es). No drawing here: the page builds the 3D
// scene from the same layout, and the tests drive this file directly in Node.
// Units are metres. x runs across the lane, y is up, the lane runs away from the player along -z.
(function (root) {
  'use strict';
  const L = {
    ballR: 0.03, ballMass: 0.16,
    laneW: 0.46, laneZ0: 0.15, laneZ1: -2.3, laneRise: 0.1,        // the lane climbs gently toward the hump
    humpZ1: -2.46, humpTop: 0.2,
    board: { z0: -2.58, y0: 0.13, tilt: 35 * Math.PI / 180, len: 0.98, w: 0.76 },
    ringCenterV: 0.4,                                              // how far up the board the rings are centred
    rings: [[0.062, 50], [0.138, 40], [0.214, 30], [0.29, 20]],    // rim radius → points inside it (each band is wider than the ball)
    corners: [[-0.29, 0.84], [0.29, 0.84]], cornerR: 0.06,        // the 100 cups
    rimH: 0.042, rimT: 0.01,
    balls: 9, startZ: -0.4,                                         // the foul line, where each ball starts
  };

  // a point on the board: u across, v up the slope, h above the surface → world [x, y, z]
  function boardToWorld(u, v, h) {
    const t = L.board.tilt, c = Math.cos(t), s = Math.sin(t);
    return [u, L.board.y0 + v * s + (h || 0) * c, L.board.z0 - v * c + (h || 0) * s];
  }
  function worldToBoard(x, y, z) {
    const t = L.board.tilt, c = Math.cos(t), s = Math.sin(t), dy = y - L.board.y0, dz = z - L.board.z0;
    return { u: x, v: dy * s - dz * c, h: dy * c + dz * s };
  }
  const laneY = z => L.laneRise * Math.max(0, Math.min(1, (L.laneZ0 - z) / (L.laneZ0 - L.laneZ1)));

  function create(CANNON) {
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0) });
    world.allowSleep = false;
    world.solver.iterations = 14;
    const wood = new CANNON.Material('wood'), rim = new CANNON.Material('rim'), ballM = new CANNON.Material('ball'), net = new CANNON.Material('net');
    world.addContactMaterial(new CANNON.ContactMaterial(ballM, wood, { friction: 0.08, restitution: 0.25 }));
    world.addContactMaterial(new CANNON.ContactMaterial(ballM, rim, { friction: 0.05, restitution: 0.45 }));
    world.addContactMaterial(new CANNON.ContactMaterial(ballM, net, { friction: 0.9, restitution: 0.02 }));   // nets soak up the hit
    const Q = (ax, ay, az, a) => new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(ax, ay, az), a);
    const box = (hx, hy, hz, pos, quat, mat) => { const b = new CANNON.Body({ mass: 0, material: mat || wood }); b.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz))); b.position.set(pos[0], pos[1], pos[2]); if (quat) b.quaternion.copy(quat); world.addBody(b); return b; };

    // ---- the lane: a long board that climbs toward the hump, walls on both sides ----
    const laneLen = L.laneZ0 - L.laneZ1, laneAng = Math.atan2(L.laneRise, laneLen);
    box(L.laneW / 2, 0.02, laneLen / 2 / Math.cos(laneAng), [0, L.laneRise / 2 - 0.02, (L.laneZ0 + L.laneZ1) / 2], Q(1, 0, 0, laneAng));
    for (const s of [-1, 1]) box(0.015, 0.3, 1.24, [s * (L.laneW / 2 + 0.015), 0.25, -1.08]);
    // ---- the hump: three tilted slats that curve the ball upward ----
    const humpSegs = [[L.laneZ1, L.laneRise, 0.08, 14], [L.laneZ1 - 0.06, L.laneRise + 0.018, 0.06, 26], [L.laneZ1 - 0.115, L.laneRise + 0.045, 0.05, 40]];
    for (const [z, y, len, deg] of humpSegs) { const a = deg * Math.PI / 180; box(L.laneW / 2, 0.012, len / 2, [0, y + Math.sin(a) * len / 2 - 0.012, z - Math.cos(a) * len / 2], Q(1, 0, 0, a)); }
    // ---- the trough in front of the board (the 10) ----
    box(L.laneW / 2 + 0.1, 0.02, 0.09, [0, 0.0, (L.humpZ1 + L.board.z0) / 2 - 0.02]);
    // ---- the board: tilted, with side walls, a back net, raised ring rims and corner cups ----
    const B = L.board, bq = Q(1, 0, 0, B.tilt), mid = boardToWorld(0, B.len / 2, -0.01);
    box(B.w / 2, 0.01, B.len / 2, mid, bq);
    for (const s of [-1, 1]) { const p = boardToWorld(s * (B.w / 2 + 0.01), B.len / 2, 0.12); box(0.01, 0.15, B.len / 2 + 0.05, p, bq); }
    // the cage: tall glass sides from the hump to past the back of the board, closing off the step from lane to board
    for (const s of [-1, 1]) { box(0.012, 0.75, 0.75, [s * (B.w / 2 + 0.025), 0.7, L.laneZ1 - 0.72], null, net); box((B.w / 2 - L.laneW / 2) / 2 + 0.02, 0.75, 0.012, [s * (L.laneW / 2 + (B.w / 2 - L.laneW / 2) / 2 + 0.02), 0.7, L.laneZ1 + 0.01], null, net); }
    box(1.5, 0.02, 3, [0, -0.06, -1.5]);   // the floor under the machine: nothing falls forever
    const top = boardToWorld(0, B.len, 0);
    box(B.w / 2 + 0.05, 0.4, 0.01, [0, top[1] + 0.3, top[2] - 0.02], null, net);                                         // back net
    box(B.w / 2 + 0.05, 0.01, 0.45, [0, top[1] + 0.62, top[2] + 0.3], null, net);                                       // net ceiling
    box(B.w / 2 + 0.05, 0.3, 0.01, [0, 0.98, B.z0 - 0.05], null, net);                                                    // front net: rebounds can't fly back down the lane
    const ringBody = (cu, cv, R) => {
      const b = new CANNON.Body({ mass: 0, material: rim }), n = Math.max(14, Math.round(R * 160)), seg = 2 * Math.PI * R / n * 1.08;
      for (let i = 0; i < n; i++) {
        const a = (i + 0.5) / n * Math.PI * 2;
        // board-local frame before the tilt: the board plane is x–z, "up the slope" is -z
        const off = new CANNON.Vec3(cu + Math.cos(a) * R, L.rimH / 2, -(cv + Math.sin(a) * R));
        b.addShape(new CANNON.Box(new CANNON.Vec3(seg / 2, L.rimH / 2, L.rimT / 2)), off, Q(0, 1, 0, a + Math.PI / 2));
      }
      const o = boardToWorld(0, 0, 0); b.position.set(o[0], o[1], o[2]); b.quaternion.copy(bq); world.addBody(b); return b;
    };
    L.rings.forEach(([R]) => ringBody(0, L.ringCenterV, R));
    L.corners.forEach(([u, v]) => ringBody(u, v, L.cornerR));

    // ---- the ball ----
    const ball = new CANNON.Body({ mass: L.ballMass, material: ballM, shape: new CANNON.Sphere(L.ballR), linearDamping: 0.02, angularDamping: 0.12 });
    world.addBody(ball);
    const sim = { world, ball, state: 'ready', t: 0, still: 0, result: null, contacts: [] };
    ball.addEventListener('collide', e => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > 0.25) sim.contacts.push({ v, rim: e.body.material === rim }); });
    sim.place = x0 => {
      x0 = Math.max(-L.laneW / 2 + L.ballR + 0.01, Math.min(L.laneW / 2 - L.ballR - 0.01, x0 || 0));
      ball.position.set(x0, laneY(L.startZ) + L.ballR + 0.001, L.startZ); ball.velocity.set(0, 0, 0); ball.angularVelocity.set(0, 0, 0);
      sim.state = 'ready'; sim.t = 0; sim.still = 0; sim.result = null; sim.maxZ = 0; sim.contacts.length = 0;
    };
    // speed in m/s down the lane, side speed in m/s
    sim.launch = (speed, side) => { ball.velocity.set(side || 0, 0, -Math.max(0, speed)); ball.angularVelocity.set(-Math.max(0, speed) / L.ballR, 0, 0); sim.state = 'rolling'; sim.t = 0; };
    sim.step = dt => {
      if (sim.state !== 'rolling') return;
      const h = 1 / 240; let n = Math.min(40, Math.round(dt / h));
      while (n-- > 0 && sim.state === 'rolling') { world.step(h); sim.t += h; judge(); }
    };
    function judge() {
      const p = ball.position, v = ball.velocity, sp = v.length();
      sim.maxZ = Math.min(sim.maxZ, p.z);
      // didn't make it over the hump: it rolls back to you
      const over = sim.maxZ < L.humpZ1 - 0.02;      // it made it over the hump at some point
      if (p.z > L.startZ + 0.05 && v.z > 0 && sim.t > 0.3) return done(over ? 10 : 0, over ? 'trough' : 'short');
      if (sim.maxZ > L.laneZ1 - 0.05 && sp < 0.03 && sim.t > 0.5) return done(0, 'short');
      // dropped into the trough in front of the board
      if (p.z < L.humpZ1 - 0.01 && p.z > L.board.z0 - 0.06 && p.y < L.ballR + 0.06) return done(10, 'trough');
      const b = worldToBoard(p.x, p.y, p.z);
      if (b.v > -0.02 && b.h < 0.09 && b.v < L.board.len) {
        // a cup catches the ball when it's inside the rim and slow enough not to pop back out
        for (const [u, vv] of L.corners) if (Math.hypot(b.u - u, b.v - vv) < L.cornerR - L.ballR * 0.35 && sp < 0.9) return done(100, 'cup', { u, v: vv });
        const r = Math.hypot(b.u, b.v - L.ringCenterV);
        if (r < L.rings[0][0] - L.ballR * 0.35 && sp < 0.9) return done(50, 'cup', { u: 0, v: L.ringCenterV });
        sim.still = sp < 0.05 ? sim.still + 1 / 240 : 0;
        if (sim.still > 0.18) { const ring = L.rings.find(([R]) => r < R); return done(ring ? ring[1] : 10, ring ? 'ring' : 'outside', { u: b.u, v: b.v }); }
      }
      if (sim.t > 8 || p.y < -0.5) { const r = Math.hypot(b.u, b.v - L.ringCenterV), ring = L.rings.find(([R]) => r < R); return done(b.v > -0.05 && ring ? ring[1] : over ? 10 : 0, 'timeout'); }
    }
    function done(pts, how, at) { sim.state = 'done'; sim.result = { pts, how, at: at || null, t: sim.t }; }
    sim.place(0);
    return sim;
  }

  // ---- the game around the physics: nine balls, a score, tickets ----
  function newGame() { return { balls: L.balls, score: 0, rolls: [], over: false, stats: { fifties: 0, hundreds: 0 } }; }
  function record(g, pts) {
    if (g.over) return;
    g.balls--; g.score += pts; g.rolls.push(pts);
    if (pts === 50) g.stats.fifties++; if (pts === 100) g.stats.hundreds++;
    if (g.balls <= 0) g.over = true;
  }
  const tickets = score => Math.floor(score / 30) + (score >= 450 ? 5 : 0);
  // a swipe → a launch: flick speed (screen heights per second) → m/s; sideways/up ratio → side speed
  const swipeToLaunch = (flick, ratio) => { const speed = Math.max(0, Math.min(7.5, 1.4 + flick * 1.2)); return { speed, side: Math.max(-0.9, Math.min(0.9, ratio * speed * 0.55)) }; };

  const api = { L, create, newGame, record, tickets, swipeToLaunch, boardToWorld, worldToBoard, laneY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RB = api;
})(typeof window !== 'undefined' ? window : globalThis);
