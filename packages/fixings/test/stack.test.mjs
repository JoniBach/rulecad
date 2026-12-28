// A screwed joint checked from plain data, with no `cad` command (issue #506): @rulecad/fixings/check follows an M3 cap
// screw from under its head through a 3 mm bracket into a 12 mm base, both given as JSCAD solids, and says what it
// finds in the kit's finding shape. A screw too short to engage the thread its pilot asks fails, and the module runs
// in a browser: nothing it imports, all the way down, is one of Node's own modules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { builtinModules, createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import jscad from '@jscad/modeling';
import { checkJoint, CODES } from '@rulecad/fixings/check';
import { fixingsFor } from '@rulecad/fixings';
import { load as loadFixings } from '@rulecad/fixings';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

const { primitives, booleans, transforms } = jscad,
  F = fixingsFor({}),
  CLEAR = F.holeModel('M3', { kind: 'clearance' }).diameter,
  PILOT = F.holeModel('M3', { kind: 'pilot' }).diameter;
// A 20 mm square plate from z0 to z1 with a round hole d across down from its top, `depth` deep (through where null)
function plate(z0, z1, d, depth = null) {
  const body = transforms.translate([0, 0, (z0 + z1) / 2], primitives.cuboid({ size: [20, 20, z1 - z0] })),
    h = depth ?? z1 - z0 + 2,
    bore = transforms.translate(
      [0, 0, depth == null ? (z0 + z1) / 2 : z1 - h / 2 + 0.5],
      primitives.cylinder({ radius: d / 2, height: depth == null ? h : h + 1, segments: 48 }),
    );
  return booleans.subtract(body, bore);
}
// The bracket on the base, an M3 cap screw down the middle of both into a pilot 9 mm deep
const joint = (more = {}) => ({
  screw: 'M3 cap',
  through: ['bracket'],
  into: 'base',
  parts: { bracket: plate(12, 15, CLEAR), base: plate(0, 12, PILOT, 9) },
  axes: [{ O: [0, 0, 20], D: [0, 0, -1] }],
  ...more,
});
// the worst finding of each code (they come worst first)
const firstOfEachCode = (findings) => Object.fromEntries(findings.toReversed().map((x) => [x.code, x]));

test('a two-plate screwed joint is checked from plain data: one axis, a clearance hole, a pilot, a length chosen', () => {
  const { findings, relation } = checkJoint(joint());
  for (const x of findings) {
    assert.ok(['pass', 'info', 'warn', 'fail'].includes(x.level), JSON.stringify(x));
    assert.equal(typeof x.text, 'string');
    assert.ok(CODES.includes(x.code), x.code);
  }
  assert.deepEqual(
    findings.filter((x) => x.level === 'warn' || x.level === 'fail').map((x) => `${x.code}: ${x.text}`),
    [],
  );
  const by = firstOfEachCode(findings);
  for (const code of [
    'fasten.holes',
    'fasten.stack',
    'fasten.clearance',
    'fasten.end',
    'fasten.length',
    'fasten.wall',
    'fasten.engagement',
    'fasten.seat',
  ])
    assert.equal(by[code]?.level, 'pass', code);
  assert.match(by['fasten.end'].text, /ends in base, in a pilot the screw forms its own thread in/);
  assert.deepEqual(by['fasten.holes'].at, [0, 0, 15]); // (under the head, on the bracket's face)
  const sc = relation.screws[0];
  assert.equal(sc.endKind, 'pilot');
  assert.ok(sc.length > 3 && sc.length <= 12, `the length chosen, ${sc.length} mm`);
  assert.ok(sc.engaged > 0);
  assert.deepEqual(
    sc.hardware.map((h) => h.kind),
    ['screw'],
  );
});

test('a screw too short to engage the thread its pilot asks fails, with the thread it has and the thread asked', () => {
  const { findings } = checkJoint(joint({ screw: 'M3x4 cap' })),
    by = firstOfEachCode(findings);
  assert.equal(by['fasten.engagement'].level, 'fail');
  assert.ok(
    by['fasten.engagement'].text.startsWith(
      'bracket to base, an M3x4 cap screw: M3x4 cap engages 1 mm of thread in pla (a plastic), 2 turns, ' +
        'where m3.pilot_depth asks 5 mm',
    ),
    by['fasten.engagement'].text,
  );
  assert.equal(by['fasten.engagement'].values.engaged, 1);
  assert.ok(by['fasten.engagement'].values.need > 1);
});

test('parts that do not meet along the screw fail fasten.stack; a hole off the axis fails fasten.holes', () => {
  const apart = checkJoint(joint({ parts: { bracket: plate(14, 17, CLEAR), base: plate(0, 12, PILOT, 9) } }));
  assert.equal(firstOfEachCode(apart.findings)['fasten.stack'].level, 'fail');
  const off = checkJoint(
    joint({
      parts: { bracket: transforms.translate([1, 0, 0], plate(12, 15, CLEAR)), base: plate(0, 12, PILOT, 9) },
    }),
  );
  assert.equal(firstOfEachCode(off.findings)['fasten.holes'].level, 'fail');
});

test('a joint that names no such part, or no screw, is refused by name', () => {
  assert.throws(() => checkJoint(joint({ into: 'lid' })), /^Error: fasten: no part "lid" \(parts: bracket, base\)/);
  assert.throws(() => checkJoint(joint({ screw: 'M3 nut' })), /^Error: fasten: "screw" names a screw/);
});

test('an axis, a part or a plastic that is not one is refused by name, not checked as something else', () => {
  const refused = (more, re) => assert.throws(() => checkJoint(joint(more)), re);
  refused({ axes: [{ O: [0, 0, 20] }] }, /^Error: fasten: screw 1's "D" is its way from the head into the parts/);
  refused({ axes: [{ O: [0, 0, 20], D: [0, 0, 0] }] }, /"D" is its way .* \(got \[0,0,0\]\)$/);
  refused({ axes: [{ O: 'top', D: [0, 0, -1] }] }, /^Error: fasten: screw 1's "O" is a point on its axis/);
  refused({ axes: { O: [0, 0, 20], D: [0, 0, -1] } }, /^Error: fasten: "axes" lists each screw's axis/);
  refused({ parts: { bracket: null, base: plate(0, 12, PILOT, 9) } }, /^Error: fasten: the part "bracket" is given/);
  refused({ parts: { bracket: 5, base: plate(0, 12, PILOT, 9) } }, /^Error: fasten: the part "bracket" is given as 5/);
  refused({ material: 'unobtainium' }, /^Error: fasten: "material" is the plastic printed parts are made of/);
  assert.throws(() => checkJoint(null), /^Error: fasten: checkJoint takes the joint as/);
  // (a plastic the kit has, in capitals, is read as it is)
  assert.equal(firstOfEachCode(checkJoint(joint({ material: 'PETG' })).findings)['fasten.engagement'].level, 'pass');
});

// Every module @rulecad/fixings/check imports, and every module those import, down to the packages outside the kit
test('@rulecad/fixings/check imports no Node built-in module, all the way down', () => {
  const seen = new Set(),
    bad = [],
    todo = [fileURLToPath(new URL('../check.mjs', import.meta.url))];
  const builtins = new Set(builtinModules);
  while (todo.length) {
    const file = todo.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const src = fs.readFileSync(file, 'utf8');
    // (import ... from, export ... from, a bare import 'x' and import('x'))
    const specs = src.matchAll(
      /(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g,
    );
    for (const [, from, bare] of specs) {
      const spec = from ?? bare;
      if (spec.startsWith('node:') || builtins.has(spec.split('/')[0])) bad.push(`${file}: ${spec}`);
      else if (spec.endsWith('.json')) continue;
      else if (spec.startsWith('.') || spec.startsWith('@rulecad/')) todo.push(createRequire(file).resolve(spec));
    }
  }
  assert.deepEqual(bad, []);
  assert.ok(seen.size > 5, `${seen.size} modules walked`);
});
