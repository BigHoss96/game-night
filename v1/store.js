// Cardboard & Copper: which room each game is in, what's on the front display, and the game card.
// The game list itself comes from catalog.js, which the build makes from the beta's home page.
(function (root) {
  'use strict';
  const ROOMS = {
    newsstand: { name: 'Newsstand', sub: 'Word and number puzzles' },
    arcade: { name: 'Arcade', sub: 'Cabinets, pinball and the midway' },
    lounge: { name: 'The Lounge', sub: 'Cards, dice and board games' },
    parlor: { name: 'The Parlor', sub: 'Billiards, darts and poker' },
    food: { name: 'Food Court', sub: "Can't decide what to eat?" },
    closet: { name: 'In Development', sub: 'Unfinished games. Expect a few bugs.' },
  };
  const PICKS = ['flip7', 'yahtzee', 'rollball', 'farkle', 'mahj', 'rockdrift'];   // for players with no history yet
  const FAVS = 'cc.favs.v1', NAME = 'cc.name.v1', DOOR = 'cc.door.v1';

  const roomOf = g => g.arcade ? 'arcade' : g.dev ? 'closet' : 'lounge';
  const inRoom = (games, room) => games.filter(g => roomOf(g) === room);
  // Favorites first, then recently played, then staff picks, with no repeats
  function display(ids, favs, recent, n) {
    const out = [];
    const add = (list, why) => list.forEach(id => { if (out.length < n && ids.includes(id) && !out.some(x => x.id === id)) out.push({ id, why }); });
    add(favs, 'favorite'); add(recent, 'recent');
    const mine = out.length;
    add(PICKS, 'pick');
    return { games: out, title: !mine ? 'Staff Picks' : favs.some(id => ids.includes(id)) ? 'Your Favorites' : 'Recently Played' };
  }
  const toggle = (favs, id) => favs.includes(id) ? favs.filter(x => x !== id) : favs.concat(id);

  const api = { ROOMS, PICKS, FAVS, NAME, DOOR, roomOf, inRoom, display, toggle };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const favs = () => { const f = read(FAVS, []); return Array.isArray(f) ? f : []; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const games = root.CC_GAMES || [], byId = id => games.find(g => g.id === id);
  const hasSave = g => { try { return !!(g.save && localStorage.getItem(g.save)); } catch (e) { return false; } };
  const playUrl = g => `${g.id}/index.html${hasSave(g) && !g.play ? '#continue' : ''}`;

  // The card that opens when you pick a game up
  function openGame(id, onChange) {
    const g = byId(id); if (!g) return;
    const saved = hasSave(g) && !g.play, d = document.createElement('dialog');
    d.className = 'gcard'; d.setAttribute('aria-label', g.name);
    d.innerHTML = `<div class="gart" style="background:url(icons/cover-${g.id}.svg) center/cover,${g.bg}"></div>
      <div class="gtxt"><div class="gtop"><h2>${esc(g.name)}</h2><button class="heart" aria-label="Favorite"></button></div>
      <p class="gtag">${esc(g.tag)}</p><p>${esc(g.desc)}</p><p class="gmeta">${esc(g.meta)}</p>
      <div class="gbtns"><a class="btn go" href="${playUrl(g)}">${esc(g.play || (saved ? 'Continue' : 'Play'))}</a>${saved ? '<button class="btn fresh">New game</button>' : ''}<button class="btn put">Put back</button></div></div>`;
    const h = d.querySelector('.heart');
    const paint = () => { const on = favs().includes(id); h.textContent = on ? '♥' : '♡'; h.setAttribute('aria-pressed', on); };
    paint();
    h.onclick = () => { write(FAVS, toggle(favs(), id)); paint(); if (onChange) onChange(); };
    d.querySelector('.put').onclick = () => d.close();
    const f = d.querySelector('.fresh');
    if (f) f.onclick = () => {
      if (!f.classList.contains('sure')) { f.classList.add('sure'); f.textContent = 'Erase saved game?'; return; }
      try { (g.clear || [g.save]).forEach(k => localStorage.removeItem(k)); } catch (e) {}
      location.href = g.id + '/index.html';
    };
    d.onclick = e => { if (e.target === d) d.close(); };
    d.onclose = () => d.remove();
    document.body.appendChild(d); d.showModal();
  }
  // Inside a room: put its picture up, and remember which room we left so the store can walk us back out
  function arrive(id) {
    const bg = document.getElementById('bg');
    bg.style.setProperty('--tall', `url(img/room-${id}-tall.webp)`); bg.style.setProperty('--wide', `url(img/room-${id}-wide.webp)`);
    addEventListener('pagehide', () => { try { sessionStorage.setItem('cc.from', id); } catch (e) {} });
  }
  root.CC = Object.assign(api, { arrive, read, write, favs, esc, games, byId, hasSave, playUrl, openGame });
})(typeof window !== 'undefined' ? window : globalThis);
