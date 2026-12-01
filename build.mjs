// node build.mjs: writes datacircle.js, the script tag's copy (window.RevealDatacircle, or require()),
// from datacircle.mjs, the import's.
import {readFileSync, writeFileSync} from 'node:fs';

const here = new URL('.', import.meta.url).pathname;
const source = readFileSync(`${here}datacircle.mjs`, 'utf8');
const header = source.match(/^\/\*![\s\S]*?\*\/\n/)[0];
const body = source.slice(header.length)
  .replace(/^export default RevealDatacircle;\n/m, '')
  .replace(/^export \{[^}]*\};\n/m, '');
if (/^export /m.test(body)) throw new Error('datacircle.mjs exports something build.mjs does not know');
const indented = body.trimEnd().split('\n').map((l) => (l ? '  ' + l : l)).join('\n');
writeFileSync(`${here}datacircle.js`, header +
  '(function (root, factory) {\n' +
  "  if (typeof module === 'object' && module.exports) module.exports = factory();\n" +
  '  else root.RevealDatacircle = factory();\n' +
  "})(typeof self !== 'undefined' ? self : this, function () {\n" +
  "  'use strict';\n\n" +
  indented + '\n\n' +
  '  return RevealDatacircle;\n' +
  '});\n');
