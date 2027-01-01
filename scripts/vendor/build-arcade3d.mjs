// Bundles three.js + Rapier into one minified ES module at site/arcade3d.js.
import { build } from 'esbuild';
import { fileURLToPath } from 'url';
import path from 'path';
const here = path.dirname(fileURLToPath(import.meta.url));
await build({
  entryPoints: [path.join(here, 'arcade3d-entry.js')], bundle: true, format: 'esm', minify: true, target: 'es2020',
  outfile: path.join(here, '..', '..', 'site', 'arcade3d.js'), nodePaths: [process.env.VENDOR_MODULES || 'node_modules'],
  legalComments: 'inline', banner: { js: '/* Game Night arcade 3D toolkit: three.js (MIT) + cannon-es (MIT). Built by scripts/vendor/build-arcade3d.mjs */' },
});
console.log('built site/arcade3d.js');
