// A castor's bolts are checked as every other screw is (issue #648): a generated frame on castors has each castor's top
// plate as an item under its castor plate, and a fasten of its four bolts, so their length, what they hold and the key's
// way to their heads are found, and the shopping list counts them once. Before, they were hardware of the plate alone,
// and nothing checked them. (The plate's own figures: castor-feet.test.mjs.) The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { castorPlateModel, load } from '@rulecad/frames';

import { workspace, write } from './helpers.mjs';
import { byCode } from '../../../test/assert.mjs';

await load();
const PROFILE = '2020-misumi-hfs5',
  CASTOR = { holes: [100, 40], thread: 'M6', top: 4 },
  BOLTS = ['c1', 'c2', 'c3', 'c4'];

test('a frame on castors gives length, stack and access findings for every castor bolt', async () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
    write(ws, 'projects/frame/assemblies/cart.json', {
      title: 'Cart',
      kind: 'fit',
      frame: {
        kind: 'table',
        inside: [300, 300, 350],
        profile: PROFILE,
        join: 'blind',
        feet: { kind: 'castor', ...CASTOR },
        supports: Object.fromEntries(['z1', 'z2', 'z3', 'z4'].map((z) => [`${z}.a`, 'fixed'])),
      },
    });
    const found = cad.run('check', 'frame/cart', '--json').json.findings,
      feet = ['foot-z1', 'foot-z2', 'foot-z3', 'foot-z4'],
      every = feet.flatMap((id) => BOLTS.map((c) => `${id}.${c}`));
    for (const code of ['fasten.length', 'fasten.stack', 'fasten.access']) {
      const said = byCode(found, code).filter((x) => /-castor$/.test(x.refs.into));
      assert.deepEqual(said.flatMap((x) => x.refs.screws).sort(), every, `${code} for each castor bolt`);
      for (const x of said) assert.equal(x.level, 'pass', x.text);
    }
    // the castor meets its plate and its nuts and runs into neither, and the plate is the foot, not its castor
    assert.deepEqual(
      byCode(found, 'overlap').map((x) => x.level),
      ['pass'],
    );
    assert.deepEqual(
      byCode(found, 'fitting.margin')
        .map((x) => x.refs.item)
        .sort(),
      feet,
    );
  } finally {
    done();
  }
});

// one upright on one castor, written by hand: its castor plate, the castor's top plate, and the bolts of the length said
const upright = (screw) => ({
  title: 'Upright on a castor',
  kind: 'fit',
  items: [
    { id: 'z1', beam: { profile: PROFILE }, from: [0, 0, 0], to: [0, 0, 200] },
    { id: 'foot', fitting: { kind: 'castor-plate', profile: PROFILE, ...CASTOR }, at: 'z1.a' },
    ...(screw
      ? [{ id: 'castor', fitting: { kind: 'castor-plate', profile: PROFILE, ...CASTOR, part: 'castor' }, at: 'z1.a' }]
      : []),
  ],
  ...(screw
    ? {
        fasten: [
          { screw, through: ['foot'], into: 'castor', at: BOLTS.map((c) => `foot.${c}`), nut: true, washer: true },
        ],
      }
    : {}),
});

test('a castor bolt too short for its nut fails, one long enough passes, and the list counts its bolts once', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
    const file = 'projects/frame/assemblies/one.json',
      length = castorPlateModel(PROFILE, CASTOR).screws.find((q) => q.into === 'castor').length,
      lengthFound = () => byCode(cad.run('check', 'frame/one', '--json').json.findings, 'fasten.length');
    write(ws, file, upright(`M6x${length} cap`));
    assert.deepEqual(
      lengthFound().map((x) => x.level),
      ['pass'],
    );
    const counted = (name) =>
      cad('list', 'frame/one')
        .split('\n')
        .filter((l) => l.includes(`×  ${name}`))
        .map((l) => Number.parseInt(l, 10));
    for (const name of [`M6x${length} cap`, 'M6 hex nut', 'M6 washer']) assert.deepEqual(counted(name), [4], name);
    write(ws, file, upright('M6x12 cap'));
    const short = lengthFound();
    assert.ok(short.length && short.every((x) => x.level === 'fail'), JSON.stringify(short));
    // a castor plate with no castor under it keeps its bolts on the list, as its own hardware
    write(ws, file, upright(null));
    assert.deepEqual(counted(`M6x${length} cap`), [4]);
  } finally {
    done();
  }
});
