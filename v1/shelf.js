// Cardboard & Copper: where each game sits and what the quick row shows. Pure functions, tested in v1/test.js.
(function (root) {
  'use strict';
  // First in the list = on top of the stack, so put the favorites first. A finished game listed nowhere lands in the last cubby.
  const CUBBIES = [
    ['Cards', ['uno', 'flip7', 'tap4', 'skipbo', 'phase10', 'doomlings', 'monopolydeal']],
    ['Dice', ['yahtzee', 'farkle', 'qwixx', 'sagrada', 'cantstop', 'clever', 'kingoftokyo']],
    ['Tiles & words', ['mahj', 'bananagrams', 'tally', 'azul']],
    ['Board & field', ['monopoly', 'paydirt']],
  ];
  const TRY = ['flip7', 'farkle', 'mahj'];   // for someone who hasn't played anything yet
  const onShelf = g => !g.dev && !g.arcade;
  const workshop = games => games.filter(g => g.dev && !g.arcade);

  function cubbies(games) {
    const shelf = games.filter(onShelf), named = new Set(CUBBIES.flatMap(c => c[1]));
    return CUBBIES.map(([name, ids], i) => ({ name, games: ids.map(id => shelf.find(g => g.id === id)).filter(Boolean)
      .concat(i === CUBBIES.length - 1 ? shelf.filter(g => !named.has(g.id)) : []) }));
  }
  // How many boxes to show in a cubby `height` px tall (47px each); one space goes to "+N more" when they don't all fit
  function fits(total, height) { const room = Math.max(1, Math.floor(height / 47)); return total <= room ? total : Math.max(1, room - 1); }
  // Saved games first, then hearts, then most played. Each game appears once.
  function quick(games, favs, saves, played, max) {
    const ok = id => games.some(g => g.id === id), out = [], n = max || 8;
    const add = (ids, why) => ids.forEach(id => { if (out.length < n && ok(id) && !out.some(x => x.id === id)) out.push({ id, why }); });
    const when = id => (played[id] || {}).last || 0;
    add(saves.slice().sort((a, b) => when(b) - when(a)), 'save');
    add(favs, 'heart');
    add(Object.keys(played).filter(id => played[id].n > 0).sort((a, b) => played[b].n - played[a].n || when(b) - when(a)).slice(0, 3), 'played');
    if (!out.length) add(TRY, 'try');
    return out;
  }
  const api = { CUBBIES, TRY, onShelf, workshop, cubbies, fits, quick };
  root.CCShelf = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
