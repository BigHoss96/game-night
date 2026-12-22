// Doomlings smoke test. The full rules suite (unit tests + fuzzed games) lives with the
// engine sources in the Doomlings project; this file only guards the bundled build that
// the site serves: the card data is intact and every script block compiles.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

const m = html.match(/window\.__DOOMLINGS_CARDS__ = (\[.*\]);/);
assert(m, 'inlined card data not found');
const allCards = JSON.parse(m[1]);
// The base game is what most of these tests (and the original rules suite) are
// about; Overlush gets its own fuzzing further down.
const cards = allCards.filter((c) => c.set === 'base');
const overlush = allCards.filter((c) => c.set === 'overlush');
const count = (t) => cards.filter((c) => c.card_type === t).length;
assert.strictEqual(count('Trait'), 113, 'base game has 113 traits');
assert.strictEqual(overlush.filter((c) => c.card_type === 'Trait').length, 135, 'Overlush has 135 traits');
assert.strictEqual(overlush.filter((c) => /catastrophe/i.test(c.subtype)).length, 15, 'Overlush has 15 catastrophes');
assert(count('Age') > 0, 'age deck is empty');
assert(cards.some((c) => /catastrophe/i.test(c.subtype)), 'no catastrophes (subtype column lost?)');

const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((x) => x[1]);
assert(scripts.length >= 2, 'expected the card-data and game script blocks');
scripts.forEach((src, i) => new vm.Script(src, { filename: `doomlings/index.html#script${i}` }));

console.log(`Doomlings: ${cards.length} base + ${overlush.length} Overlush cards, ${scripts.length} script blocks compile`);

// ---------------------------------------------------------------------------
// Rules engine: run the engine part of the bundle in a sandbox and play games
// with a random bot answering every prompt the way a player could.
// ---------------------------------------------------------------------------
const engineSrc = html.slice(html.indexOf('/* ---- engine/ages.js ---- */'), html.indexOf('/* ---- mobile/ui.js ---- */'));
assert(engineSrc.length > 1000, 'engine section markers not found');

const driver = `
var __run = function (cards, seed, players, setup) {
  resetUids();
  const g = dealGame(cards, { names: Array.from({ length: players }, (_, i) => 'P' + i), seed });
  if (setup) setup(g);
  const rnd = makeRng(seed * 7 + 1);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const asked = [];
  const auto = (req) => {
    asked.push(req);
    switch (req.kind) {
      case 'colour': return pick(req.options && req.options.length ? req.options : COLOURS);
      case 'player': return pick(req.options);
      case 'confirm': return rnd() < 0.5;
      case 'cards': {
        const n = req.optional ? Math.floor(rnd() * ((req.max || 1) + 1)) : Math.min(req.count || 1, req.options.length);
        return req.options.slice().sort(() => rnd() - 0.5).slice(0, n);
      }
      case 'trait': { const ok = req.options.filter((o) => !o.disabled); return ok.length ? pick(ok) : null; }
      case 'reaction': return rnd() < 0.3 ? pick(req.options) : null;
      case 'blind': return Array.from({ length: req.total }, (_, i) => i).sort(() => rnd() - 0.5).slice(0, req.count);
      case 'choose': return pick(req.options);
      default: throw new Error('unknown request kind ' + req.kind);
    }
  };
  const drive = (gen) => { let r = gen.next(); let k = 0; while (!r.done) { if (k++ > 500) throw new Error('runaway effect'); r = gen.next(auto(r.value)); } return r.value; };
  const pump = () => { let k = 0; while (g.pending) { if (k++ > 500) throw new Error('runaway pending'); answer(g, auto(g.pending.request)); } };
  let steps = 0, fails = 0;
  while (g.phase !== 'over') {
    if (steps++ > 4000) throw new Error('game did not finish');
    if (g.phase === 'age') {
      flipAge(g, EFFECTS); pump(); drive(resolveAgeReveal(g, EFFECTS));
      if (g.phase === 'worldsEnd') { drive(resolveWorldsEnd(g, EFFECTS)); drive(scoreGame(g, EFFECTS)); }
      continue;
    }
    const p = seatOf(g);
    if (g.playsLeft > 0 && !g.stabilizeWaived) {
      const legal = playableCards(g, p, EFFECTS);
      if (legal.length && fails < 3) { const r = playTrait(g, pick(legal).uid, EFFECTS); pump(); if (g.playsLeft > 0) fails++; }
      else { cantPlay(g); fails = 0; }
      continue;
    }
    fails = 0;
    const t = targetHand(g, p);
    while (p.hand.length < t && drawCard(g, p));
    while (p.hand.length > t && !activeRestrict(topAge(g)).stabilizeOptional && p.hand.some(canDiscardFromHand)) discardFromHand(g, p, p.hand.find(canDiscardFromHand).uid);
    const r = beginEndTurn(g, EFFECTS); pump();
    if (r.ok === false && !r.request) throw new Error('could not end turn');
  }
  const all = [...g.traitDeck, ...g.discard, ...g.players.flatMap((x) => [...x.hand, ...x.traitPile])];
  return { g, asked, traitCount: all.filter(isTrait).length };
};
`;
const ctx = vm.createContext({ console });
vm.runInContext(engineSrc + driver, ctx, { filename: 'doomlings-engine' });
const run = vm.runInContext('__run', ctx);
const breakdown = vm.runInContext('scoreBreakdown', ctx);
const winners = vm.runInContext('scoreWinners', ctx);
// ties: everyone on the top total wins
assert.deepStrictEqual([...winners([{ id: 2, total: 30 }, { id: 0, total: 30 }, { id: 1, total: 12 }])], [2, 0]);
assert.deepStrictEqual([...winners([{ id: 1, total: 31 }, { id: 0, total: 30 }])], [1]);

let games = 0;
for (let seed = 1; seed <= 300; seed++) {
  const players = 2 + (seed % 5);
  const { g, traitCount } = run(cards, seed, players);
  assert.strictEqual(g.phase, 'over', `seed ${seed}: game did not reach scoring`);
  assert.strictEqual(g.scores.length, players, `seed ${seed}: missing scores`);
  assert.strictEqual(traitCount, 113, `seed ${seed}: traits were lost or duplicated`);
  // #27: the Final scores breakdown must add up to each player's total, and every
  // card line must point at a card in that player's trait pile.
  for (const sc of g.scores) {
    const b = breakdown(g, sc);
    const lines = b.sections.flatMap((x) => x.lines);
    assert.strictEqual(lines.reduce((a, l) => a + l.amount, 0), sc.total, `seed ${seed}: ${sc.name} breakdown != total`);
    assert.strictEqual(b.face + b.bonus + b.adjust, sc.total, `seed ${seed}: ${sc.name} sum check`);
    const uids = new Set(b.cards.map((c) => c.uid));
    for (const l of lines) if (l.uid && l.from == null) assert(uids.has(l.uid), `seed ${seed}: ${l.name} not in ${sc.name}'s pile`);
  }
  const w = winners(g.scores);
  assert(w.length >= 1 && w.every((id) => g.scores.find((x) => x.id === id).total === g.scores[0].total), `seed ${seed}: winners`);
  games++;
}

// Regression: an "each player" age that asks a question must ask EVERY player,
// not just whoever started the round.
// Put the age right after The Birth of Life (only 9 ages are dealt, so it may
// not be in this game's deck at all).
const forceAge = (name) => (g) => {
  const i = g.ageDeck.findIndex((c) => c.name.toLowerCase() === name);
  const card = i >= 0 ? g.ageDeck.splice(i, 1)[0]
    : { ...cards.find((c) => c.name.toLowerCase() === name), uid: 'forced' };
  g.ageDeck.splice(1, 0, card);
};
for (const age of ['high tides', 'age of exploration', 'northern winds']) {
  for (let seed = 1; seed <= 20; seed++) {
    const { asked } = run(cards, seed, 3, forceAge(age));
    const who = new Set(asked.filter((r) => (r.prompt || '').toLowerCase().startsWith(age)).map((r) => r.playerId));
    assert.strictEqual(who.size, 3, `${age} (seed ${seed}) asked ${who.size} of 3 players`);
  }
}
console.log(`Doomlings: ${games} fuzzed games played to scoring; each-player ages ask everyone`);

// ---------------------------------------------------------------------------
// Regression (#5): under Age of Peace an action is ignored, so it must not run
// and nobody should be offered Automimicry/Chromatophores to "stop" it.
// ---------------------------------------------------------------------------
const peaceCheck = vm.runInContext(`(function (cards, ageName) {
  resetUids();
  const g = dealGame(cards, { names: ['A', 'B'], seed: 5 });
  const take = (name) => {
    const all = [g.traitDeck, g.discard, ...g.players.map((p) => p.hand)];
    for (const pile of all) {
      const i = pile.findIndex((c) => c.name === name);
      if (i >= 0) return pile.splice(i, 1)[0];
    }
    throw new Error('card not found: ' + name);
  };
  const age = g.ageDeck.find((c) => c.name.toLowerCase() === ageName) ||
    { ...cards.find((c) => c.name.toLowerCase() === ageName), uid: 'forced-age' };
  g.eras[0].push(age);
  g.phase = 'turn'; g.activeSeat = 0; g.playsLeft = 1;
  const [a, b] = g.players;
  a.hand = [take('INTROSPECTIVE')];
  b.hand = [take('AUTOMIMICRY')];
  const before = a.hand.length;
  const asked = [];
  let r = playTrait(g, a.hand[0].uid, EFFECTS);
  while (!r.done) { asked.push(r.request); r = answer(g, r.request.kind === 'reaction' ? null : undefined); }
  return { reactions: asked.filter((q) => q.kind === 'reaction').length, drew: a.hand.length - (before - 1) };
})`, ctx);
{
  const peace = peaceCheck(cards, 'age of peace');
  assert.strictEqual(peace.drew, 0, 'Age of Peace: Introspective still drew cards');
  assert.strictEqual(peace.reactions, 0, 'Age of Peace: opponent was offered to stop an ignored action');
  const normal = peaceCheck(cards, 'flourish');
  assert.strictEqual(normal.drew, 3, 'control: Introspective should draw 3 outside Age of Peace');
  assert.strictEqual(normal.reactions, 1, 'control: Automimicry should be offered against a live action');
}
console.log('Doomlings: Age of Peace ignores actions and offers no stop-the-action reactions');

// ---------------------------------------------------------------------------
// Regression (#42): Galactic Drift — after you play a colorless trait you may
// play one more trait, and it has to be colorless. It's optional.
// ---------------------------------------------------------------------------
const driftCheck = vm.runInContext(`(function (cards, ageName) {
  resetUids();
  const g = dealGame(cards, { names: ['A', 'B'], seed: 9 });
  const plain = (colour) => g.traitDeck.filter((c) => c.color === colour && !EFFECTS[norm(c.name)] && !isDominant(c) && !/requirement/i.test(c.subtype || ''));
  const age = g.ageDeck.find((c) => c.name.toLowerCase() === ageName) ||
    { ...cards.find((c) => c.name.toLowerCase() === ageName), uid: 'forced-age' };
  g.eras[0].push(age);
  g.phase = 'turn'; g.activeSeat = 0; g.playsLeft = 1; resetTurnState(g);
  const a = g.players[0];
  const [c1, c2] = plain('Colorless'), [b1] = plain('Blue');
  a.hand = [c1, c2, b1];
  let r = playTrait(g, c1.uid, EFFECTS); while (!r.done) r = answer(g, undefined);
  const out = { left: g.playsLeft, blueOk: canPlayCard(g, a, b1, EFFECTS), colourlessOk: canPlayCard(g, a, c2, EFFECTS), canStop: canEndTurn(g) || isStabilized(g, a) === false };
  r = playTrait(g, c2.uid, EFFECTS); while (!r.done) r = answer(g, undefined);
  out.after = g.playsLeft;
  return out;
})`, ctx);
{
  const d = driftCheck(cards, 'galactic drift');
  assert.strictEqual(d.left, 1, 'Galactic Drift: playing a colorless trait should grant another play');
  assert.strictEqual(d.blueOk, false, 'Galactic Drift: the bonus play must be colorless');
  assert.strictEqual(d.colourlessOk, true, 'Galactic Drift: a second colorless trait should be playable');
  assert.strictEqual(d.after, 0, 'Galactic Drift: only one bonus play per turn');
  const n = driftCheck(cards, 'flourish');
  assert.strictEqual(n.left, 0, 'control: no bonus play outside Galactic Drift');
}
console.log('Doomlings: Galactic Drift gives one more colorless play');

// ---------------------------------------------------------------------------
// Regression (#43): World's End. The 3rd catastrophe's white text is ignored,
// trait World's End effects go first, then the catastrophe's gold text, and
// its scoring shows up as its own "World's End" line.
// ---------------------------------------------------------------------------
const weCheck = vm.runInContext(`(function (cards) {
  resetUids();
  const g = dealGame(cards, { names: ['A', 'B'], seed: 11 });
  const find = (name) => {
    for (const pile of [g.traitDeck, g.discard, g.ageDeck, ...g.players.map((p) => p.hand)]) {
      const i = pile.findIndex((c) => c.name === name);
      if (i >= 0) return pile.splice(i, 1)[0];
    }
    return { ...cards.find((c) => c.name === name), uid: 'x-' + name };
  };
  const [a, b] = g.players;
  const out = {};
  // (1) Four Horsemen as the final catastrophe: its white text ("discard 1 trait
  //     from your trait pile") must not run.
  a.traitPile = [find('BARK')]; b.traitPile = [find('TINY')];
  g.eras = [[find('ICE AGE')], [find('RETROVIRUS')], [find('THE FOUR HORSEMEN')]];
  g.catastrophes = 3; g.phase = 'worldsEnd';
  const drive = (gen, pickColour) => { let r = gen.next(); let k = 0; while (!r.done && k++ < 50) {
    const q = r.value; let ans;
    if (q.kind === 'colour') ans = pickColour(q); else if (q.kind === 'trait') ans = (q.options.find((o) => !o.disabled) || null);
    else if (q.kind === 'cards') ans = []; else ans = null;
    r = gen.next(ans); } return r.value; };
  drive(resolveAgeReveal(g, EFFECTS), () => null);
  out.whiteIgnored = a.traitPile.length === 1 && b.traitPile.length === 1;
  // (2) Faith (a trait World's End) turns green into blue BEFORE Mass Extinction's
  //     gold text ("discard 1 green trait") — so nothing green is left to discard.
  resetUids();
  const g2 = dealGame(cards, { names: ['A', 'B'], seed: 12 });
  const f2 = (name) => ({ ...cards.find((c) => c.name === name), uid: 'y-' + name });
  g2.players[0].traitPile = [f2('FAITH'), f2('BARK')];
  g2.players[1].traitPile = [];
  g2.eras = [[f2('ICE AGE')], [f2('RETROVIRUS')], [f2('MASS EXTINCTION')]];
  g2.catastrophes = 3; g2.phase = 'worldsEnd';
  const greenBefore = g2.players[0].traitPile.filter((c) => hasColour(c, 'Green')).length;
  drive(resolveWorldsEnd(g2, EFFECTS), (q) => /change which/i.test(q.prompt) ? 'Green' : /change green/i.test(q.prompt) ? 'Blue' : (q.options || [])[0]);
  out.greenBefore = greenBefore;
  out.pileAfter = g2.players[0].traitPile.map((c) => c.name);
  // (3) catastrophe World's End scoring is labelled as World's End
  resetUids();
  const g3 = dealGame(cards, { names: ['A', 'B'], seed: 13 });
  g3.players[0].traitPile = [f2('TINY')].filter((c) => hasColour(c, 'Red')).concat(cards.filter((c) => c.card_type === 'Trait' && c.color === 'Red' && !EFFECTS[norm(c.name)]).slice(0, 2).map((c, i) => ({ ...c, uid: 'r' + i })));
  g3.players[1].traitPile = [];
  g3.eras = [[f2('RETROVIRUS')], [f2('SUPER VOLCANO')], [f2('ICE AGE')]];
  g3.catastrophes = 3; g3.phase = 'worldsEnd';
  drive(resolveWorldsEnd(g3, EFFECTS), (q) => (q.options || [])[0]);
  const sc = drive(scoreGame(g3, EFFECTS), (q) => (q.options || [])[0]);
  const rowA = g3.scores.find((s) => s.name === 'A');
  out.weLines = rowA.bonusLines.filter((l) => l.kind === 'we').map((l) => l.amount);
  out.sections = scoreBreakdown(g3, rowA).sections.map((x) => x.title);
  return out;
})`, ctx);
{
  const w = weCheck(cards);
  assert.ok(w.whiteIgnored, "World's End: the final catastrophe's white text ran");
  assert.ok(w.greenBefore >= 1, 'test setup: Bark should be green');
  assert.ok(w.pileAfter.includes('BARK'), "World's End: trait effects (Faith) must resolve before the catastrophe's gold text");
  assert.deepStrictEqual(Array.from(w.weLines), [-2], "World's End: Ice Age should score -1 per red trait as a World's End line");
  assert.ok(w.sections.includes("World's End"), "World's End lines should get their own section");
}
console.log("Doomlings: World's End ignores white text, runs traits first, scores as its own section");

// ---------------------------------------------------------------------------
// Regression (#41): reactions are for other people's plays. A plays a trait;
// whatever A holds must not pop up a "respond?" for A's own card (Leaves is the
// exception: it is played *with* your own green trait).
// ---------------------------------------------------------------------------
const reactCheck = vm.runInContext(`(function (cards, played, aHand, bHand) {
  resetUids();
  const g = dealGame(cards, { names: ['A', 'B'], seed: 5 });
  const take = (name) => {
    const all = [g.traitDeck, g.discard, ...g.players.map((p) => p.hand)];
    for (const pile of all) {
      const i = pile.findIndex((c) => c.name === name);
      if (i >= 0) return pile.splice(i, 1)[0];
    }
    throw new Error('card not found: ' + name);
  };
  g.eras[0].push(g.ageDeck.find((c) => c.name.toLowerCase() === 'flourish') ||
    { ...cards.find((c) => c.name.toLowerCase() === 'flourish'), uid: 'forced-age' });
  g.phase = 'turn'; g.activeSeat = 0; g.playsLeft = 1;
  const [a, b] = g.players;
  a.hand = [take(played), ...aHand.map(take)];
  b.hand = bHand.map(take);
  const card = a.hand[0];
  const asked = [];
  let r = playTrait(g, card.uid, EFFECTS);
  while (!r.done) { asked.push(r.request); r = answer(g, r.request.kind === 'reaction' ? null : undefined); }
  const re = asked.filter((q) => q.kind === 'reaction');
  return JSON.stringify({ playedUid: card.uid, reactions: re.map((q) => ({ to: q.playerId, opts: q.options.map((o) => o.name), cardUid: q.event.cardUid })) });
})`, ctx);
const reactRun = (...a) => JSON.parse(reactCheck(...a));
{
  const own = reactRun(cards, 'INTROSPECTIVE', ['AUTOMIMICRY', 'CHROMATOPHORES', 'SELF-AWARENESS'], []);
  assert.deepStrictEqual(own.reactions, [], 'A was asked to react to their own action');
  const opp = reactRun(cards, 'INTROSPECTIVE', [], ['AUTOMIMICRY', 'SELF-AWARENESS']);
  assert.strictEqual(opp.reactions.length, 1, 'control: B should be offered a reaction to A\'s action');
  assert.strictEqual(opp.reactions[0].to, 1);
  assert.deepStrictEqual(opp.reactions[0].opts.sort(), ['AUTOMIMICRY', 'SELF-AWARENESS']);
  // #40: the prompt carries the played card's uid so the sheet can show the whole card
  assert.strictEqual(opp.reactions[0].cardUid, opp.playedUid, 'reaction prompt should name the played card by uid');
  // Leaves still answers your own green trait (pick one with no on-play effect)
  const green = cards.find((c) => c.card_type === 'Trait' && /green/i.test(c.color || '') && c.name !== 'LEAVES' &&
    !/play when|action/i.test(c.subtype || '') && !vm.runInContext(`(EFFECTS[norm(${JSON.stringify(c.name)})] || {}).onPlay`, ctx));
  const leaves = reactRun(cards, green.name, ['LEAVES', 'AUTOMIMICRY'], []);
  assert.deepStrictEqual(leaves.reactions.map((q) => [q.to, q.opts]), [[0, ['LEAVES']]], `Leaves should still be offered on your own green trait (${green.name})`);
}
console.log('Doomlings: no reaction prompts on your own plays (Leaves still works); prompt carries the played card');

// ---------------------------------------------------------------------------
// Regression (#7): Venomous is "Play 1 more trait. THEN move Venomous". It
// moves only after that extra trait is played, and Lonely Age ("Cannot play
// more than 1 trait on your turn") blocks the extra play, so it stays put.
// ---------------------------------------------------------------------------
const venomCheck = vm.runInContext(`(function (cards, ageName, playExtra) {
  resetUids();
  const g = dealGame(cards, { names: ['A', 'B'], seed: 7 });
  const take = (name) => {
    for (const pile of [g.traitDeck, g.discard, ...g.players.map((p) => p.hand)]) {
      const i = pile.findIndex((c) => c.name === name);
      if (i >= 0) return pile.splice(i, 1)[0];
    }
    throw new Error('card not found: ' + name);
  };
  g.eras[0].push({ ...cards.find((c) => c.name.toLowerCase() === ageName), uid: 'forced-age' });
  g.phase = 'turn'; g.activeSeat = 0; g.playsLeft = 1;
  const [a, b] = g.players;
  a.hand = [take('VENOMOUS'), take('ADORABLE')];
  b.hand = [];
  const where = () => (a.traitPile.some((c) => c.name === 'VENOMOUS') ? 'A' : b.traitPile.some((c) => c.name === 'VENOMOUS') ? 'B' : '?');
  const drive = (r) => { while (!r.done) r = answer(g, r.request.kind === 'player' ? r.request.options[0] : null); };
  drive(playTrait(g, a.hand[0].uid, EFFECTS));
  const afterVenomous = { where: where(), playsLeft: g.playsLeft };
  if (playExtra && g.playsLeft > 0) drive(playTrait(g, a.hand.find((c) => c.name === 'ADORABLE').uid, EFFECTS));
  return { afterVenomous, final: where(), adorablePlayed: a.traitPile.some((c) => c.name === 'ADORABLE') };
})`, ctx);
{
  const normal = venomCheck(cards, 'flourish', true);
  assert.strictEqual(normal.afterVenomous.where, 'A', 'Venomous moved before the extra trait was played');
  assert.strictEqual(normal.afterVenomous.playsLeft, 1, 'Venomous should grant 1 more play');
  assert(normal.adorablePlayed, 'extra trait was not played');
  assert.strictEqual(normal.final, 'B', 'Venomous did not move after the extra trait');
  const lonely = venomCheck(cards, 'lonely age', true);
  assert.strictEqual(lonely.afterVenomous.playsLeft, 0, 'Lonely Age: Venomous granted an extra play');
  assert(!lonely.adorablePlayed, 'Lonely Age: a second trait was played');
  assert.strictEqual(lonely.final, 'A', 'Lonely Age: Venomous moved even though no extra trait could be played');
}
console.log('Doomlings: Venomous moves after the extra trait; Lonely Age blocks extra plays');

// Lonely Age also switches off "you may play it now" (Cold Blood, Nosy, Clever,
// Photosynthesis) on your own turn (PR #16 review).
const coldBloodCheck = vm.runInContext(`(function (cards, ageName) {
  resetUids();
  const g = dealGame(cards, { names: ['A', 'B'], seed: 9 });
  const take = (name) => {
    for (const pile of [g.traitDeck, g.discard, ...g.players.map((p) => p.hand)]) {
      const i = pile.findIndex((c) => c.name === name);
      if (i >= 0) return pile.splice(i, 1)[0];
    }
    throw new Error('card not found: ' + name);
  };
  g.eras[0].push({ ...cards.find((c) => c.name.toLowerCase() === ageName), uid: 'forced-age' });
  g.phase = 'turn'; g.activeSeat = 0; g.playsLeft = 1;
  const a = g.players[0];
  a.hand = [take('COLD BLOOD')];
  g.players[1].hand = [];
  const asked = [];
  let r = playTrait(g, a.hand[0].uid, EFFECTS);
  while (!r.done) { asked.push(r.request); r = answer(g, r.request.kind === 'cards' ? [] : null); }
  return { offered: asked.some((q) => /cold blood/i.test(q.prompt || '')), drew: a.hand.length };
})`, ctx);
{
  const lonely = coldBloodCheck(cards, 'lonely age');
  assert.strictEqual(lonely.drew, 3, 'Lonely Age: Cold Blood should still draw 3');
  assert(!lonely.offered, 'Lonely Age: Cold Blood still offered to play a drawn card');
  const normal = coldBloodCheck(cards, 'flourish');
  assert(normal.offered, 'control: Cold Blood should offer to play a drawn card');
}
console.log('Doomlings: Lonely Age also blocks "you may play it now"');

// Lonely Age also blocks playing from the discard pile (Selective Memory, Trunk,
// Self-Replicating) on your own turn (PR #16 review).
const discardPlayCheck = vm.runInContext(`(function (cards, ageName) {
  resetUids();
  const g = dealGame(cards, { names: ['A', 'B'], seed: 11 });
  const take = (name) => {
    for (const pile of [g.traitDeck, g.discard, ...g.players.map((p) => p.hand)]) {
      const i = pile.findIndex((c) => c.name === name);
      if (i >= 0) return pile.splice(i, 1)[0];
    }
    throw new Error('card not found: ' + name);
  };
  g.eras[0].push({ ...cards.find((c) => c.name.toLowerCase() === ageName), uid: 'forced-age' });
  g.phase = 'turn'; g.activeSeat = 0; g.playsLeft = 1;
  const a = g.players[0];
  a.hand = [take('TRUNK')];
  g.players[1].hand = [];
  g.discard.unshift(take('ADORABLE'));
  let r = playTrait(g, a.hand[0].uid, EFFECTS);
  while (!r.done) r = answer(g, r.request.kind === 'cards' ? [] : null);
  return { piled: a.traitPile.map((c) => c.name).join(',') };
})`, ctx);
{
  const lonely = discardPlayCheck(cards, 'lonely age');
  assert.strictEqual(lonely.piled, 'TRUNK', 'Lonely Age: Trunk still played a card from the discard pile');
  const normal = discardPlayCheck(cards, 'flourish');
  assert.strictEqual(normal.piled, 'TRUNK,ADORABLE', 'control: Trunk should play the top discard');
}
console.log('Doomlings: Lonely Age also blocks plays from the discard pile');
// Regression (#17): swiping between cards in the card viewer froze the page.
// Every card open added another pair of touch listeners to #sheetBody, so each
// swipe ran all the old handlers, which re-rendered and added even more.
// Run the whole UI script against a tiny fake DOM and swipe through a hand.
// ---------------------------------------------------------------------------
{
  const noop = () => {};
  class FakeEl {
    constructor(tag) {
      this.tagName = (tag || 'div').toUpperCase();
      this.children = []; this.listeners = {}; this.attrs = {}; this.dataset = {};
      this.hidden = false; this.disabled = false; this.value = ''; this.textContent = '';
      const cls = new Set();
      this.classList = {
        add: (...c) => c.forEach((x) => cls.add(x)), remove: (...c) => c.forEach((x) => cls.delete(x)),
        toggle: (c, on) => { const v = on === undefined ? !cls.has(c) : on; v ? cls.add(c) : cls.delete(c); return v; },
        contains: (c) => cls.has(c),
      };
      this.style = new Proxy({ setProperty: noop, removeProperty: noop }, { set: () => true });
    }
    set innerHTML(v) { this.children = []; } get innerHTML() { return ''; }
    set className(v) { this.classList.add(...String(v).split(/\s+/).filter(Boolean)); }
    appendChild(c) { this.children.push(c); return c; }
    append(...c) { c.forEach((x) => this.appendChild(x)); }
    prepend(...c) { this.children.unshift(...c); }
    replaceChildren(...c) { this.children = c; }
    remove() {} insertBefore(c) { return this.appendChild(c); } removeChild() {}
    setAttribute(k, v) { this.attrs[k] = v; } getAttribute(k) { return this.attrs[k]; } removeAttribute(k) { delete this.attrs[k]; }
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
    removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter((x) => x !== f); }
    fire(t, e) { (this.listeners[t] || []).slice().forEach((f) => f(e)); }
    querySelector() { return new FakeEl(); } querySelectorAll() { return []; }
    closest() { return null; } contains() { return false; }
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 }; }
    scrollIntoView() {} scrollTo() {} focus() {} blur() {} click() {} select() {}
  }
  const byId = new Map();
  const get = (sel) => { if (!byId.has(sel)) byId.set(sel, new FakeEl()); return byId.get(sel); };
  const document = {
    querySelector: get, getElementById: (id) => get('#' + id), querySelectorAll: () => [],
    createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ textContent: t }),
    addEventListener: noop, removeEventListener: noop, body: new FakeEl('body'), documentElement: new FakeEl('html'),
    visibilityState: 'visible', hidden: false,
  };
  const store = {};
  const win = {
    document, console, setTimeout: () => 0, clearTimeout: noop, setInterval: () => 0, clearInterval: noop,
    requestAnimationFrame: () => 0, cancelAnimationFrame: noop, addEventListener: noop, removeEventListener: noop,
    matchMedia: () => ({ matches: false, addEventListener: noop, addListener: noop }),
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    navigator: { userAgent: 'test', vibrate: noop }, location: { search: '', hash: '', href: 'http://x/' },
    history: { replaceState: noop, pushState: noop }, innerWidth: 411, innerHeight: 751,
    getComputedStyle: () => ({ getPropertyValue: () => '' }), performance: { now: () => 0 },
  };
  win.window = win; win.self = win; win.globalThis = win;
  const uiCtx = vm.createContext(win);
  scripts.forEach((src, i) => vm.runInContext(src, uiCtx, { filename: `doomlings-ui#${i}` }));

  const body = get('#sheetBody');
  const hand = vm.runInContext('window.__DOOMLINGS_CARDS__', uiCtx).filter((c) => c.card_type === 'Trait').slice(0, 5)
    .map((c, i) => ({ ...c, uid: 'swipe' + i }));
  uiCtx.__hand = hand;
  vm.runInContext('openCard(__hand[0], { siblings: __hand })', uiCtx);
  const swipe = (dx) => {
    body.fire('touchstart', { touches: [{ clientX: 200, clientY: 300 }] });
    body.fire('touchend', { changedTouches: [{ clientX: 200 + dx, clientY: 300 }] });
  };
  const index = () => vm.runInContext('sheetNav && sheetNav.index', uiCtx);
  for (let k = 0; k < 20; k++) swipe(k % 7 === 6 ? 120 : -120);
  assert.strictEqual((body.listeners.touchend || []).length, 1, 'card viewer keeps adding swipe listeners (#17)');
  assert.strictEqual((body.listeners.touchstart || []).length, 1, 'card viewer keeps adding swipe listeners (#17)');
  assert.strictEqual(index(), 4, 'swiping should land on the last card');
  swipe(120); swipe(120);
  assert.strictEqual(index(), 2, 'swiping right should go back two cards');
  // A plain sheet afterwards must not react to swipes.
  vm.runInContext('openSheet(() => {})', uiCtx);
  assert.strictEqual(body.classList.contains('cd-swipe'), false, 'cd-swipe left on a non-card sheet');
  swipe(-120);
  assert.strictEqual(index(), null, 'a swipe on a later sheet jumped back to a stale card');
  console.log('Doomlings: card viewer swipe keeps one listener and stops after the viewer closes');
}

// ---------------------------------------------------------------------------
// Bots: full games where every seat is a bot (engine/bots.js), mixed levels.
// ---------------------------------------------------------------------------
{
  const botDriver = `
var __botRun = function (cards, seed, levels) {
  resetUids();
  const g = dealGame(cards, { names: levels.map((l, i) => l + i), seed, bots: levels.map(() => true) });
  const lv = (id) => levels[id];
  const pump = () => { let k = 0; while (g.pending) { if (k++ > 500) throw new Error('runaway pending'); const r = g.pending.request; const who = r.playerId != null ? r.playerId : g.activeSeat; answer(g, botAnswer(g, r, who, lv(who))); } };
  const drive = (gen) => { let r = gen.next(), k = 0; while (!r.done) { if (k++ > 500) throw new Error('runaway effect'); const who = r.value.playerId != null ? r.value.playerId : g.activeSeat; r = gen.next(botAnswer(g, r.value, who, lv(who))); } };
  let steps = 0, fails = 0;
  while (g.phase !== 'over') {
    if (steps++ > 4000) throw new Error('bot game did not finish');
    if (g.phase === 'age') { flipAge(g, EFFECTS); pump(); drive(resolveAgeReveal(g, EFFECTS)); if (g.phase === 'worldsEnd') { drive(resolveWorldsEnd(g, EFFECTS)); drive(scoreGame(g, EFFECTS)); } continue; }
    const p = seatOf(g);
    if (g.playsLeft > 0 && !g.stabilizeWaived) {
      const uid = fails < 3 ? botChoosePlay(g, EFFECTS, lv(p.id)) : null;
      if (uid) { playTrait(g, uid, EFFECTS); pump(); if (g.playsLeft > 0) fails++; } else { cantPlay(g); fails = 0; }
      continue;
    }
    fails = 0;
    const t = targetHand(g, p);
    while (p.hand.length < t && drawCard(g, p));
    if (!activeRestrict(topAge(g)).stabilizeOptional) for (const uid of botStabilizeDiscards(g, p, t)) discardFromHand(g, p, uid);
    const r = beginEndTurn(g, EFFECTS); pump();
    if (r.ok === false && !r.request) throw new Error('bot could not end turn');
  }
  return g;
};`;
  vm.runInContext(botDriver, ctx, { filename: 'doomlings-bots' });
  const botRun = vm.runInContext('__botRun', ctx);
  const wins = { easy: 0, normal: 0, hard: 0 };
  const N = +(process.env.DOOM_BOT_GAMES || 40);
  for (let seed = 1; seed <= N; seed++) {
    const n = 2 + (seed % 3);
    const levels = Array.from({ length: n }, (_, i) => ['easy', 'normal', 'hard'][(i + seed) % 3]);
    const g = botRun(cards, seed, levels);
    assert.strictEqual(g.phase, 'over', `bot seed ${seed}: no score`);
    const top = g.scores[0].total;
    for (const s of g.scores) if (s.total === top) wins[levels[s.id]]++;
  }
  console.log(`Doomlings bots: ${N} games, wins by level ${JSON.stringify(wins)}`);
  assert(wins.normal + wins.hard > wins.easy, 'smarter bots should win more');
}

// ---------------------------------------------------------------------------
// Bots don't peek: with the same random seeds, reshuffling only what a bot can't
// see (the trait deck's order and the other players' hands) must never change
// the card it plays.
// ---------------------------------------------------------------------------
{
  const pctx = vm.createContext({ console });
  vm.runInContext(engineSrc + `
var __peek = function (cards, seed, levels) {
  resetUids();
  const g = dealGame(cards, { names: levels.map((l, i) => l + i), seed, bots: levels.map(() => true) });
  const lv = (id) => levels[id];
  const pump = () => { let k = 0; while (g.pending) { if (k++ > 500) throw new Error('runaway pending'); const r = g.pending.request; const who = r.playerId != null ? r.playerId : g.activeSeat; answer(g, botAnswer(g, r, who, lv(who))); } };
  const drive = (gen) => { let r = gen.next(), k = 0; while (!r.done) { if (k++ > 500) throw new Error('runaway effect'); const who = r.value.playerId != null ? r.value.playerId : g.activeSeat; r = gen.next(botAnswer(g, r.value, who, lv(who))); } };
  const out = { checked: 0, changed: 0 };
  let steps = 0, fails = 0;
  while (g.phase !== 'over' && steps++ < 4000) {
    if (g.phase === 'age') { flipAge(g, EFFECTS); pump(); drive(resolveAgeReveal(g, EFFECTS)); if (g.phase === 'worldsEnd') { drive(resolveWorldsEnd(g, EFFECTS)); drive(scoreGame(g, EFFECTS)); } continue; }
    const p = seatOf(g);
    if (g.playsLeft > 0 && !g.stabilizeWaived) {
      let uid = null;
      if (fails < 3) {
        const k = seed * 1000 + steps;
        Math.random = makeRng(k); uid = botChoosePlay(g, EFFECTS, lv(p.id), makeRng(k));
        if (playableCards(g, p, EFFECTS).length > 1) {
          const h = botClone(g), opp = h.players.filter((q) => q.id !== p.id);
          const pool = h.traitDeck.concat(...opp.map((q) => q.hand)), rr = makeRng(k + 7);
          for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rr() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
          for (const q of opp) q.hand = pool.splice(0, q.hand.length);
          h.traitDeck = pool;
          Math.random = makeRng(k); const alt = botChoosePlay(h, EFFECTS, lv(p.id), makeRng(k));
          out.checked++; if (alt !== uid) out.changed++;
        }
      }
      if (uid) { playTrait(g, uid, EFFECTS); pump(); if (g.playsLeft > 0) fails++; } else { cantPlay(g); fails = 0; }
      continue;
    }
    fails = 0;
    const t = targetHand(g, p);
    while (p.hand.length < t && drawCard(g, p));
    if (!activeRestrict(topAge(g)).stabilizeOptional) for (const uid of botStabilizeDiscards(g, p, t)) discardFromHand(g, p, uid);
    const r = beginEndTurn(g, EFFECTS); pump();
    if (r.ok === false && !r.request) throw new Error('bot could not end turn');
  }
  return out;
};`, pctx, { filename: 'doomlings-peek' });
  const peek = vm.runInContext('__peek', pctx);
  let checked = 0, changed = 0;
  for (let seed = 1; seed <= 8; seed++) { const r = peek(cards, seed, ['hard', 'normal', 'hard']); checked += r.checked; changed += r.changed; }
  assert(checked > 50, `too few bot decisions checked (${checked})`);
  assert.strictEqual(changed, 0, `bots changed ${changed} of ${checked} plays when only hidden cards were reshuffled`);
  console.log(`Doomlings bots: ${checked} plays unchanged when hidden cards are reshuffled`);
}

// ---------------------------------------------------------------------------
// The other expansions (Upgrade Pack, Legends of Enderas, Ancient Fates,
// Imaginary Ends, Shadow Puppets, Mokoko Village, Nightflower Island, Castle
// Glass): every card scripted, then fuzzed games per set and with everything in.
// Suppressed cards sit under traits, so they count toward the card total too.
// ---------------------------------------------------------------------------
{
  const EXP = ['upgrade', 'enderas', 'ancientfates', 'imaginary', 'shadow', 'mokoko', 'nightflower', 'castleglass'];
  const coverage = vm.runInContext('coverage', ctx);
  const ageHandler = vm.runInContext('ageHandler', ctx);
  const botRun = vm.runInContext('__botRun', ctx);
  const check = (pool, label, seed, players) => {
    let res;
    try { res = run(pool, seed, players); } catch (e) { e.message = `${label} seed ${seed} (${players}p): ${e.message}`; throw e; }
    const { g, traitCount } = res;
    const under = g.players.reduce((n, p) => n + p.traitPile.reduce((m, c) => m + (c.under || []).length, 0), 0);
    assert.strictEqual(g.phase, 'over', `${label} seed ${seed}: no score`);
    assert.strictEqual(traitCount + under, pool.filter((c) => c.card_type === 'Trait').length, `${label} seed ${seed}: traits lost or duplicated`);
    for (const p of g.players) {
      assert(p.genePool >= 1 && p.genePool <= 8, `${label} seed ${seed}: gene pool out of range`);
      for (const c of p.traitPile) assert(!c.attachedTo || p.traitPile.some((h) => h.uid === c.attachedTo), `${label} seed ${seed}: ${c.name} attached to nothing`);
    }
    for (const sc of g.scores) {
      const b = breakdown(g, sc);
      assert.strictEqual(b.face + b.bonus + b.adjust, sc.total, `${label} seed ${seed}: ${sc.name} sum check`);
      assert(Number.isFinite(sc.total), `${label} seed ${seed}: score is not a number`);
    }
  };
  let total = 0;
  const N = +(process.env.DOOM_EXP_GAMES || 60);
  for (const id of EXP) {
    const pool = cards.concat(allCards.filter((c) => c.set === id));
    assert(pool.length > cards.length, `${id}: no cards in the build`);
    const cov = coverage(pool);
    assert.deepStrictEqual([...cov.missing], [], `${id}: traits with text but no script: ` + cov.missing.join(', '));
    const ageless = pool.filter((c) => c.card_type === 'Age' && !ageHandler(c)).map((c) => c.name);
    assert.deepStrictEqual(ageless, [], `${id}: ages with no handler: ` + ageless.join(', '));
    for (let seed = 1; seed <= N; seed++) check(pool, id, 3000 + seed, 2 + (seed % 5));
    total += cov.total - cards.filter((c) => c.card_type === 'Trait').length;
  }
  const everything = allCards;
  for (let seed = 1; seed <= N * 2; seed++) check(everything, 'all sets', 5000 + seed, 2 + (seed % 5));
  const BN = +(process.env.DOOM_EXP_BOT_GAMES || 12);
  for (let seed = 1; seed <= BN; seed++) {
    const n = 2 + (seed % 4);
    const g = botRun(everything, 6000 + seed, Array.from({ length: n }, (_, i) => ['easy', 'normal', 'hard'][(i + seed) % 3]));
    assert.strictEqual(g.phase, 'over', `all-sets bot seed ${seed}: no score`);
  }
  console.log(`Doomlings expansions: ${total} more traits scripted across ${EXP.length} sets; ${N * EXP.length + N * 2} fuzzed games and ${BN} bot games played to scoring`);
}

// ---------------------------------------------------------------------------
// Overlush: every card scripted, then base + Overlush games played to scoring,
// first with random answers (to shake out every prompt path) and then by bots.
// ---------------------------------------------------------------------------
{
  const pool = cards.concat(overlush);
  const coverage = vm.runInContext('coverage', ctx);
  const ageHandler = vm.runInContext('ageHandler', ctx);
  const cov = coverage(pool);
  assert.deepStrictEqual([...cov.missing], [], 'traits with text but no script: ' + cov.missing.join(', '));
  const ageless = pool.filter((c) => c.card_type === 'Age' && !ageHandler(c)).map((c) => c.name);
  assert.deepStrictEqual(ageless, [], 'ages/catastrophes with no handler: ' + ageless.join(', '));

  const traitTotal = pool.filter((c) => c.card_type === 'Trait').length;
  const N = +(process.env.DOOM_OVERLUSH_GAMES || 300);
  for (let seed = 1; seed <= N; seed++) {
    const players = 2 + (seed % 5);
    let res;
    try { res = run(pool, 1000 + seed, players); } catch (e) { e.message = `Overlush seed ${1000 + seed} (${players}p): ${e.message}`; throw e; }
    const { g, traitCount } = res;
    assert.strictEqual(g.phase, 'over', `Overlush seed ${seed}: game did not reach scoring`);
    assert.strictEqual(traitCount, traitTotal, `Overlush seed ${seed}: traits were lost or duplicated`);
    for (const p of g.players) {
      assert(p.genePool >= 1 && p.genePool <= 8, `Overlush seed ${seed}: gene pool out of range`);
      const doms = p.traitPile.filter((c) => /dominant/i.test(c.subtype));
      // Birth of a Hero lets Heroic in as a third (rulebook p.6).
      const limit = doms.some((c) => c.name === 'HEROIC') ? 3 : 2;
      assert(doms.length <= limit, `Overlush seed ${seed}: ${p.name} has ${doms.length} dominants`);
    }
    for (const sc of g.scores) {
      const b = breakdown(g, sc);
      assert.strictEqual(b.face + b.bonus + b.adjust, sc.total, `Overlush seed ${seed}: ${sc.name} sum check`);
      assert(Number.isFinite(sc.total), `Overlush seed ${seed}: score is not a number`);
    }
  }
  console.log(`Doomlings + Overlush: all ${cov.total} traits scripted; ${N} fuzzed games played to scoring`);

  const botRun = vm.runInContext('__botRun', ctx);
  const BN = +(process.env.DOOM_OVERLUSH_BOT_GAMES || 30);
  for (let seed = 1; seed <= BN; seed++) {
    const n = 2 + (seed % 4);
    const levels = Array.from({ length: n }, (_, i) => ['easy', 'normal', 'hard'][(i + seed) % 3]);
    const g = botRun(pool, 2000 + seed, levels);
    assert.strictEqual(g.phase, 'over', `Overlush bot seed ${seed}: no score`);
  }
  console.log(`Doomlings + Overlush bots: ${BN} games played to scoring`);
}

// ---------------------------------------------------------------------------
// Overlush rule hooks, one scripted situation each.
// ---------------------------------------------------------------------------
{
  const pool = cards.concat(overlush);
  vm.runInContext(`var __scene = function (cards, spec) {
    resetUids();
    const g = dealGame(cards, { names: spec.names || ['A', 'B'], seed: 3 });
    const take = (name) => {
      for (const pile of [g.traitDeck, g.discard, ...g.players.flatMap((p) => [p.hand, p.traitPile])]) {
        const i = pile.findIndex((c) => c.name === name);
        if (i >= 0) return pile.splice(i, 1)[0];
      }
      const proto = cards.find((c) => c.name === name);
      if (!proto) throw new Error('card not found: ' + name);
      return tag(proto);
    };
    g.eras[0].push({ ...cards.find((c) => c.name.toLowerCase() === (spec.age || 'flourish')), uid: 'forced-age' });
    g.phase = 'turn'; g.activeSeat = 0; g.firstSeat = 0; g.playsLeft = 1; g.ageApplied = g.players.map((p) => p.id);
    g.players.forEach((p, i) => {
      p.hand = (spec.hands[i] || []).map(take);
      p.traitPile = (spec.piles[i] || []).map(take);
      p.dominants = p.traitPile.filter(isDominant).length;
    });
    const asked = [];
    const answerWith = spec.answer || ((req) => req.kind === 'reaction' ? req.options[0] : req.kind === 'trait' ? (req.options.find((o) => !o.disabled) || null) : req.kind === 'cards' ? req.options.slice(0, req.count || 0) : req.kind === 'player' ? req.options[0] : true);
    const drive = (r) => { let k = 0; while (r && !r.done) { if (k++ > 200) throw new Error('runaway'); asked.push(r.request); r = answer(g, answerWith(r.request, g)); } return r; };
    const play = (name) => drive(playTrait(g, g.players[g.activeSeat].hand.find((c) => c.name === name).uid, EFFECTS));
    const names = (list) => list.map((c) => c.name).join(',');
    return { g, play, drive, asked, names, A: g.players[0], B: g.players[1] };
  };`, ctx);
  const scene = (spec) => vm.runInContext('__scene', ctx)(pool, spec);

  // Patches: a stolen trait comes straight back.
  {
    const s = scene({ hands: [['SELFISH'], ['PATCHES']], piles: [[], ['FIRE SKIN']] });
    s.play('SELFISH');
    assert.strictEqual(s.names(s.B.traitPile.slice().sort((x, y) => x.name.localeCompare(y.name))), 'FIRE SKIN,PATCHES', 'Patches should return the stolen trait: ' + s.names(s.B.traitPile));
    assert.strictEqual(s.names(s.A.traitPile), 'SELFISH', 'Patches: thief kept the trait');
  }
  // Quills: played into the remover's pile.
  {
    const s = scene({ hands: [['SELFISH'], ['QUILLS']], piles: [[], ['FIRE SKIN']] });
    s.play('SELFISH');
    assert(s.A.traitPile.some((c) => c.name === 'QUILLS'), 'Quills should land in the remover\'s pile');
  }
  // Ironwood: a small green pile can't be stolen from.
  {
    const s = scene({ hands: [['TINY LITTLE MELONS'], []], piles: [[], ['IRONWOOD', 'BARK']] });
    s.play('TINY LITTLE MELONS');
    assert(s.B.traitPile.some((c) => c.name === 'BARK'), 'Ironwood should keep Bark in place');
  }
  // Muse: discarded from hand, it lands in the pile instead.
  {
    const s = scene({ hands: [[], ['MUSE']], piles: [[], []] });
    vm.runInContext('discardFromHand', ctx)(s.g, s.B, s.B.hand[0].uid);
    assert.strictEqual(s.names(s.B.traitPile), 'MUSE', 'Muse should be played when discarded from hand');
    assert.strictEqual(s.B.dominants, 1, 'Muse counts as a dominant');
  }
  // Fabled: pays 4 colours from hand, and Fabled itself ends up in the pile, once.
  {
    const s = scene({ hands: [['FABLED', 'BARK', 'BLUBBER', 'BRAVE', 'DREAMER'], []], piles: [[], []] });
    s.play('FABLED');
    assert.strictEqual(s.names(s.A.traitPile), 'FABLED', 'Fabled should be played');
    assert.strictEqual(s.A.hand.length, 0, 'Fabled should discard 4 cards of different colours: ' + s.names(s.A.hand));
  }
  // Epic fills both dominant slots.
  {
    const s = scene({ hands: [['EPIC', 'HEROIC'], []], piles: [[], []] });
    s.play('EPIC');
    const canPlay = vm.runInContext('canPlayCard', ctx);
    assert.strictEqual(s.A.dominants, 2, 'Epic should count as two dominants');
    assert(!canPlay(s.g, s.A, s.A.hand[0], vm.runInContext('EFFECTS', ctx)), 'no third dominant after Epic');
  }
  // Cheek Pouches: draw 2, end the turn without stabilizing.
  {
    const s = scene({ hands: [['CHEEK POUCHES'], []], piles: [[], []] });
    s.A.genePool = 8;
    s.play('CHEEK POUCHES');
    const before = s.A.hand.length;
    s.drive(vm.runInContext('beginEndTurn', ctx)(s.g, vm.runInContext('EFFECTS', ctx)));
    assert.strictEqual(before, 2, 'Cheek Pouches draws 2');
    assert.strictEqual(s.A.hand.length, 2, 'Cheek Pouches: the hand was stabilized anyway');
    assert.strictEqual(s.g.activeSeat, 1, 'Cheek Pouches: the turn should end');
  }
  // Procrastination: the last player's turn ends, the holder takes another turn.
  {
    const s = scene({ hands: [['BARK'], ['PROCRASTINATION', 'BLUBBER']], piles: [[], []] });
    s.g.activeSeat = 1; s.B.genePool = 1;
    s.drive(vm.runInContext('playTrait', ctx)(s.g, s.B.hand.find((c) => c.name === 'BLUBBER').uid, vm.runInContext('EFFECTS', ctx)));
    s.drive(vm.runInContext('beginEndTurn', ctx)(s.g, vm.runInContext('EFFECTS', ctx)));
    assert.strictEqual(s.g.phase, 'turn', 'Procrastination: the round should not end yet');
    assert.strictEqual(s.g.activeSeat, 1, 'Procrastination: the holder takes another turn');
    assert(s.B.traitPile.some((c) => c.name === 'PROCRASTINATION'), 'Procrastination should be in the pile');
  }
  console.log('Doomlings + Overlush: Patches, Quills, Ironwood, Muse, Fabled, Epic, Cheek Pouches and Procrastination behave');
}

// ---------------------------------------------------------------------------
// #45: with expansions on, their ages and catastrophes are dealt first and the
// base game only fills the gaps. Base-only deals are unchanged.
// ---------------------------------------------------------------------------
{
  const deal = vm.runInContext('(pool, seed, variantKey) => { resetUids(); return dealGame(pool, { names: ["A", "B", "C"], seed, variantKey }); }', ctx);
  const isCat = (c) => /catastrophe/i.test(c.subtype);
  const isAgeCard = (c) => c.card_type === 'Age' && !isCat(c) && c.name.toLowerCase() !== 'the birth of life';
  const cg = cards.concat(allCards.filter((c) => c.set === 'castleglass'));
  const cgNames = ['CASTLE GLASS', 'MAGIC HOUR', 'STILL WATER'];
  for (let seed = 1; seed <= 50; seed++) {
    const g = deal(cg, seed, '3x3');
    const names = g.ageDeck.map((c) => c.name);
    for (const n of cgNames) assert(names.includes(n), `#45 seed ${seed}: ${n} was not dealt`);
    assert.strictEqual(g.ageDeck.filter((c) => c.set === 'base' && isAgeCard(c)).length, 7, `#45 seed ${seed}: base ages fill the other 7 slots`);
    assert.strictEqual(g.ageDeck.filter((c) => c.set === 'base' && isCat(c)).length, 2, `#45 seed ${seed}: base catastrophes fill the other 2`);
    assert.strictEqual(g.ageDeck[0].name.toLowerCase(), 'the birth of life', `#45 seed ${seed}: Birth of Life on top`);
  }
  // 4 eras of 3: still one catastrophe per era.
  for (let seed = 1; seed <= 20; seed++) {
    const g = deal(cg, seed, '4x3');
    const piles = [];
    for (let e = 0; e < 4; e++) piles.push(g.ageDeck.slice(1 + e * 4, 1 + (e + 1) * 4));
    for (const p of piles) assert.strictEqual(p.filter(isCat).length, 1, `#45 4x3 seed ${seed}: one catastrophe per era`);
    assert.strictEqual(g.ageDeck.filter((c) => c.set === 'castleglass').length, 3, `#45 4x3 seed ${seed}: all Castle Glass dealt`);
    assert.strictEqual(g.ageDeck.length, 1 + 4 * 4, `#45 4x3 seed ${seed}: deck size`);
  }
  // Overlush + Castle Glass have more than enough: no base ages or catastrophes at all.
  const big = cg.concat(overlush);
  for (let seed = 1; seed <= 20; seed++) {
    const g = deal(big, seed, '3x3');
    assert.strictEqual(g.ageDeck.filter((c) => c.set === 'base' && (isAgeCard(c) || isCat(c))).length, 0, `#45 seed ${seed}: base ages dealt with plenty of expansion ages`);
    assert.strictEqual(g.ageDeck.length, 13, `#45 seed ${seed}: deck size`);
  }
  console.log('Doomlings #45: expansion ages and catastrophes are dealt first');
}

// ---------------------------------------------------------------------------
// #46: class counts (Fish/Coral/Shell…) and expansion scoring coverage.
// ---------------------------------------------------------------------------
{
  const tagIt = vm.runInContext('(c) => tag(c)', ctx);
  const classTally = vm.runInContext('classTally', ctx);
  const tallyText = vm.runInContext('tallyText', ctx);
  const EFFECTS = vm.runInContext('EFFECTS', ctx);
  const keyOf = vm.runInContext('keyOf', ctx);
  const cgCards = allCards.filter((c) => c.set === 'castleglass' && c.card_type === 'Trait');
  const ofClass = (cls) => cgCards.filter((c) => c.collection.split('|').map((x) => x.trim()).includes(cls));
  const [f1, f2] = ofClass('Fish'), [coral] = ofClass('Coral'), [shell] = ofClass('Shell');
  const host = tagIt(f1);
  host.under = [tagIt(shell)];                 // suppressed: not a trait, no class
  const p = { traitPile: [host, tagIt(f2), tagIt(coral)] };
  assert.deepStrictEqual([...classTally(p).map((x) => `${x.label} ${x.n}`)], ['Fish 2', 'Coral 1'], '#46 class tally');
  assert.strictEqual(tallyText({ traitPile: cards.slice(0, 5).map(tagIt) }), '', '#46 base traits have no class');

  // Mucous Coating: +3 with a Coral in your pile, 0 without.
  const mucous = tagIt(cgCards.find((c) => c.name === 'MUCOUS COATING'));
  const scoreOf = vm.runInContext(`(me, card) => { const g = { players: [me], log: [] }; const gen = EFFECTS[keyOf(card)].score(makeCtx(g, me, card, EFFECTS)); let r = gen.next(); while (!r.done) r = gen.next(); return r.value; }`, ctx);
  const me = (pile) => ({ id: 0, name: 'A', hand: [], traitPile: pile, genePool: 5, flags: {} });
  assert.strictEqual(scoreOf(me([mucous, tagIt(coral)]), mucous), 3, '#46 Mucous Coating with a Coral');
  assert.strictEqual(scoreOf(me([mucous, tagIt(f2)]), mucous), 0, '#46 Mucous Coating without a Coral');

  // Every expansion Drop of Life / World's End trait has scoring wired up.
  const scored = (h) => h && (h.score || h.scoreOthers || h.worldsEnd || h.onWorldsEnd || h.hostMod);
  const unscored = allCards.filter((c) => c.set !== 'base' && c.card_type === 'Trait' && /drop of life|world's end/i.test(c.subtype))
    .filter((c) => !scored(EFFECTS[keyOf(c)])).map((c) => `${c.name} (${c.set})`);
  assert.deepStrictEqual(unscored, [], '#46 expansion Drop of Life / World\'s End traits with no scoring: ' + unscored.join(', '));
  console.log('Doomlings #46: class tally, Mucous Coating and expansion scoring coverage');
}

// ---------------------------------------------------------------------------
// #47: Age of the Last Dragons asks "discard the cards you drew, or the rest of
// your hand?" — each option must carry those cards so the prompt can show them,
// and the answer must discard exactly that group.
// ---------------------------------------------------------------------------
{
  const pool = cards.concat(allCards.filter((c) => c.set === 'enderas'));
  assert(pool.some((c) => c.name.toLowerCase() === 'age of the last dragons'), '#47: Age of the Last Dragons missing from Legends of Enderas');
  const lastDragons = vm.runInContext(`(function (pool, answerWith, handSize) {
    resetUids();
    const g = dealGame(pool, { names: ['A', 'B'], seed: 47 });
    const me = g.players[0];
    while (me.hand.length > handSize) g.discard.unshift(me.hand.pop());
    const before = me.hand.map((c) => c.uid);
    const age = { ...pool.find((c) => c.name.toLowerCase() === 'age of the last dragons'), uid: 'forced-age' };
    const gen = ageHandler(age).each(makeCtx(g, me, age, EFFECTS));
    let r = gen.next(), req = null;
    while (!r.done) { if (r.value && r.value.kind === 'choose') req = r.value; r = gen.next(r.value && r.value.kind === 'choose' ? r.value.options.find((o) => o.uid === answerWith) : undefined); }
    return { req: JSON.parse(JSON.stringify(req)), before, hand: me.hand.map((c) => c.uid) };
  })`, ctx);
  for (const [answer, handSize] of [['new', 5], ['old', 5], ['old', 0]]) {
    const { req, before, hand } = JSON.parse(JSON.stringify(lastDragons(pool, answer, handSize)));
    assert(req, '#47: no choose prompt');
    const opt = (u) => req.options.find((o) => o.uid === u);
    assert.strictEqual(opt('new').cards.length, 3, '#47: the 3 drawn cards are passed with the option');
    assert.deepStrictEqual(opt('old').cards, before, '#47: the rest of the hand is passed with the option');
    assert(!opt('new').cards.some((u) => before.includes(u)), '#47: drawn cards are not the old hand');
    assert.strictEqual(opt('new').name, 'The 3 you drew');
    const kept = answer === 'new' ? before : opt('new').cards;
    assert.deepStrictEqual(hand.slice().sort(), kept.slice().sort(), `#47: answering "${answer}" discarded the wrong cards`);
  }
  console.log('Doomlings #47: Age of the Last Dragons shows both groups and discards the chosen one');
}

// #52: Gene Pool only changes through cards. There is no manual +/- in the UI, so every
// age/catastrophe that prints "+N/-N Gene Pool" must apply it in the engine.
{
  assert(!/data-gp=/.test(html), 'Gene Pool must not have a manual +/- control (#52)');
  const ageHandler = vm.runInContext('ageHandler', ctx);
  const SPECIAL = new Set(['moonpocalypse']);   // applies its own floored change in each()
  let checked = 0;
  for (const c of allCards) {
    if (c.card_type !== 'Age') continue;
    const m = /^\s*([+-]\d+)\s*Gene Pool/i.exec(c.effect || '');
    const h = ageHandler(c), key = c.key || c.name.toLowerCase();
    if (m && SPECIAL.has(key)) { assert(h && h.each, `${c.name}: handler missing`); checked++; continue; }
    const got = h && typeof h.gp === 'number' ? h.gp : 0;
    assert.strictEqual(got, m ? +m[1] : 0, `${c.name} (${c.set}): printed Gene Pool change not applied`);
    if (m) checked++;
  }
  assert(checked > 40, `only ${checked} gene-pool ages checked`);
  console.log(`Doomlings: ${checked} age/catastrophe Gene Pool changes applied by the engine; no manual control`);
}

// ---------------------------------------------------------------------------
// #56: Castle Glass class bonus. With 2+ Fish (or Corals, or Shells) in a pile,
// each scores its tier: Regular +1, Curious +2, Exotic +3. One Fish scores nothing.
// ---------------------------------------------------------------------------
{
  const tagIt = vm.runInContext('(c) => tag(c)', ctx);
  const CLASS_TIER = vm.runInContext('CLASS_TIER', ctx);
  const classBonusLines = vm.runInContext('classBonusLines', ctx);
  const cg = allCards.filter((c) => c.set === 'castleglass' && c.card_type === 'Trait');
  const byName = (n) => tagIt(cg.find((c) => c.name === n));
  // Every tier entry is a real Castle Glass Fish/Coral/Shell; 3 Curious + 3 Exotic Fish, 3 + 2 of each for Coral and Shell.
  const classOf = (n) => { const c = cg.find((x) => x.name.toLowerCase() === n); assert(c, `#56: ${n} is not a Castle Glass trait`); return c.collection.split('|')[0].trim(); };
  const tally = {};
  for (const [n, t] of Object.entries(CLASS_TIER)) { const k = classOf(n) + t; tally[k] = (tally[k] || 0) + 1; }
  assert.deepStrictEqual(tally, { Fish2: 3, Fish3: 3, Coral2: 3, Coral3: 2, Shell2: 3, Shell3: 2 }, '#56 tier table');

  const lines = (pile) => JSON.parse(JSON.stringify(classBonusLines({ traitPile: pile }).map((l) => [l.cls, l.amount])));
  assert.deepStrictEqual(lines([byName('APOSEMATIC')]), [], '#56: one Fish gets no bonus');
  // Regular + Curious + Exotic Fish = 1 + 2 + 3
  assert.deepStrictEqual(lines([byName('APOSEMATIC'), byName('SPINY FINS'), byName('OPULENT')]), [['fish', 6]], '#56: Fish tiers');
  assert.deepStrictEqual(lines([byName('BANAL'), byName('COPPER BAND'), byName('KEYSTONE'), byName('TABULAR'), byName('PEARL')]),
    [['fish', 2], ['coral', 6]], '#56: Fish + Coral, lone Shell ignored');

  // Through the real final scoring: the bonus is in the total and gets its own section.
  const r = vm.runInContext(`(() => {
    resetUids();
    const cg = CARDS_ALL.filter((c) => c.set === 'castleglass');
    const g = dealGame(cg.concat(CARDS_ALL.filter((c) => c.set === 'base')), { names: ['A', 'B'], seed: 56 });
    const t = (n) => tag(cg.find((c) => c.name === n));
    g.players[0].traitPile = [t('BANAL'), t('BUTTERY FINS'), t('SPIRAL DOME')];   // Fish 1+3, lone Shell
    g.players[1].traitPile = [t('GLOSSY')];
    const gen = scoreGame(g, EFFECTS); let x = gen.next(); while (!x.done) x = gen.next((x.value.options || [])[0]);
    const a = g.scores.find((s) => s.name === 'A');
    return { total: a.total, face: a.face, sections: scoreBreakdown(g, a).sections.map((s) => s.title) };
  })()`, Object.assign(ctx, { CARDS_ALL: allCards }));
  assert.strictEqual(r.total, r.face + 4, '#56: 2 Fish (Regular + Exotic) add +4 to the total');
  assert.ok(r.sections.includes('Class bonuses'), '#56: class bonus has its own section');
  console.log('Doomlings #56: Castle Glass class bonuses (2+ Fish/Coral/Shell score +1/+2/+3 each)');
}

// Regression (#62): Optimistic Nihilism — "All players discard 1 trait from their
// trait pile". Each player picks their OWN discard; the player who played it must
// not choose for everyone else.
{
  let r = vm.runInContext(`(() => {
    resetUids();
    const g = dealGame(CARDS_ALL.filter((c) => c.set === 'base'), { names: ['A', 'B', 'C'], seed: 62 });
    const take = (name) => {
      for (const pile of [g.traitDeck, g.discard, ...g.players.map((p) => p.hand)]) {
        const i = pile.findIndex((c) => c.name === name);
        if (i >= 0) return pile.splice(i, 1)[0];
      }
      throw new Error('card not found: ' + name);
    };
    g.eras[0].push({ ...CARDS_ALL.find((c) => c.name.toLowerCase() === 'flourish'), uid: 'forced-age' });
    g.phase = 'turn'; g.activeSeat = 0; g.playsLeft = 1;
    const filler = ['ADORABLE', 'APPEALING', 'BARK', 'BIG EARS', 'BLUBBER', 'FLATULENCE', 'FUSED', 'MIGRATORY', 'QUICK'];
    g.players.forEach((p, i) => { p.hand = []; p.traitPile = filler.slice(i * 3, i * 3 + 3).map(take); });
    const a = g.players[0];
    a.hand = [take('OPTIMISTIC NIHILISM')];
    const asked = [];
    let res = playTrait(g, a.hand[0].uid, EFFECTS);
    while (!res.done) {
      const q = res.request; asked.push(q);
      const ok = (q.options || []).filter((o) => !o.disabled);
      res = answer(g, q.kind === 'trait' ? ok[0] : q.kind === 'reaction' ? null : (q.options || [])[0]);
    }
    return {
      discards: asked.filter((q) => q.kind === 'trait').map((q) => ({ asked: q.playerId, owners: [...new Set(q.options.map((o) => o.playerId))] })),
      piles: g.players.map((p) => p.traitPile.length),
      ids: g.players.map((p) => p.id),
    };
  })()`, Object.assign(ctx, { CARDS_ALL: allCards }));
  r = JSON.parse(JSON.stringify(r));   // out of the vm realm, so deepStrictEqual compares plain arrays
  assert.strictEqual(r.discards.length, 3, '#62: one discard prompt per player');
  for (const d of r.discards) assert.deepStrictEqual(d.owners, [d.asked], '#62: each player is asked to discard from their own pile');
  assert.deepStrictEqual(r.discards.map((d) => d.asked).sort(), r.ids.slice().sort(), '#62: every player chooses for themselves');
  assert.deepStrictEqual(r.piles, [3, 2, 2], '#62: everyone discarded 1 (A also gained Optimistic Nihilism)');
  console.log('Doomlings #62: Optimistic Nihilism lets each player pick their own discard');
}
