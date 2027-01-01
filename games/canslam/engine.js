// Can Slam — the carnival knockdown, with real physics (cannon-es). Three balls to knock every can down.
// No drawing here: the page builds the 3D booth from the same layout; the tests drive this file in Node.
// Units are metres. x across, y up, the shelf is ahead of the player along -z.
(function (root) {
  'use strict';
  const L = {
    canR: 0.042, canH: 0.125, canMass: 0.12, heavyMass: 0.9,
    ballR: 0.045, ballMass: 0.19,
    shelf: { z: -2.3, top: 0.95, w: 0.84, d: 0.34 },
    hand: [0.1, 1.22, -0.35],                   // where the ball leaves your hand
    balls: 3,
  };
  // each round's stack, bottom row first: x positions in can widths; 'H' marks a heavy can
  const STACKS = [
    [[-1, 0, 1], [-0.5, 0.5], [0]],
    [[-1.5, -0.5, 0.5, 1.5], [-1, 0, 1], [-0.5, 0.5], [0]],
    [[-2.6, -1.6, 1.6, 2.6], [-2.1, 2.1], [-2.1, 2.1]],
    [[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]],
    [[-1, 'H0', 1], [-0.5, 0.5], [0]],                                  // heavy cans sit in the base
    [[-2, -1, 'H0', 1, 2], [-1.5, -0.5, 0.5, 1.5], [-1, 0, 1], [-0.5, 0.5], [0]],
  ];

  function create(CANNON) {
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0) });
    world.allowSleep = true; world.solver.iterations = 18; world.broadphase = new CANNON.SAPBroadphase(world);
    world.defaultContactMaterial.friction = 0.4; world.defaultContactMaterial.restitution = 0.2;
    const metal = new CANNON.Material('metal'), wood = new CANNON.Material('wood'), ballM = new CANNON.Material('ball'), cloth = new CANNON.Material('cloth');
    world.addContactMaterial(new CANNON.ContactMaterial(metal, wood, { friction: 0.45, restitution: 0.15 }));
    world.addContactMaterial(new CANNON.ContactMaterial(metal, metal, { friction: 0.35, restitution: 0.25 }));
    world.addContactMaterial(new CANNON.ContactMaterial(ballM, metal, { friction: 0.3, restitution: 0.35 }));
    world.addContactMaterial(new CANNON.ContactMaterial(ballM, wood, { friction: 0.5, restitution: 0.3 }));
    world.addContactMaterial(new CANNON.ContactMaterial(ballM, cloth, { friction: 0.9, restitution: 0.05 }));
    world.addContactMaterial(new CANNON.ContactMaterial(metal, cloth, { friction: 0.9, restitution: 0.05 }));
    const box = (hx, hy, hz, x, y, z, mat) => { const b = new CANNON.Body({ mass: 0, material: mat || wood }); b.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz))); b.position.set(x, y, z); world.addBody(b); return b; };
    const S = L.shelf;
    box(S.w / 2, 0.02, S.d / 2, 0, S.top - 0.02, S.z);             // the shelf
    box(3, 0.05, 3, 0, -0.05, -1.5);                                 // the booth floor
    box(3, 1.5, 0.05, 0, 1.2, S.z - 0.6, cloth);                     // back curtain
    for (const s of [-1, 1]) box(0.05, 1.5, 1.6, s * 1.35, 1.2, S.z + 0.6, cloth);   // side curtains
    const sim = { world, cans: [], ball: null, state: 'ready', t: 0, events: [] };
    const canShape = new CANNON.Cylinder(L.canR, L.canR, L.canH, 14);
    sim.stack = round => {
      for (const c of sim.cans) world.removeBody(c.body);
      sim.cans = [];
      const rows = STACKS[Math.min(STACKS.length - 1, round - 1)], gap = 0.004;
      rows.forEach((row, r) => row.forEach(v => {
        const heavy = typeof v === 'string', x = (heavy ? Number(v.slice(1)) : v) * (L.canR * 2 + gap);
        const body = new CANNON.Body({ mass: heavy ? L.heavyMass : L.canMass, material: metal, shape: canShape, linearDamping: 0.05, angularDamping: 0.08, sleepSpeedLimit: 0.08, sleepTimeLimit: 0.4 });
        body.position.set(x, S.top + L.canH / 2 + r * (L.canH + 0.001) + 0.0005, S.z);
        world.addBody(body); body.sleep();                          // perfectly still until something hits it
        const can = { id: sim.cans.length, body, heavy, row: r, home: body.position.clone() };
        body.addEventListener('collide', e => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > 0.35) sim.events.push({ t: 'clang', v, heavy, by: e.body === sim.ball ? 'ball' : e.body.material === metal ? 'can' : 'wood' }); });
        sim.cans.push(can);
      }));
      sim.state = 'ready';
    };
    // a can counts as down once it's off the shelf or lying over
    sim.isDown = c => { const p = c.body.position, up = new CANNON.Vec3(0, 1, 0), ax = c.body.quaternion.vmult(up); return p.y < S.top - 0.01 || Math.abs(p.z - S.z) > S.d / 2 + 0.01 || Math.abs(p.x) > S.w / 2 || ax.y < 0.5; };
    sim.standing = () => sim.cans.filter(c => !sim.isDown(c));
    // throw at a world point with power 0…1: faster throws fly flatter
    sim.toss = (target, power) => {
      if (sim.ball) world.removeBody(sim.ball);
      const ball = sim.ball = new CANNON.Body({ mass: L.ballMass, material: ballM, shape: new CANNON.Sphere(L.ballR), linearDamping: 0.01 });
      const [hx, hy, hz] = L.hand; ball.position.set(hx, hy, hz);
      const v = 6.5 + Math.max(0, Math.min(1, power)) * 7;             // 6.5–13.5 m/s
      const dx = target[0] - hx, dy = target[1] - hy, dz = target[2] - hz, d = Math.hypot(dx, dz), g = 9.81;
      // the lower of the two launch angles that reach the target at speed v
      const disc = v ** 4 - g * (g * d * d + 2 * dy * v * v);
      const ang = disc >= 0 ? Math.atan((v * v - Math.sqrt(disc)) / (g * d)) : Math.PI / 4;
      const vh = v * Math.cos(ang);
      ball.velocity.set(dx / d * vh, v * Math.sin(ang), dz / d * vh);
      ball.angularVelocity.set(-8 * power, (Math.random() - 0.5) * 4, 0);
      world.addBody(ball);
      // wake the whole stack: a sleeping can wouldn't notice the can under it being knocked away
      for (const c of sim.cans) c.body.wakeUp();
      ball.addEventListener('collide', e => { const iv = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (iv > 0.5 && e.body.material !== metal) sim.events.push({ t: 'thud', v: iv, cloth: e.body.material === cloth }); });
      sim.state = 'flying'; sim.t = 0; sim.quiet = 0;
      return { v, ang };
    };
    sim.step = dt => {
      if (sim.state !== 'flying') return;
      const h = 1 / 360; let n = Math.min(60, Math.round(dt / h));   // small steps: a fast ball must not skip through a can
      while (n-- > 0 && sim.state === 'flying') {
        world.step(h); sim.t += h;
        // done when everything has come to rest (or after a few seconds)
        const moving = sim.cans.some(c => c.body.sleepState !== CANNON.Body.SLEEPING && c.body.velocity.length() > 0.05) || (sim.ball && sim.ball.velocity.length() > 0.2 && sim.ball.position.y > 0.1);
        sim.quiet = moving ? 0 : sim.quiet + h;
        if ((sim.t > 0.6 && sim.quiet > 0.35) || sim.t > 4.5) sim.state = 'settled';
      }
    };
    sim.stack(1);
    return sim;
  }

  // ---- the game around the physics ----
  function newGame() { return { round: 1, balls: L.balls, thrown: 0, score: 0, over: false, counted: new Set(), stats: { cans: 0, rounds: 0, oneBall: 0 } }; }
  // call after each throw settles; returns what happened
  function afterThrow(g, sim) {
    g.balls--; g.thrown++;
    const newly = sim.cans.filter(c => sim.isDown(c) && !g.counted.has(c.id));
    newly.forEach(c => g.counted.add(c.id));
    g.score += newly.length * 10; g.stats.cans += newly.length;
    const cleared = sim.standing().length === 0;
    let bonus = 0;
    if (cleared) { bonus = 50 + g.balls * 50; g.score += bonus; g.stats.rounds++; if (g.thrown === 1) g.stats.oneBall++; }
    else if (g.balls <= 0) g.over = true;
    return { knocked: newly.length, cleared, bonus, over: g.over };
  }
  function nextRound(g, sim) { g.round++; g.balls = L.balls; g.thrown = 0; g.counted = new Set(); sim.stack(g.round); }
  const tickets = (score, rounds) => Math.floor(score / 15) + rounds * 3;

  const api = { L, STACKS, create, newGame, afterThrow, nextRound, tickets };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CS = api;
})(typeof window !== 'undefined' ? window : globalThis);
