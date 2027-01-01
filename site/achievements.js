// Achievements shared by every app on the site (loaded next to report.js by the build).
// Games call:
//   GNAch.record({ players: [{ name, bot, score }], winners: [i, ...], level: 'easy'|'normal'|'hard', facts: {...} })
//     once when a game ends (Mahj: once per hand). Logs the game and checks every achievement.
//   GNAch.unlock(id)   for moments in the middle of a game (only call it for the human, in a game vs bots).
//   GNAch.open(game)   shows the trophy sheet. A 🏆 button is added automatically next to every
//                      "Report a bug" button, so menus get it without per-game code.
// Achievements only count in games with exactly one human playing against bots. Pass-and-play
// games are logged (for scoreboards later) but don't earn achievements.
// Everything is saved in this browser only: gn.ach.v1 (unlocks + totals) and gn.stats.v1 (recent games).
(function (root) {
  const KEY = 'gn.ach.v1', LOG = 'gn.stats.v1', LOG_MAX = 300;
  const GAMES = [
    ['flip7', 'Flip 7'], ['tap4', 'Tap 4'], ['mahj', 'Mahj'], ['doomlings', 'Doomlings'], ['yahtzee', 'Yahtzee'], ['farkle', 'Farkle'],
    ['uno', 'Uno'], ['phase10', 'Phase 10'], ['skipbo', 'Skip-Bo'], ['monopoly', 'Monopoly'], ['bananagrams', 'Bananagrams'], ['paydirt', 'Paydirt'],
    ['qwixx', 'Qwixx'], ['azul', 'Azul'], ['monopolydeal', 'Monopoly Deal'], ['sagrada', 'Sagrada'], ['cantstop', "Can't Stop"], ['clever', "That's Pretty Clever"], ['kingoftokyo', 'King of Tokyo'], ['pinball', 'Pinball'], ['rockdrift', 'Rock Drift'], ['starswarm', 'Star Swarm'], ['hedgehog', 'Hedge Hog'], ['rollball', 'Roll Ball'], ['gopher', 'Gopher Bop'], ['canslam', 'Can Slam'],
  ];
  const NOGENERIC = new Set(['pinball', 'rockdrift', 'starswarm', 'hedgehog', 'rollball', 'gopher', 'canslam']);   // no bots in pinball, so no "win against bots" goals
  const NAME = Object.fromEntries(GAMES);
  // The toughest bots each game offers (Mahj only has easy/normal)
  const TOP = { mahj: 'normal' };
  const WIN_GOAL = { mahj: 25 };   // Mahj is scored per hand, so its "lots of wins" goal is higher
  const UNIT = { mahj: 'hand', paydirt: 'game' };

  // ---------- the list ----------
  // test(ev, st): ev = the game that just ended (null when checking outside a game end); st = saved totals.
  // progress(st) → [have, need] shows a counter on locked achievements.
  const DEFS = [];
  const def = (game, key, icon, title, desc, test, extra) => DEFS.push(Object.assign({ id: game + '.' + key, game, icon, title, desc, test }, extra || {}));
  const gs = (st, g) => st.games[g] || { played: 0, won: 0 };
  const F = (ev, k) => ev && ev.facts ? ev.facts[k] : undefined;
  const is = g => ev => ev && ev.game === g;

  for (const [g, name] of GAMES) {
    if (NOGENERIC.has(g)) continue;
    const unit = UNIT[g] || 'game', top = TOP[g] || 'hard', goal = WIN_GOAL[g] || 10;
    def(g, 'win1', '🥇', 'First win', `Win a ${unit} of ${name} against bots.`, ev => is(g)(ev) && ev.won);
    def(g, 'top', '💪', top === 'hard' ? 'Beat the best' : 'No easy wins', `Win a ${unit} against ${top === 'hard' ? 'Hard' : 'Normal'} bots.`, ev => is(g)(ev) && ev.won && ev.level === top);
    def(g, 'wins', '🏅', 'Regular', `Win ${goal} ${unit}s of ${name}.`, (ev, st) => gs(st, g).won >= goal, { progress: st => [gs(st, g).won, goal] });
  }
  // Moments inside a game (unlocked by the game itself with GNAch.unlock)
  def('flip7', 'seven', '7️⃣', 'Flip 7!', 'Flip seven different numbers in one round.');
  def('flip7', 'haul', '💰', 'Big haul', 'Bank 40 or more points in a single round.');
  def('tap4', 'out', '👋', 'Tapped out', 'Be the first to go out in a round.');
  def('tap4', 'clean', '🧼', 'Clean hands', 'Finish a round with zero points.');
  def('mahj', 'self', '🀄', 'Self-made', 'Win a hand on a tile you drew yourself.');
  def('farkle', 'big', '🔥', 'On fire', 'Bank 2,000 or more in one turn.');
  def('uno', 'wild4', '🌈', 'Parting gift', 'Go out on a Wild Draw Four.');
  def('monopoly', 'hotel', '🏨', 'Hotelier', 'Build a hotel.');
  def('monopolydeal', 'breaker', '💥', 'Deal breaker', 'Steal a full set with a Deal Breaker.');
  def('monopolydeal', 'no', '🚫', 'Not today', 'Stop a Deal Breaker with Just Say No.');
  // Checked when a game ends, from the facts it reports
  def('yahtzee', 'yahtzee', '🎲', 'Yahtzee!', 'Score a Yahtzee.', ev => is('yahtzee')(ev) && F(ev, 'yahtzee'));
  def('yahtzee', 'bonus', '✨', 'Lightning twice', 'Earn a Yahtzee bonus.', ev => is('yahtzee')(ev) && F(ev, 'ybonus') > 0);
  def('yahtzee', '300', '🎯', '300 club', 'Score 300 or more in one game.', ev => is('yahtzee')(ev) && ev.score >= 300);
  def('farkle', 'clean', '🧽', 'Never farkled', 'Win without a single Farkle.', ev => is('farkle')(ev) && ev.won && F(ev, 'farkles') === 0);
  def('uno', 'haul', '🃏', 'Cleaned them out', 'Win a round worth 100 or more points.', null);
  def('phase10', 'perfect', '🔟', 'Perfect run', 'Win having made a phase every round.', ev => is('phase10')(ev) && ev.won && F(ev, 'missed') === 0);
  def('phase10', 'clean', '🪶', 'Light load', 'Win with 50 points or fewer.', ev => is('phase10')(ev) && ev.won && ev.score <= 50);
  def('skipbo', 'rout', '🚀', 'Runaway', 'Win while every bot still has 10+ stock cards.', ev => is('skipbo')(ev) && ev.won && F(ev, 'minLeft') >= 10);
  def('monopoly', 'mogul', '🎩', 'Mogul', 'Win with $5,000 or more in cash.', ev => is('monopoly')(ev) && ev.won && F(ev, 'cash') >= 5000);
  def('bananagrams', 'fast', '⏱️', 'Speed peel', 'Win in under 3 minutes.', ev => is('bananagrams')(ev) && ev.won && ev.ms > 0 && ev.ms < 180000);
  def('bananagrams', 'long', '📏', 'Wordsmith', 'Finish with a word of 7+ letters.', ev => is('bananagrams')(ev) && ev.won && F(ev, 'longest') >= 7);
  def('paydirt', 'shutout', '🧱', 'Shutout', 'Win without giving up a point.', ev => is('paydirt')(ev) && ev.won && F(ev, 'against') === 0);
  def('qwixx', 'lock', '🔒', 'Locked up', 'Lock a row.');
  def('qwixx', 'clean', '✅', 'No penalties', 'Win without taking a penalty.', ev => is('qwixx')(ev) && ev.won && F(ev, 'pen') === 0);
  def('qwixx', 'hundred', '💯', 'Triple digits', 'Score 100 or more.', ev => is('qwixx')(ev) && ev.score >= 100);
  def('azul', 'column', '🏛️', 'Pillar', 'Finish a game with a full wall column.', ev => is('azul')(ev) && F(ev, 'cols') >= 1);
  def('azul', 'color', '🎨', 'Full set', 'Finish a game with all five tiles of one colour on your wall.', ev => is('azul')(ev) && F(ev, 'colors') >= 1);
  def('azul', 'eighty', '🧱', 'Master tiler', 'Score 80 or more.', ev => is('azul')(ev) && ev.score >= 80);
  def('cantstop', 'edges', '🎯', 'Long shots', 'Win with column 2 or 12 among your three.', ev => is('cantstop')(ev) && ev.won && (F(ev, 'cols') || []).some(c => c === 2 || c === 12));
  def('clever', 'big', '🧠', 'Pretty clever', 'Score 200 or more.', ev => is('clever')(ev) && ev.score >= 200);
  def('clever', 'foxes', '🦊', 'Fox den', 'Finish with 3 or more foxes.', ev => is('clever')(ev) && F(ev, 'foxes') >= 3);
  def('kingoftokyo', 'king', '👑', 'King of the city', 'Win while you hold Tokyo.', ev => is('kingoftokyo')(ev) && ev.won && F(ev, 'tokyo') === 1);
  def('starswarm', 'stage5', '🛸', 'Swarm survivor', 'Reach stage 5 in Star Swarm.', ev => is('starswarm')(ev) && F(ev, 'stage') >= 5);
  def('starswarm', 'wing', '🪽', 'Wingman', 'Catch a wingman pod.', ev => is('starswarm')(ev) && F(ev, 'wings') >= 1);
  def('starswarm', 'perfect', '💯', 'Perfect bonus', 'Hit every drone in a bonus stage.', ev => is('starswarm')(ev) && F(ev, 'perfect') >= 1);
  def('starswarm', 'fifty', '🌠', 'Star score', 'Score 50,000 in Star Swarm.', ev => is('starswarm')(ev) && ev.score >= 50000);
  def('hedgehog', 'level2', '🦔', 'Hedge cleared', 'Clear a maze in Hedge Hog.', ev => is('hedgehog')(ev) && F(ev, 'cleared') >= 1);
  def('hedgehog', 'foxes', '🦊', 'Outfoxed', 'Catch all four scared foxes in one game.', ev => is('hedgehog')(ev) && F(ev, 'foxes') >= 4);
  def('hedgehog', 'treat', '🍄', 'Snack time', 'Grab a bonus treat.', ev => is('hedgehog')(ev) && F(ev, 'fruits') >= 1);
  def('hedgehog', 'level4', '🌳', 'Deep in the hedges', 'Reach level 4.', ev => is('hedgehog')(ev) && F(ev, 'level') >= 4);
  def('rollball', 'hundred', '💯', 'Corner pocket', 'Sink a 100 in Roll Ball.', ev => is('rollball')(ev) && F(ev, 'hundreds') >= 1);
  def('rollball', 'fourfifty', '🎳', 'Alley ace', 'Score 450 in one game of Roll Ball.', ev => is('rollball')(ev) && ev.score >= 450);
  def('gopher', 'gold', '🥇', 'Golden bop', 'Bop a golden gopher.', ev => is('gopher')(ev) && F(ev, 'golds') >= 1);
  def('gopher', 'combo', '🔨', 'Combo crusher', 'Reach a ×5 combo (25 in a row).', ev => is('gopher')(ev) && F(ev, 'combo') >= 25);
  def('gopher', 'kind', '🐰', 'Bunny friend', 'Finish a round without bopping a bunny, scoring 200+.', ev => is('gopher')(ev) && F(ev, 'bunnies') === 0 && ev.score >= 200);
  def('canslam', 'one', '🥫', 'One and done', 'Clear a shelf with a single ball.', ev => is('canslam')(ev) && F(ev, 'oneBall') >= 1);
  def('canslam', 'three', '🎪', 'Shelf sweeper', 'Clear 3 shelves in one game.', ev => is('canslam')(ev) && F(ev, 'rounds') >= 3);
  def('rockdrift', 'first', '☄️', 'Rock breaker', 'Score 5,000 in Rock Drift.', ev => is('rockdrift')(ev) && ev.score >= 5000);
  def('rockdrift', 'extra', '🚀', 'Extra ship', 'Score 10,000 in one game.', ev => is('rockdrift')(ev) && ev.score >= 10000);
  def('rockdrift', 'fifty', '🌌', 'Deep space', 'Score 50,000 in one game.', ev => is('rockdrift')(ev) && ev.score >= 50000);
  def('rockdrift', 'wave5', '🌊', 'Fifth wave', 'Reach wave 5.', ev => is('rockdrift')(ev) && F(ev, 'wave') >= 5);
  def('rockdrift', 'sniper', '🎯', 'Drone sniper', 'Shoot down a small scavenger drone.', ev => is('rockdrift')(ev) && F(ev, 'smallDrones') >= 1);
  def('pinball', 'td', '🏈', 'Six points', 'Score a touchdown in a solo game.', ev => is('pinball')(ev) && ev.score != null && F(ev, 'tds') >= 1);
  def('pinball', 'hattrick', '🔥', 'Hat trick', 'Score three touchdowns in one solo game.');
  def('pinball', 'drill', '⏱️', 'Two-minute drill', 'Start the Two-Minute Drill multiball in a solo game.');
  def('pinball', 'quarter', '💰', 'Quarter million', 'Score 250,000 in a solo game.', ev => is('pinball')(ev) && ev.score >= 250000);
  def('pinball', 'million', '🏆', 'Millionaire', 'Score 1,000,000 in a solo game.', ev => is('pinball')(ev) && ev.score >= 1000000);
  def('kingoftokyo', 'ko', '💥', 'Last one standing', 'Win by knocking out every other monster.', ev => is('kingoftokyo')(ev) && ev.won && F(ev, 'ko') === 1);
  def('sagrada', 'full', '🪟', 'Every pane', 'Finish your window with no empty spaces.', ev => is('sagrada')(ev) && F(ev, 'empty') === 0);
  def('sagrada', 'sixty', '⛪', 'Cathedral worthy', 'Score 60 or more.', ev => is('sagrada')(ev) && ev.score >= 60);
  def('sagrada', 'win', '🎨', 'Master glazier', 'Win a game of Sagrada.', ev => is('sagrada')(ev) && ev.won);
  def('monopolydeal', 'hotel', '🏨', 'Grand hotel', 'Win with a hotel on one of your sets.', ev => is('monopolydeal')(ev) && ev.won && F(ev, 'hotels') >= 1);
  def('monopolydeal', 'quick', '⚡', 'Fast dealer', 'Win within your first 6 turns.', ev => is('monopolydeal')(ev) && ev.won && F(ev, 'turns') <= 6);
  def('paydirt', 'fifty', '🏈', 'Half a hundred', 'Score 50 or more points.', ev => is('paydirt')(ev) && ev.score >= 50);
  def('paydirt', 'rout', '📣', 'Blowout', 'Win by 28 or more.', ev => is('paydirt')(ev) && ev.won && ev.score - F(ev, 'against') >= 28);
  def('doomlings', '40', '🦕', 'Thriving species', 'Score 40 or more points.', ev => is('doomlings')(ev) && ev.score >= 40);
  def('doomlings', 'rout', '☄️', 'Survival of the fittest', 'Win by 15 or more points.', ev => is('doomlings')(ev) && ev.won && ev.score - F(ev, 'second') >= 15);
  // Across every game
  const playedAll = st => GAMES.filter(([g]) => gs(st, g).played > 0).length;
  const wonAll = st => GAMES.filter(([g]) => gs(st, g).won > 0).length;
  def('all', 'regular', '🎲', 'Game Night regular', 'Play every game on the shelf.', (ev, st) => playedAll(st) >= GAMES.length, { progress: st => [playedAll(st), GAMES.length] });
  def('all', 'rounded', '🌈', 'Well rounded', 'Win 6 different games.', (ev, st) => wonAll(st) >= 6, { progress: st => [wonAll(st), 6] });
  def('all', 'slam', '👑', 'Grand slam', 'Win every game on the shelf.', (ev, st) => wonAll(st) >= GAMES.length, { progress: st => [wonAll(st), GAMES.length] });
  def('all', 'hat', '🎩', 'Hat trick', 'Win 3 in a row (any games).', (ev, st) => st.bestStreak >= 3);
  def('all', 'streak', '🔥', 'Unstoppable', 'Win 10 in a row (any games).', (ev, st) => st.bestStreak >= 10, { progress: st => [Math.min(st.streak, 10), 10] });
  def('all', 'day', '📅', 'Big night', 'Win 3 different games in one day.', (ev, st) => (st.days[today(ev && ev.t)] || []).length >= 3);
  def('all', 'century', '💯', 'Centurion', 'Play 100 games against bots.', (ev, st) => st.played >= 100, { progress: st => [st.played, 100] });
  def('all', 'owl', '🦉', 'Night owl', 'Win a game between midnight and 4 a.m.', ev => ev && ev.won && new Date(ev.t).getHours() < 4, { secret: true });
  const BY_ID = Object.fromEntries(DEFS.map(d => [d.id, d]));

  // ---------- storage ----------
  const blank = () => ({ v: 1, unlocked: {}, games: {}, played: 0, won: 0, streak: 0, bestStreak: 0, days: {} });
  function today(t) { const d = t ? new Date(t) : new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function load() { try { return Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || 'null') || {}); } catch (e) { return blank(); } }
  function save(st) { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function logGame(entry) {
    try { const l = JSON.parse(localStorage.getItem(LOG) || '[]'); l.push(entry); localStorage.setItem(LOG, JSON.stringify(l.slice(-LOG_MAX))); } catch (e) {}
  }
  const gameId = () => (root.GN && root.GN.game) || '';

  // Pure: fold a finished game into the totals and return the achievement ids it newly earns.
  // Exported for tests.
  function apply(st, ev) {
    if (ev.solo) {
      const g = st.games[ev.game] = Object.assign({ played: 0, won: 0 }, st.games[ev.game]);
      g.played++; st.played++;
      if (ev.score != null) g.best = Math.max(g.best == null ? -Infinity : g.best, ev.score);
      if (ev.won) {
        g.won++; st.won++; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak);
        const d = today(ev.t); st.days = { [d]: (st.days[d] || []).filter(x => x !== ev.game).concat(ev.game) };  // only today matters
      } else if (ev.vsBots && !ev.draw) st.streak = 0;
    }
    const fresh = [];
    if (!ev.solo) return fresh;
    for (const d of DEFS) {
      if (st.unlocked[d.id] || !d.test) continue;
      let ok = false; try { ok = !!d.test(ev, st); } catch (e) {}
      if (ok) { st.unlocked[d.id] = ev.t; fresh.push(d.id); }
    }
    return fresh;
  }

  function record(r) {
    const game = r.game || gameId(); if (!game) return [];
    const ps = r.players || [];
    const humans = ps.map((p, i) => i).filter(i => !(ps[i].bot || ps[i].kind === 'bot'));
    const me = humans.length === 1 ? humans[0] : -1;
    const winners = (r.winners || []).filter(i => i != null);
    const ev = {
      game, t: Date.now(), level: r.level || level(ps), facts: r.facts || {}, ms: r.ms || 0,
      solo: me >= 0, vsBots: ps.length > 1, draw: !winners.length,
      won: me >= 0 && ps.length > 1 && winners.includes(me),
      score: me >= 0 && ps[me].score != null ? ps[me].score : null,
    };
    logGame({ t: ev.t, game, mode: me >= 0 ? 'bots' : 'pnp', level: ev.level, players: ps.map(p => ({ name: p.name, bot: !!(p.bot || p.kind === 'bot'), score: p.score })), winners });
    const st = load();
    const fresh = apply(st, ev);
    save(st);
    announce(fresh);
    return fresh;
  }
  function unlock(id) {
    if (!BY_ID[id]) return false;
    const st = load(); if (st.unlocked[id]) return false;
    st.unlocked[id] = Date.now();
    save(st); announce([id]); return true;
  }
  // true when this table is one human against bots (players: [{bot}] or [{kind}])
  const solo = ps => ps.length > 1 && ps.filter(p => !(p.bot || p.kind === 'bot')).length === 1;
  // The toughest bot at the table, as easy / normal / hard (Yahtzee and Farkle call theirs "skill")
  const RANK = { easy: 0, casual: 0, normal: 1, hard: 2, sharp: 2 };
  function level(ps) {
    let best = -1;
    for (const p of ps || []) if (p.bot || p.kind === 'bot') best = Math.max(best, RANK[p.level || p.skill] ?? 1);
    return ['easy', 'normal', 'hard'][Math.max(best, 0)] || 'normal';
  }

  // ---------- unlock banner: a slim strip at the top of the screen, never over your hand ----------
  const CSS = `
  .gna-ban{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 8px);z-index:100000;transform:translate(-50%,-140%);width:max-content;transition:transform .35s cubic-bezier(.3,1.3,.5,1);
    display:flex;align-items:center;gap:10px;max-width:92vw;padding:7px 16px 7px 8px;border-radius:999px;pointer-events:none;
    background:linear-gradient(#3a2a10,#22180a);color:#ffe9b8;border:1.5px solid #e8b84a;box-shadow:0 8px 24px rgba(0,0,0,.45);font:700 13px/1.2 system-ui,-apple-system,sans-serif}
  .gna-ban.on{transform:translate(-50%,0)}
  .gna-ban i{font-style:normal;font-size:22px;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#ffe7a0,#d39a26);flex:none}
  .gna-ban small{display:block;font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#e8b84a}
  .gna-scrim{position:fixed;inset:0;z-index:99998;background:rgba(8,6,12,.62);display:flex;align-items:flex-end;justify-content:center;font:15px/1.3 system-ui,-apple-system,sans-serif}
  .gna-sheet{background:#fbf5e9;color:#2a1a10;width:100%;max-width:520px;height:min(640px,92vh);border-radius:18px 18px 0 0;display:flex;flex-direction:column;padding:14px 14px calc(12px + env(safe-area-inset-bottom))}
  @media (min-width:700px) and (min-height:600px){.gna-scrim{align-items:center}.gna-sheet{border-radius:18px}}
  .gna-head{display:flex;align-items:center;gap:8px}
  .gna-head h2{flex:1;font-size:20px;margin:0}
  .gna-head .n{font-size:13px;font-weight:800;color:#8a6a48}
  .gna-x{border:0;background:#eadcc4;color:#2a1a10;width:34px;height:34px;border-radius:50%;font-size:18px;font-weight:800;cursor:pointer}
  .gna-tabs{display:flex;gap:6px;overflow-x:auto;padding:10px 0 8px;scrollbar-width:none;flex:none}
  .gna-tabs::-webkit-scrollbar{display:none}
  .gna-tabs button{flex:none;border:0;border-radius:999px;padding:6px 11px;background:#eadcc4;color:#2a1a10;font:800 13px system-ui,sans-serif;cursor:pointer}
  .gna-tabs button.on{background:#2a1a10;color:#ffe2a8}
  .gna-tabs button span{opacity:.6;font-weight:700;margin-left:4px}
  .gna-list{flex:1;overflow:auto;display:flex;flex-direction:column;gap:6px}
  .gna-row{display:flex;align-items:center;gap:10px;background:#fff;border-radius:12px;padding:7px 10px;box-shadow:0 1px 2px rgba(0,0,0,.08)}
  .gna-row i{font-style:normal;font-size:20px;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;flex:none;background:radial-gradient(circle at 35% 30%,#ffe7a0,#d39a26)}
  .gna-row b{display:block;font-size:14px}
  .gna-row div{flex:1;min-width:0}
  .gna-row p{margin:0;font-size:12px;color:#6d5a46}
  .gna-row em{font-style:normal;font-size:11px;font-weight:800;color:#8a6a48;white-space:nowrap}
  .gna-row.lock{background:#f1e8d8;box-shadow:none}
  .gna-row.lock i{background:#ddd0bb;filter:grayscale(1);opacity:.55}
  .gna-row.lock b{color:#7d6a55}
  .gna-foot{font-size:11px;color:#8a6a48;text-align:center;margin-top:8px;flex:none}`;
  function css() {
    if (document.getElementById('gna-css')) return;
    const s = document.createElement('style'); s.id = 'gna-css'; s.textContent = CSS; document.head.appendChild(s);
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const queue = []; let showing = false;
  function announce(ids) {
    if (typeof document === 'undefined' || !ids.length) return;
    ids.forEach(id => queue.push(BY_ID[id]));
    if (!showing) next();
  }
  function next() {
    const d = queue.shift(); if (!d) { showing = false; return; }
    showing = true; css();
    const b = document.createElement('div'); b.className = 'gna-ban'; b.setAttribute('role', 'status');
    b.innerHTML = `<i>${d.icon}</i><span><small>Achievement unlocked</small>${esc(d.title)}${d.game !== 'all' && d.game !== gameId() ? ' · ' + esc(NAME[d.game]) : ''}</span>`;
    document.body.appendChild(b);
    requestAnimationFrame(() => requestAnimationFrame(() => b.classList.add('on')));
    try { navigator.vibrate && navigator.vibrate([30, 40, 30]); } catch (e) {}
    setTimeout(() => { b.classList.remove('on'); setTimeout(() => { b.remove(); next(); }, 400); }, 2800);
  }

  // ---------- trophy sheet ----------
  function counts(st, g) { const ds = DEFS.filter(d => d.game === g); return [ds.filter(d => st.unlocked[d.id]).length, ds.length]; }
  function summary() { const st = load(); return { have: Object.keys(st.unlocked).filter(id => BY_ID[id]).length, total: DEFS.length, st }; }
  function open(start) {
    css();
    const st = load();
    let tab = start && (start === 'all' || NAME[start]) ? start : (NAME[gameId()] ? gameId() : 'all');
    const tabs = [['all', 'All games']].concat(GAMES);
    const s = document.createElement('div'); s.className = 'gna-scrim';
    const sm = summary();
    s.innerHTML = `<div class="gna-sheet" role="dialog" aria-label="Achievements"><div class="gna-head"><h2>🏆 Achievements</h2><span class="n">${sm.have} / ${sm.total}</span><button class="gna-x" aria-label="Close">×</button></div>
      <div class="gna-tabs">${tabs.map(([id, n]) => { const [a, b] = counts(st, id); return `<button data-t="${id}">${esc(n)}<span>${a}/${b}</span></button>`; }).join('')}</div>
      <div class="gna-list"></div><div class="gna-foot">Earned playing against bots · saved in this browser only</div></div>`;
    const draw = () => {
      s.querySelectorAll('.gna-tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
      const ds = DEFS.filter(d => d.game === tab);
      s.querySelector('.gna-list').innerHTML = ds.map(d => {
        const got = st.unlocked[d.id];
        const hide = d.secret && !got;
        const prog = !got && d.progress ? d.progress(st) : null;
        return `<div class="gna-row ${got ? '' : 'lock'}"><i>${hide ? '?' : d.icon}</i><div><b>${hide ? 'Secret' : esc(d.title)}</b><p>${hide ? 'Keep playing to find this one.' : esc(d.desc)}</p></div>${got ? `<em>${new Date(got).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</em>` : prog ? `<em>${Math.min(prog[0], prog[1])}/${prog[1]}</em>` : ''}</div>`;
      }).join('');
      const on = s.querySelector('.gna-tabs button.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
    };
    s.querySelector('.gna-tabs').onclick = e => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; draw(); } };
    const close = () => s.remove();
    s.querySelector('.gna-x').onclick = close;
    s.onclick = e => { if (e.target === s) close(); };
    document.body.appendChild(s); draw();
  }

  // ---------- 🏆 button next to every "Report a bug" button ----------
  function addButtons(rootEl) {
    if (!gameId() || gameId() === 'site' || gameId() === 'tally') return;
    rootEl.querySelectorAll('button').forEach(b => {
      if (b.dataset.gna || !/report( a)? bug/i.test(b.textContent || '')) return;
      const prev = b.previousElementSibling;
      if (prev && prev.dataset && prev.dataset.gna === 'btn') return;
      b.dataset.gna = 'bug';
      const t = document.createElement('button');
      t.className = b.className; t.dataset.gna = 'btn'; t.type = 'button';
      if (b.getAttribute('style')) t.setAttribute('style', b.getAttribute('style'));
      // In a row of small buttons (a setup screen's footer) just the cup fits; in a menu list, the full label
      const cs = getComputedStyle(b.parentNode);
      const row = /flex/.test(cs.display) && !/column/.test(cs.flexDirection);
      t.textContent = row ? '🏆' : '🏆 Achievements';
      t.setAttribute('aria-label', 'Achievements');
      t.onclick = e => { e.stopPropagation(); open(); };
      b.parentNode.insertBefore(t, b);
    });
  }
  if (typeof document !== 'undefined') {
    const start = () => {
      addButtons(document);
      let pend = false;
      new MutationObserver(() => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; addButtons(document); }); }).observe(document.body, { childList: true, subtree: true });
    };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }

  // Unlock a moment only if `p` is the lone human at a table of bots
  const moment = (id, p, ps) => { if (p && !(p.bot || p.kind === 'bot') && solo(ps || [])) unlock(id); };
  const api = { record, unlock, moment, level, open, solo, summary, counts, defs: DEFS, games: GAMES, apply, blank };
  root.GNAch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
