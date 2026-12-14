// Monopoly Deal: rules checks + bot self-play.
const assert = require('assert');
const M = require('./engine.js');
const rngs = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const P = (n, lv) => Array.from({ length: n }, (_, i) => ({ name: 'b' + i, bot: true, level: lv ? lv[i % lv.length] : 'normal' }));
const deck = M.makeDeck();
const byName = n => deck.find(c => c.name === n);
// a bare game with empty hands/tables so each test sets up exactly what it needs
function bare(n) { const g = M.newGame(P(n || 2), rngs(1)); g.players.forEach(p => { g.deck.push(...p.hand); p.hand = []; }); g.drawn = true; return g; }
const give = (g, pi, pred) => { const i = g.deck.findIndex(pred); assert(i >= 0, 'card not in deck'); const c = g.deck.splice(i, 1)[0]; g.players[pi].hand.push(c); return c; };
const lay = (g, pi, pred, color) => { const i = g.deck.findIndex(pred); const c = g.deck.splice(i, 1)[0]; M.place(g.players[pi], c, color || (c.c || c.cs[0])); return c; };
const bankIt = (g, pi, v) => { const i = g.deck.findIndex(c => c.t === 'money' && c.v === v); assert(i >= 0, 'no $' + v + 'M left'); const c = g.deck.splice(i, 1)[0]; g.players[pi].bank.push(c); return c; };
const prop = name => c => c.name === name;
const act = a => c => c.a === a;
const yes = { no: () => true }, nope = { no: () => false };

(async () => {
// ---- the deck: 106 cards in the right mix
assert.strictEqual(deck.length, 106);
const count = f => deck.filter(f).length;
assert.strictEqual(count(c => c.t === 'money'), 20); assert.strictEqual(deck.filter(c => c.t === 'money').reduce((a, c) => a + c.v, 0), 57);
assert.strictEqual(count(c => c.t === 'action'), 34); assert.strictEqual(count(c => c.a === 'passgo'), 10); assert.strictEqual(count(c => c.a === 'breaker'), 2);
assert.strictEqual(count(c => c.t === 'rent'), 13); assert.strictEqual(count(c => c.t === 'rent' && c.cs[0] === 'any'), 3);
assert.strictEqual(count(c => c.t === 'prop'), 28); assert.strictEqual(count(c => c.t === 'wild'), 11); assert.strictEqual(count(M.rainbow), 2);
for (const c of M.ORDER) assert.strictEqual(count(x => x.t === 'prop' && x.c === c), M.COLORS[c].size, c + ' set size');
assert.strictEqual(new Set(deck.map(c => c.id)).size, 106);

// ---- deal and draw
{ const g = M.newGame(P(4), rngs(2)); assert(g.players.every(p => p.hand.length === 5)); assert.strictEqual(M.cardCount(g), 106);
  M.beginTurn(g); assert.strictEqual(g.players[0].hand.length, 7, 'draw 2');
  g.players[1].hand.forEach(c => g.discard.push(c)); g.players[1].hand = []; g.turn = 1; M.beginTurn(g); assert.strictEqual(g.players[1].hand.length, 5, 'empty hand draws 5'); }
{ const g = bare(); g.discard = g.deck; g.deck = []; M.beginTurn(g); assert.strictEqual(g.players[0].hand.length, 5, 'discards reshuffle into the deck'); assert.strictEqual(M.cardCount(g), 106); }

// ---- rent ladder, buildings
{ const g = bare(); const p = g.players[0];
  lay(g, 0, prop('Kentucky Ave')); assert.strictEqual(M.rentFor(p, 'red'), 2);
  lay(g, 0, prop('Indiana Ave')); assert.strictEqual(M.rentFor(p, 'red'), 3);
  lay(g, 0, prop('Illinois Ave')); assert.strictEqual(M.rentFor(p, 'red'), 6); assert(M.full(p.sets[0]));
  give(g, 0, act('hotel')); assert(!M.moves(g).some(m => m.k === 'hotel'), 'hotel needs a house first');
  const h = give(g, 0, act('house')); await M.play(g, { k: 'house', id: h.id, set: 0 }); assert.strictEqual(M.rentFor(p, 'red'), 9);
  const ho = p.hand.find(act('hotel')); await M.play(g, { k: 'hotel', id: ho.id, set: 0 }); assert.strictEqual(M.rentFor(p, 'red'), 13);
  lay(g, 0, c => c.t === 'prop' && c.c === 'rr'); lay(g, 0, c => c.t === 'prop' && c.c === 'rr'); assert.strictEqual(M.rentFor(p, 'rr'), 2);
  assert.strictEqual(g.plays, 2); }
{ const g = bare(); lay(g, 0, c => c.c === 'util'); lay(g, 0, c => c.c === 'util'); give(g, 0, act('house'));
  assert(!M.moves(g).some(m => m.k === 'house'), 'no houses on utilities'); }

// ---- three plays a turn; wild flips are free
{ const g = bare(); ['Baltic Ave', 'Park Place', 'Boardwalk', 'Mediterranean Ave'].forEach(n => give(g, 0, prop(n)));
  for (const n of ['Baltic Ave', 'Park Place', 'Boardwalk']) { const c = g.players[0].hand.find(prop(n)); await M.play(g, { k: 'prop', id: c.id, c: c.c }); }
  assert(!M.moves(g).some(m => m.k === 'prop'), 'three plays used'); assert(!M.legal(g, { k: 'prop', id: g.players[0].hand[0].id, c: 'brown' }));
  const w = lay(g, 0, c => c.t === 'wild' && c.cs.includes('dblue') && c.cs.includes('green'), 'green');
  await M.play(g, { k: 'move', id: w.id, c: 'dblue' }); assert.strictEqual(g.plays, 3);
  assert.strictEqual(g.players[0].sets.filter(s => s.c === 'dblue').length, 2, 'a third dark blue starts a new set'); }

// ---- rainbow wilds only join a colour you already have
{ const g = bare(); const rw = give(g, 0, M.rainbow); assert(!M.moves(g).some(m => m.id === rw.id && m.k === 'prop'), 'nothing to join');
  lay(g, 0, prop('Pacific Ave')); assert.deepStrictEqual(M.moves(g).filter(m => m.id === rw.id && m.k === 'prop').map(m => m.c), ['green']); }

// ---- payment: no change, cheapest money first; short players hand over everything; properties go to the table
{ const g = bare(); const p1 = g.players[1];
  bankIt(g, 1, 1); bankIt(g, 1, 2); bankIt(g, 1, 5);
  assert.deepStrictEqual(M.botPay(g, 1, 3).map(id => p1.bank.find(c => c.id === id).v).sort(), [1, 2]);
  assert.deepStrictEqual(M.botPay(g, 1, 4).map(id => p1.bank.find(c => c.id === id).v), [5], 'no change: overpays with the $5M');
  const d = give(g, 0, act('debt')); lay(g, 1, prop('Boardwalk'));
  assert(!M.validPay(p1, [p1.bank[2].id], 6), 'too little'); assert(M.validPay(p1, M.assets(p1).map(c => c.id), 20), 'everything is always enough');
  await M.play(g, { k: 'debt', id: d.id, target: 1 }, nope);
  assert.strictEqual(M.bankValue(g.players[0]), 5); assert.strictEqual(M.tableValue(p1), 7);
  const d2 = give(g, 0, act('debt')); await M.play(g, { k: 'debt', id: d2.id, target: 1 }, nope);
  assert.strictEqual(M.tableValue(p1), 0, 'short: pays everything'); assert.strictEqual(M.rentFor(g.players[0], 'dblue'), 3, 'paid property lands on the table');
  assert.strictEqual(M.cardCount(g), 106); }

// ---- breaking a full set sends its house to the bank
{ const g = bare(); const p1 = g.players[1];
  ['St. Charles Place', 'States Ave', 'Virginia Ave'].forEach(n => lay(g, 1, prop(n))); p1.sets[0].house = g.deck.splice(g.deck.findIndex(act('house')), 1)[0];
  const s = give(g, 0, act('sly')); assert(!M.moves(g).some(m => m.k === 'sly'), 'full sets are safe from Sly Deal');
  const r = give(g, 0, c => c.t === 'rent' && c.cs[0] === 'any'); lay(g, 0, prop('Atlantic Ave'));
  assert.deepStrictEqual(M.botPay(g, 1, 2), [p1.sets[0].house.id], 'bots pay with the house before breaking the set');
  await M.play(g, { k: 'rent', id: r.id, c: 'yellow', target: 1, doubles: [] }, { no: () => false, pay: () => [p1.sets[0].cards[0].id] });
  assert.strictEqual(M.rentFor(g.players[0], 'pink'), 1, 'paid with a pink property');
  assert.strictEqual(p1.sets[0].house, null); assert.strictEqual(M.bankValue(p1), 3, 'the house went to the bank');
  assert(M.moves(g).some(m => m.k === 'sly' && m.target === 1), 'broken set can be stolen from'); void s; }

// ---- rent: two-colour charges everyone, wild charges one; doubling stacks
{ const g = bare(3); lay(g, 0, prop('Kentucky Ave')); lay(g, 0, prop('Indiana Ave'));
  bankIt(g, 1, 10); bankIt(g, 1, 3); bankIt(g, 1, 1); [5, 4, 3].forEach(v => bankIt(g, 2, v));
  const r = give(g, 0, c => c.t === 'rent' && c.cs.includes('red')); const d1 = give(g, 0, act('double')); const d2 = give(g, 0, act('double'));
  await M.play(g, { k: 'rent', id: r.id, c: 'red', doubles: [d1.id, d2.id] }, nope);
  assert.strictEqual(g.plays, 3, 'each double is a play'); assert.strictEqual(M.bankValue(g.players[0]), 13 + 12, '3 × 4 = 12 each; no change for the $10M + $3M');
  assert.strictEqual(g.discard.length, 3); }

// ---- Just Say No: cancels, and can be cancelled
{ const g = bare(); lay(g, 1, prop('Boardwalk')); give(g, 1, act('no'));
  const s = give(g, 0, act('sly'));
  await M.play(g, { k: 'sly', id: s.id, target: 1, take: g.players[1].sets[0].cards[0].id }, yes);
  assert.strictEqual(M.rentFor(g.players[1], 'dblue'), 3, 'blocked'); assert.strictEqual(g.players[1].hand.length, 0);
  give(g, 1, act('no')); give(g, 0, act('no')); const s2 = give(g, 0, act('sly'));
  await M.play(g, { k: 'sly', id: s2.id, target: 1, take: g.players[1].sets[0].cards[0].id }, yes);
  assert.strictEqual(M.rentFor(g.players[0], 'dblue'), 3, 'No to the No: the steal goes through'); }

// ---- Forced Deal swaps; Deal Breaker takes the set with its buildings
{ const g = bare(); lay(g, 0, prop('Baltic Ave')); lay(g, 1, prop('Boardwalk'));
  const f = give(g, 0, act('forced'));
  await M.play(g, { k: 'forced', id: f.id, target: 1, take: g.players[1].sets[0].cards[0].id, give: g.players[0].sets[0].cards[0].id }, nope);
  assert.strictEqual(g.players[0].sets[0].c, 'dblue'); assert.strictEqual(g.players[1].sets[0].c, 'brown'); }
{ const g = bare(); ['Park Place', 'Boardwalk'].forEach(n => lay(g, 1, prop(n))); g.players[1].sets[0].house = g.deck.splice(g.deck.findIndex(act('house')), 1)[0];
  const b = give(g, 0, act('breaker')); await M.play(g, { k: 'breaker', id: b.id, target: 1, set: 0 }, nope);
  assert.strictEqual(g.players[1].sets.length, 0); assert.strictEqual(M.rentFor(g.players[0], 'dblue'), 11, '8 + house'); }

// ---- winning: three full sets of different colours (two of one colour don't count twice)
{ const g = bare(); ['Park Place', 'Boardwalk', 'Electric Company', 'Water Works', 'Mediterranean Ave'].forEach(n => lay(g, 0, prop(n)));
  const w = give(g, 0, c => c.t === 'wild' && c.cs.includes('brown')); assert(!g.over);
  await M.play(g, { k: 'prop', id: w.id, c: 'brown' }); assert(g.over && g.winner === 0); }
{ const g = bare(); ['Park Place', 'Boardwalk', 'Electric Company', 'Water Works'].forEach(n => lay(g, 0, prop(n)));
  lay(g, 0, c => c.t === 'wild' && c.cs.includes('dblue'), 'dblue'); const r = lay(g, 0, M.rainbow, 'dblue');
  assert(!M.won(g.players[0]), 'two dark blue sets are still two colours'); void r; }

// ---- hand limit at the end of the turn
{ const g = bare(); for (let k = 0; k < 9; k++) give(g, 0, c => c.t === 'money'); const out = M.endTurn(g, []);
  assert.strictEqual(out.length, 2); assert.strictEqual(g.players[0].hand.length, 7); assert.strictEqual(g.turn, 1); }

// ---- bots don't peek: shuffling hidden cards (other hands + the deck) never changes a bot's pick
{ let checked = 0, changed = 0;
  for (let s = 0; s < 40; s++) {
    const rng = rngs(900 + s), g = M.newGame(P(3), rng);
    for (let t = 0; t < 60 && !g.over; t++) {
      if (!g.drawn) M.beginTurn(g, rng);
      const snap = JSON.stringify(g);
      const pick = JSON.stringify(M.botMove(g, rngs(7)));
      const h = JSON.parse(snap), hidden = [];
      h.players.forEach((p, i) => { if (i !== h.turn) hidden.push(...p.hand.splice(0)); }); hidden.push(...h.deck.splice(0));
      for (let i = hidden.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [hidden[i], hidden[j]] = [hidden[j], hidden[i]]; }
      const sizes = JSON.parse(snap).players.map(p => p.hand.length);
      h.players.forEach((p, i) => { if (i !== h.turn) p.hand = hidden.splice(0, sizes[i]); }); h.deck = hidden;
      checked++; if (JSON.stringify(M.botMove(h, rngs(7))) !== pick) changed++;
      const m = M.botMove(g, rng);
      if (m.k === 'end') M.endTurn(g); else await M.play(g, m, null, rng);
    }
  }
  assert.strictEqual(changed, 0, `bot pick changed with hidden cards in ${changed}/${checked} positions`); }

// ---- the human flag changes nothing about how bots treat a seat
{ const run = async flag => { const rng = rngs(4242), ps = P(3); ps[1].bot = flag; const g = M.newGame(ps, rng);
    while (!g.over) { if (!g.drawn) M.beginTurn(g, rng); const m = M.botMove(g, rng); if (m.k === 'end') M.endTurn(g); else await M.play(g, m, null, rng); }
    return g.turnNo * 10 + g.winner; };
  assert.strictEqual(await run(true), await run(false)); }

// ---- self-play: games finish, cards are conserved, hard beats easy
async function game(lv, seed) {
  const rng = rngs(seed), g = M.newGame(P(lv.length, lv), rng);
  let guard = 0;
  while (!g.over && guard++ < 20000) {
    if (!g.drawn) M.beginTurn(g, rng);
    const m = M.botMove(g, rng);
    assert(M.legal(g, m), 'bot move is legal: ' + JSON.stringify(m));
    if (m.k === 'end') M.endTurn(g); else await M.play(g, m, null, rng);
    assert(g.players.every(p => p.sets.every(s => s.cards.length <= M.COLORS[s.c].size)), 'sets never overfill');
  }
  assert(g.over, 'game ended'); assert.strictEqual(M.cardCount(g), 106);
  return g;
}
const wins = {}, games = {}; let turns = 0, capped = 0; const N = 240;
for (let s = 0; s < N; s++) {
  const lv = [['hard', 'easy'], ['easy', 'hard'], ['hard', 'normal', 'easy'], ['easy', 'normal', 'hard'], ['normal', 'easy', 'hard', 'normal'], ['hard', 'easy', 'normal', 'easy', 'normal']][s % 6];
  const g = await game(lv, 500 + s); turns += g.turnNo; if (g.reason === 'cap') capped++;
  lv.forEach(l => games[l] = (games[l] || 0) + 1); wins[lv[g.winner]] = (wins[lv[g.winner]] || 0) + 1;
}
const rate = Object.fromEntries(Object.keys(games).map(k => [k, Math.round(100 * (wins[k] || 0) / games[k])]));
console.log(`monopolydeal: ${N} games, ${(turns / N).toFixed(1)} turns/game, ${capped} hit the turn cap, win % per seat ${JSON.stringify(rate)}`);
assert(capped <= N * 0.02, 'games should end with three sets');
assert(rate.hard > rate.easy && rate.normal > rate.easy, 'hard and normal beat easy');
})().catch(e => { console.error(e); process.exit(1); });
