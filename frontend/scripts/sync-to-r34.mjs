import { cpSync, existsSync, mkdirSync, rmSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '../..');
const distDir = resolve(rootDir, 'frontend/dist');
const r34Dir = resolve(rootDir, 'R34');
const r34StaticDir = resolve(r34Dir, 'static');
const r34AssetsDir = resolve(r34StaticDir, 'assets');
const distIconsDir = resolve(distDir, 'static/icons');
const r34IconsDir = resolve(r34StaticDir, 'icons');
const r34VendorDir = resolve(r34StaticDir, 'js/vendor');

if (!existsSync(resolve(distDir, 'index.html')) || !existsSync(resolve(distDir, 'login.html'))) {
  console.error('frontend/dist is missing index.html or login.html. Run frontend build first.');
  process.exit(1);
}

mkdirSync(r34Dir, { recursive: true });
mkdirSync(r34StaticDir, { recursive: true });

// HTML entrypoints served by handlers/auth_routes.py (R34/.secrets is never touched).
for (const name of ['index.html', 'login.html']) {
  const html = readFileSync(resolve(distDir, name), 'utf8').replace(/\r\n?/g, '\n');
  writeFileSync(resolve(r34Dir, name), html);
}

// Replace compiled Vite assets cleanly so stale hashed bundles do not accumulate in R34/ or APK assets.
const distAssetsDir = resolve(distDir, 'static/assets');
if (existsSync(r34AssetsDir)) {
  rmSync(r34AssetsDir, { recursive: true, force: true });
}
if (existsSync(distAssetsDir)) {
  cpSync(distAssetsDir, r34AssetsDir, { recursive: true });
}

if (existsSync(r34IconsDir)) {
  rmSync(r34IconsDir, { recursive: true, force: true });
}
if (existsSync(distIconsDir)) {
  cpSync(distIconsDir, r34IconsDir, { recursive: true });
}

// Keep local PeerJS runtime at the exact URL expected by services/multiplayer.ts.
const distPeerJs = resolve(distDir, 'static/js/vendor/peerjs.min.js');
if (existsSync(distPeerJs)) {
  mkdirSync(r34VendorDir, { recursive: true });
  copyFileSync(distPeerJs, resolve(r34VendorDir, 'peerjs.min.js'));
}

console.log('Synced frontend/dist -> R34/ (index.html, login.html, static/assets, static/icons, static/js/vendor/peerjs.min.js)');
