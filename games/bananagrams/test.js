// Bananagrams: rules checks + bot self-play.
const assert = require('assert');
const B = require('./engine.js');
const W = require('./words.js');
B.setWords(W.BG_WORDS, W.BG_EASY, W.BG_NORMAL);
const rngs = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rng = rngs(7);
const P = (n, lv) => Array.from({ length: n }, (_, i) => ({ name: 'b' + i, bot: true, level: lv ? lv[i % lv.length] : 'normal' }));

// the bunch: 144 tiles in the standard mix
const T = B.makeTiles();
assert.strictEqual(T.length, 144);
assert.strictEqual(T.filter(t => t.l === 'E').length, 18);
assert.strictEqual(T.filter(t => t.l === 'Q').length, 2);
assert.strictEqual(new Set(T.map(t => t.id)).size, 144);
// starting tiles: 21 for 2–4 players, 15 for 5–6, 11 for 7–8
for (const [n, k] of [[2, 21], [4, 21], [5, 15], [6, 15], [7, 11], [8, 11]]) {
  const g = B.newGame(P(n), {}, rng);
  assert(g.players.every(p => p.hand.length === k), n + ' players get ' + k);
  assert.strictEqual(g.bunch.length, 144 - n * k);
}
// dictionary
assert(B.isWord('banana') && B.isWord('QAT') && !B.isWord('xqzt'));
assert(W.BG_EASY.split(' ').length > 5000 && W.BG_NORMAL.split(' ').length > W.BG_EASY.split(' ').length);

// checking a grid
const G = cells => { const g = {}; let id = 1000; for (const [w, x, y, d] of cells) [...w].forEach((l, k) => g[B.key(x + (d === 'H' ? k : 0), y + (d === 'V' ? k : 0))] = { id: id++, l }); return g; };
let r = B.checkGrid(G([['CAT', 0, 0, 'H'], ['ARE', 1, 0, 'V']]), true);
assert(r.ok && r.words.map(w => w.w).sort().join() === 'ARE,CAT');
r = B.checkGrid(G([['CAT', 0, 0, 'H'], ['AXQ', 1, 0, 'V']]), true);
assert(!r.ok && r.bad.length === 1 && r.bad[0].w === 'AXQ', 'a bad word fails');
assert(B.checkGrid(G([['CAT', 0, 0, 'H'], ['AXQ', 1, 0, 'V']]), false).ok, 'strict off: any letters count');
r = B.checkGrid(G([['CAT', 0, 0, 'H'], ['DOG', 0, 3, 'H']]), true);
assert(!r.ok && !r.connected && r.islands === 2, 'two separate grids fail');
r = B.checkGrid(G([['CAT', 0, 0, 'H'], ['DOG', 0, 1, 'H']]), true);
assert(!r.ok && r.bad.some(w => w.w === 'CD'), 'side-by-side letters make words too');

// peel, dump, bananas
let g = B.newGame(P(3), {}, rng);
assert(!B.canPeel(g, 0), 'no peel with tiles in your rack');
g.players[0].hand = [];
const before = g.bunch.length, d = B.peel(g, 0);
assert(d && Object.keys(d).length === 3 && g.bunch.length === before - 3 && g.players[0].hand.length === 1);
const p1 = g.players[1], t0 = p1.hand[0], h1 = p1.hand.length, b1 = g.bunch.length;
const du = B.dump(g, 1, t0.id, rng);
assert(du && p1.hand.length === h1 + 2 && g.bunch.length === b1 - 2 && g.bunch.some(t => t.id === t0.id), 'dump: one back, three out');
// bananas only when the bunch can't cover a peel
g = B.newGame(P(2), {}, rng);
g.players[0].hand = []; g.players[0].grid = G([['CAT', 0, 0, 'H'], ['ARE', 1, 0, 'V']]);
assert(B.canPeel(g, 0) && !B.canBananas(g, 0));
g.bunch = g.bunch.slice(0, 1);
assert(!B.canPeel(g, 0) && B.canBananas(g, 0));
assert(B.bananas(g, 0, rng).ok && g.over && g.winner === 0);
// rotten banana: out, tiles back in the bunch; last one standing wins
g = B.newGame(P(3), {}, rng);
g.bunch = g.bunch.slice(0, 2); g.players[0].hand = []; g.players[0].grid = G([['CAT', 0, 0, 'H'], ['AXQ', 1, 0, 'V']]);
r = B.bananas(g, 0, rng);
assert(!r.ok && g.players[0].out && !g.over && g.bunch.length === 7 && g.players[0].rotten[0] === 'AXQ');
g.bunch = g.bunch.slice(0, 1); g.players[1].hand = []; g.players[1].grid = G([['ZZZ', 0, 0, 'H'], ['ZQ', 0, 0, 'V']]);
B.bananas(g, 1, rng); assert(g.over && g.winner === 2, 'last player standing wins');

// moving tiles around your own grid
g = B.newGame(P(2), {}, rng); { const p = g.players[0], [a, b] = p.hand;
  assert(B.place(g, 0, a.id, 0, 0) && !B.place(g, 0, b.id, 0, 0), 'one tile per cell');
  assert(B.place(g, 0, b.id, 1, 0) && p.hand.length === 19);
  assert(B.moveCell(g, 0, [1, 0], [0, 0]) && p.grid['0,0'].id === b.id && p.grid['1,0'].id === a.id, 'moving onto a tile swaps');
  assert(B.moveCell(g, 0, [1, 0], [5, 5]) && !p.grid['1,0'] && p.grid['5,5'].id === a.id);
  const c = p.hand[0]; assert(B.swapIn(g, 0, c.id, 5, 5) && p.grid['5,5'].id === c.id && p.hand.some(t => t.id === a.id));
  assert(B.unplace(g, 0, 0, 0).id === b.id && B.recall(g, 0) === 1 && p.hand.length === 21 && !Object.keys(p.grid).length); }

// bots: every word they lay keeps their grid valid
for (const lv of ['easy', 'normal', 'hard']) {
  const p = { hand: B.makeTiles().sort(() => rng() - 0.5).slice(0, 21), grid: {}, level: lv };
  let n = 0;
  for (let m; (m = B.bestMove(p.grid, p.hand, lv, rng)); n++) {
    for (const c of m.cells) { const i = p.hand.findIndex(t => t.l === c.l); assert(i >= 0); p.grid[B.key(c.x, c.y)] = p.hand.splice(i, 1)[0]; }
    const chk = B.checkGrid(p.grid, true);
    assert(chk.ok, lv + ' bot made a bad grid: ' + chk.bad.map(w => w.w) + ' islands ' + chk.islands);
  }
  assert(n >= 2, lv + ' bot places words');
}

// full games of bots against each other, on the game clock
function sim(n, lv, seed) {
  const R = rngs(seed), g = B.newGame(P(n, lv), {}, R);
  for (let guard = 0; guard < 4000 && !g.over; guard++) {
    const i = B.dueBot(g);
    if (i < 0) { g.clock = Math.min(...g.players.filter(p => !p.out).map(p => p.nextAt)); continue; }
    const ev = B.botAct(g, i, R);
    if (ev.a === 'place' || ev.a === 'rebuild') assert(B.checkGrid(g.players[i].grid, true).ok || !B.placed(g.players[i]), 'bot grid stays valid');
    const tiles = g.bunch.length + g.players.reduce((s, p) => s + p.hand.length + B.placed(p), 0);
    assert.strictEqual(tiles, 144, 'no tiles lost or duplicated');
  }
  return g;
}
let wins = 0, mins = [];
for (const [n, lv, seed] of [[2, ['normal'], 1], [3, ['easy', 'normal', 'hard'], 2], [4, ['normal'], 3], [6, ['hard'], 4], [8, ['easy'], 5], [2, ['hard'], 6]]) {
  const g = sim(n, lv, seed);
  if (g.over) { wins++; mins.push((g.clock / 60000).toFixed(1)); assert(!g.players[g.winner].out && !g.players[g.winner].hand.length); }
}
assert(wins >= 5, 'bot games should finish (' + wins + '/6)');
console.log('bananagrams checks passed; bot games finished in', mins.join(', '), 'game-minutes');
