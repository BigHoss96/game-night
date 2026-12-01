/**
 * Doomlings — helpers shared by the later expansions (Castle Glass, Mokoko
 * Village, Nightflower Island, the Dino/Myth/Techling sets, Imaginary Ends).
 *
 * Three mechanics live here because more than one set uses them:
 *
 *   Attach    A Techling clips onto a host trait already in a pile. It still
 *             counts as a trait (face value, colour, trait count) but can't be
 *             targeted on its own: it leaves when its host leaves, and travels
 *             with the host when the host is swapped or stolen. A handler's
 *             `hostMod(host)` returns what it does to the host ({color},
 *             {points}, {inactive}, {cls}); the engine reads those through
 *             coloursOf / faceValue / keyOf.
 *
 *   Suppress  A card goes face down under a trait in its owner's pile. It is
 *             worth +1 and nothing else: not a trait, no colour, no effect. If
 *             the trait above leaves play, the cards under it go to the bottom
 *             of the trait deck. Dominants can't be suppressed from a pile, and
 *             nothing goes under a dominant.
 *
 *   Bans      "Opponents cannot … on their next turn. But you must remind them."
 *             Stored on the opponent and switched on when their turn starts.
 */

/* ---------------- small readers ---------------- */
const pileOf = (g, uid) => g.players.find((p) => p.traitPile.some((c) => c.uid === uid)) || null;
const colourCount = (p, col) => p.traitPile.filter((c) => hasColour(c, col)).length;
const classCount = (p, cls) => p.traitPile.filter((c) => hasClass(c, cls)).length;
/** Short names for the card classes, as shown on the table (#46). */
const CLASS_LABEL = { dinoling: "Dino", mythling: "Myth", techling: "Tech", fuzeling: "Fuzel", deepling: "Deep", moonling: "Moon", glitterling: "Glitter", fish: "Fish", coral: "Coral", shell: "Shell" };
/** How many traits of each class are in a pile, counted the way scoring
 *  counts them (classCount): changed classes count, suppressed cards don't. */
function classTally(p) {
  return CLASS_NAMES.map((cls) => ({ cls, label: CLASS_LABEL[cls] || cls, n: classCount(p, cls) })).filter((x) => x.n > 0);
}
const tallyText = (p) => classTally(p).map((x) => `${x.label} ${x.n}`).join(" · ");
const coloursPresent = (p) => COLOURS4.filter((c) => colourCount(p, c) > 0);
const isPositive = (c) => faceValue(c) > 0;
const isNegative = (c) => faceValue(c) < 0;
const isEffectless = (c) => !(c.effect || "").trim() || hasSubtype(c, "Effectless");
const hasAction = (c) => isAction(c) && Boolean((EFFECTS[keyOf(c)] || {}).onPlay);
const myTurn = (ctx) => ownTurn(ctx.g, ctx.me);

/** Acknowledge-only message to one player (shows a card when given). */
function* tell(ctx, prompt, card, playerId = ctx.me.id) {
  yield ctx.ask.confirm({ playerId, acknowledge: true, prompt, peek: card ? { name: card.name, effect: card.effect } : undefined });
}

/** Choose a colour (the four colours, plus colorless when asked). */
function* askColour(ctx, prompt, { colourless = false, player = ctx.me } = {}) {
  const options = colourless ? COLOURS.slice() : COLOURS4.slice();
  const c = yield ctx.ask.colour({ playerId: player.id, prompt, options });
  return options.includes(c) ? c : options[0];
}

/** A yes/no question to one player. */
function* askYes(ctx, prompt, player = ctx.me) {
  return Boolean(yield ctx.ask.confirm({ playerId: player.id, prompt }));
}

/** Pick one of a few labelled options. Returns the chosen uid. */
function* askChoice(ctx, prompt, options, player = ctx.me) {
  return yield* chooseOne(ctx, player, prompt, options);
}

/** "Play 1." / "Play another trait." — an extra play on your own turn, an
 *  immediate optional play from hand at any other time. */
function* playAnother(ctx, { ignoreAction = false, filter = playAnother.any, label } = {}) {
  if (myTurn(ctx) && !ignoreAction && filter === playAnother.any) { ctx.grantPlay(1); return null; }
  return yield* mayPlay(ctx, ctx.me.hand.slice(), { filter, ignoreAction, label: label || `${ctx.card.name} — play another trait${ignoreAction ? " (action ignored)" : ""}` });
}
playAnother.any = () => true;
const playOneMore = (ctx) => playAnother(ctx, { filter: playAnother.any });

/** Draw n, then may play one of the drawn cards now. */
function* drawAndMayPlay(ctx, n, opts = {}) {
  const drawn = ctx.draw(n);
  if (!drawn.length) return null;
  return yield* mayPlay(ctx, drawn, { label: `${ctx.card.name} — play ${n === 1 ? "it" : "one"} now?`, ...opts });
}

/** Reveal cards from hand matching a rule ("Reveal 2 reds"). Returns the cards or null. */
function* revealFromHand(ctx, player, test, n, prompt) {
  const ok = player.hand.filter(test);
  if (ok.length < n) return null;
  const picked = yield* chooseCards(ctx, player, ok, { prompt, count: n, max: n });
  if (picked.length < n) return null;
  ctx.say(`${player.name} revealed ${picked.map((c) => c.name).join(", ")}.`);
  return picked;
}
/** Can the hand show `n` cards of one colour? Of n different colours? */
const handHasSame = (p, n, col) => (col ? p.hand.filter((c) => hasColour(c, col)).length >= n : COLOURS.some((k) => p.hand.filter((c) => hasColour(c, k)).length >= n));
const handColours = (p) => COLOURS.filter((k) => p.hand.some((c) => hasColour(c, k)));

/** Reveal the top of the trait deck to the table (returns it, leaves it there). */
function topOfDeck(g) {
  if (!g.traitDeck.length && g.discard.length) { g.traitDeck = shuffle(g.discard, g.rng); g.discard = []; }
  return g.traitDeck[0] || null;
}
function* revealTop(ctx) {
  const c = topOfDeck(ctx.g);
  if (c) yield* tell(ctx, `${ctx.card.name} — the top of the trait deck is ${c.name}.`, c);
  return c;
}

/** Discard one of a player's own traits (their choice). */
function* discardOwnTrait(ctx, player, filter = () => true, prompt, optional = false) {
  const cands = player.traitPile.filter((c) => c.uid !== (ctx.card && ctx.card.uid) && filter(c)).map((card) => ({ player, card }));
  const hit = yield* pickTrait(ctx, cands, prompt || `${ctx.card.name} — discard a trait from your pile`, optional, true, player.id);
  if (!hit) return null;
  return yield* ctx.discardTrait(player, hit.card.uid);
}

/** Discard traits from your pile until their face values add to `total`. */
function* discardTotalFromPile(ctx, total, prompt) {
  let sum = 0; const gone = [];
  while (sum < total) {
    const c = yield* discardOwnTrait(ctx, ctx.me, () => true, `${prompt} (${sum}/${total} so far)`);
    if (!c) break;
    sum += faceValue(c); gone.push(c);
  }
  return { sum, gone };
}

/** Steal a trait from an opponent's pile matching `filter`. */
const stealWhere = (ctx, filter, prompt) => stealTrait(ctx, filter, prompt || `${ctx.card.name} — steal which trait?`);

/** Move a card from the discard pile to someone's hand. */
function takeFromDiscard(g, player, uid) {
  const i = g.discard.findIndex((c) => c.uid === uid);
  if (i < 0) return null;
  const c = g.discard.splice(i, 1)[0];
  player.hand.push(c);
  return c;
}

/** Play a specific card from the discard pile (moves it to hand, then plays it). */
function* playFromDiscardCard(ctx, card, { ignoreAction = false } = {}) {
  if (!card || !takeFromDiscard(ctx.g, ctx.me, card.uid)) return null;
  const played = yield* ctx.playNow(card.uid, { ignoreAction });
  if (!played && inHand(ctx.me, card.uid)) { // couldn't legally play: back it goes
    ctx.me.hand.splice(ctx.me.hand.findIndex((c) => c.uid === card.uid), 1);
    ctx.g.discard.unshift(card);
  }
  return played;
}
/** Choose one card from a slice of the discard pile and play it. */
function* playFromDiscardChoice(ctx, list, { ignoreAction = false, prompt, optional = true } = {}) {
  const ok = list.filter((c) => canPlayCard(ctx.g, ctx.me, c, EFFECTS));
  if (!ok.length) { ctx.say(`${ctx.card.name}: nothing there can be played.`); return null; }
  const [pick] = yield* chooseCards(ctx, ctx.me, ok, { prompt: prompt || `${ctx.card.name} — play which card from the discard pile?`, count: 1, max: 1, optional, from: "discard" });
  if (!pick) return null;
  return yield* playFromDiscardCard(ctx, pick, { ignoreAction });
}

/** Put a card straight into a pile (not "played": no action, no reactions). */
function placeInPile(g, owner, card, registry = EFFECTS) {
  owner.traitPile.push(card);
  if (isDominant(card)) owner.dominants++;
  const d = gpDeltaOf(card, registry);
  if (d) adjustGenePool(g, owner, d);
}

/** Next-turn ban on every opponent ("But you must remind them."). */
function banOpponents(ctx, ban) {
  for (const o of ctx.opponents()) o.flags.nextTurnBan = { ...(o.flags.nextTurnBan || {}), ...ban, by: ctx.card.name };
  ctx.say(`${ctx.card.name}: on their next turn, opponents ${ban.text}.`);
}

/* ================================================================== *
 * Attach
 * ================================================================== */

/** Hosts this attachment could legally clip onto. */
function attachHosts(g, me, att, { anyPile = false, filter = () => true, allowDominant = false } = {}) {
  const piles = anyPile ? g.players : [me];
  const out = [];
  for (const p of piles) {
    for (const c of p.traitPile) {
      if (c.uid === att.uid || c.attachedTo || isAttachment(c)) continue;
      if (isDominant(c) && !allowDominant) continue;
      if (attachmentsOn(p, c).length >= attachLimit(p)) continue;
      if (!filter(c, p)) continue;
      out.push({ player: p, card: c });
    }
  }
  return out;
}

/**
 * Clip `att` (already in someone's pile) onto a chosen host. Returns {player, card}
 * of the host or null when there's nowhere to attach — the card then simply stays
 * in its pile as an ordinary trait.
 */
function* attachCard(ctx, att, opts = {}) {
  const g = ctx.g;
  const from = pileOf(g, att.uid);
  if (!from) return null;
  const cands = attachHosts(g, ctx.me, att, opts);
  if (!cands.length) { ctx.say(`${att.name} has nothing to attach to.`); return null; }
  const hit = cands.length === 1 && !opts.ask ? cands[0]
    : yield* pickTrait(ctx, cands, opts.prompt || `${att.name} — attach to which trait?`, false, false);
  if (!hit) return null;
  if (hit.player.id !== from.id) {
    // into another pile: the attachment moves there with no swap/steal rules
    from.traitPile.splice(from.traitPile.indexOf(att), 1);
    if (isDominant(att)) from.dominants--;
    const d = gpDeltaOf(att, EFFECTS);
    if (d) adjustGenePool(g, from, -d);
    placeInPile(g, hit.player, att);
  }
  if (att.attachedTo) { const old = hostOf(hit.player, att); if (old) setMod(old, att.uid, null); }
  att.attachedTo = hit.card.uid;
  const h = EFFECTS[keyOf(att)] || {};
  if (h.hostMod) setMod(hit.card, att.uid, h.hostMod(hit.card, att));
  ctx.say(`${att.name} attached to ${hit.card.name}${hit.player.id !== ctx.me.id ? ` in ${hit.player.name}'s pile` : ""}.`);
  g.attachedThisTurn = (g.attachedThisTurn || 0) + 1;
  yield* afterAttach(ctx, hit.player, hit.card, att);
  return hit;
}

/** Cards that care when something is attached (Tinkerer, Fossil Fueled, Industrial Revolution). */
function* afterAttach(ctx, owner, host, att) {
  const g = ctx.g;
  const hh = EFFECTS[keyOf(host)];
  if (hh && hh.onAttachedTo) yield* hh.onAttachedTo(makeCtx(g, owner, host, EFFECTS), att);
  // Cryonics watches its owner's pile from elsewhere; nothing to do here.
  if (activeRestrict(topAge(g)).attachPlay && myTurn(ctx) && g.irTurn !== g.clock) {
    g.irTurn = g.clock;
    if (ctx.grantPlay(1)) ctx.say(`Industrial Revolution: ${ctx.me.name} may play another trait.`);
  }
}

/** Remove an attachment from its host (it stays in the pile, unattached). */
function detach(g, owner, att) {
  const host = hostOf(owner, att);
  if (host) setMod(host, att.uid, null);
  delete att.attachedTo;
  return host;
}

/** Standard handler for "Attach." cards; `then(ctx, host)` runs after. */
const attach = (opts = {}, then) => ({
  attachment: true,
  hostMod: opts.hostMod,
  *onPlay(ctx) {
    const hit = yield* attachCard(ctx, ctx.card, opts);
    if (then) yield* then(ctx, hit);
  },
});
/** The host of an attachment in its owner's pile. */
const hostOfCtx = (ctx) => hostOf(ctx.me, ctx.card);

/* ================================================================== *
 * Suppress
 * ================================================================== */

/** Where a suppressed card goes: under `prefer` if it can take one, else the owner picks. */
function* suppressHost(ctx, owner, { prefer = ctx.card, exclude = [] } = {}) {
  const ok = (c) => !isDominant(c) && !c.attachedTo && !exclude.includes(c.uid);
  if (prefer && owner.traitPile.some((c) => c.uid === prefer.uid) && ok(prefer)) return prefer;
  const cands = owner.traitPile.filter(ok).map((card) => ({ player: owner, card }));
  if (!cands.length) return null;
  if (cands.length === 1) return cands[0].card;
  const hit = yield* pickTrait(ctx, cands, "Suppress — tuck it under which trait?", false, false, owner.id);
  return hit ? hit.card : cands[0].card;
}
function tuckUnder(host, card) {
  delete card.attachedTo; delete card.mods;
  (host.under ||= []).push(card);
}
/** Suppress a card from a player's hand. Returns the card or null. */
function* suppressFromHand(ctx, player, uid, opts = {}) {
  const host = yield* suppressHost(ctx, player, opts);
  if (!host) { ctx.say(`${player.name} has nowhere to suppress a card.`); return null; }
  const i = player.hand.findIndex((c) => c.uid === uid);
  if (i < 0) return null;
  const card = player.hand.splice(i, 1)[0];
  tuckUnder(host, card);
  ctx.say(`${player.name} suppressed a card under ${host.name}.`);
  return card;
}
/** Suppress a trait from a player's pile (never a dominant). */
function* suppressFromPile(ctx, player, uid, opts = {}) {
  const card = player.traitPile.find((c) => c.uid === uid);
  if (!card || isDominant(card) || card.attachedTo) return null;
  const host = yield* suppressHost(ctx, player, { ...opts, exclude: [uid, ...(opts.exclude || [])] });
  if (!host) { ctx.say(`${player.name} has nowhere to suppress ${card.name}.`); return null; }
  const out = liftFromPile(ctx.g, player, uid, EFFECTS);
  if (!out) return null;
  noteLeft(ctx.g, player, out, "suppress", null);
  tuckUnder(host, out);
  ctx.say(`${player.name} suppressed ${out.name} under ${host.name}.`);
  return out;
}
/** Let a player choose cards from hand and suppress them. */
function* suppressChosenFromHand(ctx, player, n, { optional = false, prompt, filter = () => true, prefer } = {}) {
  const ok = player.hand.filter(filter);
  if (!ok.length) return [];
  const picks = yield* chooseCards(ctx, player, ok, { prompt: prompt || `Suppress ${n} card${n === 1 ? "" : "s"} from your hand`, count: n, max: n, optional });
  const out = [];
  for (const c of picks) { const s = yield* suppressFromHand(ctx, player, c.uid, { prefer }); if (s) out.push(s); }
  return out;
}
/** Let a player choose traits from their pile and suppress them. */
function* suppressChosenFromPile(ctx, player, n, { optional = false, prompt, filter = () => true, prefer } = {}) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const cands = player.traitPile.filter((c) => !isDominant(c) && !c.attachedTo && c.uid !== (prefer || ctx.card || {}).uid && filter(c)).map((card) => ({ player, card }));
    if (!cands.length) break;
    const hit = yield* pickTrait(ctx, cands, prompt || `${ctx.card.name} — suppress which trait from your pile?`, optional, false, player.id);
    if (!hit) break;
    const s = yield* suppressFromPile(ctx, player, hit.card.uid, { prefer });
    if (s) out.push(s);
  }
  return out;
}
/** Suppress random cards from a hand. */
function* suppressRandomFromHand(ctx, picker, owner, n) {
  const out = [];
  for (const c of yield* blindPick(ctx.g, picker, owner, n, `Suppress ${n} at random from ${owner.name}'s hand`)) {
    const s = yield* suppressFromHand(ctx, owner, c.uid, { prefer: null });
    if (s) out.push(s);
  }
  return out;
}

/* ================================================================== *
 * Mythling spells and other "if discarded from hand" cards
 * ================================================================== */

/** Put a card that's in the discard pile into a pile directly (Ghostly, Zombified…). */
function* discardToPile(ctx, owner, card, why) {
  const i = ctx.g.discard.findIndex((c) => c.uid === card.uid);
  if (i < 0) return false;
  if (isDominant(card) && owner.dominants >= domLimit(owner)) return false;
  ctx.g.discard.splice(i, 1);
  placeInPile(ctx.g, owner, card);
  ctx.say(`${why}: ${card.name} went into ${owner.name}'s trait pile.`);
  return true;
}
/** "You may play this when it is discarded from your hand" — runs its action too. */
function* playFromDiscardNow(ctx, card) {
  if (!takeFromDiscard(ctx.g, ctx.me, card.uid)) return null;
  const played = yield* ctx.playNow(card.uid);
  if (!played && inHand(ctx.me, card.uid)) { ctx.me.hand.splice(ctx.me.hand.findIndex((c) => c.uid === card.uid), 1); ctx.g.discard.unshift(card); }
  return played;
}

/** Peek at ages: top `n` or bottom `n` of the age pile. */
function* peekAges(ctx, n = 1, { last = false, swap = false } = {}) {
  const deck = ctx.g.ageDeck;
  if (!deck.length) return [];
  const seen = last ? deck.slice(-n) : deck.slice(0, n);
  yield* tell(ctx, `${ctx.card.name} — ${last ? "the final" : "the next"} age${seen.length > 1 ? "s are" : " is"} ${seen.map((c) => c.name).join(" then ")}.`, seen[0]);
  if (swap && seen.length === 2 && (yield* askYes(ctx, `${ctx.card.name} — swap the order of those two ages?`))) {
    const a = deck.indexOf(seen[0]), b = deck.indexOf(seen[1]);
    [deck[a], deck[b]] = [deck[b], deck[a]];
    ctx.say(`${ctx.me.name} swapped two ages.`);
  }
  return seen;
}
