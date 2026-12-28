// A beam's operations each come from one table entry (issue #486): OPS lists what each takes and its work, the
// function that sizes it, writes its line and its findings; HOLE_OPS holds how each hole across the beam is sized and
// said. They were one long chain of if (o.op === ...) blocks, so an op listed in OPS with no block did nothing at all.
// The access hole's heads are read from fixings' HEAD_KEYS, where they had been copied out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fixings from '@rulecad/fixings';
import { beamModel, OPS } from '../frames.mjs';
import * as opsModule from '../ops.mjs';
import { load as loadFrames } from '@rulecad/frames';
import { load as loadFixings } from '@rulecad/fixings';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await Promise.all([loadFrames(), loadFixings()]);

// (by the module, not by name: a test of what the fault did still runs where these are missing)
const { HEAD_KEYS } = fixings,
  { HOLE_OPS } = opsModule;

const beam = (ops) => beamModel('2040-misumi-hfs5', { length: 300, ops });

test('every operation has every field, and each hole op its sizing', () => {
  assert.deepEqual(Object.keys(OPS), [
    'cut',
    'mitre',
    'tap',
    'access',
    'drill',
    'counterbore',
    'pocket',
    'notch',
    'deburr',
  ]);
  for (const [name, spec] of Object.entries(OPS)) {
    assert.equal(typeof spec.what, 'string', `${name}.what`);
    assert.ok(['end', 'bore', 'face'].includes(spec.at), `${name}.at`);
    assert.ok(Array.isArray(spec.keys) && spec.keys.every((k) => typeof k === 'string'), `${name}.keys`);
    assert.equal(typeof spec.work, 'function', `${name}.work`);
  }
  assert.ok(Object.isFrozen(OPS));
  assert.deepEqual(Object.keys(HOLE_OPS).sort(), ['access', 'counterbore', 'drill']);
  for (const [name, h] of Object.entries(HOLE_OPS)) {
    assert.equal(OPS[name].at, 'face', `${name} is on a face`);
    assert.equal(typeof h.size, 'function', `${name}.size`);
    assert.equal(typeof h.line, 'function', `${name}.line`);
    assert.equal(typeof h.seated, 'boolean', `${name}.seated`);
    // an op that takes through says what through: 'beam' does
    assert.equal(OPS[name].keys.includes('through'), !h.seated, `${name} takes through unless seated`);
    if (!h.seated) assert.equal(typeof h.beam, 'string', `${name}.beam`);
  }
});

test('each operation does its work: a line on the sheet for every one', () => {
  const b = beam([
    { op: 'cut', at: 'a' },
    { op: 'deburr', at: 'a' },
    { op: 'mitre', at: 'b', angle: 30, about: 'top' },
    { op: 'tap', at: 'a', thread: 'M5', depth: 12 },
    { op: 'access', at: 'top@100', thread: 'M5' },
    { op: 'drill', at: 'front@150', thread: 'M5', kind: 'tap' },
    { op: 'counterbore', at: 'top@200', thread: 'M5' },
    { op: 'pocket', at: 'front@60', size: [20, 8], depth: 1 },
    { op: 'notch', at: 'top@250', length: 20 },
  ]);
  const said = Object.fromEntries(b.ops.filter((o) => o.line).map((o) => [o.op, o.line]));
  assert.deepEqual(Object.keys(said).sort(), Object.keys(OPS).sort());
  assert.match(said.cut, /^cut end a square$/);
  assert.match(said.deburr, /^deburr end a$/);
  assert.match(said.drill, /^drill Ø4\.2 mm and tap M5 in front\.1, 150 mm from end a/);
  assert.match(said.counterbore, /^counterbore Ø\d/);
});

test('an op not in the table is refused by name, even one an object has of its own', () => {
  for (const op of ['bore', 'constructor', 'toString', 3])
    assert.throws(() => beam([{ op, at: 'a' }]), /no operation .*: there are cut, mitre, tap, access, drill/);
});

test("an access hole's heads are the head forms a key turns, read from fixings", () => {
  assert.deepEqual(HEAD_KEYS, {
    cap: 'head_key',
    button: 'button_key',
    countersunk: 'countersunk_key',
    set: 'set_screw_key',
  });
  // a set screw is turned by a key too, so an access hole is sized for it (m5.set_screw_key, 2.5 mm)
  const a = beam([{ op: 'access', at: 'top@100', thread: 'M5', head: 'set' }]).ops.find((o) => o.op === 'access');
  assert.equal(a.key, 2.5);
  assert.throws(
    () => beam([{ op: 'access', at: 'top@100', thread: 'M5', head: 'hex' }]),
    /head is the screw's head the key turns, cap, button, countersunk, set \(got "hex"\)/,
  );
});
