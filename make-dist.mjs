// Collects everything the game needs into ./docs: the folder GitHub Pages serves, and one
// that can be uploaded to any other static host as it is.
// Usage: node make-dist.mjs
import { cp, mkdir, readFile, rm, writeFile, readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
const dist = join(root, 'docs');
const from = (...p) => join(root, ...p);
const to = (...p) => join(dist, ...p);

await rm(dist, { recursive: true, force: true });
await mkdir(to('vendor', 'addons', 'loaders'), { recursive: true });
await mkdir(to('vendor', 'addons', 'utils'), { recursive: true });
await mkdir(to('vendor', 'fonts'), { recursive: true });

// The scripts go into a folder with a fresh name on every build. Browsers and phones keep
// scripts for a while; a new address makes them fetch the new version on the next reload.
const version = Date.now().toString(36);
const srcDir = `src-${version}`;
await cp(from('src'), to(srcDir), { recursive: true });
await cp(from('assets'), to('assets'), { recursive: true });

// three.js and the two helpers the game imports.
await cp(from('node_modules', 'three', 'build', 'three.module.min.js'), to('vendor', 'three.module.min.js'));
await cp(from('node_modules', 'three', 'examples', 'jsm', 'loaders', 'GLTFLoader.js'), to('vendor', 'addons', 'loaders', 'GLTFLoader.js'));
await cp(from('node_modules', 'three', 'examples', 'jsm', 'utils', 'BufferGeometryUtils.js'), to('vendor', 'addons', 'utils', 'BufferGeometryUtils.js'));

// Fonts named in index.html.
let html = await readFile(from('index.html'), 'utf8');
const fonts = [...html.matchAll(/\.\/node_modules\/@fontsource\/([\w-]+)\/files\/([\w.-]+\.woff2)/g)];
for (const [, pkg, file] of fonts) {
  await cp(from('node_modules', '@fontsource', pkg, 'files', file), to('vendor', 'fonts', file));
}

html = html
  .replace(/\.\/node_modules\/@fontsource\/[\w-]+\/files\//g, './vendor/fonts/')
  .replace('./node_modules/three/build/three.module.js', './vendor/three.module.min.js')
  .replace('./node_modules/three/examples/jsm/', './vendor/addons/')
  .replace('./src/main.js', `./${srcDir}/main.js`);
if (!html.includes(srcDir)) throw new Error('index.html does not load the versioned scripts');

// A browser may keep the page itself for ten minutes (longer on a phone that never closes its
// tabs). So the page asks the server which build is current, never from cache, and if it is
// not the one it was built with, it reopens itself under a new address, which no cache holds.
const check = `<script>
(function () {
  var built = '${version}';
  fetch('./version.json?' + Date.now(), { cache: 'no-store' })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (j.v && j.v !== built && location.search.indexOf('v=' + j.v) < 0) location.replace(location.pathname + '?v=' + j.v);
    })
    .catch(function () {});
})();
</script>
`;
if (!html.includes('<script type="importmap">')) throw new Error('index.html has no import map to put the version check before');
html = html.replace('<script type="importmap">', check + '<script type="importmap">');
await writeFile(to('version.json'), JSON.stringify({ v: version }));
if (html.includes('node_modules')) throw new Error('index.html still points into node_modules');
await writeFile(to('index.html'), html);
// Tells GitHub Pages to serve the files as they are.
await writeFile(to('.nojekyll'), '');

async function size(dir) {
  let total = 0;
  let count = 0;
  for (const name of await readdir(dir)) {
    const p = join(dir, name);
    const info = await stat(p);
    if (info.isDirectory()) {
      const sub = await size(p);
      total += sub.total;
      count += sub.count;
    } else {
      total += info.size;
      count++;
    }
  }
  return { total, count };
}
const { total, count } = await size(dist);
console.log(`docs is ready: ${count} files, ${(total / 1048576).toFixed(1)} MB, scripts in ${srcDir}`);
