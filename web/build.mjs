// Membuat docs/engine.js + docs/vendor + docs/fonts dari server/ dan node_modules. Jalankan: npm run build:web
import { build } from 'esbuild';
import { cpSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const shim = { express: 'express', 'node:crypto': 'crypto', 'node:sqlite': 'sqlite', 'node:fs': 'fs', 'node:path': 'path', 'node:url': 'url', pdfkit: 'pdfkit', exceljs: 'exceljs' };
await build({
  entryPoints: ['web/entry.js'], outfile: 'docs/engine.js', bundle: true, format: 'esm', platform: 'browser', target: 'es2020', minify: true,
  inject: ['web/shim/globals.js'], define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'info',
  plugins: [{ name: 'shim', setup: (b) => b.onResolve({ filter: /^(express|node:\w+|pdfkit|exceljs)$/ }, (a) => ({ path: resolve('web/shim', shim[a.path] + '.js') })) }],
});
mkdirSync('docs/vendor', { recursive: true });
mkdirSync('docs/fonts', { recursive: true });
cpSync('node_modules/sql.js/dist/sql-wasm-browser.wasm', 'docs/vendor/sql-wasm-browser.wasm');
cpSync('node_modules/pdfkit/js/pdfkit.standalone.js', 'docs/vendor/pdfkit.standalone.js');
cpSync('node_modules/exceljs/dist/exceljs.min.js', 'docs/vendor/exceljs.min.js');
for (const w of [400, 500, 600]) cpSync(`node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-${w}-normal.woff2`, `docs/fonts/ibm-plex-sans-latin-${w}-normal.woff2`);
