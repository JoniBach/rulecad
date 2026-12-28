// The top plate of the castor a castor plate carries, and the bolts a generated frame says hold it (issue #648): what cad
// follows a castor's bolts through, so they are checked as other screws are (packages/cad/test/castor-bolts.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { castorPlate, castorPlateModel, frameModel, load } from '../frames.mjs';
import { relClose } from '../../../test/assert.mjs';

await load();
const PROFILE = '2020-misumi-hfs5',
  CASTOR = { holes: [100, 40], thread: 'M6', top: 4 };

test("a castor's top plate lies against its castor plate, as thick as top, drilled for its four bolts", () => {
  const m = castorPlateModel(PROFILE, CASTOR),
    solid = castorPlate(m, { part: 'castor' }),
    [lo, hi] = jscad.measurements.measureBoundingBox(solid);
  assert.deepEqual([lo[2], hi[2]], [m.thickness, m.thickness + 4]);
  // its four holes at M6's clearance figure, 6.6 mm (m6.clearance), taken from the plate's outline with its corners of 2 mm
  const [x, y] = [hi[0] - lo[0], hi[1] - lo[1]],
    whole = (x * y - (4 - Math.PI) * 4) * 4;
  relClose(whole - jscad.measurements.measureVolume(solid), 4 * Math.PI * 3.3 ** 2 * 4, 0.02, 'the four holes');
  assert.throws(() => castorPlate(m, { part: 'wheel' }), { code: 'frames.input', field: 'part' });
});

test('a generated frame on castors says the bolts of each, as its castor plate is drawn for them', () => {
  const m = frameModel('table', {
      inside: [300, 300, 350],
      profile: PROFILE,
      join: 'blind',
      feet: { kind: 'castor', ...CASTOR },
    }),
    feet = m.ends.filter((e) => e.role === 'foot');
  assert.equal(feet.length, 4);
  for (const e of feet) assert.deepEqual(e.bolts, { screw: 'M6 cap', count: 4, washer: true });
  const plain = frameModel('table', { inside: [300, 300, 350], profile: PROFILE, join: 'blind', feet: 'foot' });
  assert.ok(plain.ends.every((e) => e.bolts === undefined));
});
