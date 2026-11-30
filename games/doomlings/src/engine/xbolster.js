/**
 * Doomlings — the 40-card bolster packs: Castle Glass, Mokoko Village and
 * Nightflower Island. Mostly ordinary traits; the new ideas are classes
 * (Fish, Coral, Shell), "OR" choices that Intrepid lets you take both of, and
 * next-turn bans ("But you must remind them").
 */

/** Stabilize a player to an exact hand size now: draw up, or they choose discards. */
function* stabilizeToN(ctx, player, n) {
  let guard = 0;
  while (player.hand.length < n && guard++ < 20) if (!drawCard(ctx.g, player)) break;
  const extra = player.hand.length - n;
  if (extra > 0) {
    const ok = player.hand.filter(canDiscardFromHand);
    const picks = yield* chooseCards(ctx, player, ok, { prompt: `Stabilize to ${n} — discard ${extra}`, count: Math.min(extra, ok.length), max: Math.min(extra, ok.length) });
    for (const c of picks) discardFromHand(ctx.g, player, c.uid);
  }
}
/** Intrepid: "If an effect has 2 choices with an 'OR', you may do both." */
const intrepid = (p) => p.traitPile.some((c) => norm(c.name) === "intrepid");
/** An "A OR B" choice. Returns ["a"], ["b"] or both under Intrepid. */
function* orChoice(ctx, prompt, a, b, player = ctx.me) {
  const opts = [{ uid: "a", name: a }, { uid: "b", name: b }];
  if (intrepid(player)) opts.push({ uid: "ab", name: "Both (Intrepid)" });
  const pick = yield* chooseOne(ctx, player, prompt, opts);
  return pick === "ab" ? ["a", "b"] : [pick];
}
/** Count a kind of trait across every pile. */
const countAll = (g, test) => g.players.reduce((n, p) => n + p.traitPile.filter(test).length, 0);
/** "Discard this" at World's End. */
const weDiscardSelf = {
  worldsEnd: true,
  *onWorldsEnd(ctx) { if (yield* ctx.discardTrait(ctx.me, ctx.card.uid)) ctx.say(`${ctx.card.name} was discarded at World's End.`); },
};
/** Pile-count scorers by name prefix ("Value is equal to the number of Kidneys"). */
const valueByPrefix = (prefix, all) => ({ *score(ctx) { return (all ? ctx.g.players : [ctx.me]).reduce((n, p) => n + p.traitPile.filter((c) => norm(c.name).startsWith(prefix)).length, 0); } });
/** Play-at-any-time card whose effect runs on landing. */
const anyTime = (effect, eligible) => ({
  ability: eligible ? { ...playFreeAbility, eligible: (g, p, c) => eligible(g, p, c) && canPlayCard(g, p, c, EFFECTS) } : playFreeAbility,
  reactive: { window: ANY_TIME, eligible: eligible ? (g, p, ev, c) => eligible(g, p, c) : undefined, *respond(ctx) { if (effect) yield* effect(ctx); } },
  *onPlay(ctx) { if (effect) yield* effect(ctx); },
});
const bestOppBy = (ctx, f) => ctx.opponents().reduce((best, o) => (!best || f(o) > f(best) ? o : best), null);

Object.assign(EFFECTS, {
  /* ======================= Castle Glass ======================= */
  "aposematic": { *onPlay(ctx) { ctx.draw(1); yield* playOneMore(ctx); } },
  "benthic": {
    *onPlay(ctx) {
      const [c] = yield* chooseCards(ctx, ctx.me, ctx.me.hand.filter(canDiscardFromHand), { prompt: "Benthic — discard 1 to play another trait?", count: 0, max: 1, optional: true });
      if (c && discardFromHand(ctx.g, ctx.me, c.uid)) yield* playOneMore(ctx);
    },
  },
  "biochromatic": {
    *onPlay(ctx) {
      for (const o of ctx.opponents()) { discardWhere(ctx.g, o, (c) => hasColour(c, "Colorless") && canDiscardFromHand(c)); stabilizeNow(ctx.g, o, ctx.card); }
      ctx.say("Biochromatic: opponents discarded their colorless cards and stabilized.");
    },
  },
  "brainy": { *onPlay(ctx) { banOpponents(ctx, { noColour: "Purple", text: "cannot play purple traits" }); } },
  "copper band": { *onPlay(ctx) { yield* mayPlay(ctx, ctx.me.hand.slice(), { filter: (c) => faceValue(c) === 1, label: "Copper Band — play a face value 1 trait" }); } },
  "crystal skeleton": {
    *onPlay(ctx) {
      for (const p of ctx.playersInOrder()) { discardWhere(ctx.g, p, (c) => isDominant(c) && canDiscardFromHand(c)); stabilizeNow(ctx.g, p, ctx.card); }
      ctx.say("Crystal Skeleton: everyone discarded the dominants in their hand and stabilized.");
    },
  },
  "fish collector": {
    *onPlay(ctx) {
      const used = new Set();
      for (let k = 0; k < 2; k++) {
        const cands = opponentTraits(ctx, (c) => faceValue(c) === 1).filter((x) => !used.has(x.player.id));
        const hit = yield* pickTrait(ctx, cands, `Fish Collector — steal a face value 1 (${k + 1} of 2)`, true);
        if (!hit) break;
        if (moveTrait(ctx.g, hit.player, ctx.me, hit.card.uid, EFFECTS)) { used.add(hit.player.id); ctx.say(`${ctx.me.name} stole ${hit.card.name} from ${hit.player.name}.`); }
      }
    },
  },
  "fragmentation": { *onPlay(ctx) { yield* stabilizeToN(ctx, ctx.me, 4); yield* playOneMore(ctx); } },
  "glass predator": { *onPlay(ctx) { yield* stealWhere(ctx, () => true); yield* playOneMore(ctx); } },
  "guanine crystals": {
    *onPlay(ctx) {
      if (!myTurn(ctx)) return;
      ctx.g.noStabilizeFor = ctx.me.id;
      ctx.g.insteadDraw = { pid: ctx.me.id, n: 2 };
      ctx.say(`${ctx.me.name} will draw 2 instead of stabilizing this turn.`);
    },
  },
  "harboring": { *onPlay(ctx) { if (myTurn(ctx)) { ctx.g.stabTo = { pid: ctx.me.id, n: 6, clock: ctx.g.clock }; ctx.say(`${ctx.me.name} stabilizes to 6 this turn.`); } } },
  "natural symmetry": {
    *onPlay(ctx) {
      const next = ctx.g.ageDeck[0];
      if (!next) return;
      for (const p of ctx.playersInOrder()) yield* tell(ctx, `Natural Symmetry — the next age is ${next.name}.`, next, p.id);
    },
  },
  "pteridines": { *onPlay(ctx) { yield* drawAndMayPlay(ctx, 1); } },
  "sandy": {
    *onPlay(ctx) {
      const next = ctx.g.ageDeck.shift();
      if (next) { ctx.g.ageDeck.push(next); ctx.say("Sandy: the next age went to the bottom of the age pile."); }
    },
  },
  "spiny fins": {
    *onPlay(ctx) {
      const played = yield* mayPlay(ctx, ctx.me.hand.slice(), { label: "Spiny Fins — play 1 (then it's discarded)" });
      if (played && !isDominant(played)) yield* ctx.discardTrait(ctx.me, played.uid);
    },
  },
  "spiral dome": { *onPlay(ctx) { ctx.draw(2); } },
  "spiral motion": {
    *onPlay(ctx) {
      if (ctx.g.spiralTurn === ctx.g.clock) { ctx.say("Spiral Motion only works once a turn."); return; }
      ctx.g.spiralTurn = ctx.g.clock;
      const played = yield* mayPlay(ctx, ctx.me.hand.slice(), { label: "Spiral Motion — play 1 (then it returns to your hand)" });
      if (played && !isDominant(played)) returnTraitToHand(ctx.g, ctx.me, played.uid, EFFECTS);
    },
  },
  "opulent": { *onPlay(ctx) { ctx.draw(1); yield* playOneMore(ctx); } },
  "pearl": {
    *onPlay(ctx) {
      const used = new Set();
      for (let k = 0; k < 5; k++) {
        const played = yield* mayPlay(ctx, ctx.me.hand.slice(), {
          filter: (c) => coloursOf(c).length > 0 && coloursOf(c).every((col) => !used.has(col)),
          ignoreAction: true, label: `Pearl — play a trait of a colour you haven't yet (${[...used].join(", ") || "none so far"})`,
        });
        if (!played) break;
        for (const col of coloursOf(played)) used.add(col);
      }
    },
  },
  "pip": {
    *onPlay(ctx) {
      const vals = [...new Set(ctx.me.hand.map(faceValue))].sort((a, b) => b - a);
      if (!vals.length) return;
      const v = Number(yield* askChoice(ctx, "Pip — play every trait of which face value?", vals.map((x) => ({ uid: String(x), name: `Face value ${x}` }))));
      for (const c of ctx.me.hand.filter((x) => faceValue(x) === v)) {
        if (inHand(ctx.me, c.uid) && canPlayCard(ctx.g, ctx.me, c, EFFECTS)) yield* ctx.playNow(c.uid, { ignoreAction: true });
      }
    },
  },
  "resplendent": { ...genePool(+1), *onPlay(ctx) { yield* genePool(+1).onPlay(ctx); yield* playOneMore(ctx); } },
  "radial symmetry": {
    *onTurnStart(ctx) {
      if (!ctx.me.hand.length || !(yield* askYes(ctx, "Radial Symmetry — discard every card of one colour from your hand?"))) return;
      const col = yield* askColour(ctx, "Radial Symmetry — discard which colour from your hand?", { colourless: true });
      discardWhere(ctx.g, ctx.me, (c) => hasColour(c, col) && canDiscardFromHand(c));
    },
  },
  "sunny": anyTime(function* (ctx) { yield* stabilizeToN(ctx, ctx.me, 8); ctx.say(`Sunny: ${ctx.me.name} stabilized to 8.`); }),
  "mucous coating": { *score(ctx) { return classCount(ctx.me, "Coral") ? 3 : 0; } },
  "thermal tolerance": { *score(ctx) { const o = bestOppBy(ctx, (p) => colourCount(p, "Red")); return o ? colourCount(o, "Red") : 0; } },
  "tidal tolerance": { *score(ctx) { const o = bestOppBy(ctx, (p) => colourCount(p, "Blue")); return o ? colourCount(o, "Blue") : 0; } },
  "porous": genePool(+1),
  "conchomancy": anyTime(function* (ctx) { yield* peekAges(ctx, 1); }),
  "countershading": {
    ability: {
      from: "hand", ownTurn: true, label: "Play Countershading instead of stabilizing",
      eligible: (g, p) => g.playsLeft === 0 && !g.pending,
      *use(ctx) {
        const played = yield* ctx.playNow(ctx.card.uid);
        if (played) { ctx.g.noStabilizeFor = ctx.me.id; ctx.say(`${ctx.me.name} skips stabilizing (Countershading).`); }
      },
    },
  },
  "sea glass": anyTime(null),

  /* ======================= Mokoko Village ======================= */
  "concealed": { *onPlay(ctx) { yield* discardOwnTrait(ctx, ctx.me, (c) => faceValue(c) >= 2, "Concealed — discard a face value 2 or higher from your pile"); yield* playOneMore(ctx); } },
  "distrusted": {
    *onPlay(ctx) {
      const gone = yield* discardOwnTrait(ctx, ctx.me, () => true, "Distrusted — discard a trait to draw 1?", true);
      if (gone) yield* drawAndMayPlay(ctx, 1);
    },
  },
  "feared": {
    *onPlay(ctx) {
      yield* discardOwnTrait(ctx, ctx.me, () => true, "Feared — discard a trait from your pile");
      yield* discardFromOwnHand(ctx, ctx.me, 1);
    },
  },
  "feng shui": {
    *onPlay(ctx) {
      const ok = ctx.me.hand.filter((c) => faceValue(c) >= 3 && canDiscardFromHand(c));
      const [c] = yield* chooseCards(ctx, ctx.me, ok, { prompt: "Feng Shui — discard a face value 3+ to play another trait?", count: 0, max: 1, optional: true });
      if (c && discardFromHand(ctx.g, ctx.me, c.uid)) yield* playOneMore(ctx);
    },
  },
  "lode": {
    *onPlay(ctx) {
      const col = yield* askColour(ctx, "Lode — choose a colour to throw away from the 5 you draw", { colourless: true });
      const drawn = ctx.draw(5);
      for (const c of drawn) if (hasColour(c, col)) discardFromHand(ctx.g, ctx.me, c.uid);
    },
  },
  "low mane": {
    *onPlay(ctx) {
      for (const p of ctx.playersInOrder()) if (yield* askYes(ctx, "Low Mane — stabilize to 5?", p)) yield* stabilizeToN(ctx, p, 5);
      if (handHasSame(ctx.me, 2) && (yield* askYes(ctx, "Low Mane — reveal 2 of the same colour to play another trait?"))) {
        const col = COLOURS.find((k) => ctx.me.hand.filter((c) => hasColour(c, k)).length >= 2);
        if (yield* revealFromHand(ctx, ctx.me, (c) => hasColour(c, col), 2, `Reveal 2 ${col.toLowerCase()} cards`)) yield* playOneMore(ctx);
      }
    },
  },
  "restorative": {
    *onPlay(ctx) {
      for (const p of ctx.playersInOrder()) {
        const picks = yield* chooseCards(ctx, p, p.hand.filter(canDiscardFromHand), { prompt: "Restorative — discard up to 3, then stabilize", count: 0, max: 3, optional: true });
        for (const c of picks) discardFromHand(ctx.g, p, c.uid);
        stabilizeNow(ctx.g, p, ctx.card);
      }
    },
  },
  "smithy": {
    *onPlay(ctx) {
      const greens = ctx.me.hand.filter((c) => hasColour(c, "Green"));
      if (greens.length >= 3 && (yield* askYes(ctx, "Smithy — reveal 2 greens to play 1 green?"))) {
        const shown = yield* revealFromHand(ctx, ctx.me, (c) => hasColour(c, "Green"), 2, "Reveal 2 green cards");
        if (shown) yield* mayPlay(ctx, ctx.me.hand.slice(), { filter: (c) => hasColour(c, "Green"), label: "Smithy — play a green trait" });
      }
      if (handHasSame(ctx.me, 2, "Red") && (yield* askYes(ctx, "Smithy — reveal 2 reds to discard 1 from your trait pile?"))) {
        if (yield* revealFromHand(ctx, ctx.me, (c) => hasColour(c, "Red"), 2, "Reveal 2 red cards")) yield* discardOwnTrait(ctx, ctx.me, () => true, "Smithy — discard a trait from your pile");
      }
    },
  },
  "steady@mokoko": {
    *onPlay(ctx) {
      ctx.draw(2);
      if (handColours(ctx.me).filter((c) => c !== "Colorless").length >= 4 || handColours(ctx.me).length >= 4) {
        ctx.say(`${ctx.me.name} revealed 4 different colours and drew 2 more.`);
        ctx.draw(2);
      }
    },
  },
  "veiled": {
    *onPlay(ctx) {
      const first = yield* askChoice(ctx, "Veiled — which first?", [{ uid: "d", name: "Discard 1 from your trait pile" }, { uid: "p", name: "Play the top of the discard pile" }]);
      const discardOne = () => discardOwnTrait(ctx, ctx.me, () => true, "Veiled — discard a trait from your pile");
      const playTop = () => playFromDiscardCard(ctx, ctx.g.discard[0], { ignoreAction: true });
      if (first === "d") { yield* discardOne(); yield* playTop(); } else { yield* playTop(); yield* discardOne(); }
    },
  },
  "excluded": {
    *onPlay(ctx) { ctx.draw(4); },
    *onLeave(ctx, ev) { if (ev.how === "discard") { ctx.draw(4); ctx.say(`Excluded was discarded: ${ctx.me.name} drew 4.`); } },
  },
  "subdued": { ...weDiscardSelf, *onPlay(ctx) { yield* playOneMore(ctx); } },
  "dryadic": { *score(ctx) { return -2 * colourCount(ctx.me, "Purple") + colourCount(ctx.me, "Green") + colourCount(ctx.me, "Red"); } },
  "teeny": { *score(ctx) { return ctx.me.traitPile.length <= 11 ? 2 * ctx.me.traitPile.filter(isDominant).reduce((n, c) => n + faceValue(c), 0) : 0; } },
  "ancestral": {
    worldsEnd: true,
    *onWorldsEnd(ctx) { yield* discardOwnTrait(ctx, ctx.me, () => true, "Ancestral — discard 1 from your trait pile?", true); },
    *score(ctx) { return 3 * COLOURS.filter((k) => colourCount(ctx.me, k) === 2).length; },
  },
  "cairnwalker": {
    worldsEnd: true,
    *onWorldsEnd(ctx) { ctx.card.cairn = yield* askColour(ctx, "Cairnwalker — score which colour's traits as 2 each?", { colourless: true }); },
    *score(ctx) {
      const col = ctx.card.cairn || COLOURS.slice().sort((a, b) => colourCount(ctx.me, b) - colourCount(ctx.me, a))[0];
      return ctx.me.traitPile.filter((c) => hasColour(c, col)).reduce((n, c) => n + (2 - faceValue(c)), 0);
    },
  },
  "facekeeper": {
    worldsEnd: true,
    *onWorldsEnd(ctx) {
      let n = 0;
      for (let k = 0; k < 3; k++) { if (!(yield* discardOwnTrait(ctx, ctx.me, () => true, `Facekeeper — discard a trait to reveal one from the deck? (${k}/3)`, true))) break; n++; }
      let bonus = 0;
      for (let k = 0; k < n; k++) { const c = topOfDeck(ctx.g); if (!c) break; ctx.g.traitDeck.shift(); ctx.g.discard.unshift(c); bonus += faceValue(c); ctx.say(`Facekeeper revealed ${c.name} (${faceValue(c)}).`); }
      ctx.card.keep = bonus;
    },
    *score(ctx) { return ctx.card.keep || 0; },
  },
  "gravetender": {
    worldsEnd: true,
    *onWorldsEnd(ctx) {
      const missing = COLOURS4.filter((k) => !colourCount(ctx.me, k)).length;
      const got = ctx.draw(missing).length;
      ctx.card.grave = 2 * got;
      if (got) ctx.say(`Gravetender: ${ctx.me.name} drew ${got} (+${2 * got}).`);
    },
    *score(ctx) { return ctx.card.grave || 0; },
  },
  "sundering": {
    *onTurnStart(ctx) {
      const col = yield* askColour(ctx, "Sundering — choose a colour; discard every trait of it in your pile", { colourless: true });
      for (const c of ctx.me.traitPile.filter((x) => hasColour(x, col) && x.uid !== ctx.card.uid)) yield* ctx.discardTrait(ctx.me, c.uid);
    },
  },
  "shunned": {
    *score(ctx) { return colourCount(ctx.me, "Purple") === 1 && hasColour(ctx.card, "Purple") ? 5 : 0; },
    *onLeave(ctx, ev) {
      if (ev.how !== "discard") return;
      for (let k = 0; k < 2; k++) if (!(yield* mayPlay(ctx, ctx.me.hand.slice(), { filter: (c) => hasColour(c, "Purple"), ignoreAction: true, label: `Shunned — play a purple (${k + 1} of 2)?` }))) break;
    },
  },
  "misfortune": { worldsEnd: true, *score(ctx) { return 2 * (ctx.me.flags.finalCatLoss || 0); } },
  "rejected": {
    *onPlay(ctx) { yield* playOneMore(ctx); },
    *onLeave(ctx) { if (adjustGenePool(ctx.g, ctx.me, +1)) ctx.say(`Rejected left: ${ctx.me.name}'s gene pool +1.`); },
  },
  "unusual": {
    *onPlay(ctx) { yield* playOneMore(ctx); },
    *onLeave(ctx) { yield* mayPlay(ctx, ctx.me.hand.slice(), { filter: isEffectless, label: "Unusual left your pile — play an effectless trait?" }); },
  },
  "abandoned": {
    ...genePool(+1),
    *onLeave(ctx, ev) { if (ev.how === "discard") yield* stealWhere(ctx, (c) => hasColour(c, "Red"), "Abandoned — steal a red trait"); },
  },
  "alert": anyTime(null, (g, p, c) => p.hand.filter((x) => x.uid !== c.uid && hasColour(x, "Red")).length >= 2),
  "entwined": anyTime(function* (ctx) { yield* discardOwnTrait(ctx, ctx.me, () => true, "Entwined — discard 1 from your trait pile"); }),
  "jacked": {
    canPlay: (g, p, c) => { const gr = colourCount(p, "Green"); return gr >= 3 || (gr >= 2 && p.hand.some((x) => x.uid !== c.uid && hasColour(x, "Red"))); },
    *cost(ctx) {
      if (colourCount(ctx.me, "Green") >= 3) return true;
      const [r] = yield* chooseCards(ctx, ctx.me, ctx.me.hand.filter((x) => x.uid !== ctx.card.uid && hasColour(x, "Red")), { prompt: "Jacked — discard a red from hand to play with 2 greens", count: 1 });
      return Boolean(r && discardFromHand(ctx.g, ctx.me, r.uid));
    },
  },
  "nurturing": {
    worldsEnd: true,
    *onWorldsEnd(ctx) {
      ctx.draw(1);
      if (yield* discardOwnTrait(ctx, ctx.me, (c) => faceValue(c) === 1, "Nurturing — discard a face value 1 to play another trait?", true)) {
        yield* mayPlay(ctx, ctx.me.hand.slice(), { ignoreAction: true, label: "Nurturing — play a trait (action ignored)" });
      }
    },
  },
  "virtuoso": { ...weDiscardSelf, *onPlay(ctx) { yield* swapSelfWith(ctx, (c) => faceValue(c) >= 3, "Virtuoso — swap with a face value 3+"); } },
  "bluesy": { ...genePool(+1), ...weDiscardSelf },
  "smooth": { ...anyTime(function* (ctx) { ctx.draw(1); }), ...weDiscardSelf },

  /* ======================= Nightflower Island ======================= */
  "blundering": {
    *onPlay(ctx) {
      for (const k of yield* orChoice(ctx, "Blundering", "Give 1 of your traits to an opponent", "Swap Blundering with another trait")) {
        if (k === "a") {
          const opp = yield* pickOpponent(ctx, "Blundering — give a trait to whom?");
          const hit = opp && (yield* pickTrait(ctx, myTraits(ctx, (c) => c.uid !== ctx.card.uid), "Blundering — give which trait?"));
          if (hit && moveTrait(ctx.g, ctx.me, opp, hit.card.uid, EFFECTS)) ctx.say(`${ctx.me.name} gave ${hit.card.name} to ${opp.name}.`);
        } else yield* swapSelfWith(ctx, () => true, "Blundering — swap with which trait?");
      }
    },
  },
  "corporeal": { *onPlay(ctx) { banOpponents(ctx, { noDominant: true, text: "cannot play dominants" }); } },
  "expressive": { *onPlay(ctx) { banOpponents(ctx, { noSwapSteal: true, text: "cannot swap or steal traits" }); } },
  "performative": { *onPlay(ctx) { banOpponents(ctx, { noFaceAtLeast: 4, text: "cannot play face value 4 or higher" }); } },
  "silence": { *onPlay(ctx) { banOpponents(ctx, { ignoreActions: true, text: "ignore actions" }); } },
  "honor": {
    *onPlay(ctx) {
      const opp = yield* pickOpponent(ctx, "Honor — choose an opponent", (o) => o.hand.length > 0);
      if (!opp) return;
      const pick = yield* askChoice(ctx, `Honor — ${ctx.me.name} asks for cards. Give…`, [{ uid: "two", name: "2 cards of your choice" }, { uid: "rand", name: "1 random card" }], opp);
      if (pick === "two") {
        const cs = yield* chooseCards(ctx, opp, opp.hand.slice(), { prompt: `Honor — give ${ctx.me.name} 2 cards`, count: 2 });
        for (const c of cs) takeFromHand(opp, ctx.me, c.uid);
      } else for (const c of randomCardsFromHand(ctx.g, opp, 1)) takeFromHand(opp, ctx.me, c.uid);
      ctx.say(`${opp.name} paid ${ctx.me.name} in cards (Honor).`);
    },
  },
  "mucus traps": {
    *onPlay(ctx) {
      const first = yield* askChoice(ctx, "Mucus Traps — which first?", [{ uid: "s", name: "Stabilize to 3" }, { uid: "d", name: "Draw 2" }]);
      if (first === "s") { yield* stabilizeToN(ctx, ctx.me, 3); ctx.draw(2); } else { ctx.draw(2); yield* stabilizeToN(ctx, ctx.me, 3); }
    },
  },
  "swashbuckler": {
    *onPlay(ctx) {
      for (const k of yield* orChoice(ctx, "Swashbuckler", "Gene Pool +1", "Play 1 more trait")) {
        if (k === "a") { if (adjustGenePool(ctx.g, ctx.me, +1)) ctx.say(`${ctx.me.name} gene pool +1.`); } else yield* playOneMore(ctx);
      }
    },
  },
  "swindler": {
    *onPlay(ctx) {
      const opp = yield* pickOpponent(ctx, "Swindler — give cards to whom?");
      if (!opp) return;
      for (const k of yield* orChoice(ctx, "Swindler", "Give 2 from your hand", "Give 1 from the discard pile")) {
        if (k === "a") { for (const c of yield* chooseCards(ctx, ctx.me, ctx.me.hand.slice(), { prompt: `Swindler — give ${opp.name} 2 cards`, count: 2 })) takeFromHand(ctx.me, opp, c.uid); }
        else {
          const [c] = yield* chooseCards(ctx, ctx.me, ctx.g.discard.slice(0, 12), { prompt: `Swindler — give ${opp.name} a card from the discard pile`, count: 1, from: "discard" });
          if (c) takeFromDiscard(ctx.g, opp, c.uid);
        }
      }
    },
  },
  "ohmpopo": { gpDelta: -1, *onPlay(ctx) { adjustGenePool(ctx.g, ctx.me, -1); ctx.draw(3); if (myTurn(ctx)) ctx.g.noStabilizeFor = ctx.me.id; ctx.say(`${ctx.me.name} drew 3 and won't stabilize this turn.`); } },
  "propeller fins": attach({ filter: (c) => hasNoClass(c), hostMod: () => ({ cls: "fish", points: 1 }) }),
  "buoyant": {
    *onPlay(ctx) {
      let actionUsed = false;
      for (let k = 0; k < 3; k++) {
        const [pick] = yield* chooseCards(ctx, ctx.me, ctx.me.hand.filter((c) => canPlayCard(ctx.g, ctx.me, c, EFFECTS)), { prompt: `Buoyant — play a trait (${k + 1} of 3)?`, count: 0, max: 1, optional: true });
        if (!pick) break;
        let ignore = true;
        if (!actionUsed && hasAction(pick)) { ignore = !(yield* askYes(ctx, `Buoyant — use ${pick.name}'s action? (only 1 action allowed)`)); actionUsed = !ignore; }
        yield* ctx.playNow(pick.uid, { ignoreAction: ignore });
      }
    },
  },
  "intrepid": {},
  "grim": {
    *onTurnStart(ctx) {
      if (!handHasSame(ctx.me, 2) || !(yield* askYes(ctx, "Grim — reveal 2 of the same colour and suppress 1?"))) return;
      const col = COLOURS.find((k) => ctx.me.hand.filter((c) => hasColour(c, k)).length >= 2);
      const shown = yield* revealFromHand(ctx, ctx.me, (c) => hasColour(c, col), 2, `Grim — reveal 2 ${col.toLowerCase()} cards`);
      if (!shown) return;
      const [one] = yield* chooseCards(ctx, ctx.me, shown, { prompt: "Grim — suppress which one?", count: 1 });
      if (one) yield* suppressFromHand(ctx, ctx.me, one.uid, { prefer: null });
    },
  },
  "collective": {
    ...genePool(+1),
    worldsEnd: true,
    *onWorldsEnd(ctx) {
      for (let k = 0; k < 3; k++) if (!(yield* mayPlay(ctx, ctx.me.hand.slice(), { filter: (c) => faceValue(c) <= 1, ignoreAction: true, label: `Collective — play a face value 1 or lower (${k + 1} of 3)?` }))) break;
    },
  },
  "kidney (13)": valueByPrefix("kidney", false),
  "swarm (11)": valueByPrefix("swarm", true),
  "umpples": {
    ...genePool(-2),
    *onTurnStart(ctx) {
      const pick = yield* askChoice(ctx, "Umpples — start of your turn", [{ uid: "a", name: "Discard 1 to draw 3" }, { uid: "b", name: "Draw 1 and say hi to Umpples" }, ...(intrepid(ctx.me) ? [{ uid: "ab", name: "Both (Intrepid)" }] : [])]);
      if (pick !== "b") { const [c] = yield* chooseCards(ctx, ctx.me, ctx.me.hand.filter(canDiscardFromHand), { prompt: "Umpples — discard 1", count: 1 }); if (c && discardFromHand(ctx.g, ctx.me, c.uid)) ctx.draw(3); }
      if (pick !== "a") { ctx.draw(1); ctx.say(`${ctx.me.name}: "Hi, Umpples!"`); }
    },
  },
  "neglected": {
    *onPlay(ctx) { yield* playOneMore(ctx); },
    *onTraitDiscarded(ctx, gone) {
      if (!gone || gone.uid === ctx.card.uid || !ctx.g.discard.some((c) => c.uid === gone.uid)) return;
      if (!ctx.me.traitPile.some((c) => c.uid === ctx.card.uid)) return;
      if (!(yield* askYes(ctx, `Neglected — return ${gone.name} to your pile and discard Neglected?`))) return;
      if (yield* discardToPile(ctx, ctx.me, gone, "Neglected")) yield* ctx.discardTrait(ctx.me, ctx.card.uid);
    },
  },
  "sea shanty": {},
  "decrepit": anyTime(function* (ctx) {
    const col = yield* askColour(ctx, "Decrepit — name a colour, then reveal the top of the deck", { colourless: true });
    const c = topOfDeck(ctx.g);
    if (!c) return;
    yield* tell(ctx, `Decrepit — the top card is ${c.name}.`, c);
    if (hasColour(c, col)) { ctx.draw(1); ctx.say(`${ctx.me.name} called it and drew ${c.name}.`); }
  }),
  "skybound": {
    ability: {
      from: "hand", label: "Reveal 2 blues to send Skybound to an opponent",
      eligible: (g, p, c) => p.hand.filter((x) => x.uid !== c.uid && hasColour(x, "Blue")).length >= 2,
      *use(ctx) { yield* skybound(ctx); },
    },
    reactive: {
      window: ANY_TIME,
      eligible: (g, p, ev, c) => p.hand.filter((x) => x.uid !== c.uid && hasColour(x, "Blue")).length >= 2,
      *respond(ctx) { yield* skyboundLanded(ctx); },
    },
  },
  "ungrounded": anyTime(null, (g, p, c) => handColours({ hand: p.hand.filter((x) => x.uid !== c.uid) }).length >= 3),
  "whiskers": {
    *onHandDiscard(ctx, ev) {
      const src = ev.by && ev.by.uid ? findAnywhere(ctx.g, ev.by.uid) : null;
      const byAction = src && isAction(src.list[src.i]);
      if (!byAction || !(yield* askYes(ctx, "Whiskers was discarded by an action — play it instead?"))) return;
      yield* playFromDiscardNow(ctx, ctx.card);
    },
  },
  "unboxed": {
    *onPlay(ctx) {
      const [shown] = yield* chooseCards(ctx, ctx.me, ctx.me.hand.slice(), { prompt: "Unboxed — reveal 1 card from your hand", count: 1 });
      if (!shown) return;
      const col = coloursOf(shown)[0] || "Colorless";
      ctx.say(`${ctx.me.name} revealed ${shown.name}.`);
      for (const o of ctx.opponents()) {
        const ok = o.hand.filter((c) => hasColour(c, col));
        if (!ok.length) continue;
        const [c] = yield* chooseCards(ctx, o, ok, { prompt: `Unboxed — suppress a ${col.toLowerCase()} card from your hand`, count: 1 });
        if (c) yield* suppressFromHand(ctx, o, c.uid, { prefer: null });
      }
    },
  },
  "consumed": {
    canPlay: (g, p) => p.traitPile.filter((c) => isPositive(c) && !isDominant(c) && !c.attachedTo).length >= 2 && p.traitPile.some((c) => !isDominant(c)),
    *cost(ctx) {
      const got = yield* suppressChosenFromPile(ctx, ctx.me, 2, { filter: isPositive, prompt: "Consumed — suppress a positive trait from your pile", prefer: null });
      return got.length >= 2;
    },
  },
  "versatile": {
    worldsEnd: true,
    *onWorldsEnd(ctx) {
      yield* mayPlay(ctx, ctx.me.hand.slice(), { ignoreAction: true, label: "Versatile — play 1 (action ignored)" });
      yield* ctx.discardTrait(ctx.me, ctx.card.uid);
    },
  },
  "mischievous": {
    worldsEnd: true,
    *onWorldsEnd(ctx) {
      const gone = yield* discardOwnTrait(ctx, ctx.me, () => true, "Mischievous — discard 1 from your pile (its value still counts)");
      ctx.card.kept = gone ? faceValue(gone) : 0;
    },
    *score(ctx) { return ctx.card.kept || 0; },
  },
});

/** Skybound: reveal 2 blues and send it from hand into an opponent's pile. */
function* skybound(ctx) {
  const shown = yield* revealFromHand(ctx, ctx.me, (c) => c.uid !== ctx.card.uid && hasColour(c, "Blue"), 2, "Skybound — reveal 2 blue cards");
  if (!shown) return;
  const opp = yield* pickOpponent(ctx, "Skybound — send it flying into whose pile?");
  if (!opp || !inHand(ctx.me, ctx.card.uid)) return;
  ctx.me.hand.splice(ctx.me.hand.findIndex((c) => c.uid === ctx.card.uid), 1);
  placeInPile(ctx.g, opp, ctx.card);
  ctx.say(`Skybound flew into ${opp.name}'s trait pile.`);
}
/** Out of turn, Skybound has already landed in its owner's pile: send it on. */
function* skyboundLanded(ctx) {
  const opp = yield* pickOpponent(ctx, "Skybound — send it flying into whose pile?");
  if (!opp) return;
  const i = ctx.me.traitPile.findIndex((c) => c.uid === ctx.card.uid);
  if (i < 0) return;
  ctx.me.traitPile.splice(i, 1);
  placeInPile(ctx.g, opp, ctx.card);
  ctx.say(`Skybound flew into ${opp.name}'s trait pile.`);
}

/* ---------------- ages and catastrophes ---------------- */
Object.assign(AGES, {
  "castle glass": {
    *each(ctx) {
      const ok = ctx.me.hand.filter((c) => !hasClass(c, "Shell") && !hasClass(c, "Coral") && !hasClass(c, "Fish") && canDiscardFromHand(c));
      const picks = yield* chooseCards(ctx, ctx.me, ok, { prompt: "Castle Glass — discard 2 (not Shells, Corals or Fish), then draw 2", count: 2 });
      for (const c of picks) discardFromHand(ctx.g, ctx.me, c.uid);
      ctx.draw(2);
    },
  },
  "magic hour": {
    *each(ctx) {
      const pick = yield* askChoice(ctx, "Magic Hour", [{ uid: "d", name: "Draw 2" }, { uid: "g", name: `Set your Gene Pool to 5 (now ${ctx.me.genePool})` }]);
      if (pick === "d") ctx.draw(2); else { ctx.me.genePool = 5; ctx.say(`${ctx.me.name}'s gene pool is now 5.`); }
    },
  },
  "hello, farewell": {
    *each(ctx) {
      if (!ctx.me.hand.some(isEffectless)) return;
      if (yield* discardOwnTrait(ctx, ctx.me, () => true, "Hello, Farewell — discard 1 from your pile to play an effectless now?", true)) {
        yield* mayPlay(ctx, ctx.me.hand.slice(), { filter: isEffectless, label: "Hello, Farewell — play an effectless trait" });
      }
    },
  },
  "river walk": {
    *each(ctx) {
      if (ctx.me.hand.length >= 6) yield* discardBlind(ctx, ctx.me, ctx.me, 2, "River Walk — discard 2 at random");
      else if (ctx.me.hand.length <= 4) ctx.draw(2);
    },
  },
  "encore": {
    *afterStab(ctx) {
      yield* mayPlay(ctx, ctx.me.hand.slice(), { filter: (c) => hasSubtype(c, "World's End"), label: "Encore — play a World's End trait?" });
    },
  },
  "shade trees": { restrict: { shade: true } },
  "small age": {
    *onTraitPlayed(ctx, ev) {
      if (faceValue(ev.card) === 1 && ctx.me.genePool !== 6 && (yield* askYes(ctx, `Small Age — set your Gene Pool to 6 (now ${ctx.me.genePool})?`))) { ctx.me.genePool = 6; ctx.say(`${ctx.me.name}'s gene pool is now 6.`); }
    },
  },
  "welcome to night flower island fall": {
    *each(ctx) {
      const picks = yield* chooseCards(ctx, ctx.me, ctx.me.hand.filter(canDiscardFromHand), { prompt: "Welcome to Nightflower Island (Fall) — discard any cards; a red among them draws 1", count: 0, max: ctx.me.hand.length, optional: true });
      let red = false;
      for (const c of picks) if (discardFromHand(ctx.g, ctx.me, c.uid) && hasColour(c, "Red")) red = true;
      if (red) ctx.draw(1);
    },
  },
  "welcome to night flower island spring": {
    *each(ctx) {
      ctx.draw(2);
      const greens = ctx.me.hand.filter((c) => hasColour(c, "Green"));
      if (!greens.length) return;
      const [c] = yield* chooseCards(ctx, ctx.me, greens, { prompt: "Welcome to Nightflower Island (Spring) — pass 1 green to your left", count: 1 });
      if (c) takeFromHand(ctx.me, leftOf(ctx.g, ctx.me), c.uid);
    },
  },
  "welcome to night flower island summer": {
    *each(ctx) {
      for (let k = 0; k < 10; k++) { const [c] = ctx.draw(1); if (!c || !hasColour(c, "Purple")) break; ctx.say(`${ctx.me.name} drew a purple and draws again.`); }
    },
  },
  "welcome to night flower island winter": {
    *each(ctx) {
      const blues = ctx.me.hand.filter((c) => hasColour(c, "Blue") && canDiscardFromHand(c));
      const [c] = yield* chooseCards(ctx, ctx.me, blues, { prompt: "Welcome to Nightflower Island (Winter) — discard a blue to draw 2?", count: 0, max: 1, optional: true });
      if (c && discardFromHand(ctx.g, ctx.me, c.uid)) ctx.draw(2);
    },
  },
});

Object.assign(CATASTROPHES, {
  "still water": {
    gp: -2,
    *each(ctx) { ctx.draw(3); },
    *weScore(ctx) { const out = {}; for (const p of ctx.g.players) if (p.genePool === 1) out[p.id] = 8; return out; },
  },
  "fatal falls": {
    gp: 0,
    *each(ctx) {
      const extra = ctx.me.hand.length - 2;
      if (extra > 0) yield* discardBlind(ctx, ctx.me, ctx.me, extra, "Fatal Falls — discard all but 2 at random");
    },
    *worldsEnd(ctx) {
      for (const p of ctx.playersInOrder()) {
        const pc = makeCtx(ctx.g, p, ctx.card, EFFECTS);
        yield* mayPlay(pc, p.hand.slice(), { ignoreAction: true, label: "Fatal Falls — play 1 (action ignored)" });
      }
    },
  },
});
