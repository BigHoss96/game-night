// Arcade kit: what every arcade cabinet shares — a game screen (HUD, canvas stage, overlay), synthesized
// sound, an initials high-score table, a pause menu and tickets for the redemption games.
// Inlined into arcade games by the site build (after tablekit.js). Exposes window.AK.
(function (root) {
  'use strict';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  const TICKETS = 'gn.tickets.v1';

  const CSS = `
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%;overflow:hidden;background:var(--bg,#05060a);color:var(--ink,#eef3ff);font-family:Archivo,system-ui,sans-serif;touch-action:none;-webkit-user-select:none;user-select:none;overscroll-behavior:none}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer}
#app{height:100%;display:flex;flex-direction:column;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}
.ak-hud{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:8px 12px 6px;font-weight:900;font-variant-numeric:tabular-nums}
.ak-sc{font-size:22px;text-shadow:0 0 8px var(--glow,#7fe3ff)}
.ak-hi{font-size:12px;opacity:.7;text-align:center;line-height:1.2}.ak-hi b{display:block;font-size:15px;opacity:1}
.ak-rt{display:flex;justify-content:flex-end;align-items:center;gap:10px;font-size:15px}
.ak-menu{width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.08);font-size:20px;color:var(--glow,#7fe3ff)}
.ak-stage{position:relative;flex:1;min-height:0;margin:0 8px 8px;border-radius:14px;overflow:hidden;background:var(--stage,#000)}
.ak-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
.ak-stage.crt:after{content:'';position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(rgba(0,0,0,0) 0 2px,rgba(0,0,0,.2) 2px 3px),radial-gradient(110% 100% at 50% 50%,transparent 60%,rgba(0,0,0,.5))}
.ak-ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:18px;text-align:center;z-index:2;background:rgba(0,0,0,.35)}
.ak-logo{font-family:Audiowide,Archivo,sans-serif;font-size:clamp(38px,11vw,62px);line-height:.95;color:var(--logo,#fff);text-shadow:0 0 18px var(--glow,#7fe3ff);letter-spacing:.03em}
.ak-tag{opacity:.8;font-size:15px;margin-top:-4px;max-width:320px}
.ak-go{padding:14px 30px;border-radius:999px;background:var(--glow,#7fe3ff);color:#05060a;font-weight:900;font-size:19px;box-shadow:0 0 24px var(--glow,#7fe3ff)}
.ak-table{width:min(300px,86%);background:rgba(0,0,0,.55);border-radius:12px;padding:10px 14px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}
.ak-table h3{margin:0 0 6px;font-size:13px;color:var(--hot,#ff4fd8);letter-spacing:.08em}
.ak-table .r{display:grid;grid-template-columns:28px 1fr auto;gap:8px;font-weight:800;font-variant-numeric:tabular-nums;padding:2px 0;font-size:15px}
.ak-table .r span:first-child{opacity:.55}.ak-table .r.me{color:#ffe17a}
.ak-links{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.ak-links a,.ak-links button{font-weight:700;font-size:14px;padding:8px 10px;text-decoration:none;opacity:.85;color:inherit}
.ak-ini{display:flex;gap:10px;justify-content:center;margin:6px 0 2px}
.ak-ini input{width:64px;height:72px;text-align:center;font:900 40px Archivo,sans-serif;text-transform:uppercase;border-radius:12px;border:2px solid #cfc7b5;background:#fff;color:#15171d}
.tk-big{display:block;width:100%;margin-top:12px;padding:14px;border:0;border-radius:12px;background:#15171d;color:#fff;font:900 17px Archivo,sans-serif}
.tk-ghost{display:block;width:100%;margin-top:8px;padding:12px;border:0;border-radius:12px;background:#e8e3d7;color:#15171d;font:800 15px Archivo,sans-serif}
.ak-blink{animation:akb 1.1s steps(2) infinite}@keyframes akb{50%{opacity:.2}}
.ak-tix{display:inline-flex;align-items:center;gap:4px;background:#ffcf3a;color:#3a2500;border-radius:4px;padding:2px 7px;font-size:13px;font-weight:900;box-shadow:0 1px 0 #a0760d}
`;
  function css() { if (document.getElementById('ak-css')) return; const s = document.createElement('style'); s.id = 'ak-css'; s.textContent = CSS; document.head.appendChild(s); }

  // ---------- sound ----------
  function sound(isOn) {
    let ctx = null, master = null, nb = null;
    const ok = () => { if (!isOn()) return false; if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.45; master.connect(ctx.destination); } catch (e) { return false; } } if (ctx.state === 'suspended') ctx.resume(); return true; };
    const tone = (f, d, type, vol, slide, delay) => { if (!ok()) return; const t = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || 'square'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d); g.gain.setValueAtTime(vol || 0.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.02); };
    const noise = (d, vol, freq, type) => { if (!ok()) return; if (!nb) { const n = ctx.sampleRate | 0; nb = ctx.createBuffer(1, n, ctx.sampleRate); const a = nb.getChannelData(0); for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1; } const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nb; f.type = type || 'lowpass'; f.frequency.setValueAtTime(freq || 2000, t); if (!type || type === 'lowpass') f.frequency.exponentialRampToValueAtTime(80, t + d); g.gain.setValueAtTime(vol || 0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + d); };
    const tune = (notes, type, vol, gap) => notes.forEach((f, i) => f && tone(f, (gap || 0.1) * 0.9, type || 'square', vol || 0.08, null, i * (gap || 0.1)));
    return { unlock: ok, tone, noise, tune };
  }

  // ---------- high scores ----------
  function table(key, hl, title) {
    const b = store.get(key, []);
    if (!b.length) return `<div class="ak-table"><h3>${esc(title || 'HIGH SCORES')}</h3><div style="opacity:.7;font-size:14px">No scores yet. Set the first one.</div></div>`;
    return `<div class="ak-table"><h3>${esc(title || 'HIGH SCORES')}</h3>${b.slice(0, 8).map((r, i) => `<div class="r${i === hl ? ' me' : ''}"><span>${i + 1}</span><span>${esc(r.ini)}</span><span>${Number(r.score).toLocaleString()}</span></div>`).join('')}</div>`;
  }
  const top = key => ((store.get(key, [])[0]) || {}).score || 0;
  // Ask for initials if the score makes the top 10. done(place) gets the row index, or -1.
  function initials(o) {
    const b = store.get(o.key, []), place = b.filter(r => r.score >= o.score).length, prefs = store.get(o.prefsKey, {});
    const save = ini => { b.splice(place, 0, Object.assign({ ini, score: o.score, d: Date.now() }, o.extra || {})); store.set(o.key, b.slice(0, 10)); prefs.ini = ini; store.set(o.prefsKey, Object.assign(store.get(o.prefsKey, {}), { ini })); o.done(place, ini); };
    if (!(o.score > 0) || place >= 10) { o.done(-1, prefs.ini || ''); return; }
    TK.sheet(`<h2>${place === 0 ? 'New high score!' : 'You made the high scores'}</h2>
      <p style="margin:0">${o.score.toLocaleString()} points${o.line ? ' · ' + esc(o.line) : ''}. Enter your initials.</p>
      <div class="ak-ini">${[0, 1, 2].map(i => `<input maxlength="1" autocomplete="off" autocapitalize="characters" value="${esc((prefs.ini || '')[i] || '')}">`).join('')}</div>
      <button class="tk-big" data-save>Save</button>`, s => {
      const ins = [...s.querySelectorAll('.ak-ini input')];
      const go = () => { const ini = ins.map(x => x.value || '-').join('').toUpperCase(); s.remove(); save(ini); };
      ins.forEach((inp, i) => { inp.oninput = () => { inp.value = inp.value.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(-1); if (inp.value && ins[i + 1]) ins[i + 1].focus(); }; inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Backspace' && !inp.value && ins[i - 1]) ins[i - 1].focus(); if (e.key === 'Enter') go(); }; });
      s.querySelector('[data-save]').onclick = go;
      const skip = () => { s.remove(); save(prefs.ini || 'YOU'); };
      s.querySelector('.tk-x').onclick = skip; s.onclick = e => { if (e.target === s) skip(); };
      setTimeout(() => ins[0].focus(), 50);
    });
  }

  // ---------- tickets (shared by the redemption games, shown in the arcade) ----------
  const tickets = { get: () => store.get(TICKETS, 0), add: n => { const t = store.get(TICKETS, 0) + Math.max(0, n | 0); store.set(TICKETS, t); return t; } };

  // ---------- screen: HUD + stage + overlay ----------
  function screen(o) {
    css();
    const app = document.getElementById('app');
    app.innerHTML = `<div class="ak-hud"><div class="ak-sc" id="akSc">0</div><div class="ak-hi">${esc(o.hiLabel || 'HIGH')}<b id="akHi">0</b></div><div class="ak-rt"><span id="akRt"></span><button class="ak-menu" id="akMenu" aria-label="Menu">⋯</button></div></div>
      <div class="ak-stage${o.crt ? ' crt' : ''}" id="akStage"><canvas id="akCv"></canvas><div class="ak-ov" id="akOv"></div></div>${o.below || ''}`;
    const cv = document.getElementById('akCv'), cx = cv.getContext('2d'), stage = document.getElementById('akStage');
    const S = { cv, cx, stage, ov: document.getElementById('akOv'), scale: 1, ox: 0, oy: 0, dpr: 1, W: o.W, H: o.H };
    // fit the game's world (W×H) into the stage, centred, as large as it fits
    S.fit = () => {
      S.dpr = Math.min(2, window.devicePixelRatio || 1);
      const r = stage.getBoundingClientRect();
      cv.width = Math.round(r.width * S.dpr); cv.height = Math.round(r.height * S.dpr);
      S.scale = Math.min(r.width / S.W, r.height / S.H);
      S.ox = (r.width - S.W * S.scale) / 2; S.oy = (r.height - S.H * S.scale) / 2;
    };
    S.begin = () => { cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height); cx.setTransform(S.scale * S.dpr, 0, 0, S.scale * S.dpr, S.ox * S.dpr, S.oy * S.dpr); };
    // a pointer position in world coordinates
    S.toWorld = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - S.ox) / S.scale, y: (e.clientY - r.top - S.oy) / S.scale }; };
    S.hud = (score, hi, right) => { document.getElementById('akSc').textContent = Number(score).toLocaleString(); document.getElementById('akHi').textContent = Number(hi).toLocaleString(); if (right != null) document.getElementById('akRt').innerHTML = right; };
    S.fit(); addEventListener('resize', S.fit);
    return S;
  }

  // ---------- pause menu ----------
  function pauseMenu(o) {
    TK.sheet(`<h2>Paused</h2>
      <button class="tk-big" data-a="back">Resume</button>
      <button class="tk-ghost" data-a="sound">Sound: ${o.sound() ? 'on' : 'off'}</button>
      <button class="tk-ghost" data-a="rules">How to play</button>
      ${window.GNReport ? '<button class="tk-ghost" data-a="bug">⚑ Report a bug</button>' : ''}
      <button class="tk-ghost" data-a="quit">End game</button>`, s => {
      const resume = () => { s.remove(); o.resume(); };
      s.querySelector('.tk-x').onclick = resume; s.onclick = e => { if (e.target === s) resume(); };
      s.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
        const a = b.dataset.a;
        if (a === 'back') resume();
        if (a === 'sound') { o.toggleSound(); b.textContent = 'Sound: ' + (o.sound() ? 'on' : 'off'); }
        if (a === 'rules') { s.remove(); rules(o.rules, o.resume); }
        if (a === 'bug') { s.remove(); o.resume(); GNReport.open(); }
        if (a === 'quit') { s.remove(); o.quit(); }
      });
    });
  }
  function rules(html, after) {
    const s = TK.sheet(`<h2>How to play</h2>${html}`, () => {});
    if (after) { const done = () => { s.remove(); after(); }; s.querySelector('.tk-x').onclick = done; s.onclick = e => { if (e.target === s) done(); }; }
  }

  // ---------- swipe / drag helper ----------
  function swipes(el, o) {
    const pts = new Map();
    el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture && el.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), x0: e.clientX, y0: e.clientY, fired: false }); o.down && o.down(e); });
    el.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return; o.move && o.move(e, p);
      if (o.swipe && !p.fired) { const dx = e.clientX - p.x0, dy = e.clientY - p.y0; if (Math.hypot(dx, dy) > (o.min || 22)) { p.fired = true; o.swipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'), e); } }
    });
    const end = e => { const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId); o.up && o.up(e, p); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  root.AK = { css, sound, table, top, initials, tickets, screen, pauseMenu, rules, swipes, store, esc };
})(typeof window !== 'undefined' ? window : globalThis);
