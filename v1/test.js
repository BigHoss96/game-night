// Cardboard & Copper: which games go where, the front display, and that V1 never leaks into the beta build.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const { execFileSync } = require('child_process');
const S = require('./store.js'), root = path.join(__dirname, '..');

const ids = ['flip7', 'yahtzee', 'rollball', 'farkle', 'mahj', 'rockdrift', 'uno'];
let d = S.display(ids, [], [], 6);
assert.strictEqual(d.title, 'Staff Picks'); assert.strictEqual(d.games.length, 6);
d = S.display(ids, ['uno'], ['farkle', 'uno'], 6);
assert.strictEqual(d.title, 'Your Favorites');
assert.deepStrictEqual(d.games.slice(0, 3).map(x => x.id + ':' + x.why), ['uno:favorite', 'farkle:recent', 'flip7:pick']);
assert.strictEqual(new Set(d.games.map(x => x.id)).size, 6, 'no repeats');
assert.strictEqual(S.display(ids, [], ['uno'], 6).title, 'Recently Played');
assert.strictEqual(S.display(ids, ['gone'], [], 6).title, 'Staff Picks', 'a removed favorite is ignored');
assert.deepStrictEqual(S.toggle(S.toggle(['a'], 'b'), 'a'), ['b']);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-'));
const build = (name, env) => { const out = path.join(tmp, name); execFileSync('node', ['scripts/build-site.js'], { cwd: root, env: { ...process.env, BRAND: '', LAUNCHED: '', ...env, OUT_DIR: path.relative(root, out) }, stdio: 'pipe' }); return out; };
const core = out => { const m = fs.readFileSync(path.join(out, 'sw.js'), 'utf8').match(/const CORE = (\[[^\]]*\])/); return vm.runInNewContext(m[1]); };
const beta = build('beta', {}), cc = build('cc', { BRAND: 'cc' });
for (const out of [beta, cc]) for (const f of core(out)) {
  const p = path.join(out, f); assert(fs.existsSync(f.endsWith('/') ? path.join(p, 'index.html') : p), `${path.basename(out)}: offline list names a missing file ${f}`);
}
for (const f of ['room.html', 'counter.html', 'catalog.js', 'store.js', 'img']) { assert(!fs.existsSync(path.join(beta, f)), 'beta must not contain ' + f); assert(fs.existsSync(path.join(cc, f)), 'V1 is missing ' + f); }
assert(/Pick a box off the shelf/.test(fs.readFileSync(path.join(beta, 'index.html'), 'utf8')), 'the beta home page is unchanged');
assert(fs.readFileSync(path.join(cc, '_headers'), 'utf8').includes('noindex'), 'V1 stays out of search until launch');

const win = {}; vm.runInNewContext(fs.readFileSync(path.join(cc, 'catalog.js'), 'utf8'), { window: win });
const rooms = ['arcade', 'lounge', 'closet'].map(r => S.inRoom(win.CC_GAMES, r));
assert.strictEqual(rooms.reduce((n, r) => n + r.length, 0), win.CC_GAMES.length, 'every game is in exactly one room');
rooms.forEach(r => assert(r.length));
win.CC_GAMES.forEach(g => { assert(fs.existsSync(path.join(cc, g.id, 'index.html')), g.id + ' has no page'); assert(fs.existsSync(path.join(cc, 'icons', `cover-${g.id}.svg`)), g.id + ' has no cover'); });
S.PICKS.forEach(id => assert(win.CC_GAMES.some(g => g.id === id), 'staff pick missing: ' + id));
for (const f of ['index.html', 'room.html', 'counter.html']) for (const m of fs.readFileSync(path.join(cc, f), 'utf8').matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(m[1], { filename: f });
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`Cardboard & Copper OK (${win.CC_GAMES.length} games: arcade ${rooms[0].length}, lounge ${rooms[1].length}, closet ${rooms[2].length})`);
