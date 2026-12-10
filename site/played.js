// What you've been playing in this browser, for the home page's "Open games", "Recently played"
// and "Most played" ledges. Loaded into every app (next to achievements.js): opening a game counts
// as a play session (re-opening within 20 minutes is the same session) and stamps "last played".
// Stored in localStorage 'gn.played.v1' as { <game>: { n, last } }. Older finished games from the
// achievements log ('gn.stats.v1') are folded in so returning players start with a filled shelf.
(function (root) {
  'use strict';
  const KEY = 'gn.played.v1', LOG = 'gn.stats.v1', SESSION_MS = 20 * 60 * 1000;
  const read = k => { try { return JSON.parse(root.localStorage.getItem(k) || 'null'); } catch (e) { return null; } };

  // Pure: count a visit to `game` at time t. Exported for tests.
  function visit(st, game, t) {
    const g = st[game] = Object.assign({ n: 0, last: 0 }, st[game]);
    if (t - g.last > SESSION_MS) g.n++;
    g.last = t;
    return st;
  }
  // Pure: merge the finished-game log in (only counts games the visit data hasn't seen).
  function withLog(st, log) {
    const out = JSON.parse(JSON.stringify(st || {}));
    const byGame = {};
    (log || []).forEach(e => { if (e && e.game && e.t) (byGame[e.game] = byGame[e.game] || []).push(e.t); });
    for (const [g, ts] of Object.entries(byGame)) {
      const cur = Object.assign({ n: 0, last: 0 }, out[g]);
      out[g] = { n: Math.max(cur.n, ts.length), last: Math.max(cur.last, ...ts) };
    }
    return out;
  }
  function load() { return withLog(read(KEY) || {}, read(LOG) || []); }

  // Pure: the three ledges. ids = games on the shelf, open = ids with a saved game.
  function ledges(st, ids, open, now) {
    const known = ids.filter(id => st[id] && st[id].n > 0);
    return {
      open: open.slice().sort((a, b) => ((st[b] || {}).last || 0) - ((st[a] || {}).last || 0)),
      recent: known.slice().sort((a, b) => st[b].last - st[a].last).slice(0, 8),
      most: known.slice().sort((a, b) => st[b].n - st[a].n || st[b].last - st[a].last).slice(0, 8),
    };
  }
  function ago(t, now) {
    const s = Math.max(0, (now - t) / 1000);
    if (s < 90) return 'Just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' hr ago';
    const d = Math.round(s / 86400);
    return d === 1 ? 'Yesterday' : d < 7 ? d + ' days ago' : d < 60 ? Math.round(d / 7) + ' wk ago' : 'A while ago';
  }

  const api = { visit, withLog, load, ledges, ago, KEY, SESSION_MS };
  root.GNPlayed = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  // In a game app (not the home page): record this visit
  const game = root.GN && root.GN.game;
  if (game && game !== 'site' && root.localStorage) {
    try { root.localStorage.setItem(KEY, JSON.stringify(visit(read(KEY) || {}, game, Date.now()))); } catch (e) {}
  }
})(typeof window !== 'undefined' ? window : globalThis);
