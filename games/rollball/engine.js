// Roll Ball — an alley-roller: roll the ball up the lane, off the hump and into the scoring rings.
// Pure game logic. Lane units: x across (-1…1), d along the lane (0 at the player, 0.78 the hump).
// Board units after the hump: bx across, by up the board (center cup at by 0.45).
(function (root) {
  'use strict';
  const BALLS = 9, HUMP = 0.78, FRICTION = 0.35, WALL = 0.85, MIN_HUMP = 0.5;
  const CENTER = { x: 0, y: 0.45 }, CORNERS = [{ x: -0.5, y: 0.92 }, { x: 0.5, y: 0.92 }], CORNER_R = 0.09, BACK = 1.05, SIDE = 0.7;
  // the board is tilted away from you, so its rings are ellipses: half as tall (in board units) as they are wide
  const SQUASH = 0.5, ell = (dx, dy) => Math.hypot(dx, dy / SQUASH);
  const RINGS = [[0.11, 50], [0.235, 40], [0.365, 30], [0.49, 20]];   // radius → points; anything else on the board is 10

  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function newGame(opts) { opts = opts || {}; return { rand: rng(opts.seed || (Date.now() & 0xffffffff)), balls: BALLS, score: 0, rolls: [], over: false, stats: { fifties: 0, hundreds: 0 } }; }

  // Where a roll ends up. power 0…1.5 (how hard), aim -1.2…1.2 (sideways drift per lane length), x0 start position.
  function simulate(power, aim, x0, jitter) {
    power = Math.max(0, Math.min(1.5, power)); aim = Math.max(-1.2, Math.min(1.2, aim)); x0 = Math.max(-WALL, Math.min(WALL, x0 || 0));
    const v0 = 0.8 + power * 1.0, vh2 = v0 * v0 - 2 * FRICTION * HUMP;
    // lateral path with wall bounces, sampled for the renderer
    const lane = [];
    let x = x0, dir = aim;
    for (let i = 0; i <= 20; i++) { const d = i / 20 * HUMP; if (i) { x += dir * HUMP / 20; if (x > WALL) { x = 2 * WALL - x; dir = -dir; } else if (x < -WALL) { x = -2 * WALL - x; dir = -dir; } } lane.push({ d, x }); }
    if (vh2 <= MIN_HUMP * MIN_HUMP) {
      // too soft: it dies on the hump and rolls back into the gutter
      const reach = Math.max(0.15, Math.min(HUMP, (v0 * v0) / (2 * FRICTION)));
      return { short: true, pts: 0, lane: lane.filter(p => p.d <= reach), reach, v0 };
    }
    const vh = Math.sqrt(vh2), xh = lane[lane.length - 1].x;
    const bx = xh * 0.78 + (jitter || 0), by = 0.12 + (vh - MIN_HUMP) * 0.5 + (jitter || 0) * 0.5;
    const land = { x: bx, y: by };
    let pts, cup;
    const corner = CORNERS.findIndex(c => ell(bx - c.x, by - c.y) < CORNER_R);
    if (corner >= 0) { pts = 100; cup = { ...CORNERS[corner], r: CORNER_R }; }
    else if (by > BACK || Math.abs(bx) > SIDE) { pts = 10; cup = { x: Math.sign(bx || 1) * Math.min(Math.abs(bx), 0.45), y: 0.02, r: 0.5, back: by > BACK }; }   // bounces off the back or side and drops into the bottom trough
    else {
      const r = ell(bx - CENTER.x, by - CENTER.y), ring = RINGS.find(([rr]) => r < rr);
      pts = ring ? ring[1] : 10; cup = { x: CENTER.x, y: CENTER.y, r: ring ? ring[0] : 0.5 };
    }
    return { short: false, pts, lane, land, cup, vh, v0 };
  }
  function roll(g, power, aim, x0) {
    if (g.over || g.balls <= 0) return null;
    const res = simulate(power, aim, x0, (g.rand() - 0.5) * 0.04);
    g.balls--; g.score += res.pts; g.rolls.push(res.pts);
    if (res.pts === 50) g.stats.fifties++; if (res.pts === 100) g.stats.hundreds++;
    if (g.balls <= 0) g.over = true;
    return res;
  }
  const tickets = score => Math.floor(score / 30) + (score >= 450 ? 5 : 0);
  // the power and aim that would land a roll on a board point (for tests and the attract demo)
  function solve(bx, by, x0) {
    const vh = (by - 0.12) / 0.5 + MIN_HUMP, v0 = Math.sqrt(vh * vh + 2 * FRICTION * HUMP), power = (v0 - 0.8) / 1.0;
    const aim = ((bx / 0.78) - (x0 || 0)) / HUMP;
    return { power, aim };
  }

  const api = { SQUASH, BALLS, HUMP, CENTER, CORNERS, RINGS, BACK, SIDE, CORNER_R, WALL, newGame, simulate, roll, tickets, solve, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RB = api;
})(typeof window !== 'undefined' ? window : globalThis);
