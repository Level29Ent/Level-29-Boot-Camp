// Builds the bundled web assets for the native iOS (Capacitor) app into www/.
// The web deployment is unchanged: it keeps loading Three.js from the CDN.
// The native copy bundles Three.js 0.160.0 locally so the app starts offline.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'www');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const files = readdirSync(root).filter(f => f === 'index.html' || f.endsWith('.js') || f.endsWith('.css'));
for (const f of files) cpSync(join(root, f), join(out, f));
for (const dir of ['assets', 'vo']) {
  if (existsSync(join(root, dir))) cpSync(join(root, dir), join(out, dir), { recursive: true });
}

// Bundle Three.js (same version as the web import map).
const three = join(root, 'node_modules', 'three');
mkdirSync(join(out, 'vendor', 'three', 'build'), { recursive: true });
mkdirSync(join(out, 'vendor', 'three', 'examples', 'jsm', 'utils'), { recursive: true });
cpSync(join(three, 'build', 'three.module.js'), join(out, 'vendor', 'three', 'build', 'three.module.js'));
cpSync(join(three, 'examples', 'jsm', 'utils', 'BufferGeometryUtils.js'), join(out, 'vendor', 'three', 'examples', 'jsm', 'utils', 'BufferGeometryUtils.js'));

const indexPath = join(out, 'index.html');
let html = readFileSync(indexPath, 'utf8');
const cdnThree = '"three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js"';
const cdnAddons = '"three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"';
if (!html.includes(cdnThree) || !html.includes(cdnAddons)) throw new Error('Unexpected Three.js import map in index.html');
html = html.replace(cdnThree, '"three": "./vendor/three/build/three.module.js"')
           .replace(cdnAddons, '"three/addons/": "./vendor/three/examples/jsm/"');
if (html.includes('cdn.jsdelivr.net/npm/three')) throw new Error('Native index.html still references the Three.js CDN');
writeFileSync(indexPath, html);

console.log('Native web assets written to www/ (' + files.length + ' root files, Three.js bundled locally).');
