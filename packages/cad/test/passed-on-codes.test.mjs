// A refusal cad passes on from @rulecad/fixings or @rulecad/frames keeps its code (issue #482). cad says it again
// under the item, the join or the guide it was asked for. It used to do that with a regular expression over the words
// and a new error with no code, so `cad check --json` answered `cad.refused` whatever was wrong. Now the code is the
// refusing package's, listed on the page of finding codes, and the words are the ones cad always said.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, write } from './helpers.mjs';
import { passOn, reason } from '../lib/helpers.mjs';

const P = '2020-misumi-hfs5';
const beam = (id, at, more = {}) => ({ id, beam: { profile: P, length: 300 }, at, ...more });
const X = beam('x1', [0, 0, 0], { rotate: [0, 90, 0] });
const BOX = { kind: 'box', inside: [300, 300, 350], profile: P, join: 'blind', feet: 'levelling' };

// what is refused, the assembly that has it, the code the refusal must carry, and the words cad says it in
const CASES = [
  [
    'a profile there is none of',
    { items: [{ id: 'x1', beam: { profile: '2020-nobody', length: 300 } }] },
    'frames.name',
    /^item x1: no profile "2020-nobody"/,
  ],
  [
    'an address past the end of a beam, named by its item',
    { items: [X, { id: 'k', fitting: { kind: 'bracket', profile: P }, at: 'x1.top@400' }] },
    'frames.fit',
    /^item k: at: x1: "x1\.top@400" is past the end of x1 \(profile-2020-misumi-hfs5 x 300\): it is 300 mm long, so a distance is from 0/,
  ],
  [
    'a generated frame with no room inside',
    { frame: { ...BOX, inside: undefined, outside: [30, 30, 30] } },
    'frames.fit',
    /^frame: .*leaves no room inside/,
  ],
  [
    'a join of two beams onto a face the second has not',
    { items: [X, beam('y1', [0, 0, 0])], joins: [{ kind: 'blind', a: 'y1.a', b: 'x1.nowhere@100' }] },
    'frames.name',
    /^join 1: profile-2020-misumi-hfs5 x 300 has no "nowhere@100"/,
  ],
  [
    'a bracket screwed with a thread nobody makes',
    { items: [X, { id: 'k', fitting: { kind: 'bracket', profile: P, thread: 'M99' }, at: 'x1.top@100' }] },
    'frames.input',
    /^item k: thread is a thread as written, .*"M99"/,
  ],
  [
    'an end cap with an option it does not take',
    { items: [X, { id: 'k', fitting: { kind: 'end-cap', profile: P, nonsense: 3 }, at: 'x1.a' }] },
    'frames.input',
    /^item k: no option "nonsense"/,
  ],
  [
    'a rail there is none of',
    { items: [X], guides: [{ id: 'g1', kind: 'rail', on: 'x1.top', rail: 'rail-nobody', length: 200 }] },
    'frames.input',
    /^guide g1: rail is a rail's rule set or its name: .*"rail-nobody"/,
  ],
  [
    'a panel too thick for its clips',
    {
      frame: BOX,
      items: [{ id: 'p', panel: { sheet: 'acrylic', thickness: 90, bay: ['x1', 'z2', 'x3', 'z1'], out: [0, -1, 0] } }],
    },
    'frames.input',
    /^item p: sheet is the panel's thickness .*\(got 90\)/,
  ],
  [
    'a screw there is none of',
    { items: [X], fasten: [{ screw: 'M7 cap', through: ['x1'], into: 'x1', at: ['x1.a'] }] },
    'fixings.name',
    /^fasten 1: .*no thread "M7"/,
  ],
  [
    'a slot nut of a thread the slot has none of',
    {
      items: [X, beam('y1', [0, 0, 50])],
      fasten: [{ screw: 'M8 cap', through: ['y1'], into: 'x1.top', at: ['x1.top@100'] }],
    },
    'frames.fit',
    /^fasten 1: no M8 nut is made for/,
  ],
  [
    'a magnet whose pull nobody states',
    {
      items: [X, beam('y1', [0, 0, 50])],
      fits: [{ a: 'x1', b: 'y1', fastener: { magnet: 'disc magnet 7x3', count: 1 } }],
    },
    'fixings.pull',
    /^fit x1 \/ y1: .*no seller's pull/,
  ],
];

test("cad check --json gives a refusal @rulecad/fixings or @rulecad/frames made that package's code, in cad's words", () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
    for (const [what, a, code, words] of CASES) {
      write(ws, 'projects/frame/assemblies/a.json', { title: 'A', kind: 'fit', items: [], ...a });
      const r = cad.run('check', 'frame/a', '--json'),
        e = r.json?.error;
      assert.equal(r.status, 1, `${what}: ${r.out}`);
      assert.equal(e?.code, code, `${what}: ${e?.message}`);
      assert.match(e.message, words, what);
    }
  } finally {
    done();
  }
});

test('passOn keeps the code, the field and the value; an error with no code is refused in the same words with none', () => {
  const caught = (e) => {
    try {
      passOn(e, `item x1: ${reason(e, 'beamModel')}`);
    } catch (again) {
      return again;
    }
    assert.fail('expected a refusal');
  };
  const first = Object.assign(new Error('beamModel: length is above 0 (got -1)'), {
    code: 'frames.input',
    field: 'length',
    got: -1,
  });
  const again = caught(first);
  assert.equal(again.message, 'item x1: length is above 0 (got -1)');
  assert.deepEqual([again.code, again.field, again.got, again.cause], ['frames.input', 'length', -1, first]);
  // (an expression cad could not read, met inside the call: the item it was in is still named)
  const plain = new Error('"w * " is not an expression'),
    named = caught(plain);
  assert.equal(named.message, 'item x1: "w * " is not an expression');
  assert.deepEqual([named.code, named.cause], [undefined, plain]);
});
