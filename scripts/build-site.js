// Builds the static website into _site/ — one folder per game, each installable as its own app.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, process.env.OUT_DIR || '_site');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const { execSync } = require('child_process');
const reportCfg = JSON.parse(read('report.config.json'));
let version = (process.env.GITHUB_SHA || '').slice(0, 7);
if (!version) { try { version = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch (e) { version = 'local'; } }
version += ' ' + new Date().toISOString().slice(0, 10);
// built: exact build time. The update notice compares it with version.json to spot old cached copies,
// and lists changelog.json entries dated after it as "fixed since your version".
const built = new Date().toISOString();
const changelog = JSON.parse(read('changelog.json'));
// Saved-game keys each app keeps in localStorage — attached to bug reports so bugs can be replayed
const SAVE_KEYS = {
  flip7: ['flip7.save.v1', 'flip7.prefs.v1'],
  tap4: ['tap4.save.v1', 'tap4.prefs.v1'],
  mahj: ['mahj-settings', 'mahj-scores', 'mahj-dealer', 'mahj-names'],
  tally: ['tally-v1'],
  doomlings: [],   // no saved games yet
  'doomlings-beta': [],
  paydirt: ['paydirt.save.v1', 'paydirt.prefs.v1'],
  uno: ['uno.save.v1', 'uno.prefs.v1'],
  phase10: ['phase10.save.v1', 'phase10.prefs.v1'],
  skipbo: ['skipbo.save.v1', 'skipbo.prefs.v1'],
  yahtzee: ['yahtzee.save.v1', 'yahtzee.prefs.v1', 'yahtzee.best.v1'],
  farkle: ['farkle.save.v1', 'farkle.prefs.v1'],
  monopoly: ['monopoly.save.v1', 'monopoly.prefs.v1'],
  bananagrams: ['bananagrams.save.v1', 'bananagrams.prefs.v1'],
  qwixx: ['qwixx.save.v1', 'qwixx.prefs.v1'],
  azul: ['azul.save.v1', 'azul.prefs.v1'],
  monopolydeal: ['monopolydeal.save.v1', 'monopolydeal.prefs.v1'],
  sagrada: ['sagrada.save.v1', 'sagrada.prefs.v1'],
  cantstop: ['cantstop.save.v1', 'cantstop.prefs.v1'],
  clever: ['clever.save.v1', 'clever.prefs.v1'],
  kingoftokyo: ['kingoftokyo.save.v1', 'kingoftokyo.prefs.v1'],
  pinball: ['pinball.save.v1', 'pinball.prefs.v1', 'pinball.best.v1'],
  rockdrift: ['rockdrift.prefs.v1', 'rockdrift.best.v1'],
  starswarm: ['starswarm.prefs.v1', 'starswarm.best.v1'],
  hedgehog: ['hedgehog.prefs.v1', 'hedgehog.best.v1'],
  rollball: ['rollball.prefs.v1', 'rollball.best.v1', 'gn.tickets.v1'],
  gopher: ['gopher.prefs.v1', 'gopher.best.v1', 'gn.tickets.v1'],
  canslam: ['canslam.prefs.v1', 'canslam.best.v1', 'gn.tickets.v1'],
  site: [],
};
const reportTags = (game, prefix) =>
  `<script>window.GN=${JSON.stringify({ game, version, built, base: prefix, repo: 'BigHoss96/game-night', games: GAME_NAMES, keys: SAVE_KEYS[game] || [], endpoint: reportCfg.endpoint || '', turnstile: reportCfg.turnstileSiteKey || '' })};</script>\n` +
  ['known-issues.js', 'report.js', 'update.js', 'achievements.js', 'played.js'].map(f => `<script src="${prefix}${f}?v=${built.replace(/\D/g, '')}"></script>\n`).join('');

// fit: the virtual screen a game lays its table out on when played on a desktop; it's scaled up
// (at most `max`×) to fill the window. Games without fit just use their desktop.css at normal size.
const TABLE_FIT = { w: 960, h: 600, max: 1.75 };
const GAMES = [
  { id: 'flip7', name: 'Flip 7', fit: TABLE_FIT, color: '#15122a', bg: '#1b110b', build: () => read('games/flip7/src.html').replace('/*ENGINE*/', read('games/flip7/engine.js')) },
  { id: 'tap4', name: 'Tap 4', fit: { w: 960, h: 700, max: 1.6 } /* taller: its tray has two card rows */, color: '#1b110b', bg: '#1b110b', build: () => read('games/tap4/src.html').replace('/*ENGINE*/', read('games/tap4/engine.js')).replace('/*APP*/', read('games/tap4/app.js')) },
  { id: 'mahj', name: 'Mahj', fit: { w: 1100, h: 680, max: 1.6 }, color: '#0f3f22', bg: '#0d3a26', build: () => read('games/mahj/index.html') },
  { id: 'tally', name: 'Tally', color: '#f4efe6', bg: '#f4efe6', build: () => read('games/tally/index.html') },
  // testing: true → listed only on testing.html (not the home page), kept out of search engines
  { id: 'doomlings', name: 'Doomlings', color: '#1b1650', bg: '#1b1650', build: () => read('games/doomlings/index.html') },
  { id: 'yahtzee', name: 'Yahtzee', color: '#14213d', bg: '#14213d', build: () => read('games/yahtzee/src.html').replace('/*DICE3D*/', () => read('shared/dice3d.js')).replace('/*ENGINE*/', () => read('games/yahtzee/engine.js')) },
  { id: 'farkle', name: 'Farkle', color: '#3b1d12', bg: '#3b1d12', build: () => read('games/farkle/src.html').replace('/*DICE3D*/', () => read('shared/dice3d.js')).replace('/*ENGINE*/', () => read('games/farkle/engine.js')) },
  { id: 'uno', name: 'Uno', color: '#7a1010', bg: '#7a1010', build: () => read('games/uno/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ENGINE*/', () => read('games/uno/engine.js')) },
  { id: 'phase10', name: 'Phase 10', color: '#13275e', bg: '#13275e', build: () => read('games/phase10/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ENGINE*/', () => read('games/phase10/engine.js')) },
  { id: 'skipbo', name: 'Skip-Bo', color: '#0b4a52', bg: '#0b4a52', build: () => read('games/skipbo/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ENGINE*/', () => read('games/skipbo/engine.js')) },
  { id: 'monopoly', name: 'Monopoly', color: '#123d2a', bg: '#123d2a', build: () => read('games/monopoly/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ENGINE*/', () => read('games/monopoly/engine.js')) },
  // words.js (~1.8 MB of word lists) is inlined; GitHub Pages serves it gzipped (~500 KB) and the service worker keeps it offline
  { id: 'bananagrams', name: 'Bananagrams', color: '#17324d', bg: '#17324d', build: () => read('games/bananagrams/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*WORDS*/', () => read('games/bananagrams/words.js')).replace('/*ENGINE*/', () => read('games/bananagrams/engine.js')) },
  { id: 'qwixx', name: 'Qwixx', color: '#1d2026', bg: '#1d2026', build: () => read('games/qwixx/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*DICE3D*/', () => read('shared/dice3d.js')).replace('/*ENGINE*/', () => read('games/qwixx/engine.js')) },
  { id: 'azul', name: 'Azul', testing: true, color: '#14305e', bg: '#14305e', build: () => read('games/azul/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ENGINE*/', () => read('games/azul/engine.js')) },
  { id: 'monopolydeal', name: 'Monopoly Deal', testing: true, color: '#1d2030', bg: '#1d2030', build: () => read('games/monopolydeal/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ENGINE*/', () => read('games/monopolydeal/engine.js')) },
  { id: 'sagrada', name: 'Sagrada', color: '#16121d', bg: '#16121d', build: () => read('games/sagrada/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ENGINE*/', () => read('games/sagrada/engine.js')) },
  { id: 'cantstop', name: "Can't Stop", testing: true, color: '#3a1f10', bg: '#3a1f10', build: () => read('games/cantstop/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*DICE3D*/', () => read('shared/dice3d.js')).replace('/*ENGINE*/', () => read('games/cantstop/engine.js')) },
  { id: 'clever', name: "That's Pretty Clever", testing: true, color: '#123a3f', bg: '#123a3f', build: () => read('games/clever/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ENGINE*/', () => read('games/clever/engine.js')) },
  { id: 'kingoftokyo', name: "King of Tokyo", testing: true, color: '#15122b', bg: '#15122b', build: () => read('games/kingoftokyo/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ENGINE*/', () => read('games/kingoftokyo/engine.js')) },
  { id: 'pinball', name: 'Pinball', testing: true, color: '#0a0c12', bg: '#0a0c12', build: () => read('games/pinball/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ENGINE*/', () => read('games/pinball/engine.js')) },
  { id: 'rockdrift', name: 'Rock Drift', testing: true, color: '#04060a', bg: '#04060a', build: () => read('games/rockdrift/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ENGINE*/', () => read('games/rockdrift/engine.js')) },
  { id: 'starswarm', name: 'Star Swarm', testing: true, color: '#05040c', bg: '#05040c', build: () => read('games/starswarm/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ARCADEKIT*/', () => read('shared/arcadekit.js')).replace('/*ENGINE*/', () => read('games/starswarm/engine.js')) },
  { id: 'hedgehog', name: 'Hedge Hog', testing: true, color: '#0f0a06', bg: '#0f0a06', build: () => read('games/hedgehog/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ARCADEKIT*/', () => read('shared/arcadekit.js')).replace('/*ENGINE*/', () => read('games/hedgehog/engine.js')) },
  { id: 'rollball', name: 'Roll Ball', testing: true, color: '#1a0f0a', bg: '#1a0f0a', build: () => read('games/rollball/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ARCADEKIT*/', () => read('shared/arcadekit.js')).replace('/*ENGINE*/', () => read('games/rollball/engine.js')) },
  { id: 'gopher', name: 'Gopher Bop', testing: true, color: '#14200d', bg: '#14200d', build: () => read('games/gopher/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ARCADEKIT*/', () => read('shared/arcadekit.js')).replace('/*ENGINE*/', () => read('games/gopher/engine.js')) },
  { id: 'canslam', name: 'Can Slam', testing: true, color: '#1a0b0b', bg: '#1a0b0b', build: () => read('games/canslam/src.html').replace('/*TABLEKIT*/', () => read('shared/tablekit.js')).replace('/*ARCADEKIT*/', () => read('shared/arcadekit.js')).replace('/*ENGINE*/', () => read('games/canslam/engine.js')) },
  { id: 'paydirt', name: 'Paydirt', color: '#1f3d24', bg: '#1f3d24', build: () => read('games/paydirt/src.html').replace('/*TEAMS*/', () => read('games/paydirt/teams.js')).replace('/*ENGINE*/', () => read('games/paydirt/engine.js')) },
];
const GAME_NAMES = Object.fromEntries(GAMES.map(g => [g.id, g.name]).concat([['site', 'Home page']]));
const NOINDEX = '<meta name="robots" content="noindex">\n';
// Desktop/mobile switch (shared/layout.js) + each game's games/<id>/desktop.css, inlined so there's no flash
const LAYOUT_JS = read('shared/layout.js');
const BOTNAMES_JS = read('shared/botnames.js');
const layoutTags = g => `<script>window.GN_FIT=${JSON.stringify(g.fit || null)};\n${LAYOUT_JS}</script>\n<script>${BOTNAMES_JS}</script>\n`;
// GSAP + Flip (standard no-charge licence, https://gsap.com/standard-license) and the shared
// GNMotion helpers, for every game but Doomlings (which bundles its own copy).
const MOTION_TAGS = `<script>${read('shared/vendor/gsap.min.js')}\n${read('shared/vendor/Flip.min.js')}\n${read('shared/motion.js')}</script>\n`;
const desktopCss = g => { const f = `games/${g.id}/desktop.css`; return fs.existsSync(path.join(root, f)) ? `<style>\n${read(f)}</style>\n` : ''; };
// Phone baseline (shared/mobile.css, all scoped to html.gn-mobile) + each game's games/<id>/mobile.css
const MOBILE_CSS = read('shared/mobile.css');
const mobileCss = g => { const f = `games/${g.id}/mobile.css`; return `<style>\n${MOBILE_CSS}${fs.existsSync(path.join(root, f)) ? read(f) : ''}</style>\n`; };

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'icons'), { recursive: true });

// site shell + icons
for (const f of fs.readdirSync(path.join(root, 'site'))) fs.copyFileSync(path.join(root, 'site', f), path.join(out, f));
for (const f of fs.readdirSync(path.join(root, 'icons'))) fs.copyFileSync(path.join(root, 'icons', f), path.join(out, 'icons', f));
fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify({
  name: 'Game Night', short_name: 'Game Night', start_url: './', scope: './', display: 'standalone',
  background_color: '#1b110b', theme_color: '#1b110b',
  icons: [192, 512].map(s => ({ src: `icons/site-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any' })),
}, null, 2));

for (const g of GAMES) {
  const dir = path.join(out, g.id);
  fs.mkdirSync(dir, { recursive: true });
  let html = g.build();
  const head = (g.testing ? NOINDEX : '') + layoutTags(g) + (g.id.startsWith('doomlings') ? '' : MOTION_TAGS) + reportTags(g.id, '../') + `<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="../icons/${g.id}-192.png">\n<link rel="apple-touch-icon" href="../icons/${g.id}-180.png">\n`;
  html = html.replace(/<\/title>/i, m => m + '\n' + head);
  html = html.replace(/<\/head>/i, m => mobileCss(g) + desktopCss(g) + m);   // after the game's own styles so desktop rules win
  // "Continue" on the home page links to <game>/index.html#continue: press the game's own resume button
  const cont = `<script>(function(){if(location.hash!=='#continue')return;history.replaceState(null,'',location.pathname+location.search);var n=0;(function go(){var b=document.querySelector('#tkResume,#resume,#resumeBtn');if(b)b.click();else if(++n<40)setTimeout(go,50);})();})();</script>\n`;
  const sw = cont + `<script>if('serviceWorker' in navigator && location.protocol.startsWith('http'))navigator.serviceWorker.register('../sw.js',{scope:'../'}).catch(()=>{});</script>\n`;
  const i = html.lastIndexOf('</body>');
  html = html.slice(0, i) + sw + html.slice(i);
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  fs.writeFileSync(path.join(dir, 'manifest.webmanifest'), JSON.stringify({
    name: g.name, short_name: g.name, start_url: './', scope: './', display: 'standalone',
    background_color: g.bg, theme_color: g.color,
    icons: [192, 512].map(s => ({ src: `../icons/${g.id}-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any' })),
  }, null, 2));
}
// Doomlings' all-expansions beta graduated into Doomlings itself: send old links and home-screen installs there
fs.mkdirSync(path.join(out, 'doomlings-beta'), { recursive: true });
fs.writeFileSync(path.join(out, 'doomlings-beta', 'index.html'), '<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Doomlings</title><meta http-equiv="refresh" content="0;url=../doomlings/index.html"><script>location.replace("../doomlings/index.html"+location.search+location.hash)</script><a href="../doomlings/index.html">Doomlings has moved — tap here</a>\n');
// home page and testing area get the report sheet too
for (const page of ['index.html', 'classic.html', 'testing.html', 'issues.html', 'arcade.html', 'foodcourt.html']) {
  const f = path.join(out, page);
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/<\/title>/i, m => m + '\n' + reportTags('site', '')));
}
// version.json: what the newest build is + recent fixes. Fetched fresh (never cached) by update.js and issues.html.
fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({
  version, built, changes: changelog.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 80),
}, null, 1));
fs.writeFileSync(path.join(out, '.nojekyll'), '');

// ---- brand ----
// The same code builds two sites. The default is the beta, "Game Night", on GitHub Pages.
// BRAND=cc builds "Cardboard & Copper" for cardboardandcopper.com (hosted on Cloudflare).
// Until launch, the Cardboard & Copper build asks search engines not to index it (set LAUNCHED=1 to lift that).
if (process.env.BRAND === 'cc') {
  const NAME = 'Cardboard & Copper';
  require('../v1/build.js')({ root, out, built, reportTags });   // the store, its rooms and the checkout counter
  const swap = s => s
    .replace('<h1>Game <span>Night</span></h1>', '<h1>Cardboard <span>&amp; Copper</span></h1>')
    .replace(/Game Night/g, NAME);
  const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p);
    else if (/\.(html|js|webmanifest)$/.test(f.name)) { const s = fs.readFileSync(p, 'utf8'), t = swap(s); if (t !== s) fs.writeFileSync(p, t); }
  } };
  walk(out);
  if (!process.env.LAUNCHED) fs.writeFileSync(path.join(out, '_headers'), '/*\n  X-Robots-Tag: noindex\n');
  console.log('Brand: ' + NAME + (process.env.LAUNCHED ? '' : ' (preview, not indexed)'));
}
console.log('Built _site/ with', GAMES.map(g => g.id + (g.testing ? ' (testing)' : '')).join(', '));
