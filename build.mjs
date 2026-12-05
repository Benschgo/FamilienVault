// Baut app.js und sw.js aus src/ und kopiert die Schriftdateien.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';

const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const BUILD = `${now.getUTCFullYear()}.${pad(now.getUTCMonth() + 1)}.${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}`;
const define = { __BUILD__: JSON.stringify(BUILD) };

await build({
  entryPoints: ['src/app/main.js'],
  outfile: 'app.js',
  bundle: true,
  format: 'esm',
  minify: true,
  target: ['es2020', 'safari15', 'chrome90'],
  define,
  legalComments: 'none',
});

await build({
  entryPoints: ['src/sw/sw.js'],
  outfile: 'sw.js',
  bundle: true,
  format: 'iife',
  minify: true,
  target: ['es2020', 'safari15', 'chrome90'],
  define,
  legalComments: 'none',
});

mkdirSync('fonts', { recursive: true });
const fontDir = 'node_modules/@fontsource/atkinson-hyperlegible/files';
copyFileSync(`${fontDir}/atkinson-hyperlegible-latin-400-normal.woff2`, 'fonts/atkinson-400.woff2');
copyFileSync(`${fontDir}/atkinson-hyperlegible-latin-700-normal.woff2`, 'fonts/atkinson-700.woff2');

console.log(`Gebaut: Version ${BUILD}`);
