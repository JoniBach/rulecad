// Malformed assemblies, problems and units (issue #523): an assembly or a problem is read against its schema before
// anything is built from it, so a small mistake is refused naming its file and field, never as a JavaScript error
// (TypeError) naming neither; ids are each used once; an expression that fails names the field it was read from; a
// count or a number of steps under 1 is refused; and a length in another unit than mm is refused, saying it in mm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { workspace, object, write, BOX } from './helpers.mjs';
import { schemaFindings, unitFindings, validate, schema } from '../lib/schema.mjs';
import { duplicateIds } from '../lib/assembly.mjs';

const v = (rule) => ({ value: 10, unit: 'mm', rule });
const block = (ws) =>
  object(
    ws,
    'demo/block',
    {
      variables: { w: v('Width'), d: v('Depth'), h: v('Height') },
      anchors: { top: { at: [0, 0, 'h'], axis: [0, 0, 1] }, bottom: { at: [0, 0, 0], axis: [0, 0, 1] } },
    },
    BOX,
  );
// Two blocks, the top one on a slide joint over the base, and `more` laid over the assembly
const pair = (more = {}) => ({
  title: 'Pair',
  kind: 'fit',
  items: [
    { id: 'base', object: 'block' },
    { id: 'top', object: 'block' },
  ],
  joints: [{ id: 'j', type: 'prismatic', parent: 'base.top', child: 'top.bottom', min: 0, max: 5, value: 0 }],
  ...more,
});
const put = (ws, a) => write(ws, 'projects/demo/assemblies/pair.json', a);
const FILE = 'projects/demo/assemblies/pair.json';
// FILE as a pattern that takes either folder separator (Windows prints backslashes)
const FILE_RE = 'projects.demo.assemblies.pair\\.json';
// No run may end in a JavaScript error: the words Node gives one
const NO_TYPE_ERROR = (out) =>
  assert.doesNotMatch(out, /is not a function|is not iterable|Cannot read propert|Invalid array length/);

test('a malformed assembly is refused by cad check with its file and field, never a TypeError', () => {
  const { ws, cad, done } = workspace();
  try {
    block(ws);
    // (the assembly made right checks clean first: each case below is it wrong in one way)
    put(ws, pair());
    assert.ok(cad.findings('check', 'demo/pair', '--json').every((x) => x.level !== 'fail'));
    const cases = [
      ['fasten as one screw, not a list', { fasten: { screw: 'M3 cap', into: 'base' } }, 'fasten'],
      ['fasten with an empty entry', { fasten: [null] }, 'fasten[0]'],
      ['joints as an object', { joints: { j: { type: 'prismatic' } } }, 'joints'],
      [
        'a repeat of no copies',
        { items: [{ id: 'base', object: 'block', repeat: { x: { count: 0, step: 12 } } }], joints: [] },
        'items[0].repeat.x.count',
      ],
    ];
    for (const [what, more, at] of cases) {
      put(ws, pair(more));
      const r = cad.run('check', 'demo/pair', '--json');
      assert.equal(r.status, 1, `${what}: ${r.out}`);
      NO_TYPE_ERROR(r.out);
      const fails = r.json.findings.filter((x) => x.level === 'fail');
      assert.ok(
        fails.some((x) => x.code === 'schema' && x.refs.file.replaceAll('\\', '/') === FILE && x.refs.path === at),
        `${what}: a schema fail at ${at}, got ${JSON.stringify(fails)}`,
      );
    }
    // Another command than check is refused by the build, with the same file and field
    put(ws, pair({ joints: { j: { type: 'prismatic' } } }));
    const out = cad.refused(new RegExp(`${FILE_RE} is not in the form an assembly file takes`), 'preview', 'demo/pair');
    assert.match(out, /\n {2}joints: should be array, not object\n/);
    NO_TYPE_ERROR(out);
    // and with --set, which reads the items before the build does
    put(ws, pair({ items: { base: { object: 'block' } }, joints: [] }));
    const set = cad.refused(
      new RegExp(`${FILE_RE} is not in the form an assembly file takes`),
      'preview',
      'demo/pair',
      '--set',
      'base.w=5',
    );
    assert.match(set, /\n {2}items: should be array, not object\n/);
    NO_TYPE_ERROR(set);
  } finally {
    done();
  }
});

test('a generated frame: a misspelt or out-of-range frame.join, frame.printed or frame.shelves is refused', () => {
  const frame = (f) => ({ title: 'F', kind: 'fit', frame: { kind: 'box', inside: [100, 100, 100], ...f } });
  const at = (a) => validate(a, schema('assembly')).map((x) => x.path);
  assert.ok(at(frame({ join: 5 })).includes('frame.join'));
  assert.ok(at(frame({ printed: 7 })).includes('frame.printed'));
  assert.ok(at(frame({ printed: { material: 'pla', infil: 0.4 } })).includes('frame.printed.infil'));
  assert.ok(at(frame({ shelves: -3 })).includes('frame.shelves'));
  // and cad set holds the edit to the same schema: frame.join a number is refused, the file left as it was
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/demo/project.json', { name: 'demo', objects: [] });
    put(ws, frame({ profile: '2020' }));
    const before = fs.readFileSync(`${ws}/${FILE}`, 'utf8');
    const out = cad.refused('frame.join', 'set', 'demo/pair', 'frame.join=5');
    assert.match(out, /frame\.join/);
    NO_TYPE_ERROR(out);
    assert.equal(fs.readFileSync(`${ws}/${FILE}`, 'utf8'), before);
  } finally {
    done();
  }
});

test('duplicate item, joint and wire ids are refused, naming both entries', () => {
  const { ws, cad, done } = workspace();
  try {
    block(ws);
    put(
      ws,
      pair({
        joints: [
          { id: 'j', type: 'prismatic', parent: 'base.top', child: 'top.bottom', min: 0, max: 5 },
          { id: 'j', type: 'prismatic', parent: 'top.top', child: 'lid.bottom', min: 0, max: 5 },
        ],
        items: [
          { id: 'base', object: 'block' },
          { id: 'top', object: 'block' },
          { id: 'lid', object: 'block' },
        ],
      }),
    );
    const found = cad.findings('check', 'demo/pair', '--json').filter((x) => x.level === 'fail');
    assert.deepEqual(
      found.map((x) => [x.code, x.text.replaceAll('\\', '/')]),
      [['assembly.ids', `${FILE}: joints[0] and joints[1] are both "j": give each its own id`]],
    );
    put(
      ws,
      pair({
        items: [
          { id: 'base', object: 'block' },
          { id: 'top', object: 'block' },
          { id: 'top', object: 'block', at: [0, 0, 40] },
        ],
      }),
    );
    const out = cad.refused(
      new RegExp(`${FILE_RE}: items\\[1\\] and items\\[2\\] are both "top"`),
      'check',
      'demo/pair',
    );
    NO_TYPE_ERROR(out);
    assert.match(cad.refused('items[1] and items[2] are both "top"', 'preview', 'demo/pair'), /give each its own id/);
  } finally {
    done();
  }
  const wires = duplicateIds({ wires: [{ id: 'a' }, { id: 'b' }, { id: 'a' }] }, 'w.json');
  assert.deepEqual(
    wires.map((x) => x.text),
    ['w.json: wires[0] and wires[2] are both "a": give each its own id'],
  );
});

test('an expression that fails names its field; a count or a sweep under 1 step is refused', () => {
  const { ws, cad, done } = workspace();
  try {
    block(ws);
    put(
      ws,
      pair({
        joints: [{ id: 'j', type: 'prismatic', parent: 'base.top', child: 'top.bottom', min: '0/0', max: 5 }],
      }),
    );
    assert.match(cad.refused('joint j: min', 'check', 'demo/pair'), /joint j: min: is not a finite number/);
    put(
      ws,
      pair({ items: [{ id: 'base', object: 'block', repeat: { x: { count: '1 - 1', step: 12 } } }], joints: [] }),
    );
    assert.match(
      cad.refused('repeat.x.count', 'check', 'demo/pair'),
      /item base: repeat\.x\.count comes to 0: give 1 or more/,
    );
    put(ws, pair());
    for (const steps of ['-3', '0', '2.5'])
      NO_TYPE_ERROR(cad.refused('--steps takes a whole number', 'check', 'demo/pair', '--sweep', '--steps', steps));
  } finally {
    done();
  }
});

test('a malformed problem is refused by name before it is read: cad optimise says the field', () => {
  const { ws, cad, done } = workspace();
  try {
    const problem = (more) => ({
      title: 'Beam',
      material: 'pla',
      thickness: 4,
      cell: 2,
      volume: 0.5,
      space: { at: [30, 0], size: [60, 20] },
      supports: [{ at: [4, 0], r: 3 }],
      loads: [{ at: [56, 0], r: 2, force: [0, -10], case: 'down' }],
      ...more,
    });
    write(ws, 'projects/opt/project.json', { name: 'opt', objects: [] });
    for (const [more, at] of [
      [{ space: 42 }, 'space'],
      [{ space: { at: [30, 0], sise: [60, 20] } }, 'space.sise'],
      [{ avoid: [{ through: 9, steps: -3 }] }, 'avoid[0]'],
    ]) {
      write(ws, 'projects/opt/problems/t.json', problem(more));
      // any separator between the folders: Windows writes backslashes
      const out = cad.refused(
        new RegExp(`projects.opt.problems.t\\.json: ${at.replace(/\W/g, '.')}`),
        'optimise',
        'opt/t',
      );
      NO_TYPE_ERROR(out);
    }
  } finally {
    done();
  }
});

test('units: a length in inches or centimetres is refused, saying it in mm; a near miss of a unit warns', () => {
  const found = (unit, value = 10) =>
    unitFindings({ variables: { lip: { value, unit, rule: 'r' } } }, 'o.json').map((x) => [x.level, x.text]);
  assert.deepEqual(found('mm'), []);
  assert.deepEqual(found('keys'), [], 'a count with a word for what it counts passes');
  assert.match(
    found('in')[0][1],
    /"in" is not a unit rulecad draws in.*10 in is 254 mm: write "value": 254, "unit": "mm"/,
  );
  assert.equal(found('in')[0][0], 'fail');
  assert.match(found('cm', 2.5)[0][1], /2\.5 cm is 25 mm/);
  assert.match(found('inch', 'w * 2')[0][1], /multiply the value by 25\.4 and write "unit": "mm"/);
  assert.deepEqual(
    found('mmm').map(([l]) => l),
    ['warn'],
  );
  assert.match(found('mmm')[0][1], /did you mean "mm"\?/);
  // in a design: cad check refuses the inch and warns of the slip, each naming its variable
  const { ws, cad, done } = workspace();
  try {
    const box = (lip) =>
      object(
        ws,
        'demo/box',
        { variables: { w: v('Width'), d: v('Depth'), h: v('Height'), lip: { value: 10, unit: lip, rule: 'Its lip' } } },
        BOX,
      );
    box('in');
    const out = cad.refused('variables.lip.unit', 'check', 'demo/box');
    assert.match(out, /10 in is 254 mm/);
    // cad set holds a new variable to the same: a length in inches is refused, nothing written
    box('mm');
    const before = fs.readFileSync(`${ws}/projects/demo/objects/box.json`, 'utf8');
    assert.match(
      cad.refused('variables.rim.unit', 'set', 'demo/box', 'rim=2', '--new', '--unit', 'in', '--rule', 'A rim'),
      /2 in is 50\.8 mm/,
    );
    assert.equal(fs.readFileSync(`${ws}/projects/demo/objects/box.json`, 'utf8'), before);
    box('mmm');
    const warned = cad.findings('check', 'demo/box', '--json').filter((x) => x.code === 'units');
    assert.deepEqual(
      warned.map((x) => [x.level, x.refs.path]),
      [['warn', 'variables.lip.unit']],
    );
  } finally {
    done();
  }
});

// Every key the readers take is one the schema allows: the loop's (assembly.mjs) and a motor item's (motors.mjs), read
// from their source, so a key added to a reader without the schema fails here (the README's loop tolerance and motor
// deflection were refused by the schema: issue #523)
test('every key the loop and motor readers take is in the assembly schema', () => {
  const src = (f) => fs.readFileSync(new URL(`../lib/${f}`, import.meta.url), 'utf8');
  const defs = schema('assembly').$defs;
  const loopReader = /const loops = \(a\.loops \|\| \[\]\)\.map\(\(l, i\) => \(\{([\s\S]*?)\}\)\);/.exec(
    src('assembly.mjs'),
  );
  assert.ok(loopReader, 'the loop reader in assembly.mjs');
  const loopKeys = [...new Set([...loopReader[1].matchAll(/\bl\.(\w+)/g)].map((m) => m[1]))];
  assert.ok(loopKeys.includes('tolerance'));
  assert.deepEqual(
    loopKeys.filter((k) => !defs.loop.properties[k]),
    [],
  );
  // (a motor drive's spec is its item's "motor"; in motorDrives, `spec` alone is the driven joint, with min and max)
  const motorKeys = [
    ...new Set([...src('motors.mjs').matchAll(/\bd\.spec\.(\w+)|\bspec\.(\w+)/g)].map((m) => m[1] || m[2])),
  ].filter((k) => !['min', 'max'].includes(k));
  assert.ok(motorKeys.includes('deflection'));
  assert.deepEqual(
    motorKeys.filter((k) => !defs.item.properties.motor.properties[k]),
    [],
  );
  // a set screw is written with into alone, as fasten.mjs asks
  assert.deepEqual(
    schemaFindings(
      { title: 'S', kind: 'fit', items: [{ id: 'hub', object: 'hub' }], fasten: [{ screw: 'M3x4 set', into: 'hub' }] },
      'assembly',
      'a.json',
    ),
    [],
  );
});
