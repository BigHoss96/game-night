// Monopoly Deal rules engine + bots. Pure JS, no DOM: the UI (src.html) and the tests (test.js) both use it.
//
// 106 cards: 20 money, 34 actions, 13 rent, 28 properties, 11 property wildcards. Deal 5 each.
// Your turn: draw 2 (5 if your hand is empty), play up to 3 cards, then discard down to 7.
// A play is: bank a money or action card, lay down a property, or use an action. Flipping a wildcard
// you already have on the table is free. First to own 3 full sets of different colours wins.
// Paying: you choose cards from your bank and table (never your hand); no change is given; if you
// can't cover it you hand over everything. A set that stops being full sends its house/hotel to the bank.
// Decisions other players make mid-turn (paying, Just Say No) go through an `ask` object:
//   ask.pay(g, pi, amount, toPi) → card ids        ask.no(g, pi, ctx) → true to play Just Say No
// Both may return promises, so play() is async. Bots answer with botPay / botNo.
(function (root) {
'use strict';
const COLORS = {
  brown: { name: 'Brown', hex: '#8a4b2a', size: 2, rent: [1, 2] },
  lblue: { name: 'Light blue', hex: '#8fd0f2', size: 3, rent: [1, 2, 3] },
  pink: { name: 'Pink', hex: '#d6409f', size: 3, rent: [1, 2, 4] },
  orange: { name: 'Orange', hex: '#f39324', size: 3, rent: [1, 3, 5] },
  red: { name: 'Red', hex: '#e2272c', size: 3, rent: [2, 3, 6] },
  yellow: { name: 'Yellow', hex: '#f2d82b', size: 3, rent: [2, 4, 6] },
  green: { name: 'Green', hex: '#1f9e4a', size: 3, rent: [2, 4, 7] },
  dblue: { name: 'Dark blue', hex: '#1f4fa8', size: 2, rent: [3, 8] },
  rr: { name: 'Railroad', hex: '#2b2b2b', size: 4, rent: [1, 2, 3, 4] },
  util: { name: 'Utility', hex: '#9aa39c', size: 2, rent: [1, 2] },
};
const ORDER = Object.keys(COLORS);
const PROPS = {
  brown: ['Mediterranean Ave', 'Baltic Ave'], lblue: ['Oriental Ave', 'Vermont Ave', 'Connecticut Ave'],
  pink: ['St. Charles Place', 'States Ave', 'Virginia Ave'], orange: ['St. James Place', 'Tennessee Ave', 'New York Ave'],
  red: ['Kentucky Ave', 'Indiana Ave', 'Illinois Ave'], yellow: ['Atlantic Ave', 'Ventnor Ave', 'Marvin Gardens'],
  green: ['Pacific Ave', 'North Carolina Ave', 'Pennsylvania Ave'], dblue: ['Park Place', 'Boardwalk'],
  rr: ['Reading Railroad', 'Pennsylvania Railroad', 'B. & O. Railroad', 'Short Line'], util: ['Electric Company', 'Water Works'],
};
const PVAL = { brown: 1, lblue: 1, pink: 2, orange: 2, red: 3, yellow: 3, green: 4, dblue: 4, rr: 2, util: 2 };
const ACTIONS = {
  breaker: { name: 'Deal Breaker', v: 5, n: 2, desc: 'Steal a full set (with any house and hotel) from any player.' },
  no: { name: 'Just Say No', v: 4, n: 3, desc: 'Cancel an action played against you. Play it any time, even on another turn.' },
  sly: { name: 'Sly Deal', v: 3, n: 3, desc: 'Steal one property from any player. Not from a full set.' },
  forced: { name: 'Forced Deal', v: 3, n: 3, desc: 'Swap one of your properties for one of another player\'s. Neither from a full set.' },
  debt: { name: 'Debt Collector', v: 3, n: 3, desc: 'One player pays you $5M.' },
  birthday: { name: 'It\'s My Birthday', v: 2, n: 3, desc: 'Every player pays you $2M.' },
  passgo: { name: 'Pass Go', v: 1, n: 10, desc: 'Draw 2 cards.' },
  house: { name: 'House', v: 3, n: 3, desc: 'Add to a full set: +$3M rent. Not railroads or utilities.' },
  hotel: { name: 'Hotel', v: 4, n: 2, desc: 'Add to a full set with a house: +$4M rent. Not railroads or utilities.' },
  double: { name: 'Double the Rent', v: 1, n: 2, desc: 'Play with a rent card to double it. Counts as a play.' },
};
const WILDS = [[['dblue', 'green'], 4], [['lblue', 'brown'], 1], [['pink', 'orange'], 2], [['pink', 'orange'], 2], [['rr', 'green'], 4],
  [['rr', 'lblue'], 4], [['util', 'rr'], 2], [['red', 'yellow'], 3], [['red', 'yellow'], 3], [['any'], 0], [['any'], 0]];
const RENTS = [[['any'], 3], [['any'], 3], [['any'], 3]].concat(...[['brown', 'lblue'], ['pink', 'orange'], ['red', 'yellow'], ['green', 'dblue'], ['rr', 'util']].map(cs => [[cs, 1], [cs, 1]]));
const MONEY = [[1, 6], [2, 5], [3, 3], [4, 3], [5, 2], [10, 1]];
const HAND_MAX = 7, PLAYS = 3, TURN_CAP = 400;

function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor((rng || Math.random)() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function makeDeck() {
  const d = []; let id = 0;
  const add = c => d.push(Object.assign({ id: id++ }, c));
  for (const [v, n] of MONEY) for (let k = 0; k < n; k++) add({ t: 'money', v, name: '$' + v + 'M' });
  for (const [a, A] of Object.entries(ACTIONS)) for (let k = 0; k < A.n; k++) add({ t: 'action', a, v: A.v, name: A.name });
  for (const [cs, v] of RENTS) add({ t: 'rent', cs, v, name: cs[0] === 'any' ? 'Wild Rent' : 'Rent' });
  for (const c of ORDER) for (const name of PROPS[c]) add({ t: 'prop', c, v: PVAL[c], name });
  for (const [cs, v] of WILDS) add({ t: 'wild', cs, v, name: cs[0] === 'any' ? 'Rainbow Wild' : 'Wild' });
  return d;
}
const isProp = c => c.t === 'prop' || c.t === 'wild';
const rainbow = c => c.t === 'wild' && c.cs[0] === 'any';
const colorsOf = c => c.t === 'prop' ? [c.c] : c.t === 'wild' ? (rainbow(c) ? ORDER.slice() : c.cs.slice()) : [];

function newGame(players, rng) {
  const deck = shuffle(makeDeck(), rng);
  const g = {
    players: players.map(p => Object.assign({}, p, { hand: [], bank: [], sets: [] })),
    deck, discard: [], turn: 0, plays: 0, turnNo: 1, drawn: false, over: false, winner: -1, log: [],
  };
  for (let k = 0; k < 5; k++) g.players.forEach(p => p.hand.push(g.deck.pop()));
  return g;
}
function drawOne(g, rng) {
  if (!g.deck.length) { if (!g.discard.length) return null; g.deck = shuffle(g.discard, rng); g.discard = []; }
  return g.deck.pop();
}
function draw(g, pi, n, rng) { const got = []; for (let k = 0; k < n; k++) { const c = drawOne(g, rng); if (!c) break; g.players[pi].hand.push(c); got.push(c); } return got; }
// Start of a turn: draw 2, or 5 with an empty hand
function beginTurn(g, rng) {
  const p = g.players[g.turn];
  g.plays = 0; g.drawn = true;
  return draw(g, g.turn, p.hand.length ? 2 : 5, rng);
}

// ---------------- sets ----------------
const full = s => s.cards.length >= COLORS[s.c].size;
const buildable = c => c !== 'rr' && c !== 'util';
function rentOf(s) {
  const C = COLORS[s.c], n = Math.min(s.cards.length, C.size);
  if (!n) return 0;
  return C.rent[n - 1] + (full(s) && s.house ? 3 : 0) + (full(s) && s.hotel ? 4 : 0);
}
// Best rent a player can charge for a colour (0 if they own none of it)
const rentFor = (p, c) => p.sets.filter(s => s.c === c).reduce((m, s) => Math.max(m, rentOf(s)), 0);
const fullColors = p => [...new Set(p.sets.filter(full).map(s => s.c))];
const won = p => fullColors(p).length >= 3;
const setValue = s => s.cards.reduce((a, c) => a + c.v, 0) + (s.house ? 3 : 0) + (s.hotel ? 4 : 0);
const bankValue = p => p.bank.reduce((a, c) => a + c.v, 0);
const tableValue = p => bankValue(p) + p.sets.reduce((a, s) => a + setValue(s), 0);
// Every card a player could pay with: bank, properties and buildings on the table
function assets(p) {
  const out = p.bank.slice();
  p.sets.forEach(s => { out.push(...s.cards); if (s.house) out.push(s.house); if (s.hotel) out.push(s.hotel); });
  return out;
}
const findSet = (p, id) => p.sets.find(s => s.cards.some(c => c.id === id) || (s.house && s.house.id === id) || (s.hotel && s.hotel.id === id));
const inFullSet = (p, id) => { const s = findSet(p, id); return !!(s && full(s)); };
// Put a property on a player's table in colour c: into an unfinished set of that colour, or a new set
function place(p, card, c) {
  card.cur = c;
  let s = p.sets.find(x => x.c === c && !full(x));
  if (!s) { s = { c, cards: [], house: null, hotel: null }; p.sets.push(s); }
  s.cards.push(card);
  return s;
}
// After cards leave a table: unfinished sets lose their buildings to the bank, split sets of one colour merge, empties go
function tidy(p) {
  for (const s of p.sets) if (!full(s)) {
    if (s.hotel) { p.bank.push(s.hotel); s.hotel = null; }
    if (s.house) { p.bank.push(s.house); s.house = null; }
  }
  for (const c of ORDER) {
    const ss = p.sets.filter(s => s.c === c);
    if (ss.length < 2) continue;
    const open = ss.filter(s => !full(s)).sort((a, b) => b.cards.length - a.cards.length);
    for (let i = 1; i < open.length; i++) while (open[i].cards.length && !full(open[0])) open[0].cards.push(open[i].cards.pop());
  }
  p.sets = p.sets.filter(s => s.cards.length);
  for (const s of p.sets) if (s.cards.every(rainbow) && s.cards.length) { /* a set of only rainbow wilds still counts as that colour */ }
}
// Take a card off a player's table or bank (not hand). Returns the card.
function takeFrom(p, id) {
  let i = p.bank.findIndex(c => c.id === id);
  if (i >= 0) return p.bank.splice(i, 1)[0];
  for (const s of p.sets) {
    if (s.house && s.house.id === id) { const c = s.house; s.house = null; return c; }
    if (s.hotel && s.hotel.id === id) { const c = s.hotel; s.hotel = null; return c; }
    i = s.cards.findIndex(c => c.id === id);
    if (i >= 0) return s.cards.splice(i, 1)[0];
  }
  return null;
}
// Hand a card to a player's table/bank: properties keep their colour if they can, everything else is banked
function receive(p, card) {
  if (isProp(card)) place(p, card, card.cur && colorsOf(card).includes(card.cur) ? card.cur : colorsOf(card)[0]);
  else p.bank.push(card);
}
// Colours a property card from the hand (or a wildcard being moved) can go to
function placeColors(p, card) {
  if (rainbow(card)) return [...new Set(p.sets.filter(s => !full(s) && s.cards.some(c => !rainbow(c))).map(s => s.c))];
  return colorsOf(card);
}

// ---------------- moves ----------------
const handCard = (g, pi, id) => g.players[pi].hand.find(c => c.id === id);
const others = (g, pi) => g.players.map((_, i) => i).filter(i => i !== pi);
// Properties another player could lose to Sly Deal / Forced Deal (not in a full set)
const looseProps = p => p.sets.filter(s => !full(s)).flatMap(s => s.cards);
// Can the current player make move m right now?
function legal(g, m) {
  if (g.over) return false;
  const pi = g.turn, p = g.players[pi];
  if (m.k === 'move') {
    const s = findSet(p, m.id), card = s && s.cards.find(c => c.id === m.id);
    if (!card || card.t !== 'wild' || m.c === s.c) return false;
    if (rainbow(card)) return p.sets.some(x => x !== s && x.c === m.c && !full(x) && x.cards.some(c => !rainbow(c)));
    return card.cs.includes(m.c);
  }
  if (m.k === 'end') return true;
  const card = handCard(g, pi, m.id);
  if (!card) return false;
  const cost = 1 + (m.doubles || []).length;
  if (g.plays + cost > PLAYS) return false;
  switch (m.k) {
    case 'bank': return card.t === 'money' || card.t === 'action' || card.t === 'rent';
    case 'prop': return isProp(card) && placeColors(p, card).includes(m.c);
    case 'passgo': return card.a === 'passgo';
    case 'birthday': return card.a === 'birthday';
    case 'debt': return card.a === 'debt' && others(g, pi).includes(m.target);
    case 'house': case 'hotel': {
      const s = p.sets[m.set];
      if (card.a !== m.k || !s || !full(s) || !buildable(s.c)) return false;
      return m.k === 'house' ? !s.house : !!s.house && !s.hotel;
    }
    case 'rent': {
      if (card.t !== 'rent' || !(card.cs[0] === 'any' || card.cs.includes(m.c)) || !rentFor(p, m.c)) return false;
      if (card.cs[0] === 'any' && !others(g, pi).includes(m.target)) return false;
      const ds = m.doubles || [];
      return new Set(ds).size === ds.length && ds.every(id => { const d = handCard(g, pi, id); return d && d.a === 'double'; });
    }
    case 'sly': return card.a === 'sly' && others(g, pi).includes(m.target) && looseProps(g.players[m.target]).some(c => c.id === m.take);
    case 'forced': return card.a === 'forced' && others(g, pi).includes(m.target) && looseProps(g.players[m.target]).some(c => c.id === m.take) && looseProps(p).some(c => c.id === m.give);
    case 'breaker': { const s = g.players[m.target] && g.players[m.target].sets[m.set]; return card.a === 'breaker' && others(g, pi).includes(m.target) && !!s && full(s); }
  }
  return false;
}
// Every legal move for the current player (wild flips and 'end' included)
function moves(g) {
  const pi = g.turn, p = g.players[pi], out = [];
  if (g.over) return out;
  p.sets.forEach(s => s.cards.forEach(c => { if (c.t === 'wild') for (const col of ORDER) { const m = { k: 'move', id: c.id, c: col }; if (legal(g, m)) out.push(m); } }));
  if (g.plays < PLAYS) {
    const doubles = p.hand.filter(c => c.a === 'double').map(c => c.id);
    for (const card of p.hand) {
      const id = card.id;
      if (card.t !== 'prop' && card.t !== 'wild') out.push({ k: 'bank', id });
      if (isProp(card)) placeColors(p, card).forEach(c => out.push({ k: 'prop', id, c }));
      if (card.t === 'rent') {
        const cs = card.cs[0] === 'any' ? ORDER : card.cs;
        for (const c of cs) {
          if (!rentFor(p, c)) continue;
          const targets = card.cs[0] === 'any' ? others(g, pi) : [undefined];
          for (const target of targets) for (let d = 0; d <= Math.min(doubles.length, PLAYS - g.plays - 1); d++) out.push({ k: 'rent', id, c, target, doubles: doubles.slice(0, d) });
        }
      }
      if (card.t !== 'action') continue;
      const a = card.a;
      if (a === 'passgo' || a === 'birthday') out.push({ k: a, id });
      if (a === 'debt') others(g, pi).forEach(target => out.push({ k: 'debt', id, target }));
      if (a === 'house' || a === 'hotel') p.sets.forEach((s, set) => { const m = { k: a, id, set }; if (legal(g, m)) out.push(m); });
      if (a === 'sly') others(g, pi).forEach(target => looseProps(g.players[target]).forEach(c => out.push({ k: 'sly', id, target, take: c.id })));
      if (a === 'forced') others(g, pi).forEach(target => looseProps(g.players[target]).forEach(c => looseProps(p).forEach(mine => out.push({ k: 'forced', id, target, take: c.id, give: mine.id }))));
      if (a === 'breaker') others(g, pi).forEach(target => g.players[target].sets.forEach((s, set) => { if (full(s)) out.push({ k: 'breaker', id, target, set }); }));
    }
  }
  out.push({ k: 'end' });
  return out;
}

// ---------------- doing things ----------------
const pname = (g, i) => g.players[i].name;
const cname = c => c.t === 'prop' ? c.name : c.t === 'wild' ? (rainbow(c) ? 'a rainbow wild' : 'a ' + c.cs.map(x => COLORS[x].name.toLowerCase()).join('/') + ' wild') : c.name;
function checkWin(g) {
  if (g.over) return true;
  const order = [g.turn].concat(others(g, g.turn));
  for (const i of order) if (won(g.players[i])) { g.over = true; g.winner = i; g.reason = 'sets'; return true; }
  return false;
}
// Just Say No chain: the target may cancel, the actor may cancel that, and so on. True if the action is blocked.
async function blocked(g, actor, target, ctx, ask, ev, rng) {
  let side = target, nos = 0;
  for (;;) {
    const p = g.players[side], no = p.hand.find(c => c.a === 'no');
    if (!no) break;
    const want = await (ask && ask.no ? ask.no(g, side, Object.assign({ actor, target, nos }, ctx)) : botNo(g, side, Object.assign({ actor, target, nos }, ctx), rng));
    if (!want) break;
    p.hand.splice(p.hand.indexOf(no), 1); g.discard.push(no);
    nos++;
    ev.push({ t: 'no', pi: side, text: `${pname(g, side)} says NO!${nos > 1 ? ' (cancelling the No)' : ''}` });
    side = side === target ? actor : target;
  }
  return nos % 2 === 1;
}
// Make `from` pay `to`. ask.pay chooses cards; anything invalid falls back to the bot's choice.
async function charge(g, from, to, amount, ask, ev) {
  const p = g.players[from], q = g.players[to], all = assets(p);
  if (amount <= 0) return 0;
  if (!all.length) { ev.push({ t: 'pay', pi: from, to, amount: 0, cards: [], text: `${pname(g, from)} has nothing to pay with` }); return 0; }
  let ids = await (ask && ask.pay ? ask.pay(g, from, amount, to) : botPay(g, from, amount));
  if (!validPay(p, ids, amount)) ids = botPay(g, from, amount);
  const cards = ids.map(id => takeFrom(p, id));
  tidy(p);
  cards.forEach(c => receive(q, c));
  tidy(q);
  const paid = cards.reduce((a, c) => a + c.v, 0);
  ev.push({ t: 'pay', pi: from, to, amount: paid, cards: cards.map(c => c.id), text: `${pname(g, from)} pays ${pname(g, to)} $${paid}M${cards.some(isProp) ? ' (' + cards.filter(isProp).map(c => c.name === 'Wild' || c.name === 'Rainbow Wild' ? cname(c) : c.name).join(', ') + ')' : ''}` });
  return paid;
}
// A payment is valid if it covers the amount, or is everything the player has
function validPay(p, ids, amount) {
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length) return false;
  const all = assets(p), byId = new Map(all.map(c => [c.id, c]));
  if (!ids.every(id => byId.has(id))) return false;
  const sum = ids.reduce((a, id) => a + byId.get(id).v, 0);
  return sum >= amount || ids.length === all.length;
}
function discardFromHand(g, pi, id) { const p = g.players[pi], i = p.hand.findIndex(c => c.id === id); const c = p.hand.splice(i, 1)[0]; g.discard.push(c); return c; }
// Play move m for the current player. Returns a list of events ({t, pi, text, ...}) for the UI.
async function play(g, m, ask, rng) {
  if (!legal(g, m)) throw new Error('illegal move ' + JSON.stringify(m));
  const pi = g.turn, p = g.players[pi], ev = [];
  if (m.k === 'move') {
    const s = findSet(p, m.id), card = takeFrom(p, m.id);
    tidy(p); place(p, card, m.c); tidy(p);
    ev.push({ t: 'move', pi, text: `${pname(g, pi)} turns a wild to ${COLORS[m.c].name}` });
    checkWin(g); return ev;
  }
  if (m.k === 'end') return ev;
  g.plays += 1 + (m.doubles || []).length;
  const card = handCard(g, pi, m.id);
  const fromHand = () => p.hand.splice(p.hand.indexOf(card), 1)[0];
  switch (m.k) {
    case 'bank': p.bank.push(fromHand()); ev.push({ t: 'bank', pi, card: card.id, text: `${pname(g, pi)} banks ${card.t === 'money' ? card.name : card.name + ' ($' + card.v + 'M)'}` }); break;
    case 'prop': place(p, fromHand(), m.c); ev.push({ t: 'prop', pi, card: card.id, text: `${pname(g, pi)} lays down ${card.t === 'prop' ? card.name : cname(card) + ' as ' + COLORS[m.c].name}` }); break;
    case 'house': case 'hotel': p.sets[m.set][m.k] = fromHand(); ev.push({ t: m.k, pi, card: card.id, text: `${pname(g, pi)} builds a ${m.k} on ${COLORS[p.sets[m.set].c].name}` }); break;
    case 'passgo': { discardFromHand(g, pi, card.id); const got = draw(g, pi, 2, rng); ev.push({ t: 'passgo', pi, card: card.id, n: got.length, text: `${pname(g, pi)} plays Pass Go and draws ${got.length}` }); break; }
    case 'birthday': {
      discardFromHand(g, pi, card.id);
      ev.push({ t: 'action', pi, card: card.id, text: `${pname(g, pi)}: It's my birthday! Everyone pays $2M` });
      for (const o of others(g, pi)) {
        if (g.over) break;
        if (!assets(g.players[o]).length) { ev.push({ t: 'pay', pi: o, to: pi, amount: 0, cards: [], text: `${pname(g, o)} has nothing to pay with` }); continue; }
        if (await blocked(g, pi, o, { a: 'birthday', amount: 2 }, ask, ev, rng)) continue;
        await charge(g, o, pi, 2, ask, ev); checkWin(g);
      }
      break;
    }
    case 'debt': {
      discardFromHand(g, pi, card.id);
      ev.push({ t: 'action', pi, card: card.id, target: m.target, text: `${pname(g, pi)} plays Debt Collector on ${pname(g, m.target)}: pay $5M` });
      if (!assets(g.players[m.target]).length) ev.push({ t: 'pay', pi: m.target, to: pi, amount: 0, cards: [], text: `${pname(g, m.target)} has nothing to pay with` });
      else if (!(await blocked(g, pi, m.target, { a: 'debt', amount: 5 }, ask, ev, rng))) await charge(g, m.target, pi, 5, ask, ev);
      break;
    }
    case 'rent': {
      const ds = m.doubles || [];
      discardFromHand(g, pi, card.id); ds.forEach(id => discardFromHand(g, pi, id));
      const amount = rentFor(p, m.c) * Math.pow(2, ds.length);
      const targets = card.cs[0] === 'any' ? [m.target] : others(g, pi);
      ev.push({ t: 'action', pi, card: card.id, target: m.target, text: `${pname(g, pi)} charges ${COLORS[m.c].name} rent: $${amount}M${ds.length ? ' (doubled' + (ds.length > 1 ? ' twice' : '') + ')' : ''}${targets.length === 1 ? ' to ' + pname(g, targets[0]) : ' to everyone'}` });
      for (const o of targets) {
        if (g.over) break;
        if (!assets(g.players[o]).length) { ev.push({ t: 'pay', pi: o, to: pi, amount: 0, cards: [], text: `${pname(g, o)} has nothing to pay with` }); continue; }
        if (await blocked(g, pi, o, { a: 'rent', amount, c: m.c }, ask, ev, rng)) continue;
        await charge(g, o, pi, amount, ask, ev); checkWin(g);
      }
      break;
    }
    case 'sly': {
      discardFromHand(g, pi, card.id);
      const q = g.players[m.target], take = looseProps(q).find(c => c.id === m.take);
      ev.push({ t: 'action', pi, card: card.id, target: m.target, text: `${pname(g, pi)} plays Sly Deal on ${pname(g, m.target)}'s ${cname(take)}` });
      if (!(await blocked(g, pi, m.target, { a: 'sly', take: m.take }, ask, ev, rng))) {
        receive(p, takeFrom(q, m.take)); tidy(q); tidy(p);
        ev.push({ t: 'steal', pi, from: m.target, cards: [m.take], text: `${pname(g, pi)} takes ${cname(take)}` });
      }
      break;
    }
    case 'forced': {
      discardFromHand(g, pi, card.id);
      const q = g.players[m.target], take = looseProps(q).find(c => c.id === m.take), give = looseProps(p).find(c => c.id === m.give);
      ev.push({ t: 'action', pi, card: card.id, target: m.target, text: `${pname(g, pi)} plays Forced Deal: ${cname(give)} for ${pname(g, m.target)}'s ${cname(take)}` });
      if (!(await blocked(g, pi, m.target, { a: 'forced', take: m.take, give: m.give }, ask, ev, rng))) {
        const a = takeFrom(q, m.take), b = takeFrom(p, m.give);
        tidy(p); tidy(q); receive(p, a); receive(q, b); tidy(p); tidy(q);
        ev.push({ t: 'swap', pi, from: m.target, cards: [m.take, m.give], text: `${pname(g, pi)} swaps ${cname(give)} for ${cname(take)}` });
      }
      break;
    }
    case 'breaker': {
      discardFromHand(g, pi, card.id);
      const q = g.players[m.target], s = q.sets[m.set];
      ev.push({ t: 'action', pi, card: card.id, target: m.target, text: `${pname(g, pi)} plays Deal Breaker on ${pname(g, m.target)}'s ${COLORS[s.c].name} set` });
      if (!(await blocked(g, pi, m.target, { a: 'breaker', c: s.c, set: m.set }, ask, ev, rng))) {
        q.sets.splice(q.sets.indexOf(s), 1); p.sets.push(s); tidy(q); tidy(p);
        ev.push({ t: 'steal', pi, from: m.target, cards: s.cards.map(c => c.id), set: true, text: `${pname(g, pi)} takes the whole ${COLORS[s.c].name} set` });
      }
      break;
    }
  }
  checkWin(g);
  return ev;
}
// End the turn: discard down to 7 (ids = which cards), then the next player is up (call beginTurn)
function endTurn(g, ids) {
  const p = g.players[g.turn];
  const need = Math.max(0, p.hand.length - HAND_MAX);
  ids = (ids || []).filter((id, i, a) => a.indexOf(id) === i && p.hand.some(c => c.id === id)).slice(0, need);
  if (ids.length < need) ids = ids.concat(botDiscard(g, g.turn, need - ids.length, ids));
  ids.forEach(id => discardFromHand(g, g.turn, id));
  if (g.over) return ids;
  g.turn = (g.turn + 1) % g.players.length; g.turnNo++; g.drawn = false; g.plays = 0;
  // A game that drags on forever (it can, with lots of Just Say Nos) ends after TURN_CAP turns: most sets, then most value
  if (g.turnNo > TURN_CAP) {
    const key = i => fullColors(g.players[i]).length * 1000 + tableValue(g.players[i]);
    const best = Math.max(...g.players.map((_, i) => key(i)));
    g.over = true; g.winner = g.players.findIndex((_, i) => key(i) === best); g.reason = 'cap';
  }
  return ids;
}
const cardCount = g => g.deck.length + g.discard.length + g.players.reduce((a, p) => a + p.hand.length + assets(p).length, 0);

// ---------------- bots ----------------
// Bots only look at what everyone can see: tables, banks, hand sizes, the discard pile. Never other hands or the deck.
// slack: chance to skip a good play; wild: chance to just play something random; quit: chance to end the turn early
const LEVELS = { easy: { slack: 0.35, wild: 0.4, quit: 0.2, smart: false }, normal: { slack: 0.08, wild: 0, quit: 0, smart: true }, hard: { slack: 0, wild: 0, quit: 0, smart: true, sharp: true } };
const lvOf = p => LEVELS[p.level] || LEVELS.normal;
// How much a player wants a card of colour c: more as the set nears full, most when it would complete a set (more still for a 3rd)
function want(p, c, extra) {
  const size = COLORS[c].size, s = p.sets.filter(x => x.c === c && !full(x)).sort((a, b) => b.cards.length - a.cards.length)[0];
  const have = s ? s.cards.length : 0, after = have + (extra || 1);
  if (after >= size) return 10 + (fullColors(p).includes(c) ? 0 : fullColors(p).length >= 2 ? 40 : 6 * (fullColors(p).length + 1)) + COLORS[c].rent[size - 1] * 0.4;
  return 1 + 3 * after / size + COLORS[c].rent[size - 1] * 0.15;
}
// What a property on the table is worth to its owner (to pay with the cheapest first)
function keepScore(p, card) {
  const s = findSet(p, card.id);
  if (!s) return card.v;
  if (s.house === card || s.hotel === card) return card.v + 1.5;
  const size = COLORS[s.c].size;
  return card.v + (full(s) ? 12 : 4 * s.cards.length / size) + (fullColors(p).length >= 2 && s.cards.length === size - 1 ? 8 : 0);
}
function botPay(g, pi, amount) {
  const p = g.players[pi], all = assets(p);
  if (all.reduce((a, c) => a + c.v, 0) <= amount) return all.map(c => c.id);
  // money first: the cheapest set of bank cards that covers it (bank is small; subset sums)
  const bank = p.bank.slice().sort((a, b) => a.v - b.v);
  const bt = bankValue(p);
  if (bt >= amount) {
    let best = null;
    const reach = new Map([[0, []]]);
    for (const c of bank) for (const [s, list] of [...reach]) { const n = s + c.v; if (!reach.has(n) || reach.get(n).length > list.length + 1) reach.set(n, list.concat(c.id)); }
    for (const [s, list] of reach) if (s >= amount && (!best || s < best.s || (s === best.s && list.length < best.list.length))) best = { s, list };
    return best.list;
  }
  // then table cards, least useful first; skip worthless ones
  const out = p.bank.map(c => c.id); let left = amount - bt;
  const table = all.filter(c => !p.bank.includes(c) && c.v > 0).sort((a, b) => (keepScore(p, a) - a.v * 0.3) - (keepScore(p, b) - b.v * 0.3));
  // if one card covers what's left, take the least useful such card
  const one = table.filter(c => c.v >= left).sort((a, b) => keepScore(p, a) - keepScore(p, b))[0];
  if (one && keepScore(p, one) <= table.filter(c => c.v < left).slice(0, 3).reduce((a, c) => a + keepScore(p, c), 0)) return out.concat(one.id);
  for (const c of table) { if (left <= 0) break; out.push(c.id); left -= c.v; }
  return out;
}
// Should player pi play Just Say No? ctx = { a, actor, target, nos, amount, take, c }
function botNo(g, pi, ctx, rng) {
  const p = g.players[pi], L = lvOf(p), r = rng || Math.random;
  const nos = p.hand.filter(c => c.a === 'no').length;
  if (!L.smart && r() < 0.4) return false;
  const defending = pi === ctx.target;
  const me = defending ? p : g.players[ctx.actor];
  if (ctx.a === 'breaker') return true;
  if (ctx.a === 'sly' || ctx.a === 'forced') {
    const owner = g.players[ctx.target], card = assets(owner).find(c => c.id === ctx.take);
    if (!card) return false;
    const s = findSet(owner, card.id), c = s ? s.c : card.cur;
    // the defender minds losing a card that's close to a set; the thief minds losing one that would finish theirs
    const stake = defending ? keepScore(owner, card) : want(g.players[ctx.actor], c);
    return stake >= (L.sharp ? (nos > 1 ? 4 : 5.5) : 5);
  }
  const amount = ctx.amount || 0;
  // money: how much it would really cost (paying with properties hurts more)
  const cost = defending ? Math.min(amount, tableValue(p)) + (bankValue(p) < amount ? 3 : 0) : amount;
  if (L.sharp) return cost >= (nos > 1 ? 4 : 6) || (defending && bankValue(p) < amount && assets(p).some(c => isProp(c) && keepScore(p, c) > 6));
  return cost >= 5;
}
// Which cards to throw away at the end of a turn
function botDiscard(g, pi, n, skip) {
  const p = g.players[pi];
  const rank = c => c.a === 'no' ? 100 : c.a === 'breaker' ? 90 : isProp(c) ? 50 + want(p, c.t === 'prop' ? c.c : colorsOf(c)[0]) : c.t === 'rent' ? (c.cs[0] === 'any' ? 30 : 10 + Math.max(...c.cs.map(x => rentFor(p, x)))) : c.t === 'money' ? 20 + c.v : c.v + (c.a === 'sly' || c.a === 'forced' ? 15 : 0);
  return p.hand.filter(c => !(skip || []).includes(c.id)).sort((a, b) => rank(a) - rank(b)).slice(0, n).map(c => c.id);
}
// How many players would actually pay (have something), and their total value: who's worth charging
const payers = (g, pi, targets) => targets.filter(o => assets(g.players[o]).some(c => c.v > 0));
const leader = (g, pi) => others(g, pi).sort((a, b) => (fullColors(g.players[b]).length * 20 + tableValue(g.players[b])) - (fullColors(g.players[a]).length * 20 + tableValue(g.players[a])))[0];
// Pick the next move for the current bot (one card at a time; call again after each play)
function botMove(g, rng) {
  const r = rng || Math.random, pi = g.turn, p = g.players[pi], L = lvOf(p);
  const ms = moves(g);
  const of = k => ms.filter(m => m.k === k);
  const cardOf = id => p.hand.find(c => c.id === id);
  const lazy = () => r() < L.slack;
  // 1. free wild flips that finish a set
  for (const m of of('move')) {
    const s = findSet(p, m.id);
    if (full(s) && s.house) continue;
    const before = fullColors(p).length;
    const h = JSON.parse(JSON.stringify(p)), card = takeFrom(h, m.id); tidy(h); place(h, card, m.c); tidy(h);
    if (fullColors(h).length > before) return m;
  }
  if (g.plays >= PLAYS) return { k: 'end' };
  if (L.quit && g.plays > 0 && r() < L.quit) return { k: 'end' };
  if (L.wild && r() < L.wild) { const any = ms.filter(m => m.k !== 'move' && m.k !== 'end'); if (any.length) return any[Math.floor(r() * any.length)]; }
  // 2. a winning Deal Breaker / Sly Deal / property
  const winsWith = (c) => !fullColors(p).includes(c) && fullColors(p).length >= 2;
  for (const m of of('breaker')) if (winsWith(g.players[m.target].sets[m.set].c)) return m;
  for (const m of of('prop')) if (want(p, m.c) >= 50) return m;
  for (const m of of('sly')) { const c = (findSet(g.players[m.target], m.take) || {}).c; if (want(p, c) >= 50) return m; }
  // 3. Pass Go early in the turn: more cards, more options
  if (of('passgo').length && g.plays < 2 && !lazy()) return of('passgo')[0];
  // 4. Deal Breaker on the best set
  const breakers = of('breaker');
  if (breakers.length && !lazy()) {
    const val = m => { const s = g.players[m.target].sets[m.set]; return (fullColors(p).includes(s.c) ? 5 : 30) + setValue(s) + (L.sharp && m.target === leader(g, pi) ? 10 : 0) + (L.sharp && fullColors(g.players[m.target]).length >= 2 ? 25 : 0); };
    return breakers.sort((a, b) => val(b) - val(a))[0];
  }
  // 5. properties: the one that helps most (completing first)
  const props = of('prop');
  if (props.length) {
    const best = props.sort((a, b) => want(p, b.c) - want(p, a.c) + (cardOf(a.id).t === 'wild') - (cardOf(b.id).t === 'wild'))[0];
    if (!(lazy() && r() < 0.5)) return best;
  }
  // 6. Sly Deal: the card we want most
  const slys = of('sly');
  if (slys.length && L.smart) {
    // sharp bots also steal to stop someone about to win: a card from a set one short of full, from a player with two sets
    const deny = (q, s) => L.sharp && fullColors(q).length >= 2 && !fullColors(q).includes(s.c) && s.cards.length === COLORS[s.c].size - 1 ? 6 : 0;
    const val = m => { const q = g.players[m.target], s = findSet(q, m.take); return want(p, s.c) + (L.sharp && m.target === leader(g, pi) ? 1.5 : 0) + deny(q, s); };
    const best = slys.sort((a, b) => val(b) - val(a))[0];
    if (val(best) >= 3) return best;
  } else if (slys.length && r() < 0.6) return slys[Math.floor(r() * slys.length)];
  // 7. Forced Deal: give our least useful card for one we want much more
  const forced = of('forced');
  if (forced.length) {
    const val = m => { const q = g.players[m.target], s = findSet(q, m.take), mine = findSet(p, m.give); return want(p, s.c) - keepScore(p, assets(p).find(c => c.id === m.give)) - (mine.c === s.c ? 99 : 0); };
    const best = forced.sort((a, b) => val(b) - val(a))[0];
    if (val(best) >= (L.smart ? 3 : 0)) return best;
  }
  // 8. rent: biggest haul; doubles only on a big charge
  const rents = of('rent');
  if (rents.length) {
    const haul = m => {
      const targets = m.target != null ? [m.target] : others(g, pi);
      const amt = rentFor(p, m.c) * Math.pow(2, m.doubles.length);
      return payers(g, pi, targets).reduce((a, o) => a + Math.min(amt, tableValue(g.players[o])), 0) - m.doubles.length * (L.smart ? 2.5 : 0) + (L.sharp && m.target === leader(g, pi) ? 1 : 0);
    };
    const sorted = rents.filter(m => L.smart || !m.doubles.length || r() < 0.5).sort((a, b) => haul(b) - haul(a));
    const best = sorted[0];
    if (best && haul(best) >= (L.smart ? 2 : 1) && !lazy()) return best;
  }
  // 9. Debt Collector on whoever can pay most; birthday when people have money
  const debts = of('debt');
  if (debts.length && !lazy()) {
    const val = m => Math.min(5, tableValue(g.players[m.target])) + (L.sharp && m.target === leader(g, pi) ? 0.5 : 0);
    const best = debts.sort((a, b) => val(b) - val(a))[0];
    if (val(best) >= 2) return best;
  }
  if (of('birthday').length && payers(g, pi, others(g, pi)).length && !lazy()) return of('birthday')[0];
  // 10. buildings
  const builds = of('hotel').concat(of('house'));
  if (builds.length) return builds.sort((a, b) => rentFor(p, p.sets[b.set].c) - rentFor(p, p.sets[a.set].c))[0];
  // 11. bank money (biggest first), then spare actions if the bank is thin
  const banks = of('bank');
  const money = banks.filter(m => cardOf(m.id).t === 'money').sort((a, b) => cardOf(b.id).v - cardOf(a.id).v);
  if (money.length) return money[0];
  const keep = c => c.a === 'no' || c.a === 'breaker' || (L.smart && (c.a === 'sly' || c.a === 'forced' || c.t === 'rent'));
  const spare = banks.filter(m => !keep(cardOf(m.id))).sort((a, b) => cardOf(b.id).v - cardOf(a.id).v);
  if (spare.length && (bankValue(p) < 8 || p.hand.length > HAND_MAX)) return spare[0];
  if (p.hand.length - (PLAYS - g.plays) > HAND_MAX && banks.length) return banks.sort((a, b) => cardOf(b.id).v - cardOf(a.id).v)[0];
  return { k: 'end' };
}

const api = { COLORS, ORDER, PROPS, ACTIONS, HAND_MAX, PLAYS, TURN_CAP, makeDeck, newGame, beginTurn, draw, moves, legal, play, endTurn, full, buildable, rentOf, rentFor,
  fullColors, won, setValue, bankValue, tableValue, assets, findSet, inFullSet, looseProps, placeColors, colorsOf, rainbow, isProp, validPay, cardCount, cname,
  botMove, botPay, botNo, botDiscard, want, keepScore, tidy, place, takeFrom, receive };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.MD = api;
})(typeof window !== 'undefined' ? window : globalThis);
