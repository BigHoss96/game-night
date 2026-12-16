// King of Tokyo rules engine + bots. Pure JS, no DOM: the UI (src.html) and the tests (test.js) both use it.
//
// Monsters start with 10 health. On your turn roll six dice up to three times, keeping any you like. Faces:
// 1, 2, 3 (three of a kind scores that many points, +1 per extra matching die), claw (damage), heart (heal, not in
// Tokyo), energy (spend on power cards). Claws from outside Tokyo hit the monster in Tokyo, who may yield and let you
// in; claws from inside Tokyo hit everyone else. Enter Tokyo: +1 point. Start your turn in Tokyo: +2 points. If
// Tokyo is empty at the end of your roll, you move in. First to 20 points, or the last monster standing, wins.
// The monsters and power cards here are this site's own (same kinds of effects as the box, not its card set).
(function (root) {
'use strict';
const FACES = ['1', '2', '3', 'claw', 'heart', 'energy'];
const MAX_HP = 10, WIN_VP = 20;
const MONSTERS = [
  { id: 'mallow', name: 'Mecha Mallow', icon: '🤖', color: '#7fb3ff' },
  { id: 'kraken', name: 'Krakatoot', icon: '🐙', color: '#ff7aa8' },
  { id: 'bronto', name: 'Brontobolt', icon: '🦖', color: '#7ad67a' },
  { id: 'grizz', name: 'Grizzlord', icon: '🐻', color: '#d9a066' },
  { id: 'moth', name: 'Moth Mother', icon: '🦋', color: '#c59bff' },
  { id: 'toad', name: 'Toadstorm', icon: '🐸', color: '#9fe07a' },
];
// Power cards. keep = stays in front of you; otherwise it happens once.
const CARDS = [
  { id: 'eye', name: 'Third Eye', cost: 7, keep: true, text: 'Roll 7 dice instead of 6.' },
  { id: 'serrated', name: 'Serrated Claws', cost: 5, keep: true, text: 'When you deal damage, deal 1 more.' },
  { id: 'plating', name: 'Stone Plating', cost: 4, keep: true, text: 'Ignore any attack that would deal you exactly 1 damage.' },
  { id: 'battery', name: 'Battery Pack', cost: 3, keep: true, text: 'Gain 1 energy at the end of your turn.' },
  { id: 'collector', name: 'Collector', cost: 4, keep: true, text: 'Gain 1 point whenever you buy a power card.' },
  { id: 'regen', name: 'Regrowth', cost: 4, keep: true, text: 'When you heal with hearts, heal 1 more.' },
  { id: 'wind', name: 'Second Wind', cost: 4, keep: true, text: 'You get one extra reroll each turn.' },
  { id: 'cruncher', name: 'Number Cruncher', cost: 3, keep: true, text: 'Your three-of-a-kinds score 2 more points.' },
  { id: 'hoarder', name: 'Hoarder', cost: 3, keep: true, text: 'End of turn: 1 point for every 6 energy you have.' },
  { id: 'shell', name: 'Tough Shell', cost: 4, keep: true, text: '+2 maximum health, and heal 2 now.' },
  { id: 'terror', name: 'Urban Terror', cost: 3, keep: true, text: 'Starting your turn in Tokyo gives 1 more point.' },
  { id: 'change', name: 'Spare Change', cost: 3, keep: true, text: 'Gain 1 energy whenever you take damage.' },
  { id: 'charge', name: 'Charge Up', cost: 8, keep: false, text: 'Gain 9 energy.' },
  { id: 'parade', name: 'Victory Parade', cost: 4, keep: false, text: 'Gain 2 points.' },
  { id: 'smash', name: 'Skyscraper Smash', cost: 6, keep: false, text: 'Gain 4 points.' },
  { id: 'landmark', name: 'Landmark Grab', cost: 5, keep: false, text: 'Gain 3 points.' },
  { id: 'medic', name: 'Field Medic', cost: 3, keep: false, text: 'Heal 3.' },
  { id: 'shockwave', name: 'Shockwave', cost: 6, keep: false, text: 'Deal 2 damage to every other monster.' },
  { id: 'panic', name: 'Panic in the Streets', cost: 4, keep: false, text: 'Every other monster loses 2 points.' },
  { id: 'refinery', name: 'Refinery Blast', cost: 6, keep: false, text: 'Gain 2 points and deal 3 damage to every other monster.' },
  { id: 'tanks', name: 'Tank Squadron', cost: 4, keep: false, text: 'Gain 4 points and take 3 damage.' },
  { id: 'jets', name: 'Jet Strike', cost: 5, keep: false, text: 'Gain 5 points and take 4 damage.' },
  { id: 'feast', name: 'Midnight Feast', cost: 5, keep: false, text: 'Heal 2 and gain 2 points.' },
  { id: 'power', name: 'Power Plant', cost: 4, keep: false, text: 'Gain 1 point and 4 energy.' },
];
const card = id => CARDS.find(c => c.id === id);
const has = (p, id) => p.cards.includes(id);

function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function newGame(players, rng) {
  const r = rng || Math.random;
  const mons = shuffle(MONSTERS.slice(), r);
  const g = {
    players: players.map((p, i) => Object.assign({}, p, { mon: p.mon || mons[i].id, hp: MAX_HP, max: MAX_HP, vp: 0, energy: 0, cards: [], out: false })),
    deck: shuffle(CARDS.map(c => c.id), r), market: [], discard: [],
    tokyo: null, turn: 0, phase: 'start', dice: [], keep: [], rollsLeft: 0, over: false, winner: null, log: [], pendingYield: null, turns: 0,
  };
  refillMarket(g);
  return g;
}
function refillMarket(g) { while (g.market.length < 3 && g.deck.length) g.market.push(g.deck.pop()); }
const mon = p => MONSTERS.find(m => m.id === p.mon);
const alive = g => g.players.map((p, i) => p.out ? -1 : i).filter(i => i >= 0);
const say = (g, msg) => g.log.push(msg);

// ---- turn steps ----
// Start of turn: points for holding Tokyo, then the first roll is ready
function startTurn(g) {
  const p = g.players[g.turn];
  if (g.tokyo === g.turn) { const v = 2 + (has(p, 'terror') ? 1 : 0); p.vp += v; say(g, { pi: g.turn, t: 'hold', v }); }
  g.dice = Array(has(p, 'eye') ? 7 : 6).fill(null); g.keep = g.dice.map(() => false);
  g.rollsLeft = 3 + (has(p, 'wind') ? 1 : 0);
  g.phase = 'roll'; g.turns++;
  checkWin(g);
}
function roll(g, rng) {
  if (g.phase !== 'roll' || g.rollsLeft < 1) throw new Error('no rolls left');
  const r = rng || Math.random;
  g.dice = g.dice.map((d, i) => g.keep[i] && d ? d : FACES[Math.floor(r() * 6)]);
  g.rollsLeft--;
}
function toggleKeep(g, i) { if (g.dice[i]) g.keep[i] = !g.keep[i]; }
// Resolve the dice. Returns {attackTokyo: bool} — if the monster in Tokyo was hit by an outsider, they must decide to
// yield (call yieldTokyo) before the turn goes on.
function resolve(g) {
  if (g.phase !== 'roll' || !g.dice[0]) throw new Error('roll first');
  const pi = g.turn, p = g.players[pi], cnt = {};
  g.dice.forEach(f => { cnt[f] = (cnt[f] || 0) + 1; });
  // numbers
  for (const n of ['1', '2', '3']) if ((cnt[n] || 0) >= 3) { const v = +n + cnt[n] - 3 + (has(p, 'cruncher') ? 2 : 0); p.vp += v; say(g, { pi, t: 'num', n, v }); }
  // hearts (not in Tokyo)
  if (cnt.heart && g.tokyo !== pi) { const h = cnt.heart + (has(p, 'regen') ? 1 : 0); const before = p.hp; p.hp = Math.min(p.max, p.hp + h); say(g, { pi, t: 'heal', v: p.hp - before }); }
  if (cnt.energy) { p.energy += cnt.energy; say(g, { pi, t: 'energy', v: cnt.energy }); }
  g.phase = 'resolved';
  let attackTokyo = false;
  if (cnt.claw) {
    const dmg = cnt.claw + (has(p, 'serrated') ? 1 : 0);
    if (g.tokyo === pi) alive(g).filter(i => i !== pi).forEach(i => hurt(g, i, dmg, pi));
    else if (g.tokyo !== null) {
      const t = g.tokyo; hurt(g, t, dmg, pi);
      if (!g.players[t].out && g.tokyo === t) { g.pendingYield = t; attackTokyo = true; g.phase = 'yield'; }
    }
  }
  if (!attackTokyo) afterAttack(g);
  checkWin(g);
  if (g.over) g.pendingYield = null;
  return { attackTokyo: attackTokyo && !g.over };
}
function hurt(g, i, dmg, from) {
  const q = g.players[i];
  if (q.out) return;
  if (dmg === 1 && has(q, 'plating')) { say(g, { pi: i, t: 'blocked' }); return; }
  q.hp = Math.max(0, q.hp - dmg);
  if (has(q, 'change')) q.energy++;
  say(g, { pi: i, t: 'hurt', v: dmg, from });
  if (q.hp <= 0) { q.out = true; say(g, { pi: i, t: 'out' }); if (g.tokyo === i) g.tokyo = null; }
}
// The monster in Tokyo decides: yield (true) lets the attacker in
function yieldTokyo(g, yes) {
  if (g.phase !== 'yield') throw new Error('no one to yield');
  if (yes) { say(g, { pi: g.pendingYield, t: 'yield' }); g.tokyo = null; enter(g, g.turn); }
  g.pendingYield = null;
  afterAttack(g);
  checkWin(g);
}
function enter(g, pi) { g.tokyo = pi; g.players[pi].vp += 1; say(g, { pi, t: 'enter' }); }
function afterAttack(g) {
  if (g.tokyo === null && !g.players[g.turn].out) enter(g, g.turn);
  g.phase = 'buy';
}
// Buying: buy(k) for market slot k, sweep() for 2 energy, endTurn() when done
function canBuy(g, k) { const p = g.players[g.turn]; return g.phase === 'buy' && g.market[k] && p.energy >= card(g.market[k]).cost; }
function buy(g, k) {
  if (!canBuy(g, k)) throw new Error('cannot buy that');
  const pi = g.turn, p = g.players[pi], id = g.market[k], c = card(id);
  p.energy -= c.cost; g.market.splice(k, 1);
  if (has(p, 'collector')) p.vp++;
  if (c.keep) p.cards.push(id); else g.discard.push(id);
  applyCard(g, pi, id);
  refillMarket(g);
  say(g, { pi, t: 'buy', id });
  checkWin(g);
}
function applyCard(g, pi, id) {
  const p = g.players[pi], others = alive(g).filter(i => i !== pi);
  switch (id) {
    case 'shell': p.max += 2; p.hp = Math.min(p.max, p.hp + 2); break;
    case 'charge': p.energy += 9; break;
    case 'parade': p.vp += 2; break;
    case 'smash': p.vp += 4; break;
    case 'landmark': p.vp += 3; break;
    case 'medic': p.hp = Math.min(p.max, p.hp + 3); break;
    case 'shockwave': others.forEach(i => hurt(g, i, 2, pi)); break;
    case 'panic': others.forEach(i => { g.players[i].vp = Math.max(0, g.players[i].vp - 2); }); break;
    case 'refinery': p.vp += 2; others.forEach(i => hurt(g, i, 3, pi)); break;
    case 'tanks': p.vp += 4; hurt(g, pi, 3, pi); break;
    case 'jets': p.vp += 5; hurt(g, pi, 4, pi); break;
    case 'feast': p.hp = Math.min(p.max, p.hp + 2); p.vp += 2; break;
    case 'power': p.vp += 1; p.energy += 4; break;
  }
}
function sweep(g) {
  const p = g.players[g.turn];
  if (g.phase !== 'buy' || p.energy < 2) throw new Error('need 2 energy');
  p.energy -= 2; g.discard.push(...g.market); g.market = [];
  if (g.deck.length < 3) { g.deck = shuffle(g.deck.concat(g.discard), Math.random); g.discard = []; }
  refillMarket(g);
}
function endTurn(g) {
  if (g.over) return;
  const p = g.players[g.turn];
  if (!p.out) {
    if (has(p, 'battery')) p.energy++;
    if (has(p, 'hoarder')) p.vp += Math.floor(p.energy / 6);
  }
  checkWin(g);
  if (g.over) return;
  do { g.turn = (g.turn + 1) % g.players.length; } while (g.players[g.turn].out);
  g.phase = 'start';
}
function checkWin(g) {
  if (g.over) return;
  const live = alive(g);
  const twenty = live.filter(i => g.players[i].vp >= WIN_VP);
  if (twenty.length) { g.over = true; g.winner = twenty.includes(g.turn) ? g.turn : twenty[0]; g.phase = 'over'; return; }
  if (live.length === 1) { g.over = true; g.winner = live[0]; g.phase = 'over'; return; }
  if (!live.length) { g.over = true; g.winner = null; g.phase = 'over'; }
}

// ---------------- bots ----------------
const LEVELS = { easy: { noise: 0.9, yieldAt: [3, 8], buy: 0.4 }, normal: { noise: 0.3, yieldAt: [4, 6], buy: 0.8 }, hard: { noise: 0, yieldAt: [5, 5], buy: 1 } };
const lv = p => LEVELS[p.level || p.skill] || LEVELS.normal;
// Which dice to keep before the next roll (array of booleans)
function botKeep(g, rng) {
  const r = rng || Math.random, pi = g.turn, p = g.players[pi], L = lv(p);
  const cnt = {}; g.dice.forEach(f => { cnt[f] = (cnt[f] || 0) + 1; });
  const inTokyo = g.tokyo === pi;
  const leader = Math.max(...alive(g).map(i => g.players[i].vp));
  const want = {
    heart: !inTokyo && p.hp <= (p.max - 3) ? 1.2 + (p.max - p.hp) * 0.15 : !inTokyo && p.hp < p.max ? 0.3 : 0,
    claw: inTokyo ? 0.9 : g.tokyo === null ? 0.5 : 0.8 + (g.players[g.tokyo] && g.players[g.tokyo].hp <= 3 ? 0.6 : 0),
    energy: 0.55 + (g.market.some(id => card(id).cost <= p.energy + (cnt.energy || 0) + 2) ? 0.3 : 0),
  };
  if (inTokyo && p.hp <= 4) want.claw = 1.3;                  // hit back hard, can't heal in here
  if (p.vp >= WIN_VP - 3) { want.heart *= 0.5; }
  return g.dice.map((f, i) => {
    if (['1', '2', '3'].includes(f)) {
      const n = cnt[f] || 0;
      if (n >= 3) return true;
      if (n === 2 && f !== '1' && g.rollsLeft >= 1) return r() < 0.75 - L.noise * 0.3 || f === '3';
      return false;
    }
    return want[f] + (r() - 0.5) * L.noise > 0.6;
  });
}
function botYield(g, pi, rng) {
  const r = rng || Math.random, p = g.players[pi], L = lv(p);
  const t = L.yieldAt[0] + Math.floor(r() * (L.yieldAt[1] - L.yieldAt[0] + 1));
  return p.hp <= t;
}
// Which market card to buy (index) or -1. Also may sweep (returns 'sweep').
function botBuy(g, rng) {
  const r = rng || Math.random, p = g.players[g.turn], L = lv(p);
  if (g.phase !== 'buy' || p.out || r() > L.buy) return -1;
  let best = -1, bv = 0;
  g.market.forEach((id, k) => {
    const c = card(id); if (p.energy < c.cost) return;
    let v = 0;
    if (/parade|smash|landmark/.test(id)) v = ({ parade: 2, smash: 4, landmark: 3 })[id] * 1.1;
    else if (id === 'tanks') v = p.hp > 5 ? 3.5 : -5;
    else if (id === 'jets') v = p.hp > 6 ? 4 : -5;
    else if (id === 'medic' || id === 'feast') v = (p.max - p.hp) * 0.7 + (id === 'feast' ? 2 : 0);
    else if (id === 'shockwave' || id === 'refinery') v = alive(g).length * 1.2 + (id === 'refinery' ? 2 : 0);
    else if (id === 'charge') v = 4;
    else if (id === 'power') v = 3;
    else if (id === 'panic') v = 1.5 * (alive(g).length - 1);
    else v = 3.2 - g.turns / 30;                               // keep cards: better early
    if (p.vp + (/parade|smash|landmark|feast|refinery|tanks|jets|power/.test(id) ? 4 : 0) >= WIN_VP) v += 10;
    v = v / c.cost * 3;
    if (v > bv) { bv = v; best = k; }
  });
  return bv > 1 ? best : -1;
}

const api = { FACES, MAX_HP, WIN_VP, MONSTERS, CARDS, LEVELS, card, has, mon, alive, newGame, startTurn, roll, toggleKeep, resolve, yieldTokyo, canBuy, buy, sweep, endTurn, botKeep, botYield, botBuy };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.KT = api;
})(typeof window !== 'undefined' ? window : globalThis);
