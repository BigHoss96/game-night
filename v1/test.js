// Cardboard & Copper: cubbies, the quick row, and that V1 never leaks into the beta build.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const { execFileSync } = require('child_process');
const S = require('./shelf.js'), root = path.join(__dirname, '..');

// quick row: saves, hearts, most played; each game once; a newcomer gets suggestions
const games = ['uno', 'farkle', 'mahj', 'flip7', 'yahtzee'].map(id => ({ id }));
const st = { uno: { n: 9, last: 5 }, yahtzee: { n: 4, last: 9 }, farkle: { n: 1, last: 7 }, gone: { n: 50, last: 1 } };
assert.deepStrictEqual(S.quick(games, ['mahj', 'uno'], ['uno'], st).map(x => x.id + ':' + x.why), ['uno:save', 'mahj:heart', 'yahtzee:played']);
assert.deepStrictEqual(S.quick(games, [], ['farkle', 'yahtzee'], st).slice(0, 2).map(x => x.id), ['yahtzee', 'farkle'], 'latest save first');
assert.deepStrictEqual(S.quick(games, [], [], {}).map(x => x.why), ['try', 'try', 'try']);
// a full cubby always leaves room for "+N more"
assert.strictEqual(S.fits(4, 4 * 47), 4); assert.strictEqual(S.fits(5, 4 * 47), 3); assert.strictEqual(S.fits(40, 4 * 47), 3); assert.strictEqual(S.fits(5, 20), 1);
// a finished game nobody filed still shows up
assert(S.cubbies([{ id: 'brandnew' }]).pop().games.some(g => g.id === 'brandnew'));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-'));
const build = (name, env) => { const out = path.join(tmp, name); execFileSync('node', ['scripts/build-site.js'], { cwd: root, env: { ...process.env, BRAND: '', LAUNCHED: '', ...env, OUT_DIR: path.relative(root, out) }, stdio: 'pipe' }); return out; };
const core = out => vm.runInNewContext(fs.readFileSync(path.join(out, 'sw.js'), 'utf8').match(/const CORE = (\[[^\]]*\])/)[1]);
const beta = build('beta', {}), cc = build('cc', { BRAND: 'cc' });
for (const out of [beta, cc]) for (const f of core(out)) {
  const p = path.join(out, f); assert(fs.existsSync(f.endsWith('/') ? path.join(p, 'index.html') : p), `${path.basename(out)}: offline list names a missing file ${f}`);
}
for (const f of ['home.js', 'home.css', 'shelf.js', 'catalog.js', 'fonts']) { assert(!fs.existsSync(path.join(beta, f)), 'beta must not contain ' + f); assert(fs.existsSync(path.join(cc, f)), 'V1 is missing ' + f); }
assert(/Pick a box off the shelf/.test(fs.readFileSync(path.join(beta, 'index.html'), 'utf8')), 'the beta home page is unchanged');
assert(fs.readFileSync(path.join(cc, '_headers'), 'utf8').includes('noindex'), 'V1 stays out of search until launch');

const win = {}; vm.runInNewContext(fs.readFileSync(path.join(cc, 'catalog.js'), 'utf8'), { window: win });
const all = win.CC_GAMES, placed = S.cubbies(all).flatMap(c => c.games).concat(S.workshop(all), all.filter(g => g.arcade)).map(g => g.id);
assert.strictEqual(placed.length, all.length); assert.strictEqual(new Set(placed).size, all.length, 'every game is in exactly one place');
all.forEach(g => { assert(fs.existsSync(path.join(cc, g.id, 'index.html')), g.id + ' has no page'); for (const i of [`cover-${g.id}.svg`, `${g.id}-192.png`]) assert(fs.existsSync(path.join(cc, 'icons', i)), 'missing icon ' + i); });
S.CUBBIES.flatMap(c => c[1]).concat(S.TRY).forEach(id => assert(all.some(g => g.id === id), 'unknown game in shelf.js: ' + id));
new vm.Script(fs.readFileSync(path.join(cc, 'home.js'), 'utf8'), { filename: 'home.js' });
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`Cardboard & Copper OK (${all.length} games: ${S.cubbies(all).map(c => `${c.name} ${c.games.length}`).join(', ')}, workshop ${S.workshop(all).length}, arcade ${all.filter(g => g.arcade).length})`);
