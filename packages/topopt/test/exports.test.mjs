// What @rulecad/topopt exports, held as it was before topopt.mjs was split into modules by concern (issue #494): the
// same names, each the same kind of thing, so no design that imports one finds it gone. A module's helpers that
// another module uses (how a message writes a value, a material checked by name) are not exported by the package.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as topopt from '@rulecad/topopt';

const EXPORTS = {
  area: 'function',
  bounds: 'function', // regionBounds' old name, kept for one release (#490)
  densityFilter: 'function',
  despike: 'function',
  dimension: 'function',
  discretise: 'function',
  drawFilter: 'function',
  featureCells: 'function',
  featureFilter: 'function',
  grey: 'function',
  growRegion: 'function',
  inside: 'function',
  jsBackend: 'object',
  mma: 'function',
  model: 'function',
  optimise: 'function',
  outlines: 'function',
  overhangFilter: 'function',
  printable: 'function', // printableDensities' old name, kept for one release (#490)
  printableDensities: 'function',
  processFilter: 'function',
  reduce: 'function',
  refine: 'function',
  regionBounds: 'function',
  resultant: 'function',
  settle: 'function',
  surface: 'function',
  thin: 'function',
  tieFilter: 'function',
  toolFilter: 'function',
  undercuts: 'function',
  virtualTemperature: 'function',
  voids: 'function',
};

test('topopt exports the same names as before it was split into modules, each the same kind of thing', () => {
  const found = Object.fromEntries(
    Object.keys(topopt)
      .sort()
      .map((k) => [k, typeof topopt[k]]),
  );
  assert.deepEqual(found, EXPORTS);
});

test("topopt.mjs only gathers its modules' exports: the code is in the modules", () => {
  // (its comments and type notes set aside: what is left is export lists, each from one of its modules)
  const text = fs.readFileSync(new URL('../topopt.mjs', import.meta.url), 'utf8'),
    code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const lists = code.replace(/export \{[^}]*\} from '[^']+';/g, '');
  assert.equal(lists.trim(), '', 'nothing but export lists');
  assert.ok(code.match(/from '\.\/[\w-]+\.mjs'/g).length >= 6, 'from six modules or more');
});
