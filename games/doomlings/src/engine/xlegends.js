/**
 * Doomlings — Dinolings, Mythlings and Techlings.
 *
 * Three printings: the Upgrade Pack (names end in "(2)"), Legends of Enderas,
 * and Ancient Fates (which reworks most of the Upgrade Pack). Where two
 * printings say the same thing they share a handler; where the wording moved
 * the handler follows each card's own text.
 *
 *   Techlings  attach (see xshared.js)
 *   Mythlings  spells: Play When cards that fire when discarded from hand, or
 *              are cast by discarding them
 *   Dinolings  big requirements that eat your own pile, and the discard pile
 */

const isDino = (c) => hasClass(c, "Dinoling");
const isMyth = (c) => hasClass(c, "Mythling");
const isTech = (c) => hasClass(c, "Techling");
const ownPileHas = (ctx) => ctx.me.traitPile.some((c) => c.uid === ctx.card.uid);
const removable = (p, test = () => true) => p.traitPile.filter((c) => !isLocked(p, c, "discard") && test(c));
const discardCount = (g, test) => g.discard.filter(test).length;
const highestGP = (g) => Math.max(...g.players.map((p) => p.genePool));

/** Requirement: discard N traits matching `test` from your pile. */
const reqDiscardTraits = (n, test, label) => ({
  canPlay: (g, p, c) => removable(p, (x) => x.uid !== c.uid && test(x)).length >= n,
  *cost(ctx) {
    for (let k = 0; k < n; k++) if (!(yield* discardOwnTrait(ctx, ctx.me, test, `${label} (${k + 1} of ${n})`))) return false;
    return true;
  },
});
/** Requirement: discard traits from your pile totalling at least `total` face value. */
const reqDiscardTotal = (total, label) => ({
  canPlay: (g, p, c) => removable(p, (x) => x.uid !== c.uid && faceValue(x) > 0).reduce((n, x) => n + faceValue(x), 0) >= total,
  *cost(ctx) { const { sum } = yield* discardTotalFromPile(ctx, total, label); return sum >= total; },
});
/** Discard a whole hand, then (on your turn) skip stabilizing. */
function discardHandNoStab(ctx) {
  for (const c of ctx.me.hand.slice()) discardFromHand(ctx.g, ctx.me, c.uid);
  if (myTurn(ctx)) ctx.g.noStabilizeFor = ctx.me.id;
}
/** Discard every trait matching `test` from your own pile (excluding this card). */
function* discardAllOwn(ctx, test) {
  for (const c of ctx.me.traitPile.filter((x) => x.uid !== ctx.card.uid && test(x))) yield* ctx.discardTrait(ctx.me, c.uid);
}
/** Draw N, choose a colour first, keep one of it, the rest go `where`. */
function* drawKeepOne(ctx, n, where) {
  const col = yield* askColour(ctx, `${ctx.card.name} — choose a colour to keep 1 of`, { colourless: true });
  const drawn = ctx.draw(n);
  const ok = drawn.filter((c) => hasColour(c, col));
  const [keep] = yield* chooseCards(ctx, ctx.me, ok, { prompt: `${ctx.card.name} — keep which ${col.toLowerCase()} card?`, count: 1 });
  for (const c of drawn) {
    if (keep && c.uid === keep.uid) continue;
    const i = ctx.me.hand.findIndex((x) => x.uid === c.uid);
    if (i < 0) continue;
    if (where === "bottom") ctx.g.traitDeck.push(ctx.me.hand.splice(i, 1)[0]);
    else discardFromHand(ctx.g, ctx.me, c.uid);
  }
}
/** Elongated Neck / Vigilance: run the action printed on a card in hand. */
function* actionFromHand(ctx, list, prompt) {
  const ok = list.filter(hasAction);
  if (!ok.length) { ctx.say(`${ctx.card.name}: no action to play.`); return null; }
  const [c] = yield* chooseCards(ctx, ctx.me, ok, { prompt, count: 1 });
  if (c) yield* runActionOf(ctx, c);
  return c;
}
/** Steal, then run the stolen trait's action (Binary, Sensitive). */
function* stealAndAct(ctx, filter, prompt) {
  const c = yield* stealWhere(ctx, filter, prompt);
  if (c && hasAction(c)) yield* runActionOf(ctx, c);
}
/** "Opponents stabilize to your Gene Pool." */
function* oppsStabilizeToMine(ctx) { for (const o of ctx.opponents()) yield* stabilizeToN(ctx, o, ctx.me.genePool); }
/** Choose an attachment already in your pile and move it to another host. */
function* moveAttachment(ctx, { anyPile = true } = {}) {
  const atts = ctx.me.traitPile.filter((c) => c.attachedTo && c.uid !== ctx.card.uid);
  if (!atts.length) { ctx.say(`${ctx.card.name}: no attachment to move.`); return; }
  const [att] = yield* chooseCards(ctx, ctx.me, atts, { prompt: `${ctx.card.name} — move which attachment?`, count: 0, max: 1, optional: true, from: "pile" });
  if (!att) return;
  const was = detach(ctx.g, ctx.me, att);
  const hit = yield* attachCard(ctx, att, { anyPile, ask: true, filter: (c) => !was || c.uid !== was.uid });
  if (!hit && was) { att.attachedTo = was.uid; const h = EFFECTS[keyOf(att)] || {}; if (h.hostMod) setMod(was, att.uid, h.hostMod(was, att)); }
}
/** Spell cast at the start of your own turn by discarding it from hand. */
const startOfTurnSpell = (label, effect) => ({
  ability: {
    from: "hand", ownTurn: true, label,
    eligible: (g, p) => !(g.turnPlays || []).length && g.playsLeft > 0 && !g.pending,
    *use(ctx) { if (discardFromHand(ctx.g, ctx.me, ctx.card.uid)) yield* effect(ctx); },
  },
});
/** Spell: "If X is discarded from hand …". */
const onDiscardedFromHand = (effect) => ({ *onHandDiscard(ctx, ev) { yield* effect(ctx, ev); } });
/** Reactive helpers. */
const whenOppPlaysAction = (extra = {}) => ({ window: "traitPlayed", eligible: (g, h, ev) => Boolean(ev.actor) && ev.actor.id !== h.id && ev.isAction, ...extra });
const afterMyStabilize = (extra = {}) => ({ window: "afterStabilize", eligible: (g, h, ev) => Boolean(ev.actor) && ev.actor.id === h.id, ...extra });

/* ---------------- the cards ---------------- */
const L = {
  /* ===== Dinolings ===== */
  "bony plates (2)": {
    *onPlay(ctx) {
      const drawn = ctx.draw(3);
      if (!ownPileHas(ctx) || !(yield* askYes(ctx, "Bony Plates — discard Bony Plates to play 1 of the drawn cards?"))) return;
      if (!(yield* ctx.discardTrait(ctx.me, ctx.card.uid))) return;
      const played = yield* mayPlay(ctx, drawn, { label: "Bony Plates — play one", required: true });
      for (const c of drawn) if (inHand(ctx.me, c.uid) && (!played || c.uid !== played.uid)) discardFromHand(ctx.g, ctx.me, c.uid);
    },
  },
  "bony plates": {
    *onPlay(ctx) {
      const drawn = ctx.draw(3);
      if (!ownPileHas(ctx) || !(yield* askYes(ctx, "Bony Plates — discard Bony Plates to play 1 of the drawn cards?"))) return;
      if (yield* ctx.discardTrait(ctx.me, ctx.card.uid)) yield* mayPlay(ctx, drawn, { label: "Bony Plates — play one", required: true });
    },
  },
  "dermal armor": { *onPlay(ctx) { yield* discardOwnTrait(ctx, ctx.me, () => true, "Dermal Armor — discard 1 from your pile?", true); } },
  "egg predation": { *onPlay(ctx) { yield* stealWhere(ctx, isDino, "Egg Predation — steal a Dinoling"); } },
  "elongated neck": { *onPlay(ctx) { yield* actionFromHand(ctx, ctx.me.hand.slice(), "Elongated Neck — play the action of which card in your hand?"); } },
  "protofeathers": {
    *onPlay(ctx) { for (let k = 0; k < 2; k++) if (!(yield* mayPlay(ctx, ctx.me.hand.slice(), { ignoreAction: true, label: `Protofeathers — play a trait (${k + 1} of 2, action ignored)` }))) break; },
  },
  "pterosaur wings": { *onPlay(ctx) { yield* playFromDiscardChoice(ctx, ctx.g.discard.filter(isEffectless), { prompt: "Pterosaur Wings — play an effectless trait from the discard pile?" }); } },
  "pycnofibers (2)": {
    *onPlay(ctx) {
      const [c] = ctx.draw(1);
      if (!c) return;
      if (isDominant(c)) { discardFromHand(ctx.g, ctx.me, c.uid); ctx.say(`Pycnofibers drew ${c.name}, a dominant — discarded.`); return; }
      if (canPlayCard(ctx.g, ctx.me, c, EFFECTS)) yield* ctx.playNow(c.uid, { ignoreAction: true });
    },
  },
  "pycnofibers": { *onPlay(ctx) { yield* drawAndMayPlay(ctx, 1); } },
  "thagomizer": { *onPlay(ctx) { for (const p of ctx.playersInOrder()) yield* discardFromOwnHand(ctx, p, 2); } },
  "carnosaur jaw": reqDiscardTraits(2, (c) => hasColour(c, "Red"), "Carnosaur Jaw — discard a red trait"),
  "cranial crest (2)": { *score(ctx) { return Math.floor(discardCount(ctx.g, isNegative) / 3); } },
  "cranial crest": { *score(ctx) { return discardCount(ctx.g, isNegative); } },
  "serrated teeth": { *score(ctx) { return discardCount(ctx.g, isDominant); } },
  "tiny arms": { *score(ctx) { return discardCount(ctx.g, isDino); } },
  "fronds": { ...reqDiscardTraits(1, () => true, "Fronds — discard a trait from your pile"), ...genePool(+2) },
  "terror beak": {
    canPlay: (g, p, c) => p.hand.some((x) => x.uid !== c.uid && hasColour(x, "Green")) || removable(p, (x) => hasColour(x, "Green")).length > 0,
    *cost(ctx) {
      const inHandG = ctx.me.hand.filter((x) => x.uid !== ctx.card.uid && hasColour(x, "Green"));
      const inPile = removable(ctx.me, (x) => hasColour(x, "Green"));
      const where = inHandG.length && inPile.length
        ? yield* askChoice(ctx, "Terror Beak — discard a green from…", [{ uid: "h", name: "Your hand" }, { uid: "p", name: "Your trait pile" }])
        : (inHandG.length ? "h" : "p");
      if (where === "h") { const [c] = yield* chooseCards(ctx, ctx.me, inHandG, { prompt: "Terror Beak — discard a green card", count: 1 }); return Boolean(c && discardFromHand(ctx.g, ctx.me, c.uid)); }
      return Boolean(yield* discardOwnTrait(ctx, ctx.me, (x) => hasColour(x, "Green"), "Terror Beak — discard a green trait"));
    },
  },
  // Enderas
  "carnivore": { *onPlay(ctx) { yield* discardAllOwn(ctx, isDino); } },
  "insatiable": { *onPlay(ctx) { yield* discardAllOwn(ctx, isDino); } },
  "destructive": {
    *onPlay(ctx) {
      yield* discardBlind(ctx, ctx.me, ctx.me, 2, "Destructive — discard 2 at random");
      for (const o of ctx.opponents()) discardWhere(ctx.g, o, (c) => isEffectless(c) && canDiscardFromHand(c));
    },
  },
  "dinowrangler": { *onPlay(ctx) { yield* playFromDiscardChoice(ctx, ctx.g.discard.filter(isDino), { prompt: "Dinowrangler — play a Dinoling from the discard pile?" }); } },
  "majestic": {
    *onPlay(ctx) { for (const c of ctx.me.hand.filter(isEffectless)) if (inHand(ctx.me, c.uid) && canPlayCard(ctx.g, ctx.me, c, EFFECTS)) yield* ctx.playNow(c.uid); },
  },
  "terrifying": {
    *onPlay(ctx) {
      for (const c of ctx.me.hand.slice()) discardFromHand(ctx.g, ctx.me, c.uid);
      for (const o of ctx.opponents()) yield* discardOwnTrait(makeCtx(ctx.g, o, ctx.card, EFFECTS), o, isDino, "Terrifying — discard a Dinoling from your pile");
    },
  },
  "venomous projection": {
    *onPlay(ctx) {
      const negs = ctx.g.discard.filter((c) => isTrait(c) && isNegative(c));
      if (!negs.length) return;
      const [c] = yield* chooseCards(ctx, ctx.me, negs, { prompt: "Venomous Projection — move which negative trait?", count: 1, from: "discard" });
      const opp = c && (yield* pickOpponent(ctx, "Venomous Projection — into whose pile?"));
      if (!opp) return;
      ctx.g.discard.splice(ctx.g.discard.indexOf(c), 1);
      if (isDominant(c) && opp.dominants >= domLimit(opp)) { ctx.g.discard.unshift(c); return; }
      placeInPile(ctx.g, opp, c);
      ctx.say(`${c.name} landed in ${opp.name}'s pile.`);
    },
  },
  "lumbering": { ...genePool(+1), *onPlay(ctx) { yield* genePool(+1).onPlay(ctx); yield* oppsStabilizeToMine(ctx); } },
  "rumbler": { ...genePool(-2), *onPlay(ctx) { yield* genePool(-2).onPlay(ctx); yield* oppsStabilizeToMine(ctx); } },
  "gentle": {
    canPlay: (g, p, c) => removable(p, (x) => x.uid !== c.uid && faceValue(x) >= 2).length > 0,
    *cost(ctx) { const c = yield* discardOwnTrait(ctx, ctx.me, (x) => faceValue(x) >= 2, "Gentle — discard a face value 2 or higher"); ctx.card.gentleV = c ? faceValue(c) : 0; return Boolean(c); },
    *onPlay(ctx) {
      const v = ctx.card.gentleV || 0;
      for (const o of ctx.opponents()) yield* discardOwnTrait(makeCtx(ctx.g, o, ctx.card, EFFECTS), o, (c) => faceValue(c) > v, `Gentle — discard a trait worth more than ${v}`);
    },
  },
  "titanic": reqDiscardTotal(5, "Titanic — discard traits worth 5 or more"),
  "hollow bones": {
    ...reqDiscardTraits(1, isPositive, "Hollow Bones — discard a positive trait"),
    worldsEnd: true,
    *onWorldsEnd(ctx) {
      const col = yield* askColour(ctx, "Hollow Bones — opponents discard 2 traits of which colour?", { colourless: true });
      for (const o of ctx.opponents()) {
        const oc = makeCtx(ctx.g, o, ctx.card, EFFECTS);
        for (let k = 0; k < 2; k++) if (!(yield* discardOwnTrait(oc, o, (c) => hasColour(c, col), `Hollow Bones — discard a ${col.toLowerCase()} trait`))) break;
      }
    },
  },
  "imprinting": { *score(ctx) { return ctx.g.discard[0] ? faceValue(ctx.g.discard[0]) : 0; } },
  "kidney (10)": valueByPrefix("kidney", false), "kidney (11)": valueByPrefix("kidney", false), "kidney (12)": valueByPrefix("kidney", false),
  "swarm (8)": valueByPrefix("swarm", true), "swarm (9)": valueByPrefix("swarm", true), "swarm (10)": valueByPrefix("swarm", true),
  "colossal": reqDiscardTraits(1, (c) => faceValue(c) >= 5, "Colossal — discard a face value 5 or higher"),
  "herbivore": {
    reactive: afterMyStabilize({ eligible: (g, h, ev) => Boolean(ev.actor) && ev.actor.id === h.id && g.discard[0] && hasColour(g.discard[0], "Green"), *respond(ctx) { ctx.draw(1); } }),
  },
  "roughrider": { reactive: { window: "traitPlayed", eligible: (g, h, ev) => Boolean(ev.actor) && ev.actor.id === h.id && isDino(ev.card) } },
  "mesopredator": reqDiscardTraits(1, () => true, "Mesopredator — discard a trait from your pile"),
  "ovivore": reqDiscardTraits(1, (c) => faceValue(c) >= 1, "Ovivore — discard a face value 1 or higher"),
  "misty": {
    canPlay: (g, p, c) => p.hand.some((x) => x.uid !== c.uid && isEffectless(x) && canDiscardFromHand(x)),
    *cost(ctx) {
      const [c] = yield* chooseCards(ctx, ctx.me, ctx.me.hand.filter((x) => x.uid !== ctx.card.uid && isEffectless(x)), { prompt: "Misty — discard an effectless card", count: 1 });
      return Boolean(c && discardFromHand(ctx.g, ctx.me, c.uid));
    },
    *onPlay(ctx) { if (myTurn(ctx)) ctx.g.noStabilizeFor = ctx.me.id; },
  },
  "stompy": {
    canPlay: (g, p, c) => p.hand.filter((x) => x.uid !== c.uid && faceValue(x) > 0 && canDiscardFromHand(x)).reduce((n, x) => n + faceValue(x), 0) >= 5,
    *cost(ctx) {
      let sum = 0;
      while (sum < 5) {
        const ok = ctx.me.hand.filter((x) => x.uid !== ctx.card.uid && canDiscardFromHand(x));
        const [c] = yield* chooseCards(ctx, ctx.me, ok, { prompt: `Stompy — discard cards worth 5 or more (${sum}/5)`, count: 1 });
        if (!c || !discardFromHand(ctx.g, ctx.me, c.uid)) return false;
        sum += faceValue(c);
      }
      return true;
    },
    *onPlay(ctx) { if (myTurn(ctx)) ctx.g.noStabilizeFor = ctx.me.id; },
  },
  "plastron": {
    worldsEnd: true,
    *onWorldsEnd(ctx) {
      for (const k of yield* orChoice(ctx, "Plastron", "Discard 1 from your trait pile", "Play the top of the discard pile")) {
        if (k === "a") yield* discardOwnTrait(ctx, ctx.me, () => true, "Plastron — discard 1 from your pile", true);
        else if (ctx.g.discard[0]) yield* playFromDiscardCard(ctx, ctx.g.discard[0], { ignoreAction: true });
      }
    },
  },
  // Ancient Fates
  "binocular vision": {
    *onPlay(ctx) {
      const shown = [];
      for (const o of ctx.opponents()) {
        const dinos = o.hand.filter(isDino);
        if (!dinos.length) continue;
        const [c] = yield* chooseCards(ctx, o, dinos, { prompt: `Binocular Vision — reveal a Dinoling to ${ctx.me.name}`, count: 1 });
        if (c) shown.push({ o, c });
      }
      if (!shown.length) { ctx.say("Binocular Vision: nobody had a Dinoling."); return; }
      const [pick] = yield* chooseCards(ctx, ctx.me, shown.map((x) => x.c), { prompt: "Binocular Vision — steal which?", count: 1, from: "reveal" });
      const hit = shown.find((x) => pick && x.c.uid === pick.uid) || shown[0];
      takeFromHand(hit.o, ctx.me, hit.c.uid);
      yield* mayPlay(ctx, [hit.c], { label: `Binocular Vision — play ${hit.c.name} now?` });
    },
  },
  "fight or flight": {
    *onPlay(ctx) {
      const top = ctx.g.discard.slice(0, 5).filter(isTrait);
      if (!top.length || !ownPileHas(ctx)) return;
      const [c] = yield* chooseCards(ctx, ctx.me, top, { prompt: "Fight or Flight — swap with which trait from the discard pile?", count: 0, max: 1, optional: true, from: "discard" });
      if (!c || (isDominant(c) && ctx.me.dominants >= domLimit(ctx.me))) return;
      const self = liftFromPile(ctx.g, ctx.me, ctx.card.uid, EFFECTS);
      if (!self) return;
      ctx.g.discard.splice(ctx.g.discard.indexOf(c), 1);
      ctx.g.discard.unshift(self);
      placeInPile(ctx.g, ctx.me, c);
      ctx.say(`Fight or Flight swapped for ${c.name}.`);
    },
  },
  "naturally selected": { *onPlay(ctx) { yield* discardOwnTrait(ctx, ctx.me, isDino, "Naturally Selected — discard a Dinoling from your pile"); } },
  "really really big": { *onPlay(ctx) { yield* discardOwnTrait(ctx, ctx.me, isDino, "Really Really Big — discard a Dinoling from your pile"); } },
  "neural spines": { *onPlay(ctx) { yield* stealWhere(ctx, (c) => faceValue(c) === 2, "Neural Spines — steal a face value 2"); } },
  "synchronous hatching": {
    *onPlay(ctx) {
      const got = ctx.g.discard.slice(0, 2);
      for (const c of got) takeFromDiscard(ctx.g, ctx.me, c.uid);
      for (let k = 0; k < 2; k++) if (!(yield* mayPlay(ctx, got, { ignoreAction: true, label: "Synchronous Hatching — play one of them? (actions ignored)" }))) break;
    },
  },
  "stupendous scutes": {
    *onPlay(ctx) {
      const opp = yield* pickOpponent(ctx, "Stupendous Scutes — give a trait to whom?");
      const hit = opp && (yield* pickTrait(ctx, myTraits(ctx, (c) => c.uid !== ctx.card.uid), "Stupendous Scutes — give which trait?"));
      if (!hit || !moveTrait(ctx.g, ctx.me, opp, hit.card.uid, EFFECTS)) return;
      ctx.say(`${ctx.me.name} gave ${hit.card.name} to ${opp.name}.`);
      if (hasAction(hit.card)) yield* runActionOf(ctx, hit.card);
    },
  },
  "primal instinct": {},

  /* ===== Mythlings ===== */
  "ancient (2)": { *onPlay(ctx) { yield* drawKeepOne(ctx, 10, "bottom"); } },
  "elder": { *onPlay(ctx) { yield* drawKeepOne(ctx, 6, "discard"); } },
  "mighty": { *onPlay(ctx) { const hit = yield* pickTrait(ctx, opponentTraits(ctx, (c) => faceValue(c) === 2), "Mighty — discard a face value 2 trait"); if (hit) yield* ctx.discardTrait(hit.player, hit.card.uid); } },
  "legendary": { *onPlay(ctx) { discardHandNoStab(ctx); } },
  "dragon heart": { *score(ctx) { return coloursPresent(ctx.me).length >= 4 ? 4 : 0; } },
  "elven ears": { *score(ctx) { return countAll(ctx.g, isMyth); } },
  "fey (2)": anyTime(function* (ctx) { for (const p of ctx.g.players) adjustGenePool(ctx.g, p, +1); ctx.say("Fey: everyone's gene pool +1."); }),
  "fey": {
    reactive: afterMyStabilize({ *respond(ctx) { for (const p of ctx.g.players) adjustGenePool(ctx.g, p, +1); ctx.say("Fey: everyone's gene pool +1."); } }),
    *onPlay(ctx) { for (const p of ctx.g.players) adjustGenePool(ctx.g, p, +1); },
  },
  "effigial": { reactive: whenOppPlaysAction({ intoPile: (g, h, ev) => ev.actor }) },
  "necromantic (2)": {
    reactive: { window: "traitRemoved", eligible: (g, h, ev) => ev.how === "discard" && ev.owner && ev.owner.id !== h.id && g.discard.some((c) => c.uid === ev.card.uid), *respond(ctx, ev) { if (takeFromDiscard(ctx.g, ctx.me, ev.card.uid)) ctx.say(`${ctx.me.name} took ${ev.card.name} (Necromantic).`); } },
  },
  "necromantic": {
    reactive: {
      window: ["traitRemoved", "handDiscard"],
      eligible: (g, h, ev) => (ev.type === "handDiscard" || ev.how === "discard") && ev.owner && ev.owner.id !== h.id && isTrait(ev.card) && g.discard.some((c) => c.uid === ev.card.uid),
      *respond(ctx, ev) { if (takeFromDiscard(ctx.g, ctx.me, ev.card.uid)) ctx.say(`${ctx.me.name} took ${ev.card.name} (Necromantic).`); },
    },
  },
  "orcish tusks": { reactive: { window: "traitPlayed", eligible: (g, h, ev) => Boolean(ev.actor) && ev.actor.id !== h.id && isDominant(ev.card) } },
  "rainbow horn": anyTime(null, (g, p) => coloursPresent(p).length >= 4),
  "righteous (2)": { reactive: whenOppPlaysAction({ *respond(ctx, ev) { ev.cancelled = true; } }) },
  "righteous": {
    reactive: { window: "traitPlayed", eligible: (g, h, ev) => ev.isAction, *respond(ctx, ev) { ev.cancelled = true; for (const o of ctx.opponents()) drawCard(ctx.g, o); ctx.say("Righteous: the action stops; opponents draw 1."); } },
  },
  "zombified (2)": onDiscardedFromHand(function* (ctx) {
    if (!(yield* askYes(ctx, "Zombified was discarded — play it into an opponent's pile?"))) return;
    const opp = yield* pickOpponent(ctx, "Zombified — into whose pile?");
    if (opp) yield* discardToPile(ctx, opp, ctx.card, "Zombified");
  }),
  "zombified": onDiscardedFromHand(function* (ctx) {
    if (!(yield* askYes(ctx, "Zombified was discarded — play it into a trait pile?"))) return;
    const t = yield ctx.ask.player({ prompt: "Zombified — into whose pile?", options: ctx.g.players.map((p) => ({ id: p.id, name: p.name })) });
    const owner = ctx.g.players.find((p) => p.id === (t && t.id)) || ctx.opponents()[0];
    if (owner) yield* discardToPile(ctx, owner, ctx.card, "Zombified");
  }),
  "gelatinous (2)": {
    reactive: { window: "traitRemoved", eligible: (g, h, ev) => ev.how === "move" && ev.owner && ev.owner.id === h.id && ev.by && ev.by.playerId != null && ev.by.playerId !== h.id },
    *onLeave(ctx, ev) { if (ev.how === "move") { const p = pileOf(ctx.g, ctx.card.uid); if (p) { const c = liftFromPile(ctx.g, p, ctx.card.uid, EFFECTS); if (c) { ctx.g.discard.unshift(c); ctx.say("Gelatinous was stolen — it dissolves."); } } } },
  },
  "gelatinous": {
    reactive: {
      window: "traitRemoved",
      eligible: (g, h, ev) => ev.how === "move" && ev.owner && ev.owner.id === h.id && ev.by && ev.by.playerId != null && ev.by.playerId !== h.id,
      intoPile: (g, h, ev) => g.players.find((p) => p.id === ev.by.playerId),
    },
  },
  "witchy (2)": {
    ...onDiscardedFromHand(function* (ctx) { if (yield* askYes(ctx, "Witchy was discarded — play it?")) yield* playFromDiscardNow(ctx, ctx.card); }),
    *onLeave(ctx, ev) { if (ev.how === "discard" && takeFromDiscard(ctx.g, ctx.me, ctx.card.uid)) ctx.say("Witchy returned to its owner's hand."); },
  },
  "witchy": {
    ...onDiscardedFromHand(function* (ctx) { if (yield* askYes(ctx, "Witchy was discarded — play it?")) yield* playFromDiscardNow(ctx, ctx.card); }),
    *onLeave(ctx, ev) { if (ev.how === "discard" && (yield* askYes(ctx, "Witchy was discarded from your pile — return it to your hand?")) && takeFromDiscard(ctx.g, ctx.me, ctx.card.uid)) ctx.say("Witchy returned to its owner's hand."); },
  },
  // Enderas
  "incantor": { *onPlay(ctx) { if (!ctx.me.hand.length && (yield* askYes(ctx, "Incantor — draw 4 and play another trait?"))) { ctx.draw(4); yield* playOneMore(ctx); } } },
  "malicious": {
    *onPlay(ctx) { const o = yield* pickOpponent(ctx, "Malicious — who discards 2 at random?", (x) => x.hand.length > 0); if (o) yield* discardBlind(ctx, ctx.me, o, 2, `Malicious — discard 2 from ${o.name}'s hand`); },
  },
  "satyrical": {
    *onPlay(ctx) {
      const [c] = yield* chooseCards(ctx, ctx.me, ctx.me.hand.filter((x) => isMyth(x) && canDiscardFromHand(x)), { prompt: "Satyrical — discard a Mythling to play another trait?", count: 0, max: 1, optional: true });
      if (c && discardFromHand(ctx.g, ctx.me, c.uid)) yield* playOneMore(ctx);
    },
  },
  "technomagik": { *onPlay(ctx) { ctx.draw(2); yield* mayPlay(ctx, ctx.me.hand.slice(), { filter: (c) => isMyth(c) || isTech(c), label: "Technomagik — play a Mythling or Techling?" }); } },
  "vigilance": {
    *onPlay(ctx) {
      const [c] = yield* chooseCards(ctx, ctx.me, ctx.me.hand.filter(canDiscardFromHand), { prompt: "Vigilance — discard 1, then play its action", count: 1 });
      if (c && discardFromHand(ctx.g, ctx.me, c.uid) && hasAction(c)) yield* runActionOf(ctx, c);
    },
  },
  "summoner": {
    *onPlay(ctx) {
      const picks = yield* chooseCards(ctx, ctx.me, ctx.me.hand.filter(canDiscardFromHand), { prompt: "Summoner — discard up to 3, then play 1 for each", count: 0, max: 3, optional: true });
      let n = 0;
      for (const c of picks) if (discardFromHand(ctx.g, ctx.me, c.uid)) n++;
      for (let k = 0; k < n; k++) if (!(yield* mayPlay(ctx, ctx.me.hand.slice(), { ignoreAction: true, label: `Summoner — play a trait (${k + 1} of ${n}, action ignored)` }))) break;
    },
  },
  "chronomancer": {
    worldsEnd: true,
    *onPlay(ctx) { yield* playOneMore(ctx); },
    *onWorldsEnd(ctx) { ctx.say(`Chronomancer: ${ctx.me.name} takes another turn.`); yield* mayPlay(ctx, ctx.me.hand.slice(), { label: "Chronomancer — play a trait (your extra turn)" }); },
  },
  "sorcerer": { worldsEnd: true, *onWorldsEnd(ctx) { if (yield* askYes(ctx, "Sorcerer — stabilize to 8?")) yield* stabilizeToN(ctx, ctx.me, 8); } },
  "slumbering": {
    worldsEnd: true,
    *onWorldsEnd(ctx) {
      const [c] = yield* chooseCards(ctx, ctx.me, ctx.me.hand.filter(canDiscardFromHand), { prompt: "Slumbering — discard 1 from hand (its colour decides what happens)", count: 1 });
      if (!c || !discardFromHand(ctx.g, ctx.me, c.uid)) return;
      let bonus = 0;
      if (hasColour(c, "Purple")) for (let k = 0; k < 2; k++) if (!(yield* discardOwnTrait(ctx, ctx.me, () => true, "Slumbering — discard up to 2 from your pile", true))) break;
      if (hasColour(c, "Red")) bonus += faceValue(c);
      if (hasColour(c, "Green")) yield* mayPlay(ctx, ctx.me.hand.slice(), { label: "Slumbering — play 1 trait" });
      if (hasColour(c, "Blue")) bonus += 5;
      ctx.card.slumber = bonus;
    },
    *score(ctx) { return ctx.card.slumber || 0; },
  },
  "ghostly": {
    ...onDiscardedFromHand(function* (ctx) { yield* playFromDiscardNow(ctx, ctx.card); }),
    *onLeave(ctx, ev) {
      if (ev.how !== "discard") return;
      const opp = yield* pickOpponent(ctx, "Ghostly — pass it into whose hand?");
      if (opp && takeFromDiscard(ctx.g, opp, ctx.card.uid)) ctx.say(`Ghostly drifted into ${opp.name}'s hand.`);
    },
  },
  "cursed": {
    ...attach({}),
    *onHandDiscard(ctx) { yield* cursedLands(ctx); },
    *onLeave(ctx, ev) { if (ev.how === "discard") yield* cursedLands(ctx); },
  },
  "enchanted": {
    ...attach({}),
    *score(ctx) { const h = hostOfCtx(ctx); return h && isMyth(h) ? 3 : 0; },
    *onHandDiscard(ctx) {
      if (!ctx.me.traitPile.some(isDominant) || !(yield* askYes(ctx, "Enchanted was discarded — attach it to one of your dominants?"))) return;
      if (yield* discardToPile(ctx, ctx.me, ctx.card, "Enchanted")) yield* attachCard(ctx, ctx.card, { allowDominant: true, filter: (c) => isDominant(c) });
    },
  },
  "alchemical": onDiscardedFromHand(function* (ctx) {
    ctx.say("Alchemical! Opponents discard half their hand at random.", true);
    for (const o of ctx.opponents()) { const n = Math.floor(o.hand.length / 2); if (n) yield* discardBlind(ctx, ctx.me, o, n, `Alchemical — discard ${n} from ${o.name}'s hand`); }
  }),
  "dark magic": {
    reactive: {
      window: "traitPlayed", discardSelf: true,
      eligible: (g, h, ev) => ownTurn(g, h) && Boolean(ev.actor) && ev.actor.id === h.id && isEffectless(ev.card),
      *respond(ctx) { yield* replayFrom(ctx, ctx.g.players.flatMap((p) => p.traitPile.map((card) => ({ player: p, card }))), "Dark Magic — play an action from any trait pile"); },
    },
  },
  "enraptured": onDiscardedFromHand(function* (ctx) {
    if (yield* askYes(ctx, "Enraptured was discarded — steal a face value 1 from an opponent?")) yield* stealWhere(ctx, (c) => faceValue(c) === 1, "Enraptured — steal a face value 1");
  }),
  "entangled": startOfTurnSpell("Discard Entangled: discard 1, then draw 1", function* (ctx) { yield* discardFromOwnHand(ctx, ctx.me, 1); ctx.draw(1); }),
  "ichor": startOfTurnSpell("Discard Ichor to draw 2", function* (ctx) { ctx.draw(2); }),
  "foresight": {
    ability: { from: "hand", label: "Discard Foresight to peek at the next age", eligible: (g) => g.ageDeck.length > 0, *use(ctx) { if (discardFromHand(ctx.g, ctx.me, ctx.card.uid)) yield* peekAges(ctx, 1); } },
  },
  "spite": onDiscardedFromHand(function* (ctx) {
    if (!(yield* askYes(ctx, "Spite was discarded — play it into an opponent's pile?"))) return;
    const opp = yield* pickOpponent(ctx, "Spite — into whose pile?");
    if (opp && (yield* discardToPile(ctx, opp, ctx.card, "Spite"))) { for (const p of ctx.g.players) adjustGenePool(ctx.g, p, +1); ctx.say("Spite: everyone's gene pool +1."); }
  }),
  "warlocky": {
    reactive: {
      window: "traitPlayed", discardSelf: true,
      eligible: (g, h, ev) => ownTurn(g, h) && Boolean(ev.actor) && ev.actor.id === h.id && ev.card,
      *respond(ctx, ev) { yield* mayPlay(ctx, ctx.me.hand.slice(), { filter: (c) => coloursOf(c).some((k) => hasColour(ev.card, k)), label: `Warlocky — play another ${coloursOf(ev.card).join("/").toLowerCase() || "same-colour"} trait` }); },
    },
  },
  // Ancient Fates
  "cautious": {
    *onPlay(ctx) { for (let k = 0; k < 3; k++) if (!(yield* mayPlay(ctx, ctx.me.hand.slice(), { filter: (c) => hasColour(c, "Purple"), ignoreAction: true, label: `Cautious — play a purple trait (${k + 1} of 3)?` }))) break; },
  },
  "genial": {
    *onPlay(ctx) {
      discardHandNoStab(ctx);
      const drawn = ctx.draw(3);
      for (let k = 0; k < 3; k++) if (!(yield* mayPlay(ctx, drawn, { ignoreAction: true, label: `Genial — play one of the drawn cards (${k + 1} of 3)?` }))) break;
    },
  },
  "two-headed": {
    *onPlay(ctx) {
      for (const k of yield* orChoice(ctx, "Two-Headed", "Draw 1", "Discard 1 from your hand")) {
        if (k === "a") ctx.draw(1); else yield* discardFromOwnHand(ctx, ctx.me, 1);
      }
    },
  },
  "revered": {
    *onPlay(ctx) {
      const was = ctx.me.hand.slice();
      discardHandNoStab(ctx);
      for (let k = 0; k < 2; k++) if (!(yield* playFromDiscardChoice(ctx, was.filter((c) => ctx.g.discard.some((d) => d.uid === c.uid)), { ignoreAction: true, prompt: `Revered — play one of the discarded cards (${k + 1} of 2)` }))) break;
    },
  },
  "venerable": { ...genePool(+2), *onPlay(ctx) { yield* genePool(+2).onPlay(ctx); discardHandNoStab(ctx); } },
  "polymorphic": {
    ability: { from: "hand", ownTurn: true, label: "Play Polymorphic before you stabilize", eligible: (g, p, c) => g.playsLeft === 0 && canPlayCard(g, p, c, EFFECTS), *use(ctx) { yield* ctx.playNow(ctx.card.uid); } },
    *score() { return -8; },
  },
  "deceitful": { reactive: afterMyStabilize(), *score() { return 2; } },
  "psychopomp": {
    ability: {
      from: "hand", ownTurn: true, label: "Play Psychopomp to draw the top of the discard pile",
      eligible: (g, p, c) => !(g.turnPlays || []).length && canPlayCard(g, p, c, EFFECTS),
      *use(ctx) { if ((yield* ctx.playNow(ctx.card.uid)) && ctx.g.discard[0]) { const c = takeFromDiscard(ctx.g, ctx.me, ctx.g.discard[0].uid); if (c) ctx.say(`${ctx.me.name} drew ${c.name} from the discard pile.`); } },
    },
  },
  "honest": {
    worldsEnd: true,
    *onWorldsEnd(ctx) {
      for (let k = 0; k < 2; k++) {
        const hit = yield* pickTrait(ctx, myTraits(ctx, (c) => !hasColour(c, "Colorless") || coloursOf(c).length > 1), `Honest — make a trait colorless (${k + 1} of 2)`, true, false);
        if (!hit) break;
        setMod(hit.card, "perm", { color: "Colorless" });
      }
    },
  },
  "stubborn": {
    *onLeave(ctx, ev) {
      if (ev.how !== "discard" || !ctx.me.traitPile.some((c) => hasColour(c, "Green") && !isLocked(ctx.me, c, "discard"))) return;
      if (!(yield* askYes(ctx, "Stubborn was discarded — discard a green trait to bring it back?"))) return;
      if (yield* discardOwnTrait(ctx, ctx.me, (c) => hasColour(c, "Green"), "Stubborn — discard a green trait")) yield* discardToPile(ctx, ctx.me, ctx.card, "Stubborn");
    },
  },
  "arrogance": reqDiscardTraits(2, (c) => faceValue(c) >= 3, "Arrogance — discard a face value 3 or higher"),
  "insecurity": reqDiscardTraits(4, (c) => hasColour(c, "Purple"), "Insecurity — discard a purple trait"),
  "clarity": {
    ...reqDiscardTraits(4, isPositive, "Clarity — discard a positive trait"),
    *score(ctx) { return -2 * ctx.me.traitPile.filter((c) => COLOURS4.some((k) => hasColour(c, k))).length; },
  },
  "confidence": { canPlay: (g, p) => p.traitPile.filter(isNegative).length >= 3 },
  "humility": { canPlay: (g, p) => colourCount(p, "Green") >= 5 },
  "gracious": {
    *onPlay(ctx) {
      const doms = ctx.me.hand.filter(isDominant);
      if (!doms.length) return;
      const [c] = yield* chooseCards(ctx, ctx.me, doms.filter((d) => hasColour(d, "Green") || canPlayCard(ctx.g, ctx.me, d, EFFECTS)), { prompt: "Gracious — play a dominant trait", count: 0, max: 1, optional: true });
      if (!c) return;
      ctx.g.ignoreDomLimit = hasColour(c, "Green");
      try { yield* ctx.playNow(c.uid); } finally { ctx.g.ignoreDomLimit = false; }
    },
  },
  "perceptive": {
    *onPlay(ctx) { for (const c of ctx.g.discard.filter((x) => hasColour(x, "Colorless")).slice(0, 2)) takeFromDiscard(ctx.g, ctx.me, c.uid); },
  },
  "sensitive": { *onPlay(ctx) { yield* stealAndAct(ctx, (c) => hasColour(c, "Purple"), "Sensitive — steal a purple trait"); } },
  "burning": { *score(ctx) { return -ctx.me.traitPile.filter((c) => faceValue(c) === 3).length; } },
  "flexible": { *score(ctx) { return 4 * Math.floor(ctx.me.traitPile.filter(isNegative).length / 2); } },
  "patient": { *score(ctx) { return 2 * ctx.me.traitPile.filter((c) => isDominant(c) && hasColour(c, "Green")).length; } },
  "steady": { *score(ctx) { return ctx.me.traitPile.some((c) => isDominant(c) && hasColour(c, "Blue")) ? 4 : 0; } },

  /* ===== Techlings ===== */
  "binary": { *onPlay(ctx) { yield* stealAndAct(ctx, (c) => faceValue(c) === 0 || faceValue(c) === 1, "Binary — steal a face value 0 or 1"); } },
  "grey hat (2)": { *onPlay(ctx) { yield* greyHat(ctx, true); } },
  "grey hat": { *onPlay(ctx) { yield* greyHat(ctx, false); } },
  "neural link (2)": { *onPlay(ctx) { yield* peekAges(ctx, 2); } },
  "phreakish eyes": { *onPlay(ctx) { ctx.draw(3); for (const o of ctx.opponents()) drawCard(ctx.g, o); } },
  "bone reinforcement": attach({}),
  "cybernetic (2)": attach({ filter: (c) => !hasColour(c, "Blue"), hostMod: () => ({ color: "Blue" }) }),
  "cybernetic": attach({ hostMod: () => ({ color: "Blue" }) }),
  "transgenic modification (2)": attach({ filter: (c) => !hasColour(c, "Green"), hostMod: () => ({ color: "Green" }) }),
  "transgenic modification": attach({ hostMod: () => ({ color: "Green" }) }),
  "electromagnetic": attach({ anyPile: true }, function* (ctx, hit) { if (hit && hasAction(hit.card)) yield* runActionOf(ctx, hit.card); }),
  "lyonization (2)": attach({ anyPile: true, hostMod: () => ({ inactive: true }) }),
  "lyonization": attach({ anyPile: true, hostMod: () => ({ inactive: true }) }, function* (ctx) { yield* playOneMore(ctx); }),
  "ruggedized (2)": { ...attach({}), *afterStabilize(ctx) { yield* reattach(ctx); } },
  "ruggedized": { ...attach({}), *afterStabilize(ctx) { yield* reattach(ctx); } },
  "subdermal plating (2)": anyTime(function* (ctx) { yield* attachCard(ctx, ctx.card, { anyPile: true }); }),
  "subdermal plating": anyTime(function* (ctx) { yield* attachCard(ctx, ctx.card, { anyPile: true }); }),
  "bionic arm": { *score(ctx) { const n = classCount(ctx.me, "Techling"); return attachmentsOn(ctx.me, ctx.card).length ? 2 * n : n; } },
  "hyper-myelination (2)": { *score(ctx) { return highestGP(ctx.g); } },
  "gmo": { ...attach({}), *score(ctx) { const h = hostOfCtx(ctx); return h ? ctx.me.traitPile.filter((c) => coloursOf(h).some((k) => hasColour(c, k))).length : 0; } },
  "mecha (2)": { ...attach({ filter: isEffectless }), *score(ctx) { return ctx.me.traitPile.filter(isEffectless).length; } },
  "mecha": { ...attach({}), *score(ctx) { return 2 * ctx.me.traitPile.filter(isEffectless).length; } },
  "nano (2)": { ...attach({ anyPile: true }), *score(ctx) { const h = hostOfCtx(ctx); return h ? faceValue(h) : 0; } },
  "nano": { ...attach({}), *score(ctx) { const h = hostOfCtx(ctx); return h ? faceValue(h) : 0; } },
  // Enderas
  "actuator": { *onPlay(ctx) { yield* moveAttachment(ctx); } },
  "modular": { *onPlay(ctx) { yield* moveAttachment(ctx); } },
  "junker": {
    *onPlay(ctx) {
      const techs = ctx.g.discard.filter(isTech);
      if (!techs.length) return;
      const [c] = yield* chooseCards(ctx, ctx.me, techs, { prompt: "Junker — draw a Techling from the discard pile", count: 1, from: "discard" });
      if (c && takeFromDiscard(ctx.g, ctx.me, c.uid)) yield* mayPlay(ctx, [c], { label: `Junker — play ${c.name} now? Bip bwop.` });
    },
  },
  "corroded": attach({ anyPile: true }, function* (ctx) { yield* playOneMore(ctx); }),
  "springy": attach({ anyPile: true, filter: (c, p) => !isLocked(p, c, "move") }, function* (ctx, hit) {
    if (hit && hit.player.id !== ctx.me.id && moveTrait(ctx.g, hit.player, ctx.me, hit.card.uid, EFFECTS)) ctx.say(`${ctx.me.name} stole ${hit.card.name} (Springy).`);
  }),
  "transistor": attach({}, function* (ctx, hit) {
    if (!hit) return;
    for (const o of ctx.opponents()) discardWhere(ctx.g, o, (c) => coloursOf(hit.card).some((k) => hasColour(c, k)) && canDiscardFromHand(c));
    ctx.say(`Transistor: opponents discarded every card sharing a colour with ${hit.card.name}.`);
  }),
  "treads": attach({}, function* (ctx, hit) {
    if (hit) yield* mayPlay(ctx, ctx.me.hand.slice(), { filter: (c) => coloursOf(hit.card).some((k) => hasColour(c, k)), label: "Treads — play another trait sharing a colour with the host?" });
  }),
  "animatronic": {
    ...attach({}),
    *score(ctx) { const h = hostOfCtx(ctx); if (!h) return 0; return (hasColour(h, "Blue") ? classCount(ctx.me, "Dinoling") : 0) + (hasColour(h, "Green") ? classCount(ctx.me, "Techling") : 0); },
  },
  "bionic leg": attach({ hostMod: () => ({ points: 4 }) }),
  "filament": { ...attach({}), *score(ctx) { const h = hostOfCtx(ctx); return h ? 3 * ctx.me.traitPile.filter((c) => isDominant(c) && coloursOf(h).some((k) => hasColour(c, k))).length : 0; } },
  "gizmo": {
    ...attach({}, function* (ctx, hit) {
      if (hit) {
        const h = hit.card, opts = [];
        if (hasColour(h, "Green")) opts.push({ uid: "g", name: "Preview the next age" });
        if (hasColour(h, "Purple")) opts.push({ uid: "p", name: "Stabilize to 6" });
        if (hasColour(h, "Blue")) opts.push({ uid: "b", name: "Draw 2" });
        if (hasColour(h, "Red")) opts.push({ uid: "r", name: "+2 to your score" });
        if (opts.length) {
          const pick = yield* askChoice(ctx, "Gizmo — choose 1", opts);
          if (pick === "g") yield* peekAges(ctx, 1);
          else if (pick === "p") yield* stabilizeToN(ctx, ctx.me, 6);
          else if (pick === "b") ctx.draw(2);
          else if (pick === "r") ctx.card.gizmoRed = true;
        }
      }
      yield* playOneMore(ctx);
    }),
    *score(ctx) { return ctx.card.gizmoRed ? 2 : 0; },
  },
  "refurbished": {
    ...attach({}),
    *score(ctx) { const h = hostOfCtx(ctx); if (!h) return 0; return (hasColour(h, "Purple") ? 2 : 0) + (hasColour(h, "Red") ? 3 : 0) + (isTech(h) ? ctx.me.hand.length : 0); },
  },
  "speech recognition": {
    ...attach({}),
    *score(ctx) { const h = hostOfCtx(ctx); if (!h) return 0; return Math.max(0, ...ctx.me.hand.filter((c) => !isDominant(c) && coloursOf(h).some((k) => hasColour(c, k))).map(faceValue)); },
  },
  "terrarium": { ...attach({}), *score(ctx) { const h = hostOfCtx(ctx); return h ? ctx.me.traitPile.filter((c) => c.uid !== h.uid && faceValue(c) === faceValue(h)).length : 0; } },
  "back propagation": {
    ...attach({ hostMod: () => ({ points: 2 }) }),
    worldsEnd: true,
    *onWorldsEnd(ctx) {
      if (!ctx.card.attachedTo || !(yield* askYes(ctx, "Back Propagation — move it to another trait in your pile?"))) return;
      const was = detach(ctx.g, ctx.me, ctx.card);
      const hit = yield* attachCard(ctx, ctx.card, { ask: true, filter: (c) => !was || c.uid !== was.uid });
      if (!hit && was) { ctx.card.attachedTo = was.uid; setMod(was, ctx.card.uid, { points: 2 }); }
    },
  },
  "solar-powered": { ...attach({}), *score(ctx) { const h = hostOfCtx(ctx); return h ? faceValue(h) : 0; } },
  "steam-powered": {
    ...attach({}, function* (ctx, hit) {
      if (!hit) return;
      const h = hit.card;
      if (hasColour(h, "Blue") && adjustGenePool(ctx.g, ctx.me, +1)) ctx.say(`${ctx.me.name} gene pool +1 (Steam-Powered).`);
      if (hasColour(h, "Green")) yield* playOneMore(ctx);
      if (hasColour(h, "Purple")) yield* replayFrom(ctx, myTraits(ctx), "Steam-Powered — play an action from your trait pile");
    }),
    *score(ctx) { const h = hostOfCtx(ctx); return h && hasColour(h, "Red") ? 2 : 0; },
  },
  "simulated intelligence": {
    worldsEnd: true,
    *onWorldsEnd(ctx) {
      const mine = ctx.me.traitPile.length, top = Math.max(...ctx.g.players.map((p) => p.traitPile.length));
      if (mine >= top) { yield* mayPlay(ctx, ctx.me.hand.slice(), { label: "Simulated Intelligence — play another trait" }); return; }
      const n = ctx.opponents().filter((o) => o.traitPile.length > mine).length;
      for (let k = 0; k < n; k++) if (!(yield* discardOwnTrait(ctx, ctx.me, () => true, `Simulated Intelligence — discard a trait (${k + 1} of ${n})`))) break;
    },
  },
  "mecha-jaw": { ...attach({ anyPile: true }), *score(ctx) { const h = hostOfCtx(ctx); return h && isDino(h) ? 5 : 0; } },
  "fossil fueled": {
    *onAttachedTo(ctx) {
      yield* playFromDiscardChoice(ctx, ctx.g.discard.slice(0, 5), { ignoreAction: true, prompt: "Fossil Fueled — play 1 from the top 5 of the discard pile? (action ignored)" });
    },
  },
  "tinkerer": { *onAttachedTo(ctx) { yield* mayPlay(ctx, ctx.me.hand.slice(), { label: "Tinkerer — play another trait?" }); } },
  "automaton": { *score(ctx) { return attachmentsOn(ctx.me, ctx.card).length ? 3 : 0; } },
  "cryonics": {
    ...attach({ hostMod: () => ({ points: 1 }) }),
    reactive: {
      window: "traitPlayed",
      eligible: (g, h, ev) => Boolean(ev.actor) && ev.actor.id === h.id && ev.card && h.traitPile.some((c) => c.uid === ev.card.uid) && !isDominant(ev.card),
      *respond(ctx, ev) { yield* attachCard(ctx, ctx.card, { filter: (c) => c.uid === ev.card.uid }); },
    },
    *onTraitPlayed(ctx, ev) {
      if (!ev.actor || ev.actor.id !== ctx.me.id || !ev.card || ev.card.uid === ctx.card.uid || isDominant(ev.card)) return;
      if (!ctx.me.traitPile.some((c) => c.uid === ev.card.uid) || !(yield* askYes(ctx, `Cryonics — move it onto ${ev.card.name}?`))) return;
      const was = detach(ctx.g, ctx.me, ctx.card);
      const hit = yield* attachCard(ctx, ctx.card, { filter: (c) => c.uid === ev.card.uid });
      if (!hit && was) { ctx.card.attachedTo = was.uid; setMod(was, ctx.card.uid, { points: 1 }); }
    },
  },
  // Ancient Fates
  "script kiddie": {
    *onPlay(ctx) {
      const atts = ctx.g.players.flatMap((p) => p.traitPile.filter((c) => c.attachedTo).map((card) => ({ player: p, card })));
      const hit = yield* pickTrait(ctx, atts, "Script Kiddie — discard which attachment?", true, false);
      if (!hit) return;
      const c = liftFromPile(ctx.g, hit.player, hit.card.uid, EFFECTS);
      if (c) { ctx.g.discard.unshift(c); ctx.say(`${ctx.me.name} unplugged ${c.name}.`); }
    },
  },
  "latent memory": {
    attachment: true,
    *onPlay(ctx) {
      const top = ctx.g.discard[0];
      if (!top) return;
      const played = yield* playFromDiscardCard(ctx, top);
      if (played && ctx.me.traitPile.some((c) => c.uid === played.uid)) yield* attachCard(ctx, ctx.card, { allowDominant: true, filter: (c) => c.uid === played.uid });
    },
  },
  "neural link": attach({}, function* (ctx, hit) {
    if (!hit) return;
    const last = hasColour(hit.card, "Purple") || hasColour(hit.card, "Red");
    yield* peekAges(ctx, 2, { last, swap: true });
  }),
  "proxy phantom": attach({ anyPile: true }),
  "robot arms": attach({ filter: (c, p) => { const v = Math.max(...p.traitPile.filter((x) => !isDominant(x) && !x.attachedTo && !isAttachment(x)).map(faceValue)); return faceValue(c) === v; } }),
  "hypermyelination": {
    ...attach({}),
    *score(ctx) {
      const h = hostOfCtx(ctx);
      if (!h) return 0;
      if (hasColour(h, "Colorless") && coloursOf(h).length === 1) return Math.max(0, ...ctx.opponents().map((o) => o.genePool));
      return ctx.me.genePool;
    },
  },
  "self-modifying": { ...attach({}), ...genePool(+1), *onPlay(ctx) { yield* genePool(+1).onPlay(ctx); yield* attachCard(ctx, ctx.card, {}); } },
  "holographic": {
    ...attach({}),
    reactive: {
      window: "traitPlayed",
      eligible: (g, h, ev) => Boolean(ev.actor) && ev.actor.id === h.id && ev.isAction,
      *respond(ctx, ev) { ev.cancelled = true; yield* attachCard(ctx, ctx.card, ev.card && ctx.me.traitPile.some((c) => c.uid === ev.card.uid) && !isDominant(ev.card) ? { filter: (c) => c.uid === ev.card.uid } : {}); },
    },
  },
  "deprecated": attach({}, function* (ctx, hit) {
    if (!hit) return;
    if (hasColour(hit.card, "Purple") || hasColour(hit.card, "Red")) {
      for (const o of ctx.opponents()) { const t = yield* pickTrait(ctx, o.traitPile.map((card) => ({ player: o, card })), `Deprecated — discard a trait from ${o.name}'s pile`); if (t) yield* ctx.discardTrait(o, t.card.uid); }
    }
    if (hasColour(hit.card, "Blue") || hasColour(hit.card, "Green")) yield* stealWhere(ctx, () => true, "Deprecated — steal a trait");
  }),
  "catalytic": attach({}),
  "free will (2)": {
    worldsEnd: true,
    *onWorldsEnd(ctx) { const col = yield* askColour(ctx, "Free Will — this card becomes which colour?"); setMod(ctx.card, "perm", { color: col }); ctx.say(`Free Will became ${col.toLowerCase()}.`); },
  },
};

/** Grey Hat: look at a hand, steal 1, play it (now, or may). */
function* greyHat(ctx, must) {
  const opp = yield* pickOpponent(ctx, "Grey Hat — look at whose hand?", (o) => o.hand.length > 0);
  if (!opp) return;
  const [c] = yield* chooseCards(ctx, ctx.me, opp.hand.slice(), { prompt: `Grey Hat — steal a card from ${opp.name}'s hand`, count: 1, from: "reveal" });
  if (!c) return;
  takeFromHand(opp, ctx.me, c.uid);
  if (must && canPlayCard(ctx.g, ctx.me, c, EFFECTS)) yield* ctx.playNow(c.uid);
  else if (!must) yield* mayPlay(ctx, [c], { label: `Grey Hat — play ${c.name} now?` });
}
/** Ruggedized: at the end of each of your turns it may hop to a new host. */
function* reattach(ctx) {
  if (!attachHosts(ctx.g, ctx.me, ctx.card).length || !(yield* askYes(ctx, "Ruggedized — attach to a new host?"))) return;
  const was = detach(ctx.g, ctx.me, ctx.card);
  const hit = yield* attachCard(ctx, ctx.card, { ask: true });
  if (!hit && was) ctx.card.attachedTo = was.uid;
}
/** Cursed: when discarded it clips itself onto an opponent's trait. */
function* cursedLands(ctx) {
  const opps = ctx.opponents().filter((o) => o.traitPile.some((c) => !isDominant(c) && !c.attachedTo));
  if (!opps.length) return;
  const opp = yield* pickOpponent(ctx, "Cursed — curse whose trait?", (o) => opps.includes(o));
  if (!opp || !(yield* discardToPile(ctx, opp, ctx.card, "Cursed"))) return;
  const oc = makeCtx(ctx.g, ctx.me, ctx.card, EFFECTS);
  const hit = yield* attachCard(oc, ctx.card, { anyPile: true, ask: true, filter: (c, p) => p.id === opp.id });
  if (!hit) ctx.say("Cursed found nothing to cling to.");
}

/* The Upgrade Pack printings whose text matches the Ancient Fates one. */
for (const n of ["dermal armor", "egg predation", "elongated neck", "protofeathers", "pterosaur wings", "thagomizer", "carnosaur jaw",
  "serrated teeth", "tiny arms", "fronds", "terror beak", "mighty", "legendary", "dragon heart", "elven ears", "effigial",
  "orcish tusks", "rainbow horn", "binary", "phreakish eyes", "bone reinforcement", "electromagnetic", "bionic arm", "gmo"]) {
  L[`${n} (2)`] = L[n];
}
Object.assign(EFFECTS, L);

/* ---------------- ages and catastrophes ---------------- */
function* badlands(ctx) {
  yield* discardFromOwnHand(ctx, ctx.me, 1);
  ctx.g.discard = shuffle(ctx.g.discard, ctx.g.rng);
  for (const p of ctx.playersInOrder()) { const c = ctx.g.discard.shift(); if (!c) break; p.hand.push(c); }
  ctx.say("Badlands: the discard pile was shuffled and everyone was dealt a card from it.");
}
function* ozmorian(ctx) {
  const [c] = randomCardsFromHand(ctx.g, ctx.me, 1);
  if (c) { takeFromHand(ctx.me, leftOf(ctx.g, ctx.me), c.uid); ctx.say(`${ctx.me.name} passed a random card left (Ozmorian Winds).`); }
}
Object.assign(AGES, {
  "age of metadata (2)": {}, "age of metadata": {},
  "badlands (2)": { each: badlands }, "badlands": { each: badlands },
  "ozmorian winds (2)": { afterStab: ozmorian }, "ozmorian winds": { afterStab: ozmorian },
  "age of stability": { *each(ctx) { if (ctx.me.hand.length !== 5 && (yield* askYes(ctx, "Age of Stability — stabilize to 5 now?"))) yield* stabilizeToN(ctx, ctx.me, 5); } },
  "age of the first ferns": {
    *each(ctx) { if (ctx.me.traitPile.length <= 7) yield* mayPlay(ctx, ctx.me.hand.slice(), { filter: isEffectless, label: "Age of the First Ferns — play an effectless trait now?" }); },
  },
  "age of the last dragons": {
    *each(ctx) {
      const before = ctx.me.hand.slice();
      const drawn = ctx.draw(3);
      if (!drawn.length) return;
      const n = drawn.length, m = before.length;
      // Each option carries the uids of the cards it stands for, so the prompt can show them (#47).
      const pick = yield* askChoice(ctx, `Age of the Last Dragons — you drew ${n}. Discard…`, [
        { uid: "new", name: n === 1 ? "The card you drew" : `The ${n} you drew`, cards: drawn.map((c) => c.uid) },
        { uid: "old", name: m ? `Your other ${m === 1 ? "card" : m + " cards"}` : "Your other cards (you had none)", cards: before.map((c) => c.uid) },
      ]);
      for (const c of pick === "new" ? drawn : before) discardFromHand(ctx.g, ctx.me, c.uid);
    },
  },
  "carbon boom": {
    *each(ctx) { for (let k = 0; k < 2; k++) { if (ctx.g.discard[0]) takeFromDiscard(ctx.g, ctx.me, ctx.g.discard[0].uid); else ctx.draw(1); } },
  },
  "industrial revolution": { restrict: { attachPlay: true } },
  "open portals": {
    *each(ctx) {
      if (!ctx.me.hand.length) return;
      const pick = yield* askChoice(ctx, "Open Portals", [{ uid: "two", name: "Discard 2 of your choice" }, { uid: "one", name: "Discard 1 at random" }]);
      if (pick === "two") yield* discardFromOwnHand(ctx, ctx.me, 2); else yield* discardBlind(ctx, ctx.me, ctx.me, 1, "Open Portals — discard 1 at random");
      if (!ctx.me.hand.length) ctx.draw(3);
    },
  },
  "return of the ancients": {
    *each(ctx) {
      const top = ctx.g.discard.slice(0, 4).filter((c) => canPlayCard(ctx.g, ctx.me, c, EFFECTS));
      if (!top.length || !(yield* askYes(ctx, "Return of the Ancients — instead of your turn, play 1 from the top 4 of the discard pile?"))) return;
      if (yield* playFromDiscardChoice(ctx, top, { optional: false })) { ctx.g.playsLeft = 0; ctx.say(`${ctx.me.name} spent their turn on the past.`); }
    },
  },
  "thousand-year slumber": {
    *each(ctx) { ctx.draw(1); },
    *onTraitPlayed(ctx, ev) { if (norm(ev.card.name) === "slumbering" && (yield* askYes(ctx, "Thousand-Year Slumber — draw 4 and play another trait?"))) { ctx.draw(4); ctx.grantPlay(1); } },
  },
  "harmonic proportions": {
    *each(ctx) {
      const drawn = ctx.draw(3);
      const picks = yield* chooseCards(ctx, ctx.me, drawn.filter(canDiscardFromHand), { prompt: "Harmonic Proportions — discard 2 of the 3 you drew", count: 2 });
      for (const c of picks) discardFromHand(ctx.g, ctx.me, c.uid);
    },
  },
  "knights and knaves": {
    *each(ctx) {
      // Played straight: you may claim it only when it's true (no bluffing in a phone game).
      if (handColours(ctx.me).length <= 2 && (yield* askYes(ctx, "Knights and Knaves — announce 2 or fewer colours in hand and draw 2?"))) { ctx.draw(2); ctx.say(`${ctx.me.name} announced few colours and drew 2.`); }
    },
  },
  "roaming herds": {
    *each(ctx) {
      const reds = ctx.me.hand.filter((c) => hasColour(c, "Red"));
      if (!reds.length) return;
      const [c] = yield* chooseCards(ctx, ctx.me, reds, { prompt: "Roaming Herds — pass a red card to your left", count: 1 });
      if (c) takeFromHand(ctx.me, leftOf(ctx.g, ctx.me), c.uid);
    },
  },
  "robot farms": { *each(ctx) { const n = Math.min(3, classCount(ctx.me, "Techling")); if (n) { ctx.draw(n); ctx.say(`Robot Farms: ${ctx.me.name} drew ${n}.`); } } },
  "the hard problem": {
    *each(ctx) {
      const hit = yield* pickTrait(ctx, myTraits(ctx), "The Hard Problem — return a trait from your pile to your hand?", true);
      if (hit) returnTraitToHand(ctx.g, ctx.me, hit.card.uid, EFFECTS);
    },
  },
});

function* plagueEach(ctx) {
  const col = yield* askColour(ctx, "Bioengineered Plague — the player on your left discards every card of which colour?", { colourless: true });
  const left = leftOf(ctx.g, ctx.me);
  discardWhere(ctx.g, left, (c) => hasColour(c, col) && canDiscardFromHand(c));
  ctx.say(`${left.name} discarded their ${col.toLowerCase()} cards.`);
}
function* plagueWE(ctx) {
  for (const p of ctx.playersInOrder()) {
    const counts = COLOURS.map((k) => [k, colourCount(p, k)]);
    const top = Math.max(...counts.map((x) => x[1]));
    if (!top) continue;
    const pc = makeCtx(ctx.g, p, ctx.card, EFFECTS);
    const tied = counts.filter((x) => x[1] === top).map((x) => x[0]);
    const col = tied.length > 1 ? yield* askColour(pc, "Bioengineered Plague — your most common colours tie; lose a trait of which?", { colourless: true, player: p }) : tied[0];
    const pool = p.traitPile.filter((c) => hasColour(c, col) && !isLocked(p, c, "discard"));
    if (pool.length) yield* pc.discardTrait(p, pool[Math.floor(ctx.g.rng() * pool.length)].uid);
  }
}
function* eyesOpenReveal(ctx) {
  const thrown = [];
  for (const p of ctx.playersInOrder()) {
    const pc = makeCtx(ctx.g, p, ctx.card, EFFECTS);
    const [c] = yield* discardFromOwnHand(pc, p, 1);
    if (c) thrown.push({ p, v: faceValue(c) });
  }
  if (!thrown.length) return;
  const low = Math.min(...thrown.map((x) => x.v));
  for (const { p } of thrown.filter((x) => x.v === low)) {
    yield* discardOwnTrait(makeCtx(ctx.g, p, ctx.card, EFFECTS), p, () => true, "Eyes Open — you threw the lowest; discard 1 from your pile");
  }
}
function* eyesOpenWE(ctx) {
  for (const p of ctx.playersInOrder()) {
    const pool = p.traitPile.filter((c) => !isLocked(p, c, "discard"));
    if (!pool.length) continue;
    const top = Math.max(...pool.map(faceValue));
    yield* discardOwnTrait(makeCtx(ctx.g, p, ctx.card, EFFECTS), p, (c) => faceValue(c) === top, "Eyes Open — your highest trait goes to the Old God");
  }
}
const impactEvent = {
  gp: -1,
  *each(ctx) { const n = ctx.me.traitPile.filter(isDominant).length; if (n) yield* discardFromOwnHand(ctx, ctx.me, n); },
  *weScore(ctx) { const out = {}; for (const p of ctx.g.players) out[p.id] = -p.traitPile.filter((c) => faceValue(c) >= 3).length; return out; },
};
Object.assign(CATASTROPHES, {
  "bioengineered plague (2)": { gp: -1, each: plagueEach, worldsEnd: plagueWE },
  "bioengineered plague": { gp: -1, each: plagueEach, worldsEnd: plagueWE },
  "eyes open from behind the stars (2)": { gp: -1, onReveal: eyesOpenReveal, worldsEnd: eyesOpenWE },
  "eyes open from behind the stars": { gp: -1, onReveal: eyesOpenReveal, worldsEnd: eyesOpenWE },
  "impact event (2)": impactEvent,
  "impact event": impactEvent,
  "hubris": {
    gp: -1,
    *each(ctx) { if (ctx.me.hand.length >= 5) yield* discardFromOwnHand(ctx, ctx.me, 2); },
    *worldsEnd(ctx) {
      const top = Math.max(...ctx.g.players.map((p) => p.traitPile.length));
      for (const p of ctx.playersInOrder().filter((x) => x.traitPile.length === top)) {
        const pc = makeCtx(ctx.g, p, ctx.card, EFFECTS);
        for (let k = 0; k < 4; k++) if (!(yield* discardOwnTrait(pc, p, () => true, `Hubris — discard a trait (${k + 1} of 4)`))) break;
      }
    },
  },
  "anoxic event": {
    gp: -1,
    *each(ctx) { discardWhere(ctx.g, ctx.me, (c) => faceValue(c) >= 3 && canDiscardFromHand(c)); ctx.restabilize(); },
    *weScore(ctx) { const out = {}; for (const p of ctx.g.players) if (p.traitPile.length >= 20) out[p.id] = -7; return out; },
  },
  "discovery of magic": {
    gp: -1,
    *each(ctx) {
      const ok = ctx.me.hand.filter((c) => !isMyth(c) && canDiscardFromHand(c));
      for (const c of yield* chooseCards(ctx, ctx.me, ok, { prompt: "Discovery of Magic — discard 3 (not Mythlings)", count: 3 })) discardFromHand(ctx.g, ctx.me, c.uid);
      ctx.restabilize();
    },
    *weScore(ctx) { const out = {}; for (const p of ctx.g.players) { const v = p.hand.filter(isMyth).reduce((n, c) => n + faceValue(c), 0); if (v) out[p.id] = v; } return out; },
  },
  "planned obsolescence": {
    gp: -1,
    *each(ctx) {
      const n = classCount(ctx.me, "Techling");
      if (!n) return;
      const gone = yield* discardFromOwnHand(ctx, ctx.me, n);
      ctx.draw(gone.length);
    },
    *worldsEnd(ctx) {
      for (const p of ctx.playersInOrder()) {
        for (let k = 0; k < 2; k++) {
          const atts = p.traitPile.filter((c) => c.attachedTo);
          if (!atts.length) break;
          const pc = makeCtx(ctx.g, p, ctx.card, EFFECTS);
          const [a] = yield* chooseCards(pc, p, atts, { prompt: `Planned Obsolescence — discard an attachment (${k + 1} of 2)`, count: 1, from: "pile" });
          const c = a && liftFromPile(ctx.g, p, a.uid, EFFECTS);
          if (c) ctx.g.discard.unshift(c);
        }
      }
    },
  },
  "titan's call": {
    gp: -1,
    *each(ctx) {
      if (!ctx.me.traitPile.some(isDominant) || ctx.me.hand.length <= 1) return;
      const [keep] = yield* chooseCards(ctx, ctx.me, ctx.me.hand.slice(), { prompt: "Titan's Call — keep which 1 card?", count: 1 });
      for (const c of ctx.me.hand.slice()) if (!keep || c.uid !== keep.uid) discardFromHand(ctx.g, ctx.me, c.uid);
    },
    *weScore(ctx) {
      const out = {};
      for (const p of ctx.g.players) {
        const n = p.traitPile.filter((c) => isDominant(c) && (isMyth(c) || isDino(c) || isTech(c))).length;
        if (n) out[p.id] = n >= 2 ? 6 : 3;
      }
      return out;
    },
  },
});
