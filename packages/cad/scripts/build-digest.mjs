// Writes cad's digest, build-digest.json (issue #501): the salts every kept build and every lamina's stages are keyed
// by, worked out from the sources of cad and of the packages a design calls, with the versions of those packages, as
// cad is packed for npm (its prepack script). An installed cad reads the salts from it rather than reading a megabyte
// of the helper packages' sources on its first build, and a page, which has no sources to read, can only read them
// from it (lib/design.mjs packageDigest). The file is made, never committed (.gitignore): a checkout of the
// repository works the salts out from its sources, as they change.
//   node packages/cad/scripts/build-digest.mjs
import fs from 'node:fs';
import { makeDigest } from '../lib/design.mjs';

const file = new URL('../build-digest.json', import.meta.url);
fs.writeFileSync(file, `${JSON.stringify(makeDigest(), null, 2)}\n`);
console.log(`wrote ${file.pathname}`);
