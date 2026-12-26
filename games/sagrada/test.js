// Sagrada: rules checks + bot self-play.
const assert = require('assert');
const S = require('./engine.js');
const P = (n, lv) => Array.from({ length: n }, (_, i) => ({ name: 'b' + i, bot: true, level: lv ? lv[i % lv.length] : 'normal' }));
const blank = () => ({ name: 'Plain', difficulty: 3, cells: Array.from({ length: 20 }, () => ({ color: null, value: null })) });
const at = (r, c) => r * 5 + c;

// generated windows: difficulty matches restriction count; no repeated restriction orthogonally
for (let s = 1; s < 60; s++) {
  const rng = S.mk(s);
  for (const w of S.windowChoices(rng)) {
    const n = w.cells.filter(c => c.color !== null || c.value !== null).length;
    assert.strictEqual(n, { 3: 8, 4: 10, 5: 12, 6: 14 }[w.difficulty]);
    w.cells.forEach((c, i) => S.ORTH(i).forEach(j => {
      if (c.color !== null) assert.notStrictEqual(c.color, w.cells[j].color);
      if (c.value !== null) assert.notStrictEqual(c.value, w.cells[j].value);
    }));
  }
}

// setup: pool size, snake order, favour tokens = difficulty
{ const g = S.newGame(P(3), { seed: 4 }); g.players.forEach((_, i) => S.chooseWindow(g, i, 2));
  assert.strictEqual(g.round, 1); assert.strictEqual(g.pool.length, 7); assert.deepStrictEqual(g.order, [0, 1, 2, 2, 1, 0]);
  assert.strictEqual(g.players[0].favor, g.players[0].window.difficulty); assert.strictEqual(g.bag.length, 90 - 7); assert.strictEqual(g.publics.length, 3); assert.strictEqual(g.tools.length, 3); }

// placement rules
{ const p = { window: blank(), dice: Array(20).fill(null) };
  assert(S.canPlace(p, { c: 0, v: 3 }, at(0, 2)), 'first die on an edge'); assert(!S.canPlace(p, { c: 0, v: 3 }, at(1, 2)), 'not in the middle first');
  p.dice[at(0, 2)] = { c: 0, v: 3 };
  assert(!S.canPlace(p, { c: 1, v: 4 }, at(2, 2)), 'must touch a die'); assert(S.canPlace(p, { c: 1, v: 4 }, at(1, 3)), 'diagonal touch is fine');
  assert(!S.canPlace(p, { c: 0, v: 5 }, at(0, 3)), 'no same colour orthogonally'); assert(!S.canPlace(p, { c: 2, v: 3 }, at(1, 2)), 'no same value orthogonally');
  assert(S.canPlace(p, { c: 0, v: 3 }, at(1, 1)), 'same colour+value diagonally is fine');
  p.window.cells[at(1, 2)] = { color: 4, value: null }; assert(!S.canPlace(p, { c: 1, v: 1 }, at(1, 2))); assert(S.canPlace(p, { c: 4, v: 1 }, at(1, 2)));
  p.window.cells[at(0, 1)] = { color: null, value: 6 }; assert(!S.canPlace(p, { c: 1, v: 5 }, at(0, 1))); assert(S.canPlace(p, { c: 1, v: 6 }, at(0, 1)));
  assert(S.canPlace(p, { c: 1, v: 5 }, at(0, 1), { ignoreValue: true }));
  assert(S.canPlace(p, { c: 3, v: 1 }, at(3, 4), { alone: true }), 'straightedge: anywhere not touching'); assert(!S.canPlace(p, { c: 3, v: 1 }, at(1, 3), { alone: true })); }

// objectives
{ const d = Array(20).fill(null);
  [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]].forEach(([c, v], k) => { d[at(0, k)] = { c, v }; });
  assert.strictEqual(S.publicScore('rowColor', d), 6); assert.strictEqual(S.publicScore('rowShade', d), 5); assert.strictEqual(S.publicScore('colColor', d), 0);
  assert.strictEqual(S.publicScore('colors', d), 4); assert.strictEqual(S.publicScore('light', d), 2); assert.strictEqual(S.publicScore('shades', d), 0);
  d[at(1, 1)] = { c: 0, v: 6 }; assert.strictEqual(S.publicScore('diagonals', d), 2); assert.strictEqual(S.publicScore('shades', d), 5); }

// a turn: place, tools cost 1 then 2, running pliers skips your second turn
{ const g = S.newGame(P(2), { seed: 9 }); g.players.forEach(p => { p.window = blank(); p.favor = 5; }); g.round = 0;
  g.tools = [{ id: 'pliers', used: false }, { id: 'running', used: false }, { id: 'hammer', used: false }];
  g.players.forEach((_, i) => { g.players[i].window = null; }); g.choices = g.players.map(() => [blank()]); S.chooseWindow(g, 0, 0); S.chooseWindow(g, 1, 0);
  g.players.forEach(p => { p.favor = 5; });
  g.pool = [{ c: 0, v: 2 }, { c: 1, v: 6 }, { c: 2, v: 1 }, { c: 3, v: 4 }, { c: 4, v: 5 }];
  assert.strictEqual(S.current(g), 0);
  S.useTool(g, 0, { die: 0, delta: 1 }); assert.strictEqual(g.pool[0].v, 3); assert.strictEqual(g.players[0].favor, 4);
  assert.throws(() => S.place(g, 1, at(0, 0)), /drafted/); S.place(g, 0, at(0, 0)); S.pass(g);
  assert.strictEqual(S.current(g), 1); assert(!S.canUseTool(g, 2), 'hammer only on your second turn');
  S.place(g, 0, at(3, 4)); S.useTool(g, 1, {}); assert.strictEqual(g.players[1].favor, 4); S.place(g, 0, at(2, 3)); S.pass(g);
  assert.strictEqual(S.current(g), 0, 'player 1 skips their second turn');
  assert(S.canUseTool(g, 2)); S.useTool(g, 2, {}); S.pass(g);
  assert.strictEqual(g.round, 2, 'round over'); assert.strictEqual(g.track[0].length, 2);
  assert.strictEqual(S.toolCost(g, 0), 2);
  // Eglomise Brush: move a die ignoring colour, never onto its own space
  g.tools[1] = { id: 'eglomise', used: false }; g.players[0].favor = 3;
  const from = g.players[0].dice.findIndex(Boolean);
  assert.throws(() => S.useTool(g, 1, { from, to: from }), /new space/); }

// scoring
{ const g = S.newGame(P(2), { seed: 3 }); g.players.forEach(p => { p.window = blank(); p.favor = 2; }); g.publics = ['light', 'medium', 'deep'];
  const p = g.players[0]; p.priv = 0; p.dice[0] = { c: 0, v: 5 }; p.dice[1] = { c: 1, v: 1 }; p.dice[5] = { c: 0, v: 2 };
  const s = S.score(g, 0); assert.strictEqual(s.priv, 7); assert.strictEqual(s.empty, 17); assert.strictEqual(s.total, 2 + 0 + 0 + 7 + 2 - 17);
  // the scoring walkthrough (#58) explains the same total, showing which dice earned each part
  const b = S.scoreBreakdown(g, 0);
  assert.strictEqual(b.total, s.total);
  assert.deepStrictEqual(b.steps.map(x => x.kind), ['public', 'public', 'public', 'priv', 'favor', 'empty']);
  assert.deepStrictEqual(b.steps[0], { kind: 'public', id: 'light', name: 'Light Shades', pts: 2, cells: [1, 5], detail: '1 set × 2' });
  assert.strictEqual(b.steps[1].detail, '0 sets × 2'); assert.deepStrictEqual(b.steps[1].cells, []);
  assert.deepStrictEqual(b.steps[3].cells, [0, 5]); assert.strictEqual(b.steps[3].detail, '5 + 2');
  assert.strictEqual(b.steps[5].pts, -17); assert.strictEqual(b.steps[5].cells.length, 17); }
// walkthrough lines: highlighted dice for row/column variety are the full lines; colour sets take one of each colour
{ const g = S.newGame(P(2), { seed: 3 }); g.players.forEach(p => { p.window = blank(); p.favor = 0; }); g.publics = ['rowColor', 'colors', 'diagonals'];
  const p = g.players[0]; [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]].forEach(([c, v], k) => { p.dice[at(0, k)] = { c, v }; }); p.dice[at(1, 1)] = { c: 0, v: 6 };
  const b = S.scoreBreakdown(g, 0);
  assert.deepStrictEqual(b.steps[0].cells, [0, 1, 2, 3, 4]); assert.strictEqual(b.steps[0].detail, '1 row × 6');
  assert.strictEqual(b.steps[1].cells.length, 5); assert.strictEqual(b.steps[1].pts, 4);
  assert.deepStrictEqual(b.steps[2].cells.sort((x, y) => x - y), [0, 6]); assert.strictEqual(b.steps[2].detail, '2 dice × 1'); }

// #64: Undo restores the game from a snapshot taken before the move (die back in the pool, tool refunded, no free rerolls)
{ const g = S.newGame([{ name: 'me', bot: false }, { name: 'b', bot: true }], { seed: 11 });
  g.players[1].window = blank(); S.chooseWindow(g, 0, 0);   // both have windows: round 1 starts
  g.players[0].window = blank(); g.players[0].favor = 4;
  const pi = S.current(g), pool = JSON.stringify(g.pool);
  const before = S.snap(g); const d = g.pool[0];
  S.place(g, 0, at(0, 0));
  assert.strictEqual(g.players[pi].dice[at(0, 0)], d); assert.strictEqual(g.pool.length, 4);
  const back = S.unsnap(before);
  assert.strictEqual(back.players[pi].dice[at(0, 0)], null, 'undo empties the wrong box'); assert.strictEqual(JSON.stringify(back.pool), pool, 'the die is back in the pool');
  assert.strictEqual(back.turn.placed, 0); assert.strictEqual(back.log.length, g.log.length - 1);
  S.place(back, 0, at(0, 4)); assert.deepStrictEqual(back.players[pi].dice[at(0, 4)], d, 'can place it somewhere else after undo');
  // tools: refunded on undo, and a reroll after undo comes up the same (the dice generator is in the snapshot)
  const g2 = S.unsnap(before); g2.tools[0] = { id: 'brush', used: false };
  const s2 = S.snap(g2); S.useTool(g2, 0, { die: 1 }); const rolled = g2.pool[1].v;
  assert.strictEqual(g2.players[pi].favor, 3); assert(g2.tools[0].used);
  const g3 = S.unsnap(s2); assert.strictEqual(g3.players[pi].favor, 4, 'favor refunded'); assert(!g3.tools[0].used, 'tool unused again');
  S.useTool(g3, 0, { die: 1 }); assert.strictEqual(g3.pool[1].v, rolled, 'no fishing for a better reroll'); }

// self-play
function play(lv, seed) {
  const g = S.newGame(P(lv.length, lv), { seed }), rng = S.mk(seed + 1);
  g.players.forEach((_, i) => S.chooseWindow(g, i, S.botWindow(g, i, rng)));
  let guard = 0;
  while (!g.over && guard++ < 500) {
    for (const a of S.botTurn(g, rng)) { if (a.type === 'tool') S.useTool(g, a.ti, a.args); else S.place(g, a.k, a.i); }
    S.pass(g);
  }
  assert(g.over, 'game finished'); assert.strictEqual(g.round, 10); assert.strictEqual(g.track.length, 10);
  return g;
}
const wins = {}, avg = {}, n = {}, empty = {};
const N = 120;
for (let s = 0; s < N; s++) {
  const lv = [['hard', 'easy', 'normal'], ['normal', 'hard', 'easy'], ['easy', 'normal', 'hard']][s % 3];
  const g = play(lv, 700 + s);
  S.winners(g).forEach(i => { wins[lv[i]] = (wins[lv[i]] || 0) + 1; });
  g.players.forEach((p, i) => { const sc = S.score(g, i);
    const bd = S.scoreBreakdown(g, i); assert.strictEqual(bd.total, sc.total, 'walkthrough adds up to the score');
    bd.steps.forEach(st => { if (st.kind === 'public') assert.strictEqual(st.pts, S.publicScore(st.id, p.dice)); }); avg[lv[i]] = (avg[lv[i]] || 0) + sc.total; empty[lv[i]] = (empty[lv[i]] || 0) + sc.empty; n[lv[i]] = (n[lv[i]] || 0) + 1; });
}
Object.keys(avg).forEach(k => { avg[k] = Math.round(avg[k] / n[k]); empty[k] = +(empty[k] / n[k]).toFixed(1); });
console.log(`sagrada: ${N} games, avg score ${JSON.stringify(avg)}, empty spaces ${JSON.stringify(empty)}, wins ${JSON.stringify(wins)}`);
assert(wins.hard > wins.easy && avg.hard > avg.easy, 'hard beats easy');
