'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Only these files belong in the desktop renderer and native process.
// Fail closed if a previous build left other content in a staging folder.
const assets = [
  'index.html', 'app.js', 'parse.js', 'icons.js', 'style.css',
  'mark.svg', 'icon.png', 'package.json', 'main.cjs', 'preload.cjs',
  'storage.cjs', 'lucide-LICENSE.txt'
];
function stage(dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !assets.includes(entry.name)) {
      throw Error('Unexpected file in '+dir+': '+entry.name+'. Use a clean build directory.');
    }
  }
  for (const file of assets) fs.copyFileSync(file, path.join(dir, file));
}
fs.mkdirSync('dist/v2', { recursive: true });
stage('.cache/app');
if (fs.existsSync('.cache/Savor/resources')) stage('.cache/Savor/resources/app');
