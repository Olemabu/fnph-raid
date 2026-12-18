// Bundle the Rift Road (src/rift/*.js + three.js 0.160) into src/rift/rift.bundle.js, one minified script.
// The bundle is committed, so build.py and build.bat need no Node. Rebuild it only after changing src/rift:
//   npm install --no-save three@0.160.0 esbuild@0.24.2
//   node tools/build-rift.mjs
// then run python build.py (or build.bat) as usual.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'src/rift/rift.bundle.js');
await build({
  entryPoints: [path.join(root, 'src/rift/index.js')], bundle: true, format: 'iife', minify: true, target: ['es2020'],
  legalComments: 'none', outfile: out, logLevel: 'warning',
  banner: { js: '/* FNPH Raid: The Rift Road. Includes three.js r160 (MIT, Copyright 2010-2023 three.js authors, https://github.com/mrdoob/three.js/blob/r160/LICENSE). */' },
});
console.log('Rift Road bundle: ' + Math.round(fs.statSync(out).size / 1024) + ' KB');
