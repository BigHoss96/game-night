// Can Slam — the carnival knockdown: three balls to clear every can off the shelf.
// Pure game logic. Shelf units: x from -4 to 4, cans are 1 wide and 1.3 tall, rows stack upward from 0.
(function (root) {
  'use strict';
  const CW = 1, CH = 1.3, BALL_R = 0.38, BALLS = 3, SHELF = 4;
  // each round's stack, bottom row first: [x positions per row]; 'H' marks a heavy can
  const STACKS = [
    [[-1, 0, 1], [-0.5, 0.5], [0]],                                        // 3-2-1 pyramid
    [[-1.5, -0.5, 0.5, 1.5], [-1, 0, 1], [-0.5, 0.5], [0]],                // 4-3-2-1
    [[-2.2, -1.2, 1.2, 2.2], [-1.7, 1.7], [-1.7, 1.7]],                    // two towers
    [[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]],                                  // a square block
    [[-1.5, -0.5, 0.5, 1.5], [-1, 'H0', 1], [-0.5, 0.5], [0]],             // heavy can in the middle
    [[-2, -1, 0, 1, 2], [-1.5, -0.5, 0.5, 1.5], [-1, 'H0', 1], [-0.5, 0.5], [0]],
  ];
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function newGame(opts) { opts = opts || {}; const g = { rand: rng(opts.seed || (Date.now() & 0xffffffff)), round: 0, score: 0, over: false, cans: [], balls: 0, stats: { cans: 0, rounds: 0, oneBall: 0 } }; nextRound(g); return g; }
  function nextRound(g) {
    g.round++;
    const stack = STACKS[Math.min(STACKS.length - 1, g.round - 1)];
    g.cans = [];
    stack.forEach((row, r) => row.forEach(v => { const heavy = typeof v === 'string'; g.cans.push({ id: g.cans.length, x: heavy ? Number(v.slice(1)) : v, row: r, heavy, up: true }); }));
    g.balls = BALLS; g.thrown = 0;
  }
  const canY = c => c.row * CH;
  const standing = g => g.cans.filter(c => c.up);
  // is can b sitting on can a? (directly above and overlapping)
  const onTop = (a, b) => b.row === a.row + 1 && Math.abs(b.x - a.x) < CW * 0.95;

  // throw at a point on the stack's plane (tx across, ty up from the shelf) with power 0…1.
  // Returns { hit, knocked:[{id, vx, vy, spin}], cleared, roundOver }
  function toss(g, tx, ty, power) {
    if (g.over || g.balls <= 0) return null;
    power = Math.max(0, Math.min(1, power));
    g.balls--; g.thrown++;
    const knocked = [];
    const knock = (c, vx, vy) => { if (!c.up) return; c.up = false; knocked.push({ id: c.id, vx, vy, spin: (g.rand() - 0.5) * 14 }); };
    // the can the ball hits: the one whose box (grown by the ball radius) contains the aim point, frontmost = lowest row wins ties
    const hitCan = standing(g).filter(c => Math.abs(tx - c.x) < CW / 2 + BALL_R && ty > canY(c) - BALL_R && ty < canY(c) + CH + BALL_R)
      .sort((a, b) => Math.abs(ty - canY(a) - CH / 2) - Math.abs(ty - canY(b) - CH / 2))[0];
    if (!hitCan) return finish(g, { hit: false, knocked, power, tx, ty });
    if (hitCan.heavy && power < 0.75) return finish(g, { hit: true, wobble: hitCan.id, knocked, power, tx, ty });   // too soft to shift the heavy one
    const off = (tx - hitCan.x) / (CW / 2 + BALL_R);          // -1…1: which side of the can you hit
    knock(hitCan, off * 3 + (g.rand() - 0.5), 2 + power * 4);
    // the blow spreads: neighbours in the same row get shoved (harder hits spread further)
    const spread = (src, depth) => {
      for (const c of standing(g)) {
        if (c.row !== src.row || c.heavy && power < 0.9) continue;
        const d = c.x - src.x;
        if (Math.abs(d) < CW * 1.15 && g.rand() < power * 0.75 - depth * 0.2) { knock(c, Math.sign(d) * (2 + power * 3), 1 + power * 2); spread(c, depth + 1); }
      }
    };
    spread(hitCan, 0);
    // anything resting on a knocked can comes down too; repeat until nothing changes
    let changed = true;
    while (changed) {
      changed = false;
      for (const c of standing(g)) {
        if (c.row === 0) continue;
        const support = g.cans.filter(s => onTop(s, c));
        // it stays only while a standing can is under its centre (a can perched across two loses its footing when either goes)
        const held = support.some(s => s.up && Math.abs(s.x - c.x) < CW * 0.45) || support.filter(s => s.up).length >= 2;
        if (support.length && !held) { knock(c, (g.rand() - 0.5) * 4, 1 + g.rand() * 2); changed = true; }
      }
    }
    return finish(g, { hit: true, knocked, power, tx, ty });
  }
  function finish(g, res) {
    g.score += res.knocked.length * 10; g.stats.cans += res.knocked.length;
    const left = standing(g).length;
    res.cleared = left === 0;
    if (res.cleared) {
      const bonus = 50 + g.balls * 50; g.score += bonus; res.bonus = bonus; g.stats.rounds++;
      if (g.thrown === 1) g.stats.oneBall++;
      res.roundOver = true;
    } else if (g.balls <= 0) { res.roundOver = true; g.over = true; }
    return res;
  }
  const tickets = (score, rounds) => Math.floor(score / 15) + rounds * 3;

  const api = { CW, CH, BALL_R, BALLS, SHELF, STACKS, newGame, nextRound, toss, standing, canY, tickets, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CS = api;
})(typeof window !== 'undefined' ? window : globalThis);
