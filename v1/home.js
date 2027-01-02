// Cardboard & Copper home page. The game list comes from catalog.js (built from site/index.html);
// which cubby a game sits in and what goes in the quick row are decided in shelf.js.
(function () {
'use strict';
const $ = s => document.querySelector(s), G = window.CC_GAMES, S = window.CCShelf, by = id => G.find(g => g.id === id);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const favs = () => { const f = read('cc.favs.v1', []); return Array.isArray(f) ? f : []; };
const hasSave = g => { try { return !g.play && !!(g.save && localStorage.getItem(g.save)); } catch (e) { return false; } };
const url = g => `${g.id}/index.html${hasSave(g) ? '#continue' : ''}`;

// ---------- pop-up card, shared by games, trophies, profile and the rest ----------
const dlg = $('#card');
dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
function sheet(html, raw) {
  dlg.innerHTML = raw ? html : `<div class="txt">${html}</div>`;
  dlg.querySelectorAll('.put').forEach(b => b.onclick = () => dlg.close());
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  return dlg;
}
const closeBtn = (t) => `<div class="acts"><button class="put" style="flex:1">${t || 'Close'}</button></div>`;

function gameCard(id) {
  const g = by(id), saved = hasSave(g);
  const cups = window.GNAch && GNAch.games.some(x => x[0] === id) ? GNAch.counts(GNAch.summary().st, id) : null;
  const d = sheet(`<div class="art" style="background:url(icons/cover-${id}.svg) center/cover,${g.bg}"></div><div class="txt">${g.dev && !g.arcade ? '<span class="badge">Still in testing</span>' : ''}<h3>${esc(g.name)}<button class="heart"></button></h3>
    <p>${esc(g.desc)}</p><small>${esc(g.meta)}${cups ? ` · ${cups[0]} of ${cups[1]} trophies` : ''}</small>
    <div class="acts"><a class="play" href="${url(g)}">${esc(g.play || (saved ? 'Continue' : 'Play'))}</a>${saved ? '<button class="fresh">New game</button>' : ''}<button class="put">Put back</button></div></div>`, true);
  const h = d.querySelector('.heart'), paint = () => { const on = favs().includes(id); h.textContent = on ? '♥' : '♡'; h.setAttribute('aria-pressed', on); h.setAttribute('aria-label', on ? 'Remove from favorites' : 'Add to favorites'); };
  paint();
  h.onclick = () => { const f = favs(); write('cc.favs.v1', f.includes(id) ? f.filter(x => x !== id) : [id].concat(f)); paint(); quick(); };
  const f = d.querySelector('.fresh');
  if (f) f.onclick = () => {   // second tap erases the saved game and opens the game's setup screen
    if (!f.classList.contains('sure')) { f.classList.add('sure'); f.textContent = 'Erase saved game?'; return; }
    try { (g.clear || [g.save]).forEach(k => localStorage.removeItem(k)); } catch (e) {}
    location.href = id + '/index.html';
  };
}
const pull = el => { el.classList.add('pull'); setTimeout(() => { gameCard(el.dataset.g); el.classList.remove('pull'); }, calm ? 0 : 190); };
document.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) pull(b); });

// ---------- shelf ----------
const box = (g, k) => `<button class="box${hasSave(g) ? ' live' : ''}" data-g="${g.id}" aria-label="${esc(g.name)}${hasSave(g) ? ', in progress' : ''}" style="--bg:${g.bg};--band:${g.band || '#b8913f'};--x:${[0, 4, -2, 3, -3][k % 5]}px;${g.ink ? '--ink:' + g.ink : ''}"><img src="icons/${g.id}-192.png" alt=""><span>${esc(g.name)}</span></button>`;
function quick() {
  const saves = G.filter(hasSave).map(g => g.id), st = window.GNPlayed ? GNPlayed.load() : {};
  $('#quick').innerHTML = S.quick(G, favs(), saves, st).map(x => { const g = by(x.id);
    return x.why === 'save' ? `<a class="chip go" href="${url(g)}"><img src="icons/${g.id}-192.png" alt="">${esc(g.name)} <small>Continue</small></a>`
      : `<button class="chip" data-g="${g.id}"><img src="icons/${g.id}-192.png" alt="">${esc(g.name)}${x.why === 'try' ? ' <small>Try it</small>' : ''}</button>`; }).join('');
}
function shelf() {
  const c = $('#case'), cubs = S.cubbies(G);
  c.innerHTML = cubs.map(x => `<div class="cub"><button class="lab" aria-label="Open ${esc(x.name)}"><b>${esc(x.name)}</b></button></div>`).join('');
  c.querySelectorAll('.cub').forEach((el, i) => {
    const all = cubs[i].games, n = S.fits(all.length, el.clientHeight - el.firstElementChild.offsetHeight);
    el.insertAdjacentHTML('beforeend', all.slice(0, n).map(box).join('') + (n < all.length ? `<button class="more">+${all.length - n} more</button>` : ''));
    el.querySelectorAll('.lab,.more').forEach(b => b.onclick = () => openCubby(cubs[i], el));
  });
  quick(); cupsRow();
}
function openCubby(cub, el) {   // the cubby slides open to fill the bookcase
  const c = $('#case'), o = document.createElement('div'), a = c.getBoundingClientRect(), b = el.getBoundingClientRect();
  const from = `inset(${b.top - a.top}px ${a.right - b.right}px ${a.bottom - b.bottom}px ${b.left - a.left}px)`, t = { duration: calm ? 1 : 280, easing: 'cubic-bezier(.3,.8,.3,1)' };
  o.className = 'open'; o.innerHTML = `<header><h2>${esc(cub.name)}</h2><button class="x">Close</button></header><div class="all">${cub.games.map(box).join('')}</div>`;
  c.appendChild(o); o.animate([{ clipPath: from }, { clipPath: 'inset(0)' }], t);
  const x = o.querySelector('.x'); x.focus({ preventScroll: true });
  x.onclick = () => { o.animate([{ clipPath: 'inset(0)' }, { clipPath: from }], Object.assign({ fill: 'forwards' }, t)).onfinish = () => { o.remove(); el.querySelector('.lab').focus({ preventScroll: true }); }; };
}
addEventListener('keydown', e => { if (e.key === 'Escape' && !dlg.open && $('.open')) $('.open .x').click(); });
$('#pick').onclick = () => {
  const c = $('#case'); if ($('.open')) $('.open').remove();
  c.classList.remove('rattle'); void c.offsetWidth; c.classList.add('rattle');
  setTimeout(() => { const a = [...c.querySelectorAll('.box')].filter(x => x.dataset.g !== 'tally'); if (a.length) pull(a[Math.floor(Math.random() * a.length)]); }, calm ? 0 : 520);
};

// ---------- trophies ----------
const cup=(c,no)=>`<svg viewBox="0 0 28 34" class="${no?'no':''}"><path d="M7 3h14v8a7 7 0 0 1-14 0zM7 5H3c0 5 1 7 5 8M21 5h4c0 5-1 7-5 8" fill="${c}" stroke="#5a3208" stroke-width="1.4"/><path d="M12.5 18h3v6h-3zM8 24h12v3H8zM6 27h16v5H6z" fill="${c}" stroke="#5a3208" stroke-width="1.2"/></svg>`;
const ring=(r,a,b)=>Array.from({length:20},(_,i)=>{const p=k=>{const t=(i+k-.5)*Math.PI/10;return [200+Math.sin(t)*r,92-Math.cos(t)*r].map(v=>v.toFixed(1))};return `<path d="M200 92L${p(0)}A${r} ${r} 0 0 1 ${p(1)}Z" fill="${i%2?a:b}"/>`}).join('');
const ball=(x,y,c)=>`<circle cx="${x+2}" cy="${y+4}" r="12" fill="rgba(0,0,0,.3)"/><circle cx="${x}" cy="${y}" r="12" fill="${c}"/><circle cx="${x-4}" cy="${y-4}" r="3.2" fill="rgba(255,255,255,.75)"/>`;
const pc=(x,a,t,c)=>`<g transform="translate(${x} 96) rotate(${a})"><rect x="-25" y="-36" width="50" height="72" rx="5" fill="#fffaf0" stroke="#3a2410"/><text y="11" text-anchor="middle" font-size="32" font-weight="800" fill="${c}">${t}</text></g>`;
const pocket=(x,y)=>`<circle cx="${x}" cy="${y}" r="9" fill="#120a06" stroke="#c99a42" stroke-width="2.5"/>`;

function cupsRow() {
  const sm = window.GNAch ? GNAch.summary() : { have: 0, total: 0 }, won = Math.min(5, sm.have), C = ['#f2c14e', '#f2c14e', '#d9dde2', '#d98a55', '#d98a55'];
  $('#cups').innerHTML = C.map((c, i) => cup(c, i >= won)).join('') + `<span>${sm.have} of ${sm.total} trophies</span>`;
  $('#cups').setAttribute('aria-label', `Trophies: ${sm.have} of ${sm.total}`);
}
$('#cups').onclick = () => { if (window.GNAch) GNAch.open('all'); };

// ---------- puzzles: names and sections only, until the Newsstand games are built ----------
const PZ=[['Tile Five','Guess the word'],['Sudoku','Medium'],['Mini Crossword','5 by 5'],['Patchword','Join word pieces'],['Potluck','Words from 7 letters'],['Rungs','Word ladder'],['Haystack','Word search'],['Letter Tray','Against bots'],['Four Piles','Sort 16 words'],['Cipher Desk','Decode a quote'],['Full Crossword','Sundays']];

$('#secs').innerHTML = PZ.map(p => `<div class="sec"><b>${p[0]}</b><small>${p[1]}</small></div>`).join('');

// ---------- arcade ----------
const NEON=['#3dff9e','#4de1ff','#ff4fd8','#ffe14d','#ff8a3c','#a6ff4d','#ff5470'];
const topScore = v => { const n = (Array.isArray(v) ? v : [v]).map(x => Number(x && typeof x === 'object' ? x.score : x)).filter(x => x > 0); return n.length ? Math.max(...n) : 0; };
function arcade() {
  const list = G.filter(g => g.arcade), best = list.map(g => [g.name, topScore(read(g.id + '.best.v1', null))]).filter(x => x[1]).slice(0, 4), tix = Number(read('gn.tickets.v1', 0)) || 0;
  $('#cabs').innerHTML = list.map((g, i) => `<button class="cab" data-g="${g.id}" aria-label="${esc(g.name)}" style="--n:${NEON[i % NEON.length]}"><b>${esc(g.name)}</b><span class="scr" style="background-image:url(icons/cover-${g.id}.svg),${g.bg}"></span><span class="pad"></span></button>`).join('') +
    `<div class="hi">YOUR BEST${best.map(x => `<p><span>${esc(x[0])}</span><span>${x[1].toLocaleString()}</span></p>`).join('') || '<p>No scores yet</p>'}${tix ? `TICKETS<p>${tix.toLocaleString()}</p>` : ''}</div>`;
}

// ---------- parlor ----------
$('#rooms').innerHTML=[['Billiards','0 0 400 190',`<rect x="4" y="4" width="392" height="182" rx="16" fill="#5d2f17"/><rect x="4" y="4" width="392" height="182" rx="16" fill="none" stroke="#8f5029" stroke-width="3"/><rect x="24" y="24" width="352" height="142" rx="3" fill="#15603b"/><rect x="31" y="31" width="338" height="128" fill="#1f7a4b"/>${[70,120,170,230,280,330].map(x=>`<path d="M${x} 11l3 4-3 4-3-4zM${x} 172l3 4-3 4-3-4z" fill="#f3e2b8"/>`).join('')}${[[26,26],[200,22],[374,26],[26,164],[200,168],[374,164]].map(a=>pocket(...a)).join('')}${[[262,92,'#e8b52c'],[284,80,'#2c5fc4'],[284,104,'#c8382c'],[306,68,'#5b3a94'],[306,92,'#161616'],[306,116,'#e0762a'],[328,80,'#2b8a57'],[328,104,'#8e2a2a']].map(b=>ball(...b)).join('')}${ball(120,94,'#fbf7ea')}<path d="M44 106L104 96" stroke="#e3b878" stroke-width="6" stroke-linecap="round"/>`],
['Darts','104 0 192 190',`<path d="M108 8h34v174h-34zM258 8h34v174h-34z" fill="#1b1512" stroke="#7c4524" stroke-width="5"/><path d="M116 30h16M116 46h12M116 62h16M116 78h10M268 30h16M268 46h16M268 62h10" stroke="#e9e2d2" stroke-width="2.5" stroke-linecap="round"/><rect x="140" y="4" width="120" height="182" rx="3" fill="#6b3a1e" stroke="#8f5029" stroke-width="3"/><g transform="translate(200 95) scale(.66) translate(-200 -92)"><circle cx="200" cy="92" r="86" fill="#15100c"/>${ring(74,'#efe2c4','#1c1713')}${ring(50,'#b9352a','#1f7a4d')}${ring(44,'#efe2c4','#1c1713')}<circle cx="200" cy="92" r="11" fill="#1f7a4d"/><circle cx="200" cy="92" r="5" fill="#c8382c"/><path d="M203 90L246 62" stroke="#e9edf2" stroke-width="5"/><path d="M238 67l20-24 4 13 14 3z" fill="#f5b04a"/></g>`],
['Poker','56 8 288 180',`<ellipse cx="200" cy="98" rx="140" ry="84" fill="#4a2413"/><ellipse cx="200" cy="95" rx="140" ry="84" fill="#7c4524"/><ellipse cx="200" cy="95" rx="121" ry="68" fill="#16604a" stroke="#c99a42" stroke-width="2.5"/><g transform="translate(-8 -4) scale(.94)">${pc(160,-16,'A','#1c1713')}${pc(196,-3,'K','#c8382c')}${pc(232,10,'Q','#1c1713')}</g>${[[280,112,'#c8382c'],[280,105,'#c8382c'],[280,98,'#c8382c'],[112,104,'#2c5fc4'],[112,97,'#2c5fc4']].map(c=>`<ellipse cx="${c[0]}" cy="${c[1]}" rx="17" ry="9" fill="${c[2]}" stroke="#fff" stroke-width="2" stroke-dasharray="7 5"/>`).join('')}`]].map(x=>`<button class="room" aria-label="${x[0]}, coming later"><svg viewBox="${x[1]}" aria-hidden="true">${x[2]}</svg><div><b>${x[0]}</b><small>Coming later</small></div></button>`).join('');

document.querySelectorAll('.room').forEach(b => b.onclick = () => { const n = b.querySelector('b').textContent; sheet(`<h3>${n}</h3><p>Not built yet. The Parlor opens its tables after the first puzzles are out.</p>${closeBtn()}`); });

// ---------- profile: name and piece, kept on this device until email sign-in is ready ----------
const TOK={Pawn:'M12 3a4 4 0 0 1 2.4 7.2H16v2h-1.7c.2 3 1.2 4.6 3 6.3H6.7c1.8-1.7 2.8-3.3 3-6.3H8v-2h1.6A4 4 0 0 1 12 3zM5.5 19.5h13V22h-13z',Meeple:'M12 2.5a3 3 0 0 1 2.8 4.1c3.2.9 6.7 2.4 6.7 4.2 0 1.6-3 1.7-5 1.7.6 3 2.9 5.6 4 9h-6.7L12 17.5l-1.8 4H3.5c1.1-3.4 3.4-6 4-9-2 0-5-.1-5-1.7 0-1.8 3.5-3.3 6.7-4.2A3 3 0 0 1 12 2.5z',Crown:'M3 7l4.5 4L12 4l4.5 7L21 7l-1.8 11H4.8zM4.8 19.5h14.4V22H4.8z',Spade:'M12 2c3 4.5 8 6.8 8 11a4.3 4.3 0 0 1-7 3.3c.2 2 .9 3.6 2 5.2H9c1.1-1.6 1.8-3.2 2-5.2A4.3 4.3 0 0 1 4 13c0-4.2 5-6.5 8-11z',Star:'M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.7L12 17.5l-5.9 3.3 1.3-6.7L2.5 9.5l6.6-.8z'};
const COL={Pawn:'#b8532f',Meeple:'#2f8f86',Crown:'#b98a1e',Spade:'#3b4fa0',Star:'#9a3f7c'};
const tokSvg = t => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${TOK[t]}"/></svg>`;
const me = () => { const m = read('cc.me.v1', null) || {}; return { name: typeof m.name === 'string' ? m.name : '', tok: TOK[m.tok] ? m.tok : 'Pawn' }; };
function face() { const m = me(), b = $('#me'); b.innerHTML = tokSvg(m.tok); b.style.setProperty('--t', COL[m.tok]); }
function profile() {
  const m = me(), st = window.GNAch ? GNAch.summary() : { have: 0, st: { played: 0, won: 0, streak: 0 } };
  const d = sheet(`<div class="who"><span class="tok" style="--t:${COL[m.tok]}">${tokSvg(m.tok)}</span><div><h3>${esc(m.name) || 'Playing as a guest'}</h3></div></div>
    <label class="field">Your name<input id="myname" maxlength="16" autocomplete="nickname" value="${esc(m.name)}"></label>
    <div class="toks">${Object.keys(TOK).map(t => `<button class="tok" data-k="${t}" aria-label="${t}" aria-pressed="${t === m.tok}" style="--t:${COL[t]}">${tokSvg(t)}</button>`).join('')}</div>
    <div class="stats"><p><b>${st.st.played}</b>games</p><p><b>${st.st.won}</b>wins</p><p><b>${st.have}</b>trophies</p><p><b>${st.st.streak}</b>in a row</p></div>
    <small>Saved on this device. Email sign-in, to keep your games everywhere, is being built.</small>${closeBtn('Done')}`);
  const keep = o => { write('cc.me.v1', Object.assign(me(), o)); face(); };
  d.querySelector('#myname').oninput = e => { const v = e.target.value.trim(); keep({ name: v }); d.querySelector('.who h3').textContent = v || 'Playing as a guest'; };
  d.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { keep({ tok: b.dataset.k }); const w = d.querySelector('.who .tok'); w.innerHTML = tokSvg(b.dataset.k); w.style.setProperty('--t', COL[b.dataset.k]); d.querySelectorAll('[data-k]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
}
$('#me').onclick = profile;

// ---------- more ----------
const report = o => window.GNReport ? GNReport.open(o) : sheet(`<h3>Not connected</h3><p>Reports can't be sent from this copy of the site.</p>${closeBtn()}`);
const workshop = S.workshop(G);
const MORE = [
  ['Food Court', "Can't decide what to eat? Ring the bell", '', 'foodcourt.html'],
  ['Bug board', 'Report a bug or ask for a game', '', () => { const d = sheet(`<h3>Bug board</h3><p>Found something broken, or want a game we don't have?</p><div class="acts"><button class="play" id="bug">Report a bug</button><button id="ask">Ask for a game</button></div><div class="acts"><a href="issues.html" style="flex:1">See known issues</a><button class="put">Close</button></div>`);
    d.querySelector('#bug').onclick = () => { d.close(); report(); }; d.querySelector('#ask').onclick = () => { d.close(); report({ kind: 'request' }); }; }],
  workshop.length && ['Workshop', 'Games still in testing', workshop.length, () => sheet(`<h3>Workshop</h3><p>Unfinished games. Expect a few bugs.</p><div class="sheetlist">${workshop.map(box).join('')}</div>${closeBtn()}`)],
  ["What's new", 'The latest fixes and additions', '', () => { const d = sheet(`<h3>What's new</h3><ul class="news"><li>Loading…</li></ul>${closeBtn()}`), ul = d.querySelector('.news');
    fetch('version.json', { cache: 'no-store' }).then(r => r.json()).then(v => { ul.innerHTML = v.changes.slice(0, 6).map(c => `<li><b>${esc((window.GN && GN.games && GN.games[c.game]) || 'Site')}</b>${esc(c.text)}</li>`).join(''); }).catch(() => { ul.innerHTML = "<li>Couldn't load this. Check your connection.</li>"; }); }],
  ['Add to your phone', 'Play offline, like an app', '', () => sheet(`<h3>Add to your phone</h3><p><b>iPhone:</b> in Safari, tap Share, then Add to Home Screen.</p><p style="margin-top:8px"><b>Android:</b> in Chrome, open the menu, then Add to Home screen.</p>${closeBtn()}`)],
].filter(Boolean);
$('#list').innerHTML = MORE.map((x, i) => { const inner = `<span><b>${x[0]}</b><small>${x[1]}</small></span><em>${x[2]}</em>`; return typeof x[3] === 'string' ? `<a class="item" href="${x[3]}">${inner}</a>` : `<button class="item" data-m="${i}">${inner}</button>`; }).join('') +
  '<p class="fine">Fan-made versions for friends and family, not affiliated with the publishers of the original games. Your games and scores are saved only in your browser. <a href="privacy.html">Privacy and terms</a></p>';
document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => MORE[b.dataset.m][3]());

// ---------- tabs ----------
const I={shelf:'M4 3v18M20 3v18M4 12h16M4 20h16M4 4h16M8 7v5M12 6v6M9 15v5M15 15v5',puzzles:'M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16',arcade:'M6 21V9l2-6h8l2 6v12zM9 7h6v5H9zM10 16h4',parlor:'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7.6a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 0 0 0-4.4zM12 12a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5z',more:'M5 7h14M5 12h14M5 17h14'};

const TABS = [['shelf', 'Shelf'], ['puzzles', 'Puzzles'], ['arcade', 'Arcade'], ['parlor', 'Parlor'], ['more', 'More']];
$('#nav').innerHTML = TABS.map(([k, n]) => `<button role="tab" data-t="${k}" aria-controls="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[k]}"/></svg>${n}</button>`).join('');
function show(t) {
  if (!TABS.some(x => x[0] === t)) t = 'shelf';
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x.id === t));
  document.querySelectorAll('nav button').forEach(x => x.setAttribute('aria-selected', x.dataset.t === t));
  history.replaceState(null, '', t === 'shelf' ? location.pathname + location.search : '#' + t);   // so Back from a game returns to the same tab
  if (t === 'shelf') shelf(); if (t === 'arcade') arcade();
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => show(b.dataset.t));
addEventListener('hashchange', () => show(location.hash.slice(1)));
let wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if ($('#shelf').classList.contains('on') && !$('.open') && !dlg.open) shelf(); }, 120); });
addEventListener('pageshow', e => { if (e.persisted) { dlg.close(); show(location.hash.slice(1)); } });
face(); show(location.hash.slice(1));
if (document.fonts) document.fonts.ready.then(() => { if ($('#shelf').classList.contains('on') && !$('.open') && !dlg.open) shelf(); });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
