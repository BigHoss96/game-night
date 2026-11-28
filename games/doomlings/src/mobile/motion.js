/* ------------------------------------------------------------------ *
 * Motion — the table's animations, built on GSAP + Flip.
 *
 * The UI redraws the whole table from game state after every move, so the
 * animations work FLIP-style around a redraw:
 *
 *   const snap = Motion.snap(g, me);   // before: where every card is
 *   ...render...
 *   Motion.after(snap, g, me);         // after: move things from old to new
 *
 * Cards are matched across the redraw by data-flip-id (the card's uid).
 *   - a card that moved within the hand or the pile slides (Flip)
 *   - a card that left your hand for your pile flies there (a "ghost" copy in
 *     a fixed layer above everything, so scroll areas don't clip it)
 *   - a card that arrives in your hand is dealt from the trait deck
 *   - a card that leaves flies to where it went: discard, an opponent, the deck
 *   - when an opponent plays a trait, it pops out of their badge so you can
 *     see it, then tucks back in
 * Plus a few one-offs: the age/catastrophe reveal, number bumps, the doom
 * planets cracking.
 *
 * Everything is skipped when GSAP is missing or the player asked the OS for
 * reduced motion; the game then simply redraws as before.
 * ------------------------------------------------------------------ */
const Motion = (() => {
  const gs = typeof window !== "undefined" ? window.gsap : null;
  const FlipP = typeof window !== "undefined" ? window.Flip : null;
  if (gs && FlipP) gs.registerPlugin(FlipP);
  const reduce = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const on = () => Boolean(gs && FlipP) && !reduce();
  if (on()) document.documentElement.classList.add("gs");

  let layer = null;
  function fx() {
    if (!layer || !layer.isConnected) {
      layer = document.createElement("div");
      layer.className = "fx-layer";
      document.body.appendChild(layer);
    }
    return layer;
  }
  const rectOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  const visible = (r) => r && r.w > 2 && r.h > 2;
  const where = (el) => (el.closest("#hand") ? "hand" : el.closest("#pile") ? "pile" : "other");

  // A copy of a card, fixed on top of the page at a given rectangle.
  function ghost(node, r, rot = 0) {
    const g = node.cloneNode(true);
    g.removeAttribute("data-flip-id");
    g.classList.add("fx-ghost");
    g.style.cssText += `;position:fixed;left:0;top:0;margin:0;width:${r.w}px;height:${r.h}px;z-index:90;pointer-events:none;transition:none`;
    gs.set(g, { x: r.x, y: r.y, rotation: rot, transformOrigin: "50% 50%" });
    fx().appendChild(g);
    return g;
  }
  function cardGhost(card, r) {
    const g = document.createElement("div");
    g.className = "fx-ghost fx-card";
    if (card.image_url) { const img = document.createElement("img"); img.src = card.image_url; img.alt = ""; g.appendChild(img); }
    else g.textContent = card.name;
    g.style.cssText = `position:fixed;left:0;top:0;width:${r.w}px;z-index:90;pointer-events:none`;
    gs.set(g, { x: r.x, y: r.y });
    fx().appendChild(g);
    return g;
  }
  const tiltOf = (el) => parseFloat(el.style.getPropertyValue("--t") || 0) * 3.5;

  /* ---------------- snapshot before a redraw ---------------- */
  function snap(g, me) {
    if (!on() || !g || !me) return null;
    const cards = new Map();
    document.querySelectorAll("#scTable [data-flip-id]").forEach((el) => {
      const r = rectOf(el);
      if (visible(r)) cards.set(el.dataset.flipId, { r, where: where(el), node: el.cloneNode(true), rot: tiltOf(el) });
    });
    // By the time draw() runs the game state has already moved on, so the
    // "before" picture is what the screen showed: the DOM, plus the facts we
    // recorded at the end of the last redraw.
    return Object.assign({ viewer: me.id, state: FlipP.getState("#hand [data-flip-id], #pile [data-flip-id]"), cards,
      pts: $("#pileN") ? $("#pileN").textContent : "" }, last && last.g === g ? last : (dealt = false, record(g, me)));
  }

  let last = null;
  function record(g, me) {
    return {
      g, phase: g.phase,
      piles: new Map(g.players.map((p) => [p.id, new Set(p.traitPile.map((c) => c.uid))])),
      mine: new Set([...me.hand, ...me.traitPile].map((c) => String(c.uid))),
      gp: me.genePool, age: topAge(g) ? topAge(g).uid : null, cats: g.catastrophes,
    };
  }

  /* ---------------- animate after a redraw ---------------- */
  let dealt = false;
  function after(s, g, me) {
    if (!s || !on() || !g || !me) return;
    last = record(g, me);
    // Someone else's hand is showing now (pass-and-play) — nothing to animate.
    if (s.viewer !== me.id) return;
    const now = new Map();
    document.querySelectorAll("#scTable [data-flip-id]").forEach((el) => now.set(el.dataset.flipId, el));

    const slide = [], fly = [], enter = [];
    for (const [id, el] of now) {
      const old = s.cards.get(id);
      if (!old) enter.push(el);
      else if (old.where === where(el)) slide.push(el);
      else fly.push([el, old]);
    }
    // 1. reflow within the hand / pile
    if (slide.length) FlipP.from(s.state, { targets: slide, duration: 0.42, ease: "power2.out" });

    // 2. hand → pile (you played it): fly there, land with a little thump
    fly.forEach(([el, old], i) => {
      const to = rectOf(el);
      el.style.visibility = "hidden";
      const gh = ghost(old.node, old.r, old.rot);
      gs.timeline({ delay: i * 0.08, onComplete: () => { el.style.visibility = ""; gh.remove(); gs.fromTo(el, { scale: 1.12 }, { scale: 1, duration: 0.35, ease: "back.out(3)" }); } })
        .to(gh, { y: old.r.y - 40, rotation: 0, scale: 1.08, duration: 0.18, ease: "power2.out" })
        .to(gh, { x: to.x, y: to.y, width: to.w, height: to.h, scale: 1, duration: 0.45, ease: "power3.inOut" });
    });

    // 3. new arrivals
    const deck = document.querySelector("#decks .deck .deck-mini");
    const handIn = enter.filter((el) => where(el) === "hand");
    const pileIn = enter.filter((el) => where(el) === "pile");
    const firstDeal = !dealt && handIn.length >= 3;
    if (handIn.length && deck && (s.phase === g.phase || firstDeal)) {
      const from = rectOf(deck);
      handIn.forEach((el, i) => {
        const to = rectOf(el);
        el.style.visibility = "hidden";
        const gh = ghost(el, { x: from.x, y: from.y, w: from.w, h: from.h }, -14);
        gs.to(gh, { x: to.x, y: to.y, width: to.w, height: to.h, rotation: tiltOf(el), duration: 0.5, delay: i * (firstDeal ? 0.11 : 0.09), ease: "power3.out",
          onComplete: () => { el.style.visibility = ""; gh.remove(); } });
      });
    }
    if (handIn.length) dealt = true;
    pileIn.forEach((el, i) => gs.from(el, { scale: 1.5, opacity: 0, rotation: -8, duration: 0.45, delay: 0.1 + i * 0.08, ease: "back.out(2)" }));

    // 4. cards that left: follow them to where they went
    if (s.phase === "turn" && g.phase === "turn") {
      for (const [id, old] of s.cards) {
        if (now.has(id)) continue;
        const dest = destination(g, me, id);
        const gh = ghost(old.node, old.r, old.rot);
        if (dest) {
          const to = rectOf(dest);
          gs.to(gh, { x: to.x + to.w / 2 - old.r.w * 0.2, y: to.y + to.h / 2 - old.r.h * 0.2, scale: 0.4, rotation: 18, opacity: 0.2, duration: 0.55, ease: "power2.in", onComplete: () => gh.remove() });
        } else gs.to(gh, { y: old.r.y - 30, opacity: 0, duration: 0.4, onComplete: () => gh.remove() });
      }
    }

    // 5. opponents' new traits pop out of their badge
    const shown = [];
    for (const p of g.players) {
      if (p.id === me.id) continue;
      const before = s.piles.get(p.id) || new Set();
      for (const c of p.traitPile) if (!before.has(c.uid) && !s.mine.has(String(c.uid))) shown.push([p, c]);
    }
    shown.slice(-2).forEach(([p, c], i) => showOppPlay(p, c, i));

    // 6. numbers that changed get a bump
    if (s.gp !== me.genePool) bump(document.querySelector(".gp b"));
    const pts = $("#pileN");
    if (pts && s.pts !== pts.textContent) bump(pts);

    // 7. a new age lands on the table
    if (topAge(g) && s.age !== topAge(g).uid) {
      const img = document.querySelector("#age img");
      if (img) gs.from(img, { y: -60, rotation: -24, scale: 1.25, opacity: 0, duration: 0.6, ease: "back.out(1.8)" });
    }
    // 8. a catastrophe cracks a planet
    if (g.catastrophes > s.cats) {
      const lit = document.querySelectorAll("#doom i")[g.catastrophes - 1];
      if (lit) gs.fromTo(lit, { scale: 2.4 }, { scale: 1, duration: 0.9, ease: "elastic.out(1, .4)" });
    }
  }

  function destination(g, me, id) {
    if (g.discard.some((c) => String(c.uid) === id)) return document.querySelector("#decks .deck:nth-child(2) .deck-top");
    for (const p of g.players) {
      if (p.id !== me.id && p.traitPile.concat(p.hand).some((c) => String(c.uid) === id)) return document.querySelector(`[data-opp="${p.id}"]`);
    }
    if (g.traitDeck.some((c) => String(c.uid) === id)) return document.querySelector("#decks .deck .deck-mini");
    return null;
  }

  function showOppPlay(p, card, i) {
    const badge = document.querySelector(`[data-opp="${p.id}"]`);
    if (!badge) return;
    const from = rectOf(badge);
    const w = Math.min(150, innerWidth * 0.36), h = w * 1.4;
    const gh = cardGhost(card, { x: from.x + 8, y: from.y + 4, w: 34 });
    const cx = innerWidth / 2 - w / 2 + (i ? 30 : 0), cy = Math.max(80, innerHeight * 0.32 - h / 2);
    gs.timeline({ delay: i * 0.5, onComplete: () => gh.remove() })
      .to(badge, { scale: 1.08, duration: 0.15, yoyo: true, repeat: 1 }, 0)
      .to(gh, { x: cx, y: cy, width: w, rotation: -4, duration: 0.5, ease: "back.out(1.4)" }, 0)
      .to(gh, { x: from.x + 8, y: from.y + 4, width: 34, rotation: 0, opacity: 0, duration: 0.4, ease: "power2.in" }, "+=0.85");
  }

  function bump(el) {
    if (!el || !on()) return;
    gs.fromTo(el, { scale: 1.35 }, { scale: 1, duration: 0.5, ease: "elastic.out(1, .45)", transformOrigin: "50% 50%" });
  }

  /* ---------------- the age / catastrophe reveal ---------------- */
  function reveal(root, cat) {
    if (!on() || !root) return;
    const card = root.querySelector(".rv-card"), bits = root.querySelectorAll(".rv-eyebrow, .rv-name, .rv-text, .rv-do, .rv-go");
    const tl = gs.timeline();
    tl.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.25 })
      .fromTo(card, { rotationY: 90, scale: 0.7, y: 30 }, { rotationY: 0, scale: 1, y: 0, rotation: -2, duration: 0.6, ease: "back.out(1.6)", transformPerspective: 900 }, 0.05)
      .fromTo(bits, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, stagger: 0.06, ease: "power2.out" }, 0.35);
    if (cat) {
      // the world shakes: a hard jolt, then a red flash that fades out
      tl.to(card, { keyframes: { x: [-14, 12, -9, 7, -4, 2, 0] }, duration: 0.55, ease: "none" }, 0.55)
        .fromTo(root, { "--flash": 0.55 }, { "--flash": 0, duration: 0.9, ease: "power2.out" }, 0.55);
      if (navigator.vibrate) try { navigator.vibrate([60, 40, 90]); } catch (e) { /* not allowed */ }
    }
  }

  /* ---------------- scoring: run the total up ---------------- */
  function countTo(el, from, to) {
    if (!el) return;
    if (!on()) { el.textContent = to; return; }
    const o = { v: from };
    gs.to(o, { v: to, duration: 0.45, ease: "power1.out", onUpdate: () => { el.textContent = Math.round(o.v); } });
  }

  return { on, snap, after, bump, reveal, countTo };
})();
