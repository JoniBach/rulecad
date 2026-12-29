// A refusal cad passes on from @rulecad/fixings or @rulecad/frames keeps its code (issue #482). cad says it again
// under the item, the join or the guide it was asked for. It used to do that with a regular expression over the words
// and a new error with no code, so `cad check --json` answered `cad.refused` whatever was wrong. Now the code is the
// refusing package's, listed on the page of finding codes, and the words are the ones cad always said. A design that
// calls gears, shapes, variables, motors or pcb is answered in the same way (issue #1002): it was `design.run`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { object, workspace, write } from './helpers.mjs';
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
    'a place that is no expression',
    { items: [beam('x1', ['1 +', 0, 0])] },
    'var.expression',
    /^item x1: at\[0\]: ends too soon/,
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

test("cad check --json gives a refusal fixings, frames or variables made that package's code, in cad's words", () => {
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

// A design that calls `call`, from `from`, in its main
const calling = (from, call) =>
  `import { slab } from '@rulecad/shapes'\n` +
  `import * as kit from '${from}'\nexport function main (v) { ${call}; return slab({ width: v.w, height: 5, depth: 5 }) }\n`;

// what a design is refused for, the design, the code and the words of the answer
const DESIGNS = [
  [
    'fixings, a thread nobody makes',
    calling('@rulecad/fixings', "kit.holeModel('M99', {})"),
    'fixings.name',
    /no thread "M99"/,
  ],
  [
    'gears, too few teeth',
    calling('@rulecad/gears', 'kit.gearModel({ module: 1, teeth: 4 })'),
    'gears.input',
    /gearModel: teeth is a whole number of 6 or more \(got 4\)/,
  ],
  [
    'gears, teeth undercut',
    calling('@rulecad/gears', 'kit.gearModel({ module: 1, teeth: 8 })'),
    'gears.fit',
    /gearModel: 8 teeth at 20° are undercut/,
  ],
  [
    'shapes, a size missing',
    calling('@rulecad/shapes', 'kit.slab({ width: 5 })'),
    'shapes.input',
    /slab: height is a size above 0 mm \(got undefined\)/,
  ],
  [
    'shapes, an option JSCAD refuses',
    calling('@rulecad/shapes', 'kit.teardropHole({ d: 3, length: 5, at: null })'),
    'shapes.input',
    /offset must be an array/,
  ],
  [
    'shapes, walls that meet',
    calling('@rulecad/shapes', 'kit.shell({ width: 9, height: 9, depth: 9, wall: 5, floor: 1 })'),
    'shapes.fit',
    /shell: walls 5 mm thick leave no room/,
  ],
  [
    'motors, a plate with no thickness',
    calling('@rulecad/motors', "kit.mountModel(kit.motorModel({ name: 'mine', rules: {} }), {})"),
    'motors.input',
    /motorModel: mine: type is stepper, dc, servo or brushless/,
  ],
  [
    'motors, not a motor',
    calling('@rulecad/motors', "kit.motor({ kind: 'gear' })"),
    'motors.kind',
    /motor: give a motor's model \(motorModel\) or its name in the catalogue, not/,
  ],
  [
    'variables, an expression a design works out itself',
    calling('@rulecad/variables', "kit.evaluate('w +', () => 1)"),
    'var.expression',
    /ends too soon/,
  ],
  [
    'variables, an expression with brackets inside it',
    calling('@rulecad/variables', "kit.evaluate('2 * (w + 2', () => 1)"),
    'var.expression',
    /missing \)/,
  ],
];

// A board's design is handed pcb as v.pcb. What it is refused for, the board's holes and parts (on the design's third
// line), the code, the words, and the line, where it is the design's own call that is refused
const board = (more) =>
  `export function main (v) {\n  const at = { center: { x: 0, y: 0 }, width: v.w, height: 20, traces: [], silk: [], parts: [] }\n  return { ...at, ${more} }\n}\n`;
const BOARDS = [
  [
    'pcb, a fit there is none of',
    board("holes: [v.pcb.mountHole('M2', 0, 0, { fit: 'snug' })]"),
    'pcb.input',
    /fit is .*\(got "snug"\)/,
    3,
  ],
  [
    'pcb, a figure that is a word',
    board("parts: [v.pcb.mx('K1', 0, 0, { pcb_pin1_x: 'left' })]"),
    'pcb.input',
    /mx K1: m\.pcb_pin1_x is a number \(got "left"\)/,
    3,
  ],
  [
    'pcb, a place that is a word, refused as the board is built',
    board("holes: [{ x: 'left', y: 0, d: 2 }]"),
    'pcb.input',
    /the board's hole 1: x is "left", and it must be a number, in mm/,
  ],
];

test("cad check --json gives a design's refusal its package's own code, gears, shapes, motors and pcb as fixings", () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/home/project.json', { name: 'home', material: 'PLA', objects: ['part'] });
    const w = { value: 20, unit: 'mm', rule: 'width' };
    const answers = (what, variables, js, code, words, more = { material: 'PLA' }) => {
      object(ws, 'home/part', { title: 'Part', variables, ...more }, js);
      const r = cad.run('check', 'home/part', '--json'),
        e = r.json?.error;
      assert.equal(r.status, 1, `${what}: ${r.out}`);
      assert.equal(e?.code, code, `${what}: ${e?.message}`);
      assert.match(e.message, words, what);
      return e;
    };
    // (the call is on the design's third line, and the answer says so)
    for (const [what, js, code, words] of DESIGNS) assert.equal(answers(what, { w }, js, code, words).line, 3, what);
    const made = { engine: 'pcb', role: 'board', uses: ['jlcpcb'], parts: { board: { label: 'PCB' } } };
    for (const [what, js, code, words, line] of BOARDS)
      assert.equal(answers(what, { w }, js, code, words, made).line, line, what);
    // a variable refused before the design runs (it was `var`, which says only that the variables gave an error)
    const fit = { value: 'loose', choice: ['press', 'slip'], rule: 'fit' };
    const e = answers(
      'a choice there is none of',
      { w, fit },
      DESIGNS[0][1],
      'var.choice',
      /fit is one of press, slip/,
    );
    assert.equal(e.path, 'variables.fit.value');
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
  // (one of cad's own with no code yet, met inside the call: the item it was in is still named)
  const plain = new Error('"w * " is not an expression'),
    named = caught(plain);
  assert.equal(named.message, 'item x1: "w * " is not an expression');
  assert.deepEqual([named.code, named.cause], [undefined, plain]);
});
