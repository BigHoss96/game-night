/**
 * Doomlings — Imaginary Ends (Deeplings, Moonlings, Glitterlings, Fuzelings)
 * and Shadow Puppets. The Magical Merchants side deck isn't included.
 *
 * Deeplings suppress (see xshared.js). Glitterlings call opponents "friends" —
 * same players, nicer word. Moonlings care about small Gene Pools.
 */

const isDeep = (c) => hasClass(c, "Deepling");
const isMoon = (c) => hasClass(c, "Moonling");
const isGlitter = (c) => hasClass(c, "Glitterling");
const isGPCard = (c) => hasSubtype(c, "Gene Pool") || Boolean(gpDeltaOf(c, EFFECTS));
const handMaxFaces = (p, n) => p.hand.map(faceValue).sort((a, b) => b - a).slice(0, n).reduce((a, b) => a + b, 0);

/** Give cards from your hand to an opponent (your choice of cards). */
function* giveCards(ctx, opp, n, prompt) {
  const picks = yield* chooseCards(ctx, ctx.me, ctx.me.hand.slice(), { prompt: prompt || `${ctx.card.name} — give ${opp.name} ${n} card${n === 1 ? "" : "s"}`, count: n });
  for (const c of picks) takeFromHand(ctx.me, opp, c.uid);
  if (picks.length) ctx.say(`${ctx.me.name} gave ${opp.name} ${picks.length} card${picks.length === 1 ? "" : "s"}.`);
  return picks;
}
/** Draw 1 and show it to the table. */
function* drawReveal(ctx, player = ctx.me) {
  const [c] = drawMany(ctx.g, player, 1);
  if (c) { ctx.say(`${player.name} revealed ${c.name}.`); yield* tell(ctx, `${ctx.card.name} — revealed ${c.name}.`, c, player.id); }
  return c;
}
/** Play cards from the trait deck's top N (Polka Dots): they go through the discard first. */
function* playDiscarded(ctx, cards, ignoreAction = true) {
  for (const c of cards) if (ctx.g.discard.some((d) => d.uid === c.uid) && canPlayCard(ctx.g, ctx.me, c, EFFECTS)) yield* playFromDiscardCard(ctx, c, { ignoreAction });
}

const I = {
  /* ================= Imaginary Ends ================= */
  "bedazzled": {
    *onPlay(ctx) {
      for (let k = 0; k < 10; k++) {
        const [c] = ctx.draw(1);
        if (!c) break;
        if (isEffectless(c) && canPlayCard(ctx.g, ctx.me, c, EFFECTS)) yield* ctx.playNow(c.uid);
        if (!isGlitter(c)) break;
        ctx.say("Bedazzled drew a Glitterling — again!");
      }
    },
  },
  "eccentric": { *onPlay(ctx) { yield* oppsStabilizeToMine(ctx); } },
  "elegance": {
    *onPlay(ctx) {
      for (const p of ctx.playersInOrder()) {
        const neg = p.hand.filter((c) => isNegative(c) && canDiscardFromHand(c));
        if (!neg.length) continue;
        const picks = yield* chooseCards(ctx, p, neg, { prompt: "Elegance — discard any negative cards from your hand?", count: 0, max: neg.length, optional: true });
        for (const c of picks) discardFromHand(ctx.g, p, c.uid);
      }
    },
  },
  "extravagant": {
    *onPlay(ctx) {
      const opp = yield* pickOpponent(ctx, "Extravagant — give your Moonlings and Glitterlings to which friend?");
      if (!opp) return;
      const go = ctx.me.hand.filter((c) => isMoon(c) || isGlitter(c));
      for (const c of go) takeFromHand(ctx.me, opp, c.uid);
      ctx.say(`${ctx.me.name} gave ${opp.name} ${go.length} card${go.length === 1 ? "" : "s"}.`);
    },
  },
  "fuffle nuffs": {
    *onPlay(ctx) {
      const hit = yield* pickTrait(ctx, myTraits(ctx, (c) => c.uid !== ctx.card.uid), "Fuffle Nuffs — return a trait to your hand");
      if (hit) returnTraitToHand(ctx.g, ctx.me, hit.card.uid, EFFECTS);
      const opp = yield* pickOpponent(ctx, "Fuffle Nuffs — give a card to whom?");
      if (opp) yield* giveCards(ctx, opp, 1);
    },
  },
  "gurvendirs": { *onPlay(ctx) { const opp = yield* pickOpponent(ctx, "Gurvendirs — give 2 cards to whom?"); if (opp) yield* giveCards(ctx, opp, 2); } },
  "humdumpling": { *onPlay(ctx) { const opp = yield* pickOpponent(ctx, "Humdumpling — give a card to whom?"); if (opp) yield* giveCards(ctx, opp, 1); yield* playOneMore(ctx); } },
  "imaginative": {
    *onPlay(ctx) {
      const col = yield* askColour(ctx, "Imaginative — call a colour, then flip the top of the deck", { colourless: true });
      const c = topOfDeck(ctx.g);
      if (!c) return;
      ctx.g.traitDeck.shift(); ctx.g.discard.unshift(c);
      ctx.say(`Imaginative flipped ${c.name}.`);
      if (hasColour(c, col)) { for (const p of ctx.playersInOrder()) drawMany(ctx.g, p, 2); ctx.say("Imaginative: called it! Everyone draws 2, yay!"); }
    },
  },
  "magic beans": {
    *onPlay(ctx) {
      for (let k = 0; k < 10; k++) {
        const [c] = ctx.draw(1);
        if (!c || faceValue(c) !== 1 || !canPlayCard(ctx.g, ctx.me, c, EFFECTS)) break;
        yield* ctx.playNow(c.uid, { ignoreAction: true });
      }
    },
  },
  "pink": { *onPlay(ctx) { for (const o of ctx.opponents()) drawCard(ctx.g, o); ctx.say("Pink: every friend draws 1."); } },
  "polka dots": {
    *onPlay(ctx) {
      const flipped = [];
      for (let k = 0; k < 5; k++) { const c = topOfDeck(ctx.g); if (!c) break; ctx.g.traitDeck.shift(); ctx.g.discard.unshift(c); flipped.push(c); }
      ctx.say(`Polka Dots flipped ${flipped.map((c) => c.name).join(", ")}.`);
      yield* playDiscarded(ctx, flipped.filter((c) => faceValue(c) === 0));
    },
  },
  "scrappy": {
    *onPlay(ctx) {
      const drawn = ctx.draw(2);
      if (drawn.length < 2 || !ownPileHas(ctx) || !drawn.every((c) => canPlayCard(ctx.g, ctx.me, c, EFFECTS))) return;
      if (!(yield* askYes(ctx, `Scrappy — play both ${drawn.map((c) => c.name).join(" and ")} and discard Scrappy?`))) return;
      for (const c of drawn) if (inHand(ctx.me, c.uid)) yield* ctx.playNow(c.uid, { ignoreAction: true });
      yield* ctx.discardTrait(ctx.me, ctx.card.uid);
    },
  },
  "sprinkles": {
    *onPlay(ctx) {
      const c = yield* drawReveal(ctx);
      if (!c || !(hasColour(c, "Red") || hasColour(c, "Colorless"))) return;
      for (const o of ctx.opponents()) { if (!ctx.me.hand.length) break; yield* giveCards(ctx, o, 1, `Sprinkles — give ${o.name} a card`); }
    },
  },
  "hurmflerm": { ...genePool(-2), *onPlay(ctx) { yield* genePool(-2).onPlay(ctx); ctx.draw(2); if (myTurn(ctx)) ctx.g.noStabilizeFor = ctx.me.id; } },
  "turkendurt": { *onPlay(ctx) { if (ctx.me.genePool <= 3) yield* stealWhere(ctx, () => true, "Turkendurt — steal a trait"); } },
  "whopple": { *onPlay(ctx) { if (ctx.me.hand.length <= 3) ctx.draw(1); yield* playOneMore(ctx); } },
  "jibwib": { *scoreOthers(ctx) { const out = {}; for (const p of ctx.g.players) if (p.genePool <= 2) out[p.id] = 5; return out; } },
  "awesome!": {
    worldsEnd: true,
    *onWorldsEnd(ctx) { yield* stabilizeToN(ctx, ctx.me, 2); },
    *score(ctx) { return Math.min(17, handMaxFaces(ctx.me, 2)); },
  },
  "popplebelly": {
    *onPlay(ctx) { ctx.me.genePool = 1; ctx.say(`${ctx.me.name}'s gene pool is now 1, for good.`); },
    *onTurnStart(ctx) { ctx.draw(2); },
  },
  "rainbow magic": {
    *afterStabilize(ctx) {
      if (!(yield* askYes(ctx, "Rainbow Magic — return it to your hand (seriously!) and play a random card?"))) return;
      const c = liftFromPile(ctx.g, ctx.me, ctx.card.uid, EFFECTS);
      if (!c) return;
      ctx.me.hand.push(c);
      const [r] = randomCardsFromHand(ctx.g, ctx.me, 1);
      if (!r) return;
      ctx.say(`Rainbow Magic plays ${r.name} at random.`);
      const prev = ctx.g.ignoreDomLimit;
      ctx.g.ignoreDomLimit = true;
      try { yield* ctx.playNow(r.uid); } finally { ctx.g.ignoreDomLimit = prev; }
    },
  },
  "ethereal": {
    ability: {
      from: "pile", ownTurn: true, label: "Suppress 1 from your hand instead of stabilizing",
      eligible: (g, p) => g.playsLeft === 0 && p.hand.length > 0 && p.hand.length <= 6 && g.etherealTurn !== g.clock && g.noStabilizeFor !== p.id,
      *use(ctx) {
        ctx.g.etherealTurn = ctx.g.clock;
        const got = yield* suppressChosenFromHand(ctx, ctx.me, 1, { prompt: "Ethereal — suppress 1 instead of stabilizing", prefer: null });
        if (!got.length) return;
        ctx.g.noStabilizeFor = ctx.me.id;
        if (!ctx.me.hand.length) ctx.draw(2);
      },
    },
  },
  "remarkable": {
    canPlay: (g, p) => p.hand.length <= 3,
    *onPlay(ctx) {
      const opps = ctx.g.players.filter((p) => p.id !== ctx.me.id);
      if (opps.length > 1) {
        const hands = opps.map((p) => p.hand);
        opps.forEach((p, i) => { opps[(i - 1 + opps.length) % opps.length].hand = hands[i]; });
      }
      for (const o of opps) stabilizeNow(ctx.g, o, ctx.card);
      ctx.say("Remarkable: every friend passed their hand right and stabilized.");
      for (const c of ctx.me.hand.slice()) yield* suppressFromHand(ctx, ctx.me, c.uid, { prefer: null });
    },
  },
  "stygian": {
    worldsEnd: true,
    *onWorldsEnd(ctx) {
      const col = yield* askColour(ctx, "Stygian — suppress every trait of which colour in your pile?", { colourless: true });
      for (const c of ctx.me.traitPile.filter((x) => hasColour(x, col) && !isDominant(x) && !x.attachedTo)) yield* suppressFromPile(ctx, ctx.me, c.uid, { prefer: null });
    },
    *score(ctx) { return -2 * COLOURS.filter((k) => colourCount(ctx.me, k) > 0).length; },
  },
  "cryptic": { *score(ctx) { return ctx.me.traitPile.length >= 12 ? -4 : 0; } },
  "enigma": { *score(ctx) { return ctx.me.traitPile.length <= 10 ? 10 : 0; } },
  "frumple pumple": { *score(ctx) { return ctx.me.hand.length <= 3 ? 5 : 0; } },
  "merry": { *score(ctx) { return ctx.opponents().reduce((n, o) => n + o.traitPile.filter(isDominant).length, 0); } },
  "scintillant": { *score(ctx) { return ctx.me.traitPile.filter((c) => isDeep(c) || isGlitter(c)).length; } },
  "slithy": { *score(ctx) { return ctx.me.traitPile.some((c) => (isMoon(c) || isDeep(c)) && underOf(c).length) ? 5 : 0; } },
  "telescopic eyes": { *score(ctx) { return 2 * ctx.opponents().filter((o) => o.traitPile.length > ctx.me.traitPile.length).length; } },
  "thwopplers": { *score(ctx) { return -Math.min(...ctx.g.players.map((p) => p.genePool)); } },
  "spineless": {
    *onPlay(ctx) { for (const c of ctx.me.traitPile.filter((x) => x.uid !== ctx.card.uid && faceValue(x) === 1 && !isDominant(x) && !x.attachedTo)) yield* suppressFromPile(ctx, ctx.me, c.uid); },
    *score(ctx) { return -ctx.me.traitPile.filter((c) => faceValue(c) === 1).length; },
  },
  "untold": {
    *onPlay(ctx) { yield* suppressChosenFromPile(ctx, ctx.me, 2, { optional: true, prompt: "Untold — suppress a trait under Untold? (up to 2)" }); },
    *score(ctx) { return underOf(ctx.card).length; },
  },
  "mufflemops": { ...genePool(-1), *score(ctx) { return classCount(ctx.me, "Moonling"); } },
  "urf": {
    ...genePool(-3),
    *onTurnStart(ctx) { if (yield* askYes(ctx, "Urf — discard Urf from your pile to draw 3?")) { if (yield* ctx.discardTrait(ctx.me, ctx.card.uid)) ctx.draw(3); } },
  },
  "feisty": {
    ...genePool(+1),
    *cost(ctx) {
      const c = yield* drawReveal(ctx);
      if (c && hasColour(c, "Green")) { for (const o of ctx.opponents()) adjustGenePool(ctx.g, o, +1); ctx.say("Feisty: green! Every friend's gene pool +1."); }
      return true;
    },
  },
  "atavism": {
    *onPlay(ctx) {
      for (const c of ctx.me.traitPile.filter((x) => x.uid !== ctx.card.uid && isGPCard(x) && !isDominant(x) && !x.attachedTo)) yield* suppressFromPile(ctx, ctx.me, c.uid);
      ctx.me.genePool = 5;
      ctx.say(`${ctx.me.name}'s gene pool is set to 5.`);
    },
  },
  "grobblebobble": {},
  "umbleboos": {
    ...genePool(-2),
    ability: {
      from: "hand", label: "Play Umbleboos into a big Gene Pool",
      eligible: (g, p) => g.players.some((x) => x.genePool >= 6),
      *use(ctx) {
        const opts = ctx.g.players.filter((x) => x.genePool >= 6);
        const t = yield ctx.ask.player({ prompt: "Umbleboos — into whose pile (Gene Pool 6+)?", options: opts.map((x) => ({ id: x.id, name: x.name })) });
        const who = opts.find((x) => x.id === (t && t.id)) || opts[0];
        if (who && inHand(ctx.me, ctx.card.uid)) { ctx.me.hand.splice(ctx.me.hand.findIndex((c) => c.uid === ctx.card.uid), 1); placeInPile(ctx.g, who, ctx.card); ctx.say(`Umbleboos landed in ${who.name}'s pile: gene pool −2.`); }
      },
    },
    reactive: {
      window: ANY_TIME,
      eligible: (g, h) => g.players.some((x) => x.id !== h.id && x.genePool >= 6),
      intoPile: (g, h) => g.players.filter((x) => x.id !== h.id && x.genePool >= 6).sort((a, b) => b.genePool - a.genePool)[0],
      *respond(ctx) { const owner = pileOf(ctx.g, ctx.card.uid); if (owner && owner.id !== ctx.me.id) adjustGenePool(ctx.g, owner, -2); },
    },
  },
  "gob lopters": {
    canPlay: (g, p, c) => p.hand.filter((x) => x.uid !== c.uid).length >= 2 && g.players.length > 1,
    *cost(ctx) {
      const opp = yield* pickOpponent(ctx, "Gob Lopters — give 2 random cards to whom?");
      if (!opp) return false;
      const pool = ctx.me.hand.filter((c) => c.uid !== ctx.card.uid);
      for (let k = 0; k < 2 && pool.length; k++) { const c = pool.splice(Math.floor(ctx.g.rng() * pool.length), 1)[0]; takeFromHand(ctx.me, opp, c.uid); }
      ctx.say(`${ctx.me.name} gave ${opp.name} 2 random cards.`);
      return true;
    },
  },
  "whimsy": {
    *cost(ctx) {
      const c = yield* drawReveal(ctx);
      ctx.card.whimsy = c ? c.uid : null;
      if (c && isDominant(c)) {
        discardFromHand(ctx.g, ctx.me, c.uid);
        discardFromHand(ctx.g, ctx.me, ctx.card.uid);
        ctx.say("Whimsy drew a dominant — both are discarded.");
        return false;
      }
      return true;
    },
    *onPlay(ctx) {
      const c = ctx.me.hand.find((x) => x.uid === ctx.card.whimsy);
      if (c && !hasAction(c) && canPlayCard(ctx.g, ctx.me, c, EFFECTS)) yield* ctx.playNow(c.uid);
    },
  },
  "chemotroph": {
    canPlay: (g, p) => p.traitPile.some((c) => !isDominant(c) && !c.attachedTo) && p.traitPile.filter((c) => !isDominant(c)).length >= 2,
    *cost(ctx) { return (yield* suppressChosenFromPile(ctx, ctx.me, 1, { prompt: "Chemotroph — suppress a trait from your pile", prefer: null })).length > 0; },
    *onPlay(ctx) { yield* playOneMore(ctx); },
  },
  "baffling": {
    *onPlay(ctx) {
      yield* suppressChosenFromPile(ctx, ctx.me, 1, { prompt: "Baffling — suppress a trait from your pile", prefer: null });
      const opp = yield* pickOpponent(ctx, "Baffling — move it to whose pile?");
      const i = ctx.me.traitPile.findIndex((c) => c.uid === ctx.card.uid);
      if (opp && i >= 0) { liftFromPile(ctx.g, ctx.me, ctx.card.uid, EFFECTS); placeInPile(ctx.g, opp, ctx.card); ctx.say(`Baffling moved to ${opp.name}'s pile.`); }
    },
  },
  "effervescent": {
    *onPlay(ctx) {
      for (let k = 0; k < 10; k++) {
        const [c] = ctx.draw(1);
        if (!c) break;
        yield* suppressFromHand(ctx, ctx.me, c.uid);
        if (!(isDeep(c) || isGlitter(c))) break;
      }
    },
  },
  "hidden": { *onPlay(ctx) { const c = yield* stealWhere(ctx, (x) => !isDominant(x), "Hidden — steal a trait (then it's suppressed)"); if (c) yield* suppressFromPile(ctx, ctx.me, c.uid); } },
  "lure": {
    *onPlay(ctx) {
      const right = rightOf(ctx.g, ctx.me);
      if (right.id === ctx.me.id) return;
      const col = yield* askColour(ctx, `Lure — ${ctx.me.name} suppresses every card of which colour from their hand?`, { colourless: true, player: right });
      for (const c of ctx.me.hand.filter((x) => hasColour(x, col))) yield* suppressFromHand(ctx, ctx.me, c.uid);
    },
  },
  "mimsy": {
    *onPlay(ctx) {
      const opp = yield* pickOpponent(ctx, "Mimsy — give a card to whom?");
      const [c] = opp ? yield* giveCards(ctx, opp, 1) : [];
      if (!c) return;
      for (const x of ctx.me.hand.filter((y) => coloursOf(c).some((k) => hasColour(y, k)))) yield* suppressFromHand(ctx, ctx.me, x.uid);
    },
  },
  "translucent": { *onPlay(ctx) { yield* suppressChosenFromHand(ctx, ctx.me, 1); } },
  "whip tail": { *onPlay(ctx) { yield* suppressChosenFromPile(ctx, ctx.me, 1); } },
  "bubbly": {
    worldsEnd: true,
    *onWorldsEnd(ctx) { const c = yield* drawReveal(ctx); if (c && (hasColour(c, "Blue") || hasColour(c, "Colorless"))) yield* discardOwnTrait(ctx, ctx.me, () => true, "Bubbly — discard a trait from your pile"); },
  },
  "ephemeral": {
    worldsEnd: true,
    *onWorldsEnd(ctx) { const c = yield* drawReveal(ctx); if (c && (hasColour(c, "Purple") || hasColour(c, "Colorless"))) { if (returnTraitToHand(ctx.g, ctx.me, ctx.card.uid, EFFECTS)) ctx.say("Ephemeral faded back into its owner's hand."); } },
  },
  "undulating": { worldsEnd: true, *onWorldsEnd(ctx) { yield* suppressChosenFromPile(ctx, ctx.me, 1, { prompt: "Undulating — suppress a trait from your pile" }); } },

  /* ================= Shadow Puppets ================= */
  "cracked": {
    *onPlay(ctx) {
      const c = yield* revealTop(ctx);
      if (!c) return;
      if (hasColour(c, "Purple")) yield* swapSelfWith(ctx, () => true, "Cracked — swap with a friend's trait");
      if (hasColour(c, "Blue")) { const hit = yield* pickTrait(ctx, opponentTraits(ctx), "Cracked — return a friend's trait to their hand"); if (hit) returnTraitToHand(ctx.g, hit.player, hit.card.uid, EFFECTS); }
      if (hasColour(c, "Red")) yield* stealWhere(ctx, () => true, "Cracked — steal a trait");
    },
  },
  "furp": { ...genePool(-2), *onPlay(ctx) { yield* genePool(-2).onPlay(ctx); yield* stealWhere(ctx, () => true, "Furp — steal a trait"); } },
  "imperfect": {
    *onPlay(ctx) {
      const c = yield* revealTop(ctx);
      if (!c) return;
      if (hasColour(c, "Colorless") && coloursOf(c).length === 1) {
        const opp = yield* pickOpponent(ctx, "Imperfect — move it to which friend's pile?");
        if (opp && ownPileHas(ctx)) { liftFromPile(ctx.g, ctx.me, ctx.card.uid, EFFECTS); placeInPile(ctx.g, opp, ctx.card); }
      } else yield* swapSelfWith(ctx, () => true, "Imperfect — swap with a friend's trait");
    },
  },
  "soft": {
    *onPlay(ctx) {
      const c = yield* revealTop(ctx);
      if (!c) return;
      let pick = hasColour(c, "Blue") ? "up" : hasColour(c, "Red") ? "down" : null;
      if (hasColour(c, "Colorless")) pick = yield* askChoice(ctx, "Soft — colorless: choose", [{ uid: "up", name: "Gene Pool +1" }, { uid: "down", name: "Gene Pool −1 and play 1" }]);
      if (pick === "up") adjustGenePool(ctx.g, ctx.me, +1);
      if (pick === "down") { adjustGenePool(ctx.g, ctx.me, -1); yield* playOneMore(ctx); }
    },
  },
  "strung up": { *onPlay(ctx) { const c = topOfDeck(ctx.g); if (c) yield* tell(ctx, `Strung Up — the top of the deck is ${c.name}.`, c); yield* playOneMore(ctx); } },
  "stuffy": {
    *onPlay(ctx) {
      for (const o of ctx.opponents()) { const [c] = randomCardsFromHand(ctx.g, o, 1); if (c) takeFromHand(o, ctx.me, c.uid); drawCard(ctx.g, o); }
      ctx.say("Stuffy: every friend handed over a random card, then drew 1.");
    },
  },
  "velvet": { *onPlay(ctx) { const c = yield* revealTop(ctx); if (c) yield* stealWhere(ctx, (x) => coloursOf(c).some((k) => hasColour(x, k)), `Velvet — steal a ${coloursOf(c).join("/").toLowerCase()} trait`); } },
  "wuhbumbo": {
    *onPlay(ctx) {
      const moving = ctx.g.players.map((p) => randomCardsFromHand(ctx.g, p, 1)[0] || null);
      ctx.g.players.forEach((p, i) => { const c = moving[i]; if (c) takeFromHand(p, rightOf(ctx.g, p), c.uid); });
      ctx.say("Wuhbumbo: everyone passed a random card right.");
      yield* playOneMore(ctx);
    },
  },
  "bound": {
    *onPlay(ctx) {
      const top = ctx.g.traitDeck.slice(0, 4);
      if (!top.length) return;
      yield* tell(ctx, `Bound — the top 4 are ${top.map((c) => `${c.name} (${faceValue(c)})`).join(", ")}.`, top[0]);
      yield* drawAndMayPlay(ctx, 1);
      for (const c of top.slice(1).filter(isNegative)) {
        if (!ctx.g.traitDeck.includes(c) || (isDominant(c))) continue;
        const t = yield ctx.ask.player({ prompt: `Bound — play ${c.name} (${faceValue(c)}) into a pile? Skip to leave it.`, optional: true, options: ctx.g.players.map((p) => ({ id: p.id, name: p.name })) });
        const who = t && ctx.g.players.find((p) => p.id === t.id);
        if (!who) continue;
        ctx.g.traitDeck.splice(ctx.g.traitDeck.indexOf(c), 1);
        placeInPile(ctx.g, who, c);
        ctx.say(`Bound dropped ${c.name} into ${who.name}'s pile.`);
      }
    },
  },
  "wojo mon": {
    *onPlay(ctx) {
      const opp = yield* pickOpponent(ctx, "Wojo Mon — swap Gene Pools with whom?");
      if (!opp || opp.traitPile.some((c) => norm(c.name) === "popplebelly") || ctx.me.traitPile.some((c) => norm(c.name) === "popplebelly")) return;
      [ctx.me.genePool, opp.genePool] = [opp.genePool, ctx.me.genePool];
      ctx.say(`${ctx.me.name} and ${opp.name} swapped Gene Pools.`);
    },
  },
  "self-doubt": {
    *score(ctx) {
      const pool = ctx.me.traitPile.filter((c) => !isDominant(c));
      return pool.filter((c) => coloursOf(c).length === 1 && pool.filter((x) => hasColour(x, coloursOf(c)[0])).length === 1).reduce((n, c) => n + faceValue(c), 0);
    },
  },
  "stitched": {
    *onTurnStart(ctx) {
      if (!ctx.me.traitPile.some((c) => isPositive(c) && !isLocked(ctx.me, c, "discard"))) return;
      if (!(yield* askYes(ctx, "Stitched — discard a positive trait to play 1 (action ignored)?"))) return;
      if (yield* discardOwnTrait(ctx, ctx.me, isPositive, "Stitched — discard a positive trait")) yield* mayPlay(ctx, ctx.me.hand.slice(), { ignoreAction: true, label: "Stitched — play 1 (action ignored)" });
    },
  },
  "yabba bo": {
    *onTurnStart(ctx) {
      if (!ctx.me.hand.length || !(yield* askYes(ctx, "Yabba Bo — give an opponent 1 card from your hand?"))) return;
      const opp = yield* pickOpponent(ctx, "Yabba Bo — give it to whom?");
      if (opp) yield* giveCards(ctx, opp, 1);
    },
  },
  "immutable": { *onTurnStart(ctx) { if (yield* askYes(ctx, "Immutable — suppress 1 trait in your pile?")) yield* suppressChosenFromPile(ctx, ctx.me, 1, { optional: true }); } },
  "tumpleyo": { *score(ctx) { return { 4: -4, 3: 2, 2: 4, 1: 8 }[ctx.me.genePool] || 0; } },
  "fumboh": {
    ...genePool(-2),
    *onTurnStart(ctx) { if (ctx.me.hand.length && (yield* askYes(ctx, "Fumboh — discard Fumboh from your pile to play another trait?"))) { if (yield* ctx.discardTrait(ctx.me, ctx.card.uid)) ctx.grantPlay(1); } },
  },
  "broken": {
    reactive: {
      window: "traitPlayed",
      eligible: (g, h, ev) => Boolean(ev.actor) && ev.actor.id !== h.id && ev.card && !isDominant(ev.card),
      intoPile: (g, h, ev) => ev.actor,
      *respond(ctx, ev) {
        ev.cancelled = true;
        const from = pileOf(ctx.g, ev.card.uid);
        if (from && moveTrait(ctx.g, from, ctx.me, ev.card.uid, EFFECTS)) ctx.say(`${ctx.me.name} broke in and stole ${ev.card.name}.`);
        if (ownTurn(ctx.g, ev.actor)) { ctx.g.playsLeft += 1; ctx.say(`${ev.actor.name} may play another trait.`); }
      },
    },
  },
  "toh": {
    reactive: {
      window: "traitRemoved",
      eligible: (g, h, ev) => ev.how === "discard" && ev.owner && ev.owner.id === h.id && !(ev.by && ev.by.dominant) && g.discard.some((c) => c.uid === ev.card.uid),
      *respond(ctx, ev) { if (takeFromDiscard(ctx.g, ctx.me, ev.card.uid)) ctx.say(`Toh: ${ev.card.name} went back to ${ctx.me.name}'s hand.`); },
    },
  },
  "too many eyes": {
    ability: {
      from: "hand", label: "Play Too Many Eyes into any trait pile",
      eligible: (g, p, c) => canPlayCard(g, p, c, EFFECTS),
      *use(ctx) {
        const t = yield ctx.ask.player({ prompt: "Too Many Eyes — into whose pile?", options: ctx.g.players.map((p) => ({ id: p.id, name: p.name })) });
        const who = ctx.g.players.find((p) => p.id === (t && t.id)) || ctx.me;
        if (inHand(ctx.me, ctx.card.uid)) { ctx.me.hand.splice(ctx.me.hand.findIndex((c) => c.uid === ctx.card.uid), 1); placeInPile(ctx.g, who, ctx.card); ctx.say(`Too Many Eyes opened in ${who.name}'s pile.`); }
      },
    },
    reactive: { window: ANY_TIME, intoAnyPile: true },
  },
  "womp": {
    reactive: {
      window: "turnStart",
      eligible: (g, h, ev) => Boolean(ev.actor) && ev.actor.id !== h.id,
      intoPile: (g, h, ev) => ev.actor,
      *respond(ctx, ev) { ctx.g.playsLeft = 0; ctx.g.stabilizeWaived = true; ctx.say(`Womp! ${ev.actor.name}'s turn is skipped.`, true); },
    },
  },
  "yobondo": {
    reactive: {
      window: "traitRemoved",
      eligible: (g, h, ev) => ev.owner && ev.owner.id === h.id && ev.by && ev.by.playerId != null && ev.by.playerId !== h.id && !ev.by.dominant && (ev.how === "discard" || ev.how === "move"),
      *respond(ctx, ev) {
        // The effect lands on Yobondo instead: the trait comes back, Yobondo goes.
        const at = findAnywhere(ctx.g, ev.card.uid);
        if (!at) return;
        if (at.where === "discard") {
          if (!(yield* discardToPile(ctx, ctx.me, ev.card, "Yobondo"))) return;
          yield* ctx.discardTrait(ctx.me, ctx.card.uid);
        } else if (at.where === "traitPile" && at.player.id !== ctx.me.id) {
          const thief = at.player;
          relocate(ctx.g, thief, ctx.me, ev.card.uid, EFFECTS);
          relocate(ctx.g, ctx.me, thief, ctx.card.uid, EFFECTS);
        }
        ctx.say(`Yobondo took the hit for ${ev.card.name}.`);
      },
    },
  },
  "dark thoughts": {
    *onPlay(ctx) {
      yield* stealWhere(ctx, () => true, "Dark Thoughts — steal a trait");
      if (ownPileHas(ctx)) yield* suppressFromPile(ctx, ctx.me, ctx.card.uid, { prefer: null });
    },
  },
  "drowned": {
    *onPlay(ctx) {
      for (const o of ctx.opponents()) { yield* suppressRandomFromHand(ctx, ctx.me, o, 1); stabilizeNow(ctx.g, o, ctx.card); }
    },
  },
  "inescapable": {
    *onPlay(ctx) { for (const p of ctx.playersInOrder()) yield* suppressChosenFromHand(makeCtx(ctx.g, p, ctx.card, EFFECTS), p, 1, { prefer: p.id === ctx.me.id ? ctx.card : null }); },
  },
  "possessed": {
    *onPlay(ctx) { const o = yield* pickOpponent(ctx, "Possessed — suppress 2 from whose hand?", (x) => x.hand.length > 0); if (o) yield* suppressRandomFromHand(ctx, ctx.me, o, 2); },
  },
  "repressed": {
    *onPlay(ctx) {
      if (ctx.me.traitPile.filter((c) => c.uid !== ctx.card.uid).length > 6) return;
      const hit = yield* pickTrait(ctx, opponentTraits(ctx, (c) => !isDominant(c) && !c.attachedTo), "Repressed — suppress which trait?", false, false);
      if (hit) yield* suppressFromPile(makeCtx(ctx.g, hit.player, ctx.card, EFFECTS), hit.player, hit.card.uid, { prefer: null });
    },
  },
  "umbral": {
    *onPlay(ctx) {
      const opp = yield* pickOpponent(ctx, "Umbral — swap hands with whom?");
      if (opp) { [ctx.me.hand, opp.hand] = [opp.hand, ctx.me.hand]; ctx.say(`${ctx.me.name} swapped hands with ${opp.name}.`); }
      for (const c of ctx.me.hand.slice()) yield* suppressFromHand(ctx, ctx.me, c.uid);
    },
  },
  "shrouded": {
    *onPlay(ctx) { yield* suppressChosenFromHand(ctx, ctx.me, 1); },
    *onTurnStart(ctx) {
      if (!underOf(ctx.card).length || !(yield* askYes(ctx, `Shrouded — draw the ${underOf(ctx.card).length} card(s) suppressed under it?`))) return;
      ctx.me.hand.push(...ctx.card.under);
      ctx.card.under = [];
    },
  },
  "quiet": { worldsEnd: true, *onWorldsEnd(ctx) { yield* suppressChosenFromPile(ctx, ctx.me, 1, { filter: isPositive, prompt: "Quiet — suppress a positive trait from your pile", prefer: null }); } },
};
Object.assign(EFFECTS, I);

/* ---------------- ages and catastrophes ---------------- */
Object.assign(AGES, {
  "a quiet moment": {
    *each(ctx) {
      if (!ctx.me.hand.length) { ctx.draw(4); ctx.say(`${ctx.me.name} started with an empty hand and drew 4.`); return; }
      const picks = yield* chooseCards(ctx, ctx.me, ctx.me.hand.filter(canDiscardFromHand), { prompt: "A Quiet Moment — discard up to 3?", count: 0, max: 3, optional: true });
      for (const c of picks) discardFromHand(ctx.g, ctx.me, c.uid);
    },
  },
  "age of reverie": {
    *each(ctx) {
      yield* suppressRandomFromHand(ctx, ctx.me, ctx.me, 1);
      if (ctx.me.hand.length) { const [c] = yield* chooseCards(ctx, ctx.me, ctx.me.hand.slice(), { prompt: "Age of Reverie — pass 1 card left", count: 1 }); if (c) takeFromHand(ctx.me, leftOf(ctx.g, ctx.me), c.uid); }
    },
  },
  "age of solitude": { *each(ctx) { yield* suppressChosenFromHand(ctx, ctx.me, 1, { prefer: null }); } },
  "fading away": {
    *afterResolved(ctx, card) {
      if (!card || isDominant(card) || !ctx.me.traitPile.some((c) => c.uid === card.uid)) return;
      yield* suppressFromPile(ctx, ctx.me, card.uid, { prefer: null });
    },
  },
  "glitterstorm": {
    *each(ctx) {
      if (!ctx.me.hand.length) return;
      const max = Math.min(3, ctx.me.hand.length);
      const n = Number(yield* askChoice(ctx, "Glitterstorm — discard how many at random?", [1, 2, 3].filter((x) => x <= max).map((x) => ({ uid: String(x), name: `${x}` }))));
      yield* discardBlind(ctx, ctx.me, ctx.me, n, `Glitterstorm — discard ${n} at random`);
      ctx.restabilize();
    },
  },
  "moonlight": { *each(ctx) { if (ctx.me.genePool >= 4) yield* discardFromOwnHand(ctx, ctx.me, 1); else ctx.draw(2); } },
  "sunshine and tea parties": { *each(ctx) { yield* drawReveal(ctx); } },
  "unusual friends": { *onTraitPlayed(ctx, ev) { if (isDeep(ev.card) || isMoon(ev.card) || isGlitter(ev.card)) { ctx.draw(2); ctx.say(`Unusual Friends: ${ctx.me.name} drew 2.`); } } },
  "shadow puppets": {
    *each(ctx) {
      if (!(yield* askYes(ctx, "Shadow Puppets — swap hands with an opponent?"))) return;
      const opp = yield* pickOpponent(ctx, "Shadow Puppets — swap hands with whom?");
      if (opp) { [ctx.me.hand, opp.hand] = [opp.hand, ctx.me.hand]; ctx.say(`${ctx.me.name} swapped hands with ${opp.name}.`); }
    },
  },
  "toddles' emporium of lost things": { *each(ctx) { ctx.draw(3); yield* discardBlind(ctx, ctx.me, ctx.me, 2, "Toddles' Emporium — discard 2 at random"); } },
});
Object.assign(CATASTROPHES, {
  "abyss stares back": {
    gp: -1,
    *each(ctx) { for (const c of ctx.me.hand.slice()) yield* suppressFromHand(ctx, ctx.me, c.uid, { prefer: null }); ctx.restabilize(); },
    *weScore(ctx) { const out = {}; for (const p of ctx.g.players) if (p.traitPile.length >= 12) out[p.id] = -5; return out; },
  },
  "isolation": {
    gp: -1,
    *each(ctx) { if (ctx.me.hand.length <= 3) { yield* suppressRandomFromHand(ctx, ctx.me, ctx.me, 1); ctx.restabilize(); } },
    *weScore(ctx) { const out = {}; for (const p of ctx.g.players) if (p.hand.length && p.hand.length <= 3) out[p.id] = Math.max(...p.hand.map(faceValue)); return out; },
  },
  "moonpocalypse": {
    gp: 0,
    *each(ctx) {
      const to = Math.max(4, ctx.me.genePool - 2);
      if (to < ctx.me.genePool && adjustGenePool(ctx.g, ctx.me, to - ctx.me.genePool)) ctx.say(`${ctx.me.name}'s gene pool drops to ${to}.`);
    },
    *weScore(ctx) { const out = {}; for (const p of ctx.g.players) if (p.genePool >= 4) out[p.id] = -5; return out; },
  },
  "too much pink": {
    gp: -1,
    *each(ctx) { for (const c of ctx.me.hand.slice()) discardFromHand(ctx.g, ctx.me, c.uid); ctx.me.flags.drawAtStart = 4; },
    *weScore(ctx) {
      const c = topOfDeck(ctx.g);
      const out = {};
      if (!c) return out;
      for (const p of ctx.g.players) { const n = p.traitPile.filter((x) => coloursOf(c).some((k) => hasColour(x, k))).length; if (n) out[p.id] = n; }
      return out;
    },
  },
  "regret": {
    gp: -1,
    *each(ctx) { const hit = yield* pickTrait(ctx, myTraits(ctx), "Regret — return a trait from your pile to your hand"); if (hit) returnTraitToHand(ctx.g, ctx.me, hit.card.uid, EFFECTS); },
    *weScore(ctx) { const out = {}; for (const p of ctx.g.players) if (p.hand.length) out[p.id] = -Math.min(...p.hand.map(faceValue)); return out; },
  },
});
