// Hedge Hog — an original maze chase. Pure game logic, no drawing.
// A hedgehog eats berries in a hedge maze while four foxes hunt it. Golden acorns turn the tables.
// Positions are in tile units; tile centres sit at .5. Directions are 'L', 'R', 'U', 'D'.
(function (root) {
  'use strict';
  // # hedge · . berry · o golden acorn · - den door · D den · T tunnel end · P start (empty)
  const MAZE = [
    '###################',
    '#........#........#',
    '#o##.###.#.###.##o#',
    '#.................#',
    '#.##.#.#####.#.##.#',
    '#....#...#...#....#',
    '####.###.#.###.####',
    '####.#.......#.####',
    '####.#.##-##.#.####',
    'T   . .#DDD#. .   T',
    '####.#.#####.#.####',
    '####.#.......#.####',
    '####.#.#####.#.####',
    '#........#........#',
    '#.##.###.#.###.##.#',
    '#o.#.....P.....#.o#',
    '##.#.#.#####.#.#.##',
    '#....#...#...#....#',
    '#.######.#.######.#',
    '#.................#',
    '###################',
  ];
  const COLS = 19, ROWS = 21, START = { x: 9.5, y: 15.5 }, DOOR = { x: 9.5, y: 7.5 }, DEN = { x: 9.5, y: 9.5 };
  const DIRS = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] }, OPP = { L: 'R', R: 'L', U: 'D', D: 'U' }, ORDER = ['U', 'L', 'D', 'R'];
  const FOXES = [
    { id: 'rusty', name: 'Rusty', corner: [18, -2], delay: 0 },     // goes straight for you
    { id: 'amber', name: 'Amber', corner: [0, -2], delay: 3 },      // heads to where you're going
    { id: 'frost', name: 'Frost', corner: [18, 22], delay: 7 },     // wanders, pounces when close
    { id: 'smoke', name: 'Smoke', corner: [0, 22], delay: 11 },     // chases from afar, backs off up close
  ];
  const FRUITS = [{ id: 'clover', pts: 100 }, { id: 'mushroom', pts: 300 }, { id: 'carrot', pts: 500 }, { id: 'honey', pts: 700 }, { id: 'pumpkin', pts: 1000 }, { id: 'pinecone', pts: 2000 }];
  const MODES = [['scatter', 6], ['chase', 20], ['scatter', 6], ['chase', 20], ['scatter', 4], ['chase', 1e9]];
  const STEP = 1 / 120;

  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  const tileAt = (g, c, r) => { if (r < 0 || r >= ROWS) return '#'; if (c < 0 || c >= COLS) return r === 9 ? 'T' : '#'; return g.grid[r][c]; };
  function open(g, c, r, who) {
    const t = tileAt(g, c, r);
    if (t === '#') return false;
    if (t === '-' || t === 'D') return who && (who.state === 'leave' || who.state === 'eyes' || who.state === 'den');
    return true;
  }

  function newGame(opts) {
    opts = opts || {};
    const g = { rand: rng(opts.seed || (Date.now() & 0xffffffff)), t: 0, acc: 0, score: 0, lives: 3, level: 0, nextExtra: 10000, over: false, events: [],
      stats: { foxes: 0, fruits: 0, acorns: 0, levels: 0 } };
    nextLevel(g);
    return g;
  }
  function nextLevel(g) {
    g.level++; g.stats.levels = g.level - 1;
    g.grid = MAZE.map(row => row.replace('P', ' ').split(''));
    g.left = g.grid.reduce((n, row) => n + row.filter(c => c === '.' || c === 'o').length, 0);
    g.eaten = 0; g.fruit = null; g.fruitsShown = 0;
    resetActors(g);
    g.events.push({ t: 'level', n: g.level });
  }
  function resetActors(g) {
    g.hog = { x: START.x, y: START.y, dir: 'L', want: 'L', moving: true };
    g.foxes = FOXES.map((f, i) => ({ id: f.id, i, x: i === 0 ? DOOR.x : 8.5 + (i - 1), y: i === 0 ? DOOR.y : DEN.y, dir: i === 0 ? 'L' : 'U', state: i === 0 ? 'active' : 'den', releaseAt: 0, corner: f.corner, delay: f.delay }));
    g.modeI = 0; g.modeT = MODES[0][1]; g.fright = 0; g.combo = 0; g.phase = 'ready'; g.phaseT = 2; g.lifeT = 0;
  }
  const mode = g => MODES[g.modeI][0];
  const speedHog = g => Math.min(8.6, 7 + g.level * 0.2);
  const speedFox = g => Math.min(8.4, 6.5 + g.level * 0.25);
  const frightTime = g => Math.max(1.5, 7 - (g.level - 1) * 0.7);

  // move an actor along the grid by dist, calling choose() at each tile centre; returns nothing
  function move(g, a, dist, choose) {
    let guard = 0;
    while (dist > 1e-9 && guard++ < 8) {
      if (!a.dir) { const d = choose(a); if (!d) return; a.dir = d; }
      const [dx, dy] = DIRS[a.dir];
      // distance to the next tile centre ahead
      const fx = a.x - Math.floor(a.x), fy = a.y - Math.floor(a.y);
      let toC = dx > 0 ? (fx <= 0.5 ? 0.5 - fx : 1.5 - fx) : dx < 0 ? (fx >= 0.5 ? fx - 0.5 : fx + 0.5) : dy > 0 ? (fy <= 0.5 ? 0.5 - fy : 1.5 - fy) : (fy >= 0.5 ? fy - 0.5 : fy + 0.5);
      if (toC < 1e-9) toC = 1;   // sitting exactly on a centre: the next one is a full tile away
      const atCentreNow = Math.abs(fx - 0.5) < 1e-9 && Math.abs(fy - 0.5) < 1e-9;
      if (atCentreNow) { const d = choose(a); if (!d) { a.dir = null; return; } if (d !== a.dir) { a.dir = d; continue; } }
      const step = Math.min(dist, toC);
      a.x += dx * step; a.y += dy * step; dist -= step;
      // wrap through the tunnel
      if (a.x < -0.5) a.x += COLS; else if (a.x > COLS + 0.5) a.x -= COLS;
      if (Math.abs(step - toC) < 1e-9) { a.x = Math.round(a.x - 0.5) + 0.5; a.y = Math.round(a.y - 0.5) + 0.5; }
    }
  }
  const cell = a => [Math.floor(a.x), Math.floor(a.y)];
  function canGo(g, a, d, who) { const [c, r] = cell(a), [dx, dy] = DIRS[d]; return open(g, ((c + dx) % COLS + COLS) % COLS === c + dx ? c + dx : c + dx, r + dy, who); }

  function hogChoose(g) {
    return a => {
      if (a.want && canGo(g, a, a.want)) return a.want;
      if (a.dir && canGo(g, a, a.dir)) return a.dir;
      return null;
    };
  }
  function foxTarget(g, f) {
    const h = g.hog, [hc, hr] = cell(h);
    if (f.state === 'eyes') return [DEN.x - 0.5, DEN.y - 0.5];
    if (f.state === 'leave') return [DOOR.x - 0.5, DOOR.y - 0.5];
    if (mode(g) === 'scatter') return f.corner;
    const dist = Math.hypot(hc - f.x, hr - f.y);
    if (f.id === 'rusty') return [hc, hr];
    if (f.id === 'amber') { const [dx, dy] = DIRS[h.dir || 'L']; return [hc + dx * 4, hr + dy * 4]; }
    if (f.id === 'frost') return dist < 7 ? [hc, hr] : null;          // null = wander
    return dist > 8 ? [hc, hr] : f.corner;                             // smoke
  }
  function foxChoose(g) {
    return f => {
      const [c, r] = cell(f);
      let opts = ORDER.filter(d => d !== OPP[f.dir] && canGo(g, f, d, f));
      if (!opts.length) opts = ORDER.filter(d => canGo(g, f, d, f));
      if (!opts.length) return null;
      if (f.state === 'active' && g.fright > 0 && !f.eatenThisFright) return opts[Math.floor(g.rand() * opts.length)];
      const tgt = foxTarget(g, f);
      if (!tgt) return opts[Math.floor(g.rand() * opts.length)];
      let best = opts[0], bd = 1e9;
      for (const d of opts) { const [dx, dy] = DIRS[d], dd = Math.hypot(c + dx - tgt[0], r + dy - tgt[1]); if (dd < bd - 1e-9) { bd = dd; best = d; } }
      return best;
    };
  }

  function addScore(g, n) { g.score += n; while (g.score >= g.nextExtra) { g.lives++; g.nextExtra += 1e9; g.events.push({ t: 'extra' }); } }
  function step(g, dt, input) {
    if (g.over) return;
    if (input && input.dir) g.hog.want = input.dir;
    g.acc += Math.min(0.1, dt);
    while (g.acc >= STEP) { g.acc -= STEP; tick(g, STEP); if (g.over) break; }
  }
  function tick(g, dt) {
    g.t += dt;
    if (g.phase === 'ready' || g.phase === 'dying' || g.phase === 'clear') {
      g.phaseT -= dt;
      if (g.phaseT > 0) return;
      if (g.phase === 'dying') { if (g.lives <= 0) { g.over = true; g.events.push({ t: 'over' }); return; } resetActors(g); g.events.push({ t: 'ready' }); return; }
      if (g.phase === 'clear') { nextLevel(g); return; }
      g.phase = 'play';
    }
    g.lifeT += dt;
    const h = g.hog;
    // instant reverse, like turning around in a corridor
    if (h.want && h.dir && h.want === OPP[h.dir]) h.dir = h.want;
    move(g, h, speedHog(g) * dt, hogChoose(g));
    // eat
    const [c, r] = cell(h), ct = tileAt(g, c, r);
    if ((ct === '.' || ct === 'o') && Math.abs(h.x - c - 0.5) < 0.35 && Math.abs(h.y - r - 0.5) < 0.35) {
      g.grid[r][c] = ' '; g.left--; g.eaten++;
      if (ct === '.') { addScore(g, 10); g.events.push({ t: 'berry' }); }
      else { addScore(g, 50); g.fright = frightTime(g); g.combo = 0; g.stats.acorns++; g.foxes.forEach(f => { f.eatenThisFright = false; if (f.state === 'active') f.dir = OPP[f.dir] || f.dir; }); g.events.push({ t: 'acorn' }); }
      if ((g.eaten === 60 || g.eaten === 140) && !g.fruit) { g.fruit = { ...FRUITS[Math.min(FRUITS.length - 1, g.level - 1)], until: g.t + 9 }; g.events.push({ t: 'fruitShow' }); }
      if (g.left <= 0) { g.phase = 'clear'; g.phaseT = 2.2; g.fruit = null; g.events.push({ t: 'clear' }); return; }
    }
    if (g.fruit) {
      if (g.t > g.fruit.until) g.fruit = null;
      else if (Math.hypot(h.x - START.x, h.y - START.y) < 0.6) { addScore(g, g.fruit.pts); g.stats.fruits++; g.events.push({ t: 'fruit', pts: g.fruit.pts, id: g.fruit.id }); g.fruit = null; }
    }
    // modes (paused while frightened)
    if (g.fright > 0) { g.fright -= dt; if (g.fright <= 0) { g.fright = 0; g.foxes.forEach(f => f.eatenThisFright = false); } }
    else { g.modeT -= dt; if (g.modeT <= 0 && g.modeI < MODES.length - 1) { g.modeI++; g.modeT = MODES[g.modeI][1]; g.foxes.forEach(f => { if (f.state === 'active') f.dir = OPP[f.dir] || f.dir; }); } }
    // foxes
    const choose = foxChoose(g);
    for (const f of g.foxes) {
      if (f.state === 'den') {
        f.y = DEN.y + Math.sin(g.t * 6 + f.i) * 0.15;
        if (g.lifeT >= f.delay && g.lifeT >= f.releaseAt) { f.state = 'leave'; f.y = DEN.y; f.x = Math.round(f.x - 0.5) + 0.5; }
        continue;
      }
      if (f.state === 'leave') {
        // slide to the middle column, then up through the door
        if (Math.abs(f.x - DOOR.x) > 1e-6) { const d = Math.sign(DOOR.x - f.x); f.x += d * Math.min(Math.abs(DOOR.x - f.x), 3 * dt); }
        else { f.y -= 3.5 * dt; if (f.y <= DOOR.y) { f.y = DOOR.y; f.state = 'active'; f.dir = 'L'; } }
        continue;
      }
      if (f.state === 'eyes') {
        if (Math.hypot(f.x - DOOR.x, f.y - DOOR.y) < 0.2 || (Math.abs(f.x - DOOR.x) < 1e-6 && f.y > DOOR.y)) {
          f.x = DOOR.x; f.y += 8 * dt; if (f.y >= DEN.y) { f.y = DEN.y; f.state = 'den'; f.releaseAt = g.lifeT + 1; f.eatenThisFright = true; }
          continue;
        }
        move(g, f, 14 * dt, choose);
        continue;
      }
      const scared = g.fright > 0 && !f.eatenThisFright;
      const inTunnel = Math.floor(f.y) === 9 && (f.x < 4 || f.x > 15);
      move(g, f, (scared ? 4.2 : inTunnel ? 3.6 : speedFox(g)) * dt, choose);
    }
    // collisions
    for (const f of g.foxes) {
      if (f.state !== 'active') continue;
      if (Math.hypot(f.x - h.x, f.y - h.y) < 0.62) {
        if (g.fright > 0 && !f.eatenThisFright) {
          const pts = 200 * Math.pow(2, g.combo); g.combo = Math.min(3, g.combo + 1); addScore(g, pts); g.stats.foxes++;
          f.state = 'eyes'; g.events.push({ t: 'eatFox', x: f.x, y: f.y, pts });
        } else {
          g.lives--; g.phase = 'dying'; g.phaseT = 1.8; g.fright = 0; g.events.push({ t: 'die', x: h.x, y: h.y }); return;
        }
      }
    }
  }

  // BFS distances from a tile (for the autopilot and tests)
  function bfs(g, c0, r0) {
    const D = Array.from({ length: ROWS }, () => new Array(COLS).fill(-1)), q = [[c0, r0]]; D[r0][c0] = 0;
    while (q.length) { const [c, r] = q.shift(); for (const d of ORDER) { const [dx, dy] = DIRS[d]; let nc = c + dx; const nr = r + dy; if (nc < 0) nc = COLS - 1; else if (nc >= COLS) nc = 0; if (nr < 0 || nr >= ROWS || D[nr][nc] >= 0 || !open(g, nc, nr)) continue; D[nr][nc] = D[r][c] + 1; q.push([nc, nr]); } }
    return D;
  }
  // autopilot: at each centre, head for the nearest berry, avoiding tiles near hunting foxes
  function autopilot(g) {
    const h = g.hog, [c, r] = cell(h);
    const danger = (nc, nr) => g.foxes.some(f => f.state === 'active' && !(g.fright > 0 && !f.eatenThisFright) && Math.hypot(f.x - nc - 0.5, f.y - nr - 0.5) < 2.6);
    let best = null, bd = 1e9;
    for (const d of ORDER) {
      const [dx, dy] = DIRS[d]; let nc = c + dx; const nr = r + dy; if (nc < 0) nc = COLS - 1; else if (nc >= COLS) nc = 0;
      if (!open(g, nc, nr)) continue;
      const D = bfs(g, nc, nr); let near = 1e9;
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if ((g.grid[y][x] === '.' || g.grid[y][x] === 'o') && D[y][x] >= 0) near = Math.min(near, D[y][x]);
      const score = near + (danger(nc, nr) ? 50 : 0) + (d === OPP[h.dir] ? 0.5 : 0);
      if (score < bd) { bd = score; best = d; }
    }
    return { dir: best };
  }

  const api = { MAZE, COLS, ROWS, START, FOXES, FRUITS, newGame, step, nextLevel, bfs, autopilot, open, cell, tileAt, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HH = api;
})(typeof window !== 'undefined' ? window : globalThis);
