// Turns the normal site build into Cardboard & Copper. Called by scripts/build-site.js when BRAND=cc.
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

  fs.cpSync(v1('fonts'), to('fonts'), { recursive: true });
  for (const f of ['home.css', 'home.js', 'shelf.js']) fs.copyFileSync(v1(f), to(f));
  fs.writeFileSync(to('index.html'), fs.readFileSync(v1('home.html'), 'utf8').replace(/<\/title>/i, m => m + '\n' + reportTags('site', '')));

  // old pages that are now tabs
  const go = (f, hash, name) => fs.writeFileSync(to(f), `<!DOCTYPE html><meta charset="utf-8"><title>${name}</title><script>location.replace("index.html#${hash}")</script><a href="index.html#${hash}">${name}</a>\n`);
  go('arcade.html', 'arcade', 'Arcade'); go('testing.html', 'more', 'Workshop');
  fs.rmSync(to('classic.html'), { force: true });
  swap('foodcourt.html', '<a href="testing.html" aria-label="Back to the testing area"', '<a href="index.html#more" aria-label="Back"');

  // offline copy: its own cache, renewed by every build
  const extra = ['catalog.js', 'home.css', 'home.js', 'shelf.js', ...fs.readdirSync(v1('fonts')).filter(f => f.endsWith('.woff2')).map(f => 'fonts/' + f)];
  const sw = fs.readFileSync(to('sw.js'), 'utf8');
  const next = sw.replace(/const CACHE = '[^']+'/, `const CACHE = 'copper-${built.replace(/\D/g, '')}'`).replace("const CORE = ['./', ", m => m + extra.map(f => `'./${f}', `).join(''));
  if (!next.includes("'./catalog.js'") || !next.includes("'copper-")) throw new Error('v1/build.js: sw.js changed shape');
  fs.writeFileSync(to('sw.js'), next);
};
