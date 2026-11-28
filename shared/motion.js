/* GNMotion — small animation helpers shared by the Game Night games.
 * Built on GSAP + Flip (inlined by scripts/build-site.js, standard no-charge
 * licence: https://gsap.com/standard-license). Every helper is a no-op when
 * GSAP is missing or the player has asked for reduced motion, so games can
 * call them unconditionally.
 *
 *   GNMotion.snap(selector)            remember where things are (Flip state)
 *   GNMotion.flip(state, opts)         slide them from there to where they are now
 *   GNMotion.fly(from, to, opts)       a copy of `to` (or opts.node) flies from `from` to `to`
 *   GNMotion.deal(els, from, opts)     several cards fly in from a deck, one after another
 *   GNMotion.pop(el) / .stamp(el)      a bump for a changed number / a slam for a new thing
 *   GNMotion.shake(el)                 a short jolt
 *   GNMotion.count(el, from, to)       roll a number up
 *   GNMotion.burst(x, y, colours)      celebration confetti
 *   GNMotion.enter(els, opts)          staggered entrance for a fresh screen
 */
(function (root) {
  'use strict';
  const gs = root.gsap, F = root.Flip;
  // Flip needs document.body to register, and this script runs in <head>, so
  // register on first use instead.
  let flipReady = false;
  const flipOk = () => { if (!flipReady && gs && F && document.body) { gs.registerPlugin(F); flipReady = true; } return flipReady; };
  const reduce = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const on = () => Boolean(gs) && !reduce();
  const $1 = (x) => (typeof x === 'string' ? document.querySelector(x) : x);
  const rect = (x) => {
    if (!x) return null;
    if (x.getBoundingClientRect) { const r = x.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
    return x;   // already a rect
  };
  let layer = null;
  const fx = () => {
    if (!layer || !layer.isConnected) {
      layer = document.createElement('div');
      layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9000;overflow:hidden';
      document.body.appendChild(layer);
    }
    return layer;
  };
  // A copy of `node` on top of everything. It keeps the node's own layout size and
  // is scaled to match the on-screen rectangle, so it looks right even inside a
  // game that's scaled to fit the window.
  function ghostOf(node, r) {
    const g = node.cloneNode(true);
    g.removeAttribute('id'); g.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    const w = node.offsetWidth || r.w, h = node.offsetHeight || r.h;
    g.style.cssText += `;position:fixed;left:0;top:0;margin:0;width:${w}px;height:${h}px;pointer-events:none;transition:none;box-sizing:border-box;transform-origin:0 0`;
    gs.set(g, { x: r.x, y: r.y, scaleX: r.w / w, scaleY: r.h / h, rotation: 0 });
    fx().appendChild(g);
    return g;
  }
  const M = {
    on,
    snap(sel) { return on() && flipOk() ? F.getState(sel) : null; },
    flip(state, opts) { if (state && on() && flipOk()) return F.from(state, Object.assign({ duration: 0.4, ease: 'power2.out' }, opts || {})); },

    fly(from, to, opts) {
      opts = opts || {};
      const t = $1(to), a = rect($1(from) || from);
      if (!on() || !t || !a) { opts.onDone && opts.onDone(); return null; }
      const b = rect(t), node = opts.node || t;
      const start = opts.fromSize ? a : { x: a.x + a.w / 2 - b.w / 2, y: a.y + a.h / 2 - b.h / 2, w: b.w, h: b.h };
      const g = ghostOf(node, start);
      const w = node.offsetWidth || b.w, h = node.offsetHeight || b.h;
      if (opts.rotate) gs.set(g, { rotation: opts.rotate });
      if (!opts.keepTarget) t.style.visibility = 'hidden';
      return gs.to(g, { x: b.x, y: b.y, scaleX: b.w / w, scaleY: b.h / h, rotation: 0, duration: opts.duration || 0.45, delay: opts.delay || 0,
        ease: opts.ease || 'power3.out',
        onComplete() { t.style.visibility = ''; g.remove(); if (opts.land !== false) M.pop(t, 1.08); opts.onDone && opts.onDone(); } });
    },

    deal(els, from, opts) {
      opts = opts || {};
      const list = Array.from(els || []).filter(Boolean);
      list.forEach((el, i) => M.fly(from, el, { delay: (opts.delay || 0) + i * (opts.stagger || 0.08), duration: opts.duration || 0.42, rotate: opts.rotate == null ? -12 : opts.rotate, land: false }));
    },

    pop(el, s) { el = $1(el); if (el && on()) gs.fromTo(el, { scale: s || 1.3 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1,.45)', clearProps: 'scale' }); },
    stamp(el) { el = $1(el); if (el && on()) gs.fromTo(el, { scale: 1.6, opacity: 0, rotation: -6 }, { scale: 1, opacity: 1, rotation: 0, duration: 0.45, ease: 'back.out(2.2)', clearProps: 'transform,opacity' }); },
    shake(el, px) { el = $1(el); const d = px || 10; if (el && on()) gs.to(el, { keyframes: { x: [-d, d * 0.8, -d * 0.6, d * 0.4, -d * 0.2, 0] }, duration: 0.45, ease: 'none', clearProps: 'x' }); },
    count(el, from, to, dur) {
      el = $1(el); if (!el) return;
      if (!on()) { el.textContent = to; return; }
      const o = { v: from };
      gs.to(o, { v: to, duration: dur || 0.6, ease: 'power1.out', onUpdate() { el.textContent = Math.round(o.v); } });
    },
    enter(els, opts) {
      opts = opts || {};
      const list = typeof els === 'string' ? document.querySelectorAll(els) : els;
      if (!on() || !list || !list.length) return;
      gs.from(list, { y: opts.y == null ? 18 : opts.y, opacity: 0, duration: opts.duration || 0.4, stagger: opts.stagger || 0.05, ease: 'power2.out', clearProps: 'transform,opacity', delay: opts.delay || 0 });
    },
    burst(x, y, colours, n) {
      if (!on()) return;
      colours = colours || ['#ffd23a', '#ff5b3a', '#2fd6b0', '#36b6ff', '#b46cff'];
      const box = fx();
      for (let i = 0; i < (n || 60); i++) {
        const p = document.createElement('i');
        const s = 6 + Math.random() * 7;
        p.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${s}px;height:${s * (Math.random() < 0.5 ? 1 : 0.45)}px;background:${colours[i % colours.length]};border-radius:${Math.random() < 0.3 ? '50%' : '2px'}`;
        box.appendChild(p);
        const ang = Math.random() * Math.PI * 2, sp = 120 + Math.random() * 320;
        gs.to(p, { x: Math.cos(ang) * sp, y: Math.sin(ang) * sp - 120, rotation: Math.random() * 720 - 360, duration: 0.9 + Math.random() * 0.6, ease: 'power3.out' });
        gs.to(p, { y: `+=${260 + Math.random() * 220}`, opacity: 0, duration: 1.1, delay: 0.75, ease: 'power1.in', onComplete: () => p.remove() });
      }
    },
  };
  root.GNMotion = M;
})(typeof window !== 'undefined' ? window : this);
