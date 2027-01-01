// Checks for the site-wide pieces: changelog.json (the "what's fixed" list), the update notice and known-issues helpers.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const { changesBetween, isNewer } = require('../site/update.js');
const KI = require('../site/known-issues.js');

// changelog.json must stay valid: the nightly fix run appends to it
const log = JSON.parse(fs.readFileSync(path.join(root, 'changelog.json'), 'utf8'));
const GAMES = ['flip7', 'tap4', 'mahj', 'tally', 'doomlings', 'paydirt', 'uno', 'phase10', 'skipbo', 'yahtzee', 'farkle', 'monopoly', 'bananagrams', 'qwixx', 'azul', 'monopolydeal', 'sagrada', 'cantstop', 'clever', 'kingoftokyo', 'pinball', 'rockdrift', 'starswarm', 'hedgehog', 'rollball', 'gopher', 'canslam', 'arcade', 'site'];
assert(Array.isArray(log), 'changelog.json must be an array');
log.forEach((c, i) => {
  const at = `changelog.json[${i}]`;
  assert(/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/.test(c.date), `${at}.date must be an ISO UTC time like 2026-11-18T03:16:00Z`);
  assert(GAMES.includes(c.game), `${at}.game must be one of ${GAMES.join(', ')}`);
  assert(typeof c.text === 'string' && c.text.length >= 8 && c.text.length <= 220, `${at}.text must be a short player-friendly sentence (8–220 chars)`);
  assert(c.issue === undefined || Number.isInteger(c.issue), `${at}.issue must be an issue number`);
});

// update notice: which fixes count as "since your version"
const ch = [
  { date: '2026-11-18T03:00:00Z', game: 'tap4', text: 'a' },
  { date: '2026-11-19T03:00:00Z', game: 'tap4', text: 'b' },
  { date: '2026-11-20T03:00:00Z', game: 'flip7', text: 'c' },
];
assert.deepStrictEqual(changesBetween(ch, '2026-11-18T12:00:00Z', '2026-11-20T04:00:00Z').map(c => c.text), ['c', 'b']);
assert.deepStrictEqual(changesBetween(ch, '2026-11-18T12:00:00Z', '2026-11-19T04:00:00Z').map(c => c.text), ['b']);
assert.deepStrictEqual(changesBetween(ch, '2026-11-21T00:00:00Z', null), []);
assert.strictEqual(isNewer({ built: '2026-11-20T04:00:00Z' }, '2026-11-19T04:00:00Z'), true);
assert.strictEqual(isNewer({ built: '2026-11-19T04:00:00Z' }, '2026-11-19T04:00:00Z'), false);
assert.strictEqual(isNewer(null, '2026-11-19T04:00:00Z'), false);

// known issues: title cleanup, game/status from labels, duplicate matching
const raw = [
  { number: 19, title: '[Tap 4] The language is a little broken. If I win it says you is the winner', labels: [{ name: 'bug-report' }, { name: 'game:tap4' }, { name: 'fix-planned' }], html_url: 'u' },
  { number: 3, title: 'a PR', pull_request: {}, labels: [] },
  { number: 17, title: '[Home page] The swip to see other cards is bugged', labels: [{ name: 'bug-report' }, { name: 'game:site' }], html_url: 'u' },
];
const s = KI.simplify(raw);
assert.strictEqual(s.length, 2, 'pull requests are not issues');
assert.strictEqual(s[0].title, 'The language is a little broken. If I win it says you is the winner');
assert.strictEqual(s[0].game, 'tap4');
assert.strictEqual(s[0].status.label, 'Fix planned');
assert.strictEqual(s[1].status.label, 'Reported');
assert(KI.similarity('the winner screen says you is the winner when I win', raw[0]) >= 2, 'similar report should match');
assert(KI.similarity('the bots take forever', raw[0]) < 2, 'unrelated report should not match');
console.log('site checks passed (' + log.length + ' changelog entries)');

// shared bot names: unique, never a human's name, short enough for every game's name spots
{
  const BN = require('../shared/botnames.js');
  for (let k = 0; k < 200; k++) {
    const names = BN.pick(7, ['Rosie', 'Austin']);
    assert.strictEqual(names.length, 7);
    assert.strictEqual(new Set(names.map(n => n.toLowerCase())).size, 7, 'bot names repeat within a game');
    assert(!names.some(n => /^(rosie|austin)$/i.test(n)), 'bot took a human name');
    assert(names.every(n => n.length <= 12), 'bot name too long: ' + names);
  }
}

// Every inline <script> in every game page must at least parse (the engine tests never load the UI,
// so a typo in a page's script would otherwise only show up on a phone as a dead screen)
{
  const vm = require('vm');
  const pages = fs.readdirSync(path.join(root, 'games')).flatMap(g => ['src.html', 'index.html'].map(f => path.join('games', g, f)))
    .concat(['index.html', 'testing.html', 'issues.html', 'classic.html'].map(f => path.join('site', f)))
    .filter(f => fs.existsSync(path.join(root, f)));
  let n = 0;
  for (const f of pages) {
    const html = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi)) {
      // module scripts (the 3D arcade games) can use import: check them as modules
      try { if (/type=["']module/.test(m[1])) new vm.Script('(async () => {' + m[2].replace(/^\s*import\s.*$/gm, '') + '\n})', { filename: f }); else new vm.Script(m[2], { filename: f }); n++; }
      catch (e) { assert.fail(`${f}: script does not parse: ${e.message}`); }
    }
  }
  console.log(`page scripts parse (${n} scripts in ${pages.length} pages)`);
}

// achievements (site/achievements.js): every game reports its result, ids are unique, and the totals logic works
{
  const A = require('../site/achievements.js');
  const ids = A.defs.map(d => d.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'achievement ids must be unique');
  A.defs.forEach(d => assert(d.game === 'all' || A.games.some(g => g[0] === d.game), `${d.id}: unknown game`));
  // every game file must call GNAch.record when a game ends, and every GNAch.unlock/moment id must exist
  const SRC = { flip7: 'games/flip7/src.html', tap4: 'games/tap4/app.js', mahj: 'games/mahj/index.html', doomlings: 'games/doomlings/src/mobile/ui.js' };
  for (const [g] of A.games) {
    const f = SRC[g] || `games/${g}/src.html`, src = fs.readFileSync(path.join(root, f), 'utf8');
    assert(/GNAch\.record\(/.test(src), `${f} must call GNAch.record() when a game ends`);
    for (const m of src.matchAll(/GNAch\.(?:unlock|moment)\('([^']+)'/g)) assert(ids.includes(m[1]), `${f}: unknown achievement ${m[1]}`);
  }
  assert(/GNAch\.record\(/.test(fs.readFileSync(path.join(root, 'games/doomlings/index.html'), 'utf8')), 'rebuild Doomlings (node games/doomlings/build.js)');
  // instant-only achievements must be unlockable from some game
  const all = Object.values(SRC).concat(A.games.filter(([g]) => !SRC[g]).map(([g]) => `games/${g}/src.html`)).map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
  A.defs.filter(d => !d.test).forEach(d => assert(all.includes(`'${d.id}'`), `${d.id} has no test and nothing unlocks it`));
  // totals
  const st = A.blank(), t = new Date(2026, 0, 2, 20).getTime();
  const ev = (game, won, extra) => Object.assign({ game, t, level: 'normal', facts: {}, solo: true, vsBots: true, won, score: 10 }, extra);
  let got = A.apply(st, ev('yahtzee', true, { score: 310, facts: { yahtzee: true, ybonus: 0 } }));
  assert(got.includes('yahtzee.win1') && got.includes('yahtzee.yahtzee') && got.includes('yahtzee.300') && !got.includes('yahtzee.bonus') && !got.includes('yahtzee.top'), 'yahtzee unlocks: ' + got);
  A.apply(st, ev('farkle', true, { facts: { farkles: 0 }, level: 'hard' }));
  assert(st.unlocked['farkle.clean'] && st.unlocked['farkle.top'], 'farkle unlocks');
  got = A.apply(st, ev('uno', true));
  assert(got.includes('all.hat') && got.includes('all.day'), 'three wins in a row, three games in a day: ' + got);
  A.apply(st, ev('uno', false, { draw: true }));
  assert.strictEqual(st.streak, 3, 'a draw keeps the streak');
  A.apply(st, ev('uno', false));
  assert.strictEqual(st.streak, 0, 'a loss ends the streak');
  assert.strictEqual(st.played, 5); assert.strictEqual(st.games.uno.won, 1);
  assert.deepStrictEqual(A.apply(st, Object.assign(ev('uno', true), { solo: false })), [], 'pass-and-play earns nothing');
  assert.strictEqual(A.level([{ bot: true, skill: 'sharp' }, { name: 'me' }]), 'hard');
  assert.strictEqual(A.level([{ kind: 'bot', level: 'easy' }]), 'easy');
  console.log(`achievements OK (${ids.length} achievements)`);
}

// home page ledges (site/played.js): sessions, log seeding, and the three lists
{
  const P = require('../site/played.js');
  const t0 = Date.UTC(2026, 11, 1, 20);
  let st = {};
  P.visit(st, 'uno', t0); P.visit(st, 'uno', t0 + 60e3);                  // a refresh is the same session
  assert.strictEqual(st.uno.n, 1); assert.strictEqual(st.uno.last, t0 + 60e3);
  P.visit(st, 'uno', t0 + P.SESSION_MS + 61e3);                              // coming back later is a new one
  assert.strictEqual(st.uno.n, 2);
  P.visit(st, 'yahtzee', t0 + 3600e3);
  const merged = P.withLog(st, [{ game: 'farkle', t: t0 }, { game: 'farkle', t: t0 + 1 }, { game: 'farkle', t: t0 + 2 }, { game: 'uno', t: t0 }]);
  assert.deepStrictEqual(merged.farkle, { n: 3, last: t0 + 2 }, 'finished games seed the counts');
  assert.strictEqual(merged.uno.n, 2, 'log never lowers a count');
  assert(!st.farkle, 'withLog does not touch its input');
  const L = P.ledges(merged, ['uno', 'yahtzee', 'farkle', 'flip7'], ['flip7', 'uno'], t0 + 7200e3);
  assert.deepStrictEqual(L.recent, ['yahtzee', 'uno', 'farkle']);
  assert.deepStrictEqual(L.most, ['farkle', 'uno', 'yahtzee']);
  assert.deepStrictEqual(L.open, ['uno', 'flip7'], 'open games: most recently played first');
  assert.strictEqual(P.ago(t0, t0 + 30e3), 'Just now');
  assert.strictEqual(P.ago(t0, t0 + 2 * 3600e3), '2 hr ago');
  assert.strictEqual(P.ago(t0, t0 + 86400e3), 'Yesterday');
  console.log('played ledges OK');
}

// Tally: removing a player mid-game (#50) drops their scores and keeps the starter rotation sane
{
  const vm = require('vm');
  const html = fs.readFileSync(path.join(root, 'games/tally/index.html'), 'utf8');
  const grab = name => { const m = html.match(new RegExp(`\\nfunction ${name}\\([\\s\\S]*?\\n\\}\\n|\\nconst ${name} = [^\\n]*\\n`)); assert(m, `tally: ${name} not found`); return m[0]; };
  const ctx = {};
  vm.runInNewContext(['ensureRotation', 'starterIdx', 'curRound', 'removePlayer'].map(grab).join('\n') + '\nthis.removePlayer = removePlayer; this.starterIdx = starterIdx;', ctx);
  const mk = () => ({ players: ['Ayden', 'Rob', 'Laura', 'Hannah'], dir: 1, anchor: { idx: 0, round: 0 },
    rounds: [{ scores: [30, 0, 35, 26], starter: 0 }, { scores: [1, 2, 3, 4], starter: 1 }] });
  let g = mk();                                             // round 3: Laura (2) starts
  assert.strictEqual(ctx.starterIdx(g, 2), 2);
  assert(ctx.removePlayer(g, 1));                           // remove Rob
  assert.deepStrictEqual(g.players, ['Ayden', 'Laura', 'Hannah']);
  assert.deepStrictEqual(g.rounds.map(r => r.scores), [[30, 35, 26], [1, 3, 4]]);
  assert.deepStrictEqual(g.rounds.map(r => r.starter), [0, null]);
  assert.strictEqual(g.players[ctx.starterIdx(g, 2)], 'Laura', 'starter unchanged');
  assert.strictEqual(g.players[ctx.starterIdx(g, 3)], 'Hannah', 'rotation continues');
  g = mk(); assert(ctx.removePlayer(g, 2));                  // remove the next starter → next seat starts
  assert.strictEqual(g.players[ctx.starterIdx(g, 2)], 'Hannah');
  g = mk(); g.dir = -1; g.anchor = { idx: 3, round: 2 }; assert(ctx.removePlayer(g, 3));
  assert.strictEqual(g.players[ctx.starterIdx(g, 2)], 'Laura', 'counter-clockwise: previous seat starts');
  g = mk(); g.anchor = { idx: 3, round: 2 }; assert(ctx.removePlayer(g, 3));
  assert.strictEqual(g.players[ctx.starterIdx(g, 2)], 'Ayden', 'last seat wraps to the first');
  g = { players: ['Solo'], rounds: [], dir: 1, anchor: { idx: 0, round: 0 } };
  assert(!ctx.removePlayer(g, 0) && g.players.length === 1, 'keeps at least one player');
  console.log('tally remove player OK');
}

// Setup Play button (#65): shared/mobile.css makes .gn-setup .big sticky. Inside a setup panel that
// clips overflow it can't pin to the screen, and the iPhone home-indicator inset (installed app)
// only pushes it up over the last setting. Such games must unstick it (or unclip the panel) in their mobile.css.
{
  for (const g of fs.readdirSync(path.join(root, 'games'))) {
    const src = path.join(root, 'games', g, 'src.html');
    if (!fs.existsSync(src)) continue;
    const html = fs.readFileSync(src, 'utf8');
    const m = html.match(/class="(\w+) gn-setup"/);
    if (!m) continue;
    const clips = new RegExp(`(^|[},])\\s*(\\.[\\w-]+,)*\\.${m[1]}(,\\.[\\w-]+)*\\{[^}]*overflow:hidden`, 'm').test(html);
    if (!clips) continue;
    const mob = path.join(root, 'games', g, 'mobile.css');
    const css = fs.existsSync(mob) ? fs.readFileSync(mob, 'utf8') : '';
    const unclipped = new RegExp(`\\.${m[1]}\\.gn-setup\\{[^}]*overflow:visible`).test(css);
    assert(unclipped || /\.gn-setup \.big\{position:static/.test(css), `${g}: setup panel .${m[1]} clips overflow, so games/${g}/mobile.css must set .gn-setup .big{position:static} (or overflow:visible on the panel)`);
  }
  console.log('setup Play button OK');
}

// Flip 7 seats (#67): the felt's striped awning covers its top 16px. Seats and piles are placed by a
// percentage of the felt, which on a short phone screen put the top seat's name under the awning,
// so every seat/pile position must go through seatTop()/centerTop() (a floor in px).
{
  const html = fs.readFileSync(path.join(root, 'games/flip7/src.html'), 'utf8');
  assert(/--pod-top-min:\s*(\d+)px/.test(html) && +RegExp.$1 >= 16 + 54, 'flip7: --pod-top-min must keep a seat (about 107px tall) below the 16px awning');
  assert(/const seatTop = y => `max\(\$\{y\}%, var\(--pod-top-min\)\)`/.test(html), 'flip7: seatTop() floors seat positions');
  assert(!/style\.top = s\[i\]\[1\] \+ '%'/.test(html) && !/top:\$\{slots\[i\]\[1\]\}%/.test(html), 'flip7: seat tops must use seatTop(), not a bare percentage');
  assert(/class="center" style="top:\$\{centerTop\(/.test(html), 'flip7: the piles must use centerTop() so a lowered top seat cannot cover them');
  console.log('flip7 seats below the awning OK');
}
