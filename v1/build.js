// Adds the Cardboard & Copper pages on top of the normal site build. Called by scripts/build-site.js when BRAND=cc.
// Nothing in v1/ is ever part of the beta.
const fs = require('fs');
const path = require('path');
module.exports = ({ root, out, built, reportTags }) => {
  const v1 = f => path.join(root, 'v1', f), to = f => path.join(out, f);
  const swap = (file, from, into) => {   // fail loudly if a beta change moved the text we rely on
    const s = fs.readFileSync(to(file), 'utf8');
    if (!s.includes(from)) throw new Error(`v1/build.js: "${from.slice(0, 50)}" is no longer in ${file}`);
    fs.writeFileSync(to(file), s.split(from).join(into));
  };
  // the game list, straight from the beta's home page so there is only one copy to edit
  const home = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
  const list = home.match(/const GAMES = \[\n[\s\S]*?\n\];/), tally = home.match(/const TALLY = \{[\s\S]*?\};/);
  if (!list || !tally) throw new Error('v1/build.js: could not find the game list in site/index.html');
  fs.writeFileSync(to('catalog.js'), `(function(){\n${list[0]}\n${tally[0]}\nwindow.CC_GAMES = GAMES.concat(TALLY);\n})();\n`);

  for (const d of ['img', 'fonts']) fs.cpSync(v1(d), to(d), { recursive: true });
  for (const f of ['store.js', 'store.css', 'room.css']) fs.copyFileSync(v1(f), to(f));
  for (const [f, as] of [['store.html', 'index.html'], ['room.html', 'room.html'], ['counter.html', 'counter.html']])
    fs.writeFileSync(to(as), fs.readFileSync(v1(f), 'utf8').replace(/<\/title>/i, m => m + '\n' + reportTags('site', '')));
  fs.rmSync(to('classic.html'), { force: true });   // the beta's old home page

  // pages shared with the beta lead back to the store
  // games link to arcade.html; here the arcade is one of the store's rooms
  fs.writeFileSync(to('arcade.html'), '<!DOCTYPE html><meta charset="utf-8"><title>Arcade</title><script>location.replace("room.html?r=arcade")</script><a href="room.html?r=arcade">Go to the arcade</a>\n');
  swap('foodcourt.html', '<a href="testing.html" aria-label="Back to the testing area"', '<a href="room.html?r=food" aria-label="Back to the Food Court"');

  // offline copy: its own cache, renewed by every build, with the store's files in it
  const extra = ['catalog.js', 'store.js', 'store.css', 'room.css', 'room.html', 'counter.html', ...fs.readdirSync(v1('img')).map(f => 'img/' + f), 'fonts/body.woff2', 'fonts/stencil.woff2'];
  const sw = fs.readFileSync(to('sw.js'), 'utf8');
  const next = sw.replace(/const CACHE = '[^']+'/, `const CACHE = 'copper-${built.replace(/\D/g, '')}'`).replace("const CORE = ['./', ", m => m + extra.map(f => `'./${f}', `).join(''));
  if (next === sw || !next.includes('./catalog.js') || !next.includes('copper-')) throw new Error('v1/build.js: sw.js changed shape');
  fs.writeFileSync(to('sw.js'), next);
};
