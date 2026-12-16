// King of Tokyo: rules checks + bot self-play.
const assert = require('assert');
const K = require('./engine.js');
const rngs = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const P = (n, lv) => Array.from({ length: n }, (_, i) => ({ name: 'b' + i, bot: true, level: lv ? lv[i % lv.length] : 'normal' }));
const fresh = n => { const g = K.newGame(P(n), rngs(1)); K.startTurn(g); return g; };

// numbers: triple 3s = 3, four 2s = 3
{ const g = fresh(2); g.dice = ['3', '3', '3', '2', '2', 'energy']; K.resolve(g); assert.strictEqual(g.players[0].vp, 3 + 1, '+1 for entering empty Tokyo'); assert.strictEqual(g.players[0].energy, 1); assert.strictEqual(g.tokyo, 0); }
{ const g = fresh(2); g.dice = ['2', '2', '2', '2', '1', '1']; K.resolve(g); assert.strictEqual(g.players[0].vp, 3 + 1); }
// hearts heal outside Tokyo only, up to max
{ const g = fresh(2); g.tokyo = 1; g.players[0].hp = 7; g.dice = ['heart', 'heart', 'heart', 'heart', '1', '2']; K.resolve(g); assert.strictEqual(g.players[0].hp, 10); }
{ const g = fresh(2); g.tokyo = 0; g.players[0].hp = 7; g.dice = ['heart', 'heart', '1', '2', '3', '3']; K.resolve(g); assert.strictEqual(g.players[0].hp, 7, 'no healing in Tokyo'); }
// claws from outside hit Tokyo; yielding lets the attacker in (+1); claws from inside hit everyone else
{ const g = fresh(3); g.tokyo = 2; g.dice = ['claw', 'claw', '1', '2', '3', 'heart'];
  const r = K.resolve(g); assert(r.attackTokyo); assert.strictEqual(g.players[2].hp, 8); assert.strictEqual(g.players[1].hp, 10);
  K.yieldTokyo(g, true); assert.strictEqual(g.tokyo, 0); assert.strictEqual(g.players[0].vp, 1); assert.strictEqual(g.phase, 'buy'); }
{ const g = fresh(3); g.tokyo = 0; g.dice = ['claw', 'claw', 'claw', '1', '2', '3']; K.resolve(g); assert.strictEqual(g.players[1].hp, 7); assert.strictEqual(g.players[2].hp, 7); }
// starting a turn in Tokyo: +2
{ const g = K.newGame(P(2), rngs(2)); g.tokyo = 0; K.startTurn(g); assert.strictEqual(g.players[0].vp, 2); }
// knock-outs, last monster standing, 20 points
{ const g = fresh(2); g.tokyo = 1; g.players[1].hp = 2; g.dice = ['claw', 'claw', '1', '2', '3', 'heart']; K.resolve(g); assert(g.players[1].out); assert(g.over); assert.strictEqual(g.winner, 0); }
{ const g = fresh(2); g.tokyo = 1; g.players[0].vp = 17; g.dice = ['3', '3', '3', '1', '2', 'heart']; K.resolve(g); assert(g.over); assert.strictEqual(g.winner, 0); }
// power cards: cost, keep effects, sweep
{ const g = fresh(2); g.tokyo = 1; g.dice = ['1', '2', '3', '1', '2', 'heart']; K.resolve(g); g.players[0].energy = 13;
  g.market = ['eye', 'parade', 'plating'];
  K.buy(g, 1); assert.strictEqual(g.players[0].vp, 2); assert.strictEqual(g.players[0].energy, 9); assert.strictEqual(g.market.length, 3);
  K.buy(g, g.market.indexOf('eye')); assert(g.players[0].cards.includes('eye'));
  K.sweep(g); assert.strictEqual(g.players[0].energy, 0); assert.strictEqual(g.market.length, 3);
  K.endTurn(g); K.endTurn(g); K.startTurn(g); assert.strictEqual(g.dice.length, 7, 'Third Eye rolls 7'); }
{ const g = fresh(2); g.players[1].cards = ['plating']; g.tokyo = 1; g.dice = ['claw', '1', '2', '3', '1', '2']; K.resolve(g); assert.strictEqual(g.players[1].hp, 10, 'stone plating ignores 1 damage'); }

// self-play
function play(lv, seed) {
  const rng = rngs(seed), g = K.newGame(P(lv.length, lv), rng);
  let guard = 0;
  while (!g.over && guard++ < 3000) {
    K.startTurn(g); if (g.over) break;
    K.roll(g, rng);
    while (g.rollsLeft > 0) { const k = K.botKeep(g, rng); if (k.every(Boolean)) break; g.keep = k; K.roll(g, rng); }
    const r = K.resolve(g);
    if (r.attackTokyo) K.yieldTokyo(g, K.botYield(g, g.pendingYield, rng));
    if (g.over) break;
    let b, n = 0; while ((b = K.botBuy(g, rng)) >= 0 && n++ < 3) K.buy(g, b);
    K.endTurn(g);
  }
  assert(g.over, 'game finished');
  return g;
}
const wins = {}; let turns = 0, kos = 0;
const N = 900;
for (let s = 0; s < N; s++) {
  const lv = [['hard', 'easy', 'normal'], ['normal', 'hard', 'easy'], ['easy', 'normal', 'hard']][s % 3];
  const g = play(lv, 70 + s); turns += g.turns; kos += g.players.filter(p => p.out).length;
  if (g.winner != null) wins[lv[g.winner]] = (wins[lv[g.winner]] || 0) + 1;
}
console.log(`kingoftokyo: ${N} games, ${(turns / N).toFixed(0)} turns/game, ${(kos / N).toFixed(1)} knockouts/game, wins ${JSON.stringify(wins)}`);
assert(wins.hard > wins.easy, 'hard beats easy');
