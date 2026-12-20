// Qwixx: rules checks + bot self-play.
const assert = require('assert');
const Q = require('./engine.js');
const rngs = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const P = (n, lv) => Array.from({ length: n }, (_, i) => ({ name: 'b' + i, bot: true, level: lv ? lv[i % lv.length] : 'normal' }));
const set = (g, d) => Object.assign(g.dice, d);

// scoring: triangle numbers per row (lock counts as a cross), −5 per penalty
{ const g = Q.newGame(P(2)); const p = g.players[0];
  p.rows.red = [0, 1, 2, 3, 4, 10]; p.locked = ['red']; p.rows.green = [0]; p.pen = 2;
  const s = Q.score(p); assert.strictEqual(s.rows.red, 28); assert.strictEqual(s.rows.green, 1); assert.strictEqual(s.total, 29 - 10); }

// crosses go left to right; skipped boxes are gone
{ const g = Q.newGame(P(2)); const p = g.players[0];
  assert(Q.canMark(g, p, 'red', 5)); p.rows.red = [3]; assert(!Q.canMark(g, p, 'red', 5)); assert(!Q.canMark(g, p, 'red', 4)); assert(Q.canMark(g, p, 'red', 6));
  assert(Q.canMark(g, p, 'green', 12) && Q.canMark(g, p, 'green', 3) && !Q.canMark(g, p, 'green', 13)); }

// the last box needs 5 crosses first
{ const g = Q.newGame(P(2)); const p = g.players[0];
  p.rows.yellow = [0, 1, 2, 3]; assert(!Q.canMark(g, p, 'yellow', 12));
  p.rows.yellow.push(5); assert(Q.canMark(g, p, 'yellow', 12)); }

// white step: everyone may use the white sum; the roller then gets the colour step
{ const g = Q.newGame(P(3)); Q.roll(g, rngs(1)); set(g, { w1: 3, w2: 4, red: 6, yellow: 1, green: 2, blue: 5 });
  assert.strictEqual(Q.whiteOptions(g, 1).length, 4);
  Q.white(g, 1, { row: 'red' }); Q.white(g, 2, null); assert.strictEqual(g.phase, 'white');
  assert.throws(() => Q.white(g, 1, null), /already/);
  Q.white(g, 0, null); assert.strictEqual(g.phase, 'color');
  const opts = Q.colorOptions(g);
  assert(opts.some(o => o.row === 'red' && o.n === 9) && opts.some(o => o.row === 'red' && o.n === 10) && opts.some(o => o.row === 'yellow' && o.n === 4));
  assert.throws(() => Q.color(g, { row: 'red', n: 2 }), /illegal/);
  const r = Q.color(g, null); assert(r.penalty, 'roller who crosses nothing takes a penalty'); assert.strictEqual(g.players[0].pen, 1);
  assert.strictEqual(g.turn, 1); assert.strictEqual(g.phase, 'roll'); }

// a white cross by the roller avoids the penalty; non-rollers never take penalties
{ const g = Q.newGame(P(2)); Q.roll(g, rngs(2)); set(g, { w1: 1, w2: 1 });
  Q.white(g, 0, { row: 'red' }); Q.white(g, 1, null); assert(!Q.color(g, null).penalty);
  assert.strictEqual(g.players[1].pen, 0); }

// locking in the white step: others may lock the same row in that step; then the row and its die are out
{ const g = Q.newGame(P(2)); Q.roll(g, rngs(3)); set(g, { w1: 6, w2: 6 });
  g.players.forEach(p => { p.rows.red = [0, 1, 2, 3, 4]; });
  Q.white(g, 0, { row: 'red' }); assert(Q.whiteOptions(g, 1).some(o => o.row === 'red'), 'still open in the same white step');
  Q.white(g, 1, { row: 'red' });
  assert.deepStrictEqual(g.closed, ['red']); assert(g.players.every(p => p.locked.includes('red')));
  assert(!Q.colorOptions(g).some(o => o.row === 'red'));
  Q.color(g, null); Q.roll(g, rngs(4)); assert.strictEqual(g.dice.red, 0, 'locked colour is no longer rolled'); }

// the game ends at a 4th penalty or a 2nd lock
{ const g = Q.newGame(P(2)); g.players[0].pen = 3; Q.roll(g, rngs(5)); Q.white(g, 0, null); Q.white(g, 1, null); Q.color(g, null);
  assert(g.over); }
{ const g = Q.newGame(P(2)); g.closed = ['red']; g.players[0].rows.blue = [0, 1, 2, 3, 4]; Q.roll(g, rngs(6));
  set(g, { w1: 1, w2: 1 }); Q.white(g, 0, { row: 'blue' }); Q.white(g, 1, null); assert(g.over, 'second lock ends it'); }

// solo: one player is always the roller
{ const g = Q.newGame([{ name: 'me' }]); Q.roll(g, rngs(7)); Q.white(g, 0, null); assert.strictEqual(g.phase, 'color'); Q.color(g, null); assert.strictEqual(g.turn, 0); }

// self-play: every game ends, scores are sensible, hard beats easy
function play(levels, seed) {
  const rng = rngs(seed), g = Q.newGame(P(levels.length, levels));
  let guard = 0;
  while (!g.over && guard++ < 2000) {
    Q.roll(g, rng);
    for (let k = 0; k < g.players.length && g.phase === 'white'; k++) { const pi = (g.turn + k) % g.players.length; Q.white(g, pi, Q.botWhite(g, pi, rng)); }
    while (g.phase === 'white' && g.offer.length) Q.white(g, g.offer[0], Q.botWhite(g, g.offer[0], rng));
    if (g.phase === 'color') Q.color(g, Q.botColor(g, rng));
  }
  assert(g.over, 'game finished');
  return g;
}
const wins = {}, avg = {}, n = {}; let rolls = 0;
const N = 600;
for (let s = 0; s < N; s++) {
  const lv = s % 2 ? ['hard', 'easy', 'normal'] : ['normal', 'hard', 'easy'];
  const g = play(lv, 100 + s); rolls += g.rolls;
  Q.winners(g).forEach(i => { wins[lv[i]] = (wins[lv[i]] || 0) + 1; });
  g.players.forEach((p, i) => { avg[lv[i]] = (avg[lv[i]] || 0) + Q.score(p).total; n[lv[i]] = (n[lv[i]] || 0) + 1; });
}
Object.keys(avg).forEach(k => avg[k] = Math.round(avg[k] / n[k]));
console.log(`qwixx: ${N} games, ${(rolls / N).toFixed(1)} rolls/game, avg score ${JSON.stringify(avg)}, wins ${JSON.stringify(wins)}`);
assert(wins.hard > wins.easy, 'hard beats easy');
assert(avg.hard > 40, 'hard bots score like real players');

// #53: you can peek at other sheets mid-move, and bot turns don't yank the view back
{ const src = require('fs').readFileSync(require('path').join(__dirname, 'src.html'), 'utf8');
  assert(!/Finish your move first/.test(src), 'name chips must stay tappable while deciding');
  assert(!/view = people\(\) === 1 \? G\.players\.findIndex/.test(src), 'bot rolls must not reset the viewed sheet');
  assert(/id="back"/.test(src) && /Peek anytime/.test(src), 'peek has a way back and is explained in How to play'); }

// #60: the roller can undo their white cross during the colour step; others' choices stand
{ const g = Q.newGame(P(3)); Q.roll(g, rngs(8)); set(g, { w1: 3, w2: 4, red: 6, yellow: 1, green: 2, blue: 5 });
  assert(!Q.canUndoWhite(g));
  Q.white(g, 0, { row: 'red' }); Q.white(g, 1, { row: 'yellow' }); Q.white(g, 2, null);
  assert.strictEqual(g.phase, 'color'); assert(Q.canUndoWhite(g));
  Q.undoWhite(g);
  assert.strictEqual(g.phase, 'white'); assert.deepStrictEqual(g.players[0].rows.red, []); assert(!g.marked);
  assert.deepStrictEqual(g.players[1].rows.yellow, [5], 'other players keep their crosses');
  assert.deepStrictEqual(g.acted.sort(), [1, 2]); assert(!g.log.some(e => e.pi === 0 && e.step === 'white'));
  assert.throws(() => Q.undoWhite(g), /nothing/);
  Q.white(g, 0, { row: 'green' }); assert.strictEqual(g.phase, 'color'); assert.deepStrictEqual(g.players[0].rows.green, [5]);
  Q.color(g, null); assert.strictEqual(g.players[0].pen, 0); assert(!Q.canUndoWhite(g)); }
// undoing a white-step lock reopens the row (unless someone else locked it too)
{ const g = Q.newGame(P(2)); Q.roll(g, rngs(9)); set(g, { w1: 6, w2: 6, red: 1, yellow: 1, green: 1, blue: 1 });
  g.players[0].rows.red = [0, 1, 2, 3, 4];
  Q.white(g, 0, { row: 'red' }); Q.white(g, 1, null);
  assert.deepStrictEqual(g.closed, ['red']); Q.undoWhite(g);
  assert.deepStrictEqual(g.closed, []); assert.deepStrictEqual(g.players[0].locked, []); assert.deepStrictEqual(g.players[0].rows.red, [0, 1, 2, 3, 4]);
  assert(Q.whiteOptions(g, 0).some(o => o.row === 'red'), 'can lock it again'); }
{ const g = Q.newGame(P(2)); Q.roll(g, rngs(10)); set(g, { w1: 6, w2: 6, red: 1, yellow: 1, green: 1, blue: 1 });
  g.players.forEach(p => { p.rows.red = [0, 1, 2, 3, 4]; });
  Q.white(g, 0, { row: 'red' }); Q.white(g, 1, { row: 'red' }); Q.undoWhite(g);
  assert.deepStrictEqual(g.closed, []); assert.deepStrictEqual(g.pendingLocks, ['red'], 'still locked by the other player this step');
  assert(Q.whiteOptions(g, 0).some(o => o.row === 'red'), 'roller can still use it in this white step');
  Q.white(g, 0, { row: 'blue' }); assert.deepStrictEqual(g.closed, ['red'], 'closes again when the step ends'); }
// the UI offers Undo and makes a colour cross final only on End turn
{ const src = require('fs').readFileSync(require('path').join(__dirname, 'src.html'), 'utf8');
  assert(/id="undo"/.test(src) && /QX\.undoWhite\(G\)/.test(src) && /asking\.tent = choice/.test(src), 'undo button and tentative colour cross');
  assert(/Changed your mind\?/.test(src), 'How to play mentions Undo'); }

// #61: if someone locks a row with the white sum and you passed, you can lock it too
{ const g = Q.newGame(P(3)); Q.roll(g, rngs(9)); set(g, { w1: 6, w2: 6 });
  g.players[0].rows.red = [0, 1, 2, 3, 4]; g.players[2].rows.red = [0, 1, 2, 3, 5]; g.players[1].rows.red = [0, 1];
  Q.white(g, 0, null);                       // you pass on the 12
  Q.white(g, 1, null);                       // can't lock: only 2 crosses
  Q.white(g, 2, { row: 'red' });             // bot locks red
  assert.strictEqual(g.phase, 'white', 'step stays open for the late chance');
  assert.deepStrictEqual(g.offer, [0], 'only the player who passed and can lock is asked');
  assert(Q.isOffered(g, 0) && !Q.isOffered(g, 1));
  assert.deepStrictEqual(Q.lateOptions(g, 0).map(o => o.row), ['red']);
  assert.throws(() => Q.white(g, 0, { row: 'yellow' }), /illegal late lock/);
  assert.throws(() => Q.white(g, 1, { row: 'red' }), /already chose/);
  Q.white(g, 0, { row: 'red' });
  assert(g.players[0].locked.includes('red') && g.players[2].locked.includes('red'), 'both locked it');
  assert(g.marked, 'roller locking late counts as a cross'); assert.deepStrictEqual(g.closed, ['red']);
  assert.strictEqual(g.phase, 'color'); }
// declining the late chance closes the step normally; nobody is asked twice
{ const g = Q.newGame(P(2)); Q.roll(g, rngs(10)); set(g, { w1: 1, w2: 1 });
  g.players[0].rows.blue = [0, 1, 2, 3, 4]; g.players[1].rows.blue = [0, 1, 2, 3, 4];
  Q.white(g, 0, null); Q.white(g, 1, { row: 'blue' });
  assert.deepStrictEqual(g.offer, [0]); Q.white(g, 0, null);
  assert.strictEqual(g.phase, 'color'); assert(!g.players[0].locked.includes('blue')); assert.deepStrictEqual(g.closed, ['blue']); }
// no lock this step: no late chance; a bot offered a late lock picks from the lock only
{ const g = Q.newGame(P(2)); Q.roll(g, rngs(11)); set(g, { w1: 3, w2: 4 });
  Q.white(g, 0, null); Q.white(g, 1, null); assert.strictEqual(g.phase, 'color'); assert.deepStrictEqual(g.offer, []); }
{ const g = Q.newGame(P(2, ['hard', 'hard'])); Q.roll(g, rngs(12)); set(g, { w1: 6, w2: 6 });
  g.players[0].rows.yellow = [0, 1, 2, 3, 4]; g.players[1].rows.yellow = [0, 1, 2, 3, 4];
  Q.white(g, 1, null); Q.white(g, 0, { row: 'yellow' });
  assert.deepStrictEqual(g.offer, [1]); const c = Q.botWhite(g, 1, () => 0.5);
  assert(!c || c.row === 'yellow', 'late choice is only the lock'); }
{ const src = require('fs').readFileSync(require('path').join(__dirname, 'src.html'), 'utf8');
  assert(/G\.offer/.test(src) && /lateOptions/.test(src) && /Locked while you passed/.test(src), 'UI asks for the late lock and How to play explains it'); }
console.log('qwixx: late lock (#61) ok');
