// What the rolling-contact joint's model and the across-the-plane solve hand back is what their JSDoc declares, so
// the type declarations made from it (stages.d.mts, outofplane.d.mts) name every field (#532). The rolling joint's
// strain past its range is refused by name rather than Infinity, and its angle is the turn the lugs bound.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { rollingJointModel, beamSystem } from '@rulecad/flexures';
import * as index from '@rulecad/flexures';
import { outOfPlane } from '../outofplane.mjs';

// the names at the top level of the @returns {{ ... }} just above `export function <name>` in a file of the package
const declared = (file, name) => {
  const src = fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n'),
    at = src.indexOf(`export function ${name}(`),
    doc = src.slice(src.lastIndexOf('/**', at), at),
    from = doc.indexOf('@returns {{') + 10;
  const keys = [];
  let depth = 0,
    word = '';
  for (const c of doc.slice(from)) {
    if ('{(['.includes(c)) depth++;
    else if ('})]'.includes(c)) {
      depth--;
      if (depth === 0) break;
    }
    if (depth === 1 && /[\w$]/.test(c)) word += c;
    else {
      if (depth === 1 && c === ':' && word) keys.push(word);
      if (!/[\w$?]/.test(c)) word = '';
    }
  }
  return keys.sort();
};
const pla = { E: 2680, strainLimit: 0.02, density: 1.24, name: 'PLA' };

test("the rolling-contact joint's model returns what it declares, refuses a turn past its range, and bounds its angle by the lugs", () => {
  const m = rollingJointModel({ radius: 12, width: 10 }, pla);
  assert.deepEqual(Object.keys(m).sort(), declared('stages.mjs', 'rollingJointModel'));
  // the bands bend the same at every turn within the range (a band 0.4 on ρ 12.2: 1.64%), and past it the rollers meet
  // the lugs: refused, not an infinite strain
  assert.equal(m.strain(m.range), m.strain(0));
  assert.equal(m.strain(-m.range), m.strain(0));
  assert.throws(() => m.strain(m.range + 0.01), /rollingJointModel: a turn of .* is past the joint's range/);
  assert.throws(() => m.strain(NaN), /rollingJointModel: a turn of NaN is past/);
  // within PLA's 2% it turns as far as the lugs let it; held to 1% (under the bands' 1.64% at rest) not at all
  assert.equal(m.angle(0.02), m.range);
  assert.equal(m.angle(0.01), 0);
  assert.equal(m.travel, m.angle);
  assert.ok(Math.abs(m.contact * 2 - m.range) < 1e-12, 'the contact moves half as far as the joint turns');
  assert.equal(rollingJointModel({ radius: 12, width: 10 }, { E: 2680 }).tension, null, 'no limit, no tension');
});

test('the across-the-plane solve returns what it declares, and is internal: not exported from the package', () => {
  const sys = beamSystem({
    bodies: { ground: { at: [0, 0], fixed: true }, tip: { at: [40, 0] } },
    beams: [
      {
        name: 'b',
        path: [
          [0, 0],
          [40, 0],
        ],
        thickness: 1.26,
        width: 10,
        E: 1810,
        from: 'ground',
        to: 'tip',
      },
    ],
    segments: 10,
  });
  const r = outOfPlane(sys, { loads: [{ body: 'tip', at: [40, 0], force: 1 }] });
  assert.deepEqual(Object.keys(r).sort(), declared('outofplane.mjs', 'outOfPlane'));
  // each node's lift, by its first unknown; the most of them, which is the tip's end of the strip
  assert.equal(Object.keys(r.nodes).length, sys.nodes.length);
  assert.equal(r.most(), Math.max(...Object.values(r.nodes).map(Math.abs)));
  assert.equal(r.most('b'), r.most());
  assert.ok(r.most() > 0 && r.most() <= Math.abs(r.lift('tip', [40, 0])));
  assert.equal(index.outOfPlane, undefined);
  assert.match(
    fs.readFileSync(new URL('../outofplane.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n'),
    /@internal\n \*\/\nexport function outOfPlane/,
  );
});
