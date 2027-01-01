// Gopher Bop — bop the gophers as they pop out of their holes. Don't bop the bunnies.
// Pure game logic: 9 holes, a 40-second round that speeds up, golden gophers, combos.
(function (root) {
  'use strict';
  const HOLES = 9, ROUND = 40, STEP = 1 / 120;
  const KINDS = { gopher: { pts: 10 }, gold: { pts: 50 }, bunny: { pts: -20 } };

  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function newGame(opts) {
    opts = opts || {};
    return { rand: rng(opts.seed || (Date.now() & 0xffffffff)), t: 0, acc: 0, left: ROUND, score: 0, combo: 0, best: 0, over: false,
      holes: Array.from({ length: HOLES }, () => null), nextAt: 0.6, events: [], stats: { hits: 0, golds: 0, bunnies: 0, misses: 0 } };
  }
  // how far into the round (0…1) — everything speeds up with it
  const prog = g => Math.min(1, g.t / ROUND);
  const mult = g => 1 + Math.min(4, Math.floor(g.combo / 5));

  function spawn(g) {
    const free = g.holes.map((h, i) => h ? -1 : i).filter(i => i >= 0);
    const maxUp = 1 + Math.floor(prog(g) * 2.5);
    if (!free.length || g.holes.filter(Boolean).length >= maxUp) return;
    const i = free[Math.floor(g.rand() * free.length)], r = g.rand();
    const kind = r < 0.08 ? 'gold' : r < 0.2 && g.t > 4 ? 'bunny' : 'gopher';
    const up = (kind === 'gold' ? 0.65 : 1.15) - prog(g) * 0.5;
    g.holes[i] = { kind, born: g.t, upFor: up, state: 'up', hitAt: 0 };
    g.events.push({ t: 'pop', i, kind });
  }
  function step(g, dt) {
    if (g.over) return;
    g.acc += Math.min(0.1, dt);
    while (g.acc >= STEP) {
      g.acc -= STEP; g.t += STEP; g.left = Math.max(0, ROUND - g.t);
      if (g.left <= 0) { g.over = true; g.holes = g.holes.map(() => null); g.events.push({ t: 'over' }); return; }
      if (g.t >= g.nextAt) { spawn(g); g.nextAt = g.t + (0.85 - prog(g) * 0.45) * (0.7 + g.rand() * 0.6); }
      for (let i = 0; i < HOLES; i++) {
        const h = g.holes[i]; if (!h) continue;
        if (h.state === 'bopped' && g.t - h.hitAt > 0.35) g.holes[i] = null;
        else if (h.state === 'up' && g.t - h.born > h.upFor) {
          g.holes[i] = null;
          if (h.kind !== 'bunny') { g.combo = 0; g.stats.misses++; g.events.push({ t: 'escape', i }); }   // a gopher got away: combo resets
        }
      }
    }
  }
  function bop(g, i) {
    if (g.over) return null;
    const h = g.holes[i];
    if (!h || h.state !== 'up') { g.events.push({ t: 'whiff', i }); return { kind: null, pts: 0 }; }
    h.state = 'bopped'; h.hitAt = g.t;
    let pts;
    if (h.kind === 'bunny') { pts = KINDS.bunny.pts; g.combo = 0; g.stats.bunnies++; }
    else { g.combo++; g.best = Math.max(g.best, g.combo); pts = KINDS[h.kind].pts * mult(g); g.stats.hits++; if (h.kind === 'gold') g.stats.golds++; }
    g.score = Math.max(0, g.score + pts);
    g.events.push({ t: 'bop', i, kind: h.kind, pts, combo: g.combo, mult: mult(g) });
    return { kind: h.kind, pts };
  }
  const tickets = score => Math.floor(score / 20);

  const api = { HOLES, ROUND, KINDS, newGame, step, bop, tickets, mult, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GB = api;
})(typeof window !== 'undefined' ? window : globalThis);
