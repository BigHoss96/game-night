// Sagrada rules engine + bots. Pure JS, no DOM: the UI (src.html) and the tests (test.js) both use it.
//
// Each player builds a 4×5 stained-glass window out of dice. 90 dice (18 each of 5 colours) are drawn from a bag.
// 10 rounds. Each round 2×players+1 dice are rolled into the draft pool; players take turns in snake order
// (1,2,3,3,2,1), so everyone gets two turns. On a turn you may draft one die and place it, and/or use one tool
// (costs 1 favour token, or 2 once that tool has been used). The leftover die goes on the round track.
// Placement: the first die goes on an edge or corner; every later die must touch a placed die (orthogonally or
// diagonally); it must match the space's colour or shade if it has one; and it can never sit orthogonally next to
// a die of the same colour or the same value. Score: 3 public objectives, your private colour (sum of its pips),
// +1 per favour token left, −1 per empty space.
// Window patterns are generated (not the printed cards): restrictions never repeat orthogonally, and difficulty
// (3–6 favour tokens) follows how many restrictions they have.
(function (root) {
'use strict';
const COLORS = ['red', 'yellow', 'green', 'blue', 'purple'];
const ROWS = 4, COLS = 5, ROUNDS = 10;
const rc = i => [Math.floor(i / COLS), i % COLS];
const at = (r, c) => r * COLS + c;
const ORTH = i => { const [r, c] = rc(i); return [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([a, b]) => a >= 0 && a < ROWS && b >= 0 && b < COLS).map(([a, b]) => at(a, b)); };
const NEAR = i => { const [r, c] = rc(i), out = []; for (let a = r - 1; a <= r + 1; a++) for (let b = c - 1; b <= c + 1; b++) if ((a !== r || b !== c) && a >= 0 && a < ROWS && b >= 0 && b < COLS) out.push(at(a, b)); return out; };
const EDGE = i => { const [r, c] = rc(i); return r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1; };

const mk = seed => { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const pick = (a, rng) => a[Math.floor(rng() * a.length)];
function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------------- window patterns ----------------
const NAMES = ['Rose of Dawn', 'Lantern Hall', 'Saint Elm', 'Ember Nave', 'Tidewater', 'Orchard Light', 'Vesper', 'North Transept', 'Harbor Glass',
  'Meadow Arch', 'Copper Choir', 'Ivy Lattice', 'Silent Bell', 'Morning Psalm', 'Lark Window', 'Amber Cloister', 'Twin Spires', 'Gilded Apse',
  'River Chapel', 'Starlit Rose', 'Hearth Glass', 'Juniper', 'Blue Hour', 'Summer Vault'];
// A generated pattern: 20 cells of {color: 0–4|null, value: 1–6|null}, plus a name and difficulty (= favour tokens)
function makeWindow(rng, difficulty) {
  const want = { 3: 8, 4: 10, 5: 12, 6: 14 }[difficulty];
  for (let tries = 0; tries < 200; tries++) {
    const cells = Array.from({ length: 20 }, () => ({ color: null, value: null }));
    const order = shuffle([...Array(20).keys()], rng);
    let placed = 0;
    for (const i of order) {
      if (placed >= want) break;
      const nb = ORTH(i).map(j => cells[j]);
      const useColor = rng() < 0.5;
      const opts = useColor ? COLORS.map((_, k) => k).filter(k => !nb.some(n => n.color === k)) : [1, 2, 3, 4, 5, 6].filter(v => !nb.some(n => n.value === v));
      if (!opts.length) continue;
      if (useColor) cells[i].color = pick(opts, rng); else cells[i].value = pick(opts, rng);
      placed++;
    }
    if (placed < want) continue;
    // keep at least a few open edge spaces so the first die always has room
    if ([...Array(20).keys()].filter(i => EDGE(i) && cells[i].color === null && cells[i].value === null).length < 3) continue;
    return { name: pick(NAMES, rng), difficulty, cells };
  }
  throw new Error('could not make a window');
}
// Four windows to choose from (difficulties 3–6)
function windowChoices(rng) { return shuffle([3, 4, 5, 6], rng).map(d => makeWindow(rng, d)).sort((a, b) => a.difficulty - b.difficulty); }

// ---------------- objectives ----------------
const PUBLIC = {
  rowColor: { name: 'Row Color Variety', text: 'Rows with no repeated colors', pts: 6 },
  colColor: { name: 'Column Color Variety', text: 'Columns with no repeated colors', pts: 5 },
  rowShade: { name: 'Row Shade Variety', text: 'Rows with no repeated values', pts: 5 },
  colShade: { name: 'Column Shade Variety', text: 'Columns with no repeated values', pts: 4 },
  light: { name: 'Light Shades', text: 'Sets of one 1 and one 2', pts: 2 },
  medium: { name: 'Medium Shades', text: 'Sets of one 3 and one 4', pts: 2 },
  deep: { name: 'Deep Shades', text: 'Sets of one 5 and one 6', pts: 2 },
  shades: { name: 'Shade Variety', text: 'Sets of one of each value', pts: 5 },
  colors: { name: 'Color Variety', text: 'Sets of one of each color', pts: 4 },
  diagonals: { name: 'Color Diagonals', text: 'Dice touching a same-colored die diagonally: 1 point each', pts: 1 },
};
// the four row/column variety goals (not 'colors', which only starts with "col")
const isLine = id => /^(row|col)(Color|Shade)$/.test(id);
function publicScore(id, dice) {
  const line = (idx, key) => { const d = idx.map(i => dice[i]); return d.every(Boolean) && new Set(d.map(x => x[key])).size === d.length; };
  const rowsI = [0, 1, 2, 3].map(r => [0, 1, 2, 3, 4].map(c => at(r, c))), colsI = [0, 1, 2, 3, 4].map(c => [0, 1, 2, 3].map(r => at(r, c)));
  const count = f => dice.filter(d => d && f(d)).length;
  const P = PUBLIC[id].pts;
  switch (id) {
    case 'rowColor': return rowsI.filter(x => line(x, 'c')).length * P;
    case 'colColor': return colsI.filter(x => line(x, 'c')).length * P;
    case 'rowShade': return rowsI.filter(x => line(x, 'v')).length * P;
    case 'colShade': return colsI.filter(x => line(x, 'v')).length * P;
    case 'light': return Math.min(count(d => d.v === 1), count(d => d.v === 2)) * P;
    case 'medium': return Math.min(count(d => d.v === 3), count(d => d.v === 4)) * P;
    case 'deep': return Math.min(count(d => d.v === 5), count(d => d.v === 6)) * P;
    case 'shades': return Math.min(...[1, 2, 3, 4, 5, 6].map(v => count(d => d.v === v))) * P;
    case 'colors': return Math.min(...COLORS.map((_, k) => count(d => d.c === k))) * P;
    case 'diagonals': {
      let n = 0;
      for (let i = 0; i < 20; i++) {
        if (!dice[i]) continue;
        const [r, c] = rc(i);
        if ([[r - 1, c - 1], [r - 1, c + 1], [r + 1, c - 1], [r + 1, c + 1]].some(([a, b]) => a >= 0 && a < ROWS && b >= 0 && b < COLS && dice[at(a, b)] && dice[at(a, b)].c === dice[i].c)) n++;
      }
      return n;
    }
  }
  return 0;
}

// ---------------- tools ----------------
// target: what the tool needs. 'die' = a die in the draft pool; 'move' = a die in your window.
const TOOLS = {
  pliers: { name: 'Grozing Pliers', text: 'After drafting, raise or lower that die by 1 (no 1→6 or 6→1).', target: 'die' },
  brush: { name: 'Flux Brush', text: 'After drafting, re-roll that die.', target: 'die' },
  stone: { name: 'Grinding Stone', text: 'After drafting, flip that die to its opposite side (7 minus its value).', target: 'die' },
  lens: { name: 'Lens Cutter', text: 'After drafting, swap that die with a die on the round track.', target: 'die' },
  straightedge: { name: 'Cork-backed Straightedge', text: 'After drafting, place that die where it touches no other die.', target: 'die' },
  hammer: { name: 'Glazing Hammer', text: 'Re-roll every die in the draft pool. Only on your second turn of the round, before you draft.', target: 'none' },
  running: { name: 'Running Pliers', text: 'After your first turn’s die, draft and place a second die right away. You skip your second turn this round.', target: 'none' },
  eglomise: { name: 'Eglomise Brush', text: 'Move any one die in your window, ignoring color restrictions.', target: 'move' },
  copper: { name: 'Copper Foil Burnisher', text: 'Move any one die in your window, ignoring shade restrictions.', target: 'move' },
};

// ---------------- game ----------------
function newGame(players, opts) {
  opts = opts || {};
  const seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 2 ** 31);
  const rng = mk(seed);
  const privs = shuffle([0, 1, 2, 3, 4], rng);
  const g = {
    seed, rngState: seed,
    players: players.map((p, i) => Object.assign({}, p, { window: p.window || null, dice: Array(20).fill(null), favor: 0, priv: privs[i] })),
    bag: shuffle([].concat(...COLORS.map((_, k) => Array(18).fill(k))), rng),
    publics: shuffle(Object.keys(PUBLIC), rng).slice(0, 3),
    tools: shuffle(Object.keys(TOOLS), rng).slice(0, 3).map(id => ({ id, used: false })),
    round: 0, start: 0, order: [], step: 0, pool: [], track: [],
    turn: null, over: false, log: [],
    choices: players.map(() => windowChoices(rng)),
  };
  g.rngState = Math.floor(rng() * 2 ** 31) | 0;
  return g;
}
// seeded generator whose state lives in the game (so saved games keep rolling the same way)
const R = g => () => { let x = g.rngState = (g.rngState + 0x6D2B79F5) | 0; x = Math.imul(x ^ x >>> 15, 1 | x); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
const d6 = rng => 1 + Math.floor(rng() * 6);
// Each player picks one of their four windows (index into g.choices[pi]); the round starts when all have one
function chooseWindow(g, pi, k) {
  const w = g.choices[pi][k];
  g.players[pi].window = w; g.players[pi].favor = w.difficulty;
  if (g.players.every(p => p.window)) startRound(g);
}
function startRound(g) {
  g.round++;
  const n = g.players.length, rng = R(g);
  g.pool = [];
  for (let k = 0; k < 2 * n + 1 && g.bag.length; k++) g.pool.push({ c: g.bag.pop(), v: d6(rng) });
  const firsts = [...Array(n).keys()].map(k => (g.start + k) % n);
  g.order = firsts.concat(firsts.slice().reverse());
  g.step = 0;
  beginTurn(g);
}
function beginTurn(g) {
  g.turn = { placed: 0, tool: false, held: null, edge: false, extra: false };
  // a player who used Running Pliers skips their second turn
  while (g.step < g.order.length && g.skip && g.skip[g.order[g.step]] && g.step >= g.players.length) { g.skip[g.order[g.step]] = false; g.step++; }
  if (g.step >= g.order.length) endRound(g);
}
const current = g => g.order[g.step];
const secondTurn = g => g.step >= g.players.length;
function endRound(g) {
  g.track.push(g.pool.slice()); g.pool = []; g.skip = null;
  if (g.round >= ROUNDS) { g.over = true; g.turn = null; return; }
  g.start = (g.start + 1) % g.players.length;
  startRound(g);
}

// Can die d go in cell i of player p's window? opts: {ignoreColor, ignoreValue, alone (no neighbour needed and none allowed), from (a cell being moved out)}
function canPlace(p, d, i, opts) {
  opts = opts || {};
  const dice = p.dice.slice(); if (opts.from != null) dice[opts.from] = null;
  if (dice[i]) return false;
  const cell = p.window.cells[i];
  if (cell.color !== null && !opts.ignoreColor && cell.color !== d.c) return false;
  if (cell.value !== null && !opts.ignoreValue && cell.value !== d.v) return false;
  if (ORTH(i).some(j => dice[j] && (dice[j].c === d.c || dice[j].v === d.v))) return false;
  const any = dice.some(Boolean);
  const touches = NEAR(i).some(j => dice[j]);
  if (opts.alone) return !touches && (any || EDGE(i));
  if (!any) return EDGE(i);
  return touches;
}
function legalCells(g, pi, d, opts) { const p = g.players[pi]; return [...Array(20).keys()].filter(i => canPlace(p, d, i, opts)); }

// Draft pool die k and place it at cell i (for the player to move)
function place(g, k, i) {
  const pi = current(g), p = g.players[pi], t = g.turn;
  if (t.placed >= (t.extra ? 2 : 1)) throw new Error('already placed');
  if (t.held != null && t.held !== k) throw new Error('place the die you drafted');
  const d = g.pool[k]; if (!d) throw new Error('no such die');
  if (!canPlace(p, d, i, { alone: t.edge && t.held === k })) throw new Error('illegal placement');
  p.dice[i] = d; g.pool.splice(k, 1);
  t.placed++; t.held = null; t.edge = false;
  g.log.push({ pi, act: 'place', d, i });
}
// Tools. Returns cost paid. args: {die: pool index, delta, track: [round, index], from, to}
function toolCost(g, ti) { return g.tools[ti].used ? 2 : 1; }
function canUseTool(g, ti) {
  const pi = current(g), p = g.players[pi], t = g.turn, tool = g.tools[ti];
  if (!t || t.tool || p.favor < toolCost(g, ti)) return false;
  const id = tool.id;
  if (TOOLS[id].target === 'die') return t.placed === 0 && g.pool.length > 0 && (id !== 'lens' || g.track.some(x => x.length));
  if (id === 'hammer') return secondTurn(g) && t.placed === 0;
  if (id === 'running') return !secondTurn(g) && t.placed === 1;
  if (id === 'eglomise' || id === 'copper') return p.dice.some(Boolean);
  return false;
}
function useTool(g, ti, args, rngIn) {
  if (!canUseTool(g, ti)) throw new Error('cannot use that tool now');
  const pi = current(g), p = g.players[pi], t = g.turn, tool = g.tools[ti], rng = rngIn || R(g);
  const k = args && args.die;
  const d = k != null ? g.pool[k] : null;
  switch (tool.id) {
    case 'pliers': { const v = d.v + args.delta; if (Math.abs(args.delta) !== 1 || v < 1 || v > 6) throw new Error('bad change'); d.v = v; t.held = k; break; }
    case 'brush': d.v = d6(rng); t.held = k; break;
    case 'stone': d.v = 7 - d.v; t.held = k; break;
    case 'lens': { const [r, j] = args.track; const td = g.track[r][j]; g.track[r][j] = d; g.pool[k] = td; t.held = k; break; }
    case 'straightedge': t.held = k; t.edge = true; break;
    case 'hammer': g.pool.forEach(x => { x.v = d6(rng); }); break;
    case 'running': t.extra = true; g.skip = g.skip || {}; g.skip[pi] = true; break;
    case 'eglomise': case 'copper': {
      const from = args.from, to = args.to, moving = p.dice[from];
      if (!moving || to === from) throw new Error('pick a die and a new space for it');
      if (!canPlace(p, moving, to, { from, ignoreColor: tool.id === 'eglomise', ignoreValue: tool.id === 'copper' })) throw new Error('illegal move');
      p.dice[from] = null; p.dice[to] = moving; break;
    }
  }
  p.favor -= toolCost(g, ti); tool.used = true; t.tool = true;
  g.log.push({ pi, act: 'tool', id: tool.id });
}
// Undo (#64): the whole game is plain data, so a turn can be taken back by restoring a copy made before the move.
// The dice generator's state is part of that copy, so undoing a reroll and trying again rolls the same numbers.
const snap = g => JSON.stringify(g);
const unsnap = s => JSON.parse(s);
// End the current player's turn
function pass(g) {
  if (g.over) return;
  g.turn = null; g.step++;
  beginTurn(g);
}

function score(g, pi) {
  const p = g.players[pi];
  const pub = g.publics.map(id => ({ id, pts: publicScore(id, p.dice) }));
  const priv = p.dice.filter(d => d && d.c === p.priv).reduce((a, d) => a + d.v, 0);
  const empty = p.dice.filter(d => !d).length;
  const total = pub.reduce((a, x) => a + x.pts, 0) + priv + p.favor - empty;
  return { pub, priv, favor: p.favor, empty, total };
}
// The same score, step by step, for the end-of-game scoring walkthrough. Each step says which window cells
// earned it: [{kind:'public'|'priv'|'favor'|'empty', id?, name, pts, cells:[cell indexes], detail}]; the steps add up to score().total.
function scoreBreakdown(g, pi) {
  const p = g.players[pi], dice = p.dice, P = id => PUBLIC[id].pts;
  const rowsI = [0, 1, 2, 3].map(r => [0, 1, 2, 3, 4].map(c => at(r, c))), colsI = [0, 1, 2, 3, 4].map(c => [0, 1, 2, 3].map(r => at(r, c)));
  const fullNoRepeat = (idx, key) => idx.every(i => dice[i]) && new Set(idx.map(i => dice[i][key])).size === idx.length;
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  // n sets of the given values (or colours): take the first n dice of each kind
  const sets = (kinds, key) => {
    const by = kinds.map(k => dice.map((d, i) => d && d[key] === k ? i : -1).filter(i => i >= 0));
    const n = Math.min(...by.map(x => x.length));
    return { n, cells: [].concat(...by.map(x => x.slice(0, n))) };
  };
  const steps = g.publics.map(id => {
    const name = PUBLIC[id].name;
    let cells = [], detail = '';
    if (isLine(id)) {
      const lines = (/^row/.test(id) ? rowsI : colsI).filter(x => fullNoRepeat(x, /Color/.test(name) ? 'c' : 'v'));
      cells = [].concat(...lines);
      detail = `${plural(lines.length, /^row/.test(id) ? 'row' : 'column', /^row/.test(id) ? 'rows' : 'columns')} × ${P(id)}`;
    } else if (id === 'diagonals') {
      cells = [...Array(20).keys()].filter(i => { if (!dice[i]) return false; const [r, c] = rc(i); return [[r - 1, c - 1], [r - 1, c + 1], [r + 1, c - 1], [r + 1, c + 1]].some(([a, b]) => a >= 0 && a < ROWS && b >= 0 && b < COLS && dice[at(a, b)] && dice[at(a, b)].c === dice[i].c); });
      detail = `${plural(cells.length, 'die', 'dice')} × 1`;
    } else {
      const kinds = { light: [1, 2], medium: [3, 4], deep: [5, 6], shades: [1, 2, 3, 4, 5, 6], colors: [0, 1, 2, 3, 4] }[id];
      const s = sets(kinds, id === 'colors' ? 'c' : 'v');
      cells = s.cells; detail = `${plural(s.n, 'set', 'sets')} × ${P(id)}`;
    }
    return { kind: 'public', id, name, pts: publicScore(id, dice), cells, detail };
  });
  const privCells = [...Array(20).keys()].filter(i => dice[i] && dice[i].c === p.priv);
  steps.push({ kind: 'priv', name: `Secret color: ${COLORS[p.priv]}`, pts: privCells.reduce((a, i) => a + dice[i].v, 0), cells: privCells,
    detail: privCells.length ? privCells.map(i => dice[i].v).join(' + ') : `no ${COLORS[p.priv]} dice` });
  steps.push({ kind: 'favor', name: 'Favor tokens left', pts: p.favor, cells: [], detail: `${plural(p.favor, 'token', 'tokens')} × 1` });
  const emptyCells = [...Array(20).keys()].filter(i => !dice[i]);
  steps.push({ kind: 'empty', name: 'Empty spaces', pts: -emptyCells.length, cells: emptyCells, detail: emptyCells.length ? `${plural(emptyCells.length, 'space', 'spaces')} × −1` : 'none: a full window!' });
  return { steps, total: steps.reduce((a, s) => a + s.pts, 0) };
}
// Ties: private objective, then favour tokens left, then whoever went last in the final round
function winners(g) {
  const key = i => { const s = score(g, i); return s.total * 1e4 + s.priv * 100 + s.favor; };
  const top = Math.max(...g.players.map((_, i) => key(i)));
  return g.players.map((_, i) => key(i) === top ? i : -1).filter(i => i >= 0);
}

// ---------------- bots ----------------
const LEVELS = { easy: { noise: 4, tools: false, look: 0.2 }, normal: { noise: 1, tools: true, look: 0.6 }, hard: { noise: 0, tools: true, look: 1 } };
const lv = p => LEVELS[p.level || p.skill] || LEVELS.normal;
// How many empty spaces could still take some die after this window state (keeps the window solvable)
function openness(p, dice) {
  const q = { window: p.window, dice };
  let n = 0;
  for (let i = 0; i < 20; i++) {
    if (dice[i]) continue;
    let ok = 0;
    for (let c = 0; c < 5 && !ok; c++) for (let v = 1; v <= 6 && !ok; v++) {
      const cell = p.window.cells[i];
      if ((cell.color !== null && cell.color !== c) || (cell.value !== null && cell.value !== v)) continue;
      if (!ORTH(i).some(j => dice[j] && (dice[j].c === c || dice[j].v === v))) ok = 1;
    }
    n += ok;
  }
  return n;
}
// Value of putting die d at cell i for player p in game g
function judge(g, pi, d, i) {
  const p = g.players[pi], L = lv(p), dice = p.dice.slice();
  const before = openness(p, dice);
  dice[i] = d;
  const after = openness(p, dice);
  let v = 1;                                             // every filled space avoids −1
  if (d.c === p.priv) v += d.v * 0.9;                    // private objective
  const gain = g.publics.reduce((a, id) => a + publicScore(id, dice) - publicScore(id, p.dice), 0);
  v += gain;
  // partial progress toward line objectives: a row/column that still has no repeats is worth a bit
  for (const id of g.publics) {
    const key = /Color/.test(PUBLIC[id].name) ? 'c' : 'v';
    if (isLine(id)) {
      const lines = /^row/.test(id) ? [[0, 1, 2, 3, 4].map(c => at(rc(i)[0], c))] : [[0, 1, 2, 3].map(r => at(r, rc(i)[1]))];
      for (const ln of lines) { const ds = ln.map(j => dice[j]).filter(Boolean); if (new Set(ds.map(x => x[key])).size === ds.length) v += PUBLIC[id].pts * 0.12 * ds.length / ln.length; else v -= PUBLIC[id].pts * 0.15; }
    }
  }
  const cell = p.window.cells[i];
  if (cell.color !== null || cell.value !== null) v += 0.5;  // using a restricted space is a space you won't struggle with later
  v -= (before - 1 - after) * 0.9 * L.look;              // spaces this placement kills off
  return v;
}
// The bot's whole turn: returns a list of actions [{type:'place',k,i} | {type:'tool',ti,args}] played in order
function botTurn(g, rngIn) {
  const r = rngIn || Math.random, pi = current(g), p = g.players[pi], L = lv(p);
  const acts = [];
  const best = () => {
    let b = null;
    g.pool.forEach((d, k) => legalCells(g, pi, d).forEach(i => { const v = judge(g, pi, d, i) + (r() - 0.5) * L.noise; if (!b || v > b.v) b = { k, i, v }; }));
    return b;
  };
  let b = best();
  // no legal spot (or a bad one): try a die-changing tool
  if (L.tools && (!b || b.v < 0.5)) {
    for (let ti = 0; ti < g.tools.length; ti++) {
      if (!canUseTool(g, ti)) continue;
      const id = g.tools[ti].id;
      if (!['pliers', 'stone', 'straightedge'].includes(id)) continue;
      let tb = null;
      g.pool.forEach((d, k) => {
        const variants = id === 'pliers' ? [-1, 1].filter(x => d.v + x >= 1 && d.v + x <= 6).map(x => ({ d: { c: d.c, v: d.v + x }, args: { die: k, delta: x } }))
          : id === 'stone' ? [{ d: { c: d.c, v: 7 - d.v }, args: { die: k } }] : [{ d, args: { die: k }, alone: true }];
        variants.forEach(vr => legalCells(g, pi, vr.d, { alone: vr.alone }).forEach(i => { const v = judge(g, pi, vr.d, i); if (!tb || v > tb.v) tb = { v, ti, args: vr.args, k, i }; }));
      });
      if (tb && tb.v - toolCost(g, ti) > (b ? b.v : -1) + 1) { acts.push({ type: 'tool', ti: tb.ti, args: tb.args }, { type: 'place', k: tb.k, i: tb.i }); return acts; }
    }
  }
  if (b) acts.push({ type: 'place', k: b.k, i: b.i });
  return acts;
}
// Bots pick the hardest window they're comfortable with
function botWindow(g, pi, rngIn) {
  const r = rngIn || Math.random, p = g.players[pi];
  const pref = { easy: [3, 4], normal: [4, 5], hard: [5, 4] }[p.level || p.skill] || [4, 5];
  const ch = g.choices[pi];
  const k = ch.findIndex(w => w.difficulty === pref[r() < 0.7 ? 0 : 1]);
  return k >= 0 ? k : 0;
}

const api = { COLORS, ROWS, COLS, ROUNDS, PUBLIC, TOOLS, LEVELS, isLine, ORTH, NEAR, EDGE, makeWindow, windowChoices, newGame, chooseWindow, canPlace, legalCells, place, canUseTool, useTool, toolCost, pass, current, secondTurn, score, scoreBreakdown, winners, publicScore, snap, unsnap, botTurn, botWindow, judge, mk };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.SG = api;
})(typeof window !== 'undefined' ? window : globalThis);
