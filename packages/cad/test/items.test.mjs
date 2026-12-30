// What an item kind and a joint type mean is said in one table each (lib/items.mjs ITEMS; @rulecad/model-link's
// JOINTS), and buildAssembly and motionData read them (Hardening 6.9, #474). These tests hold motionData to copying
// every field a link's joint has, the item table to the kinds and copies buildAssembly has always had, a joint type
// added to model-link's table to flowing through cad's assemblies with no other edit, and an assembly's joint type
// to naming a type only by the table's own entries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CAD, BIN, BOX, workspace, object, write, runNode } from './helpers.mjs';

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

test("motionData copies every field a link's joint has, and none that cad keeps to itself", async () => {
  const { motionData } = await import(new URL('./lib/assembly.mjs', CAD).href);
  // the link's joint, as @rulecad/model-link's field table has it (a sibling package: the table, not a copy of it)
  const { motionNode } = await import(new URL('../model-link/fields-machine.mjs', CAD).href);
  const linkFields = Object.keys(motionNode.fields.joints.of.fields).map((k) => k.replace(/\?$/, ''));
  // a joint built with every field cad gives one: the link's, then cad's own (at: placed by an address; brake; slide:
  // how its motor drives it)
  const joint = {
    id: 'j',
    type: 'path',
    parent: -1,
    child: 0,
    a: I,
    b: I,
    dofs: [[0, 10, 0.1234567891]],
    label: 'Lift',
    follow: ['k', 2, 0],
    path: [
      [0, 0, 0],
      [0, 0, 10.0000001234],
    ],
    cone: 0,
    step: 1.8,
    at: true,
    brake: { torque: 1 },
    slide: { mmPerTurn: 8 },
  };
  const s = { motion: { items: [['a']], joints: [joint], poses: {} }, fits: [], parts: [] };
  const out = motionData(s).motion.joints[0];
  assert.deepEqual(Object.keys(out), linkFields);
  assert.deepEqual(out, {
    id: 'j',
    type: 'path',
    parent: -1,
    child: 0,
    a: I,
    b: I,
    dofs: [[0, 10, 0.123457]],
    label: 'Lift',
    follow: ['k', 2, 0],
    path: [
      [0, 0, 0],
      [0, 0, 10],
    ],
    cone: 0, // (a cone of 0 is a cone: given, not left out)
    step: 1.8,
  });
  // a field not given stays out of the link, as it always has
  const bare = motionData({ ...s, motion: { ...s.motion, joints: [{ ...joint, label: '', cone: null, step: 0 }] } });
  assert.deepEqual(Object.keys(bare.motion.joints[0]), [
    'id',
    'type',
    'parent',
    'child',
    'a',
    'b',
    'dofs',
    'follow',
    'path',
  ]);
});

test('the item table: the kinds an item gives, the refusal that names them, and the fields each carries on', async () => {
  const { ITEMS, OBJECT_CARRIES, ITEM_CARRIES, carried, kindsOf, oneKind, builderOf, GUIDE_ITEM } = await import(
    new URL('./lib/items.mjs', CAD).href
  );
  assert.deepEqual(Object.keys(ITEMS), ['object', 'assembly', 'motor', 'bought', 'beam', 'fitting', 'panel']);
  assert.equal(
    oneKind('x'),
    'item x: give one of "object", "assembly", "motor", "bought", "beam", "fitting" or "panel"',
  );
  assert.deepEqual(kindsOf({ id: 'x', beam: '2020', object: 'plate' }), ['object', 'beam']);
  assert.deepEqual(kindsOf({ id: 'x', constructor: 'a', toString: 'b' }), []); // (only the table's own kinds)
  // an object or an assembly is built from its file by buildAssembly; every other kind by its entry; a guide's part
  // (a bought rail it draws) as the guide draws it
  assert.equal(builderOf({ object: 'plate' }), null);
  assert.equal(builderOf({ assembly: 'arm' }), null);
  for (const kind of ['motor', 'bought', 'beam', 'fitting', 'panel'])
    assert.equal(builderOf({ [kind]: 'x' }), ITEMS[kind], kind);
  assert.equal(builderOf({ bought: 'mgn12', _guide: { part: 'rail' } }), GUIDE_ITEM);
  assert.equal(builderOf({ object: 'plate', _guide: { part: 'rail' } }), GUIDE_ITEM);
  // a motor, beam, fitting or panel is built as its kind even with a stray _guide (the file's form does not list the
  // field, but a key it does not list does not stop a build): only a guide's own bought parts are the guide's to draw
  for (const kind of ['motor', 'beam', 'fitting', 'panel'])
    assert.equal(builderOf({ [kind]: 'x', _guide: { part: 'rail' } }), ITEMS[kind], `${kind} with _guide`);
  // the copies: what was made with what (set, variant), and what it is, where set
  assert.deepEqual(OBJECT_CARRIES, ['set', 'variant', 'bought', 'motor', 'beam', 'fitting', 'panel']);
  assert.deepEqual(ITEM_CARRIES, ['beam']);
  const src = {
    key: 'k',
    objName: 'beam:2020',
    set: { w: 1 },
    variant: '',
    beam: { L: 300 },
    bought: { part: 'beam' },
  };
  assert.deepEqual(carried(src, OBJECT_CARRIES), { set: { w: 1 }, bought: { part: 'beam' }, beam: { L: 300 } });
  assert.deepEqual(carried(src, ITEM_CARRIES), { beam: { L: 300 } });
});

test("a joint type added to model-link's table flows through an assembly with no other edit; a name off the table's prototype is no type", () => {
  const { ws, done } = workspace();
  try {
    const vars = {
      w: { value: 40, unit: 'mm', rule: 'Width' },
      d: { value: 20, unit: 'mm', rule: 'Depth' },
      h: { value: 2, unit: 'mm', rule: 'Height' },
    };
    object(ws, 'demo/base', { variables: vars, anchors: { top: { at: [0, 0, 'h'] } } }, BOX);
    object(ws, 'demo/nut', { variables: vars, anchors: { bottom: { at: [0, 0, 0] } } }, BOX);
    const assembly = (type) =>
      write(ws, 'projects/demo/assemblies/screw.json', {
        title: 'Screw',
        kind: 'fit',
        items: [
          { id: 'base', object: 'base' },
          { id: 'nut', object: 'nut' },
        ],
        joints: [{ id: 'lift', type, parent: 'base.top', child: 'nut.bottom', min: 0, max: 720, value: 360 }],
        poses: { half: { lift: 180 } },
      });
    const lib = pathToFileURL(path.join(path.dirname(BIN), '../lib/assembly.mjs')).href;
    const run = (type) => {
      assembly(type);
      return JSON.parse(
        runNode(
          `an assembly whose joint is a ${JSON.stringify(type)}`,
          [
            '--input-type=module',
            '-e',
            `
      import { JOINTS, placeItems, jointValues } from '@rulecad/model-link';
      import { buildAssembly, motionData } from ${JSON.stringify(lib)};
      // a screw: turns and rises together, 2 mm a turn, one value (an angle)
      JOINTS.screw = {
        dofs: ['angle'],
        matrix: (j, [a]) => {
          const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180);
          return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, (a / 360) * 2];
        },
      };
      try {
        const s = await buildAssembly('demo/screw');
        const m = motionData(s).motion, at = (v) => placeItems(m, jointValues(m, v))[1].filter((_, i) => i % 4 === 3);
        console.log(JSON.stringify({ joint: m.joints[0], turn: at({ lift: 360 }), half: at('half') }));
      } catch (e) {
        console.log(JSON.stringify({ refused: e.message }));
      }`,
          ],
          { cwd: ws, encoding: 'utf8' },
        ),
      );
    };
    const screw = run('screw');
    assert.ok(screw.joint, JSON.stringify(screw));
    assert.equal(screw.joint.type, 'screw');
    assert.deepEqual(screw.joint.dofs, [[0, 720, 360]]); // an angle: its range as given
    const r = (v) => v.map((x) => Math.round(x * 1e6) / 1e6);
    assert.deepEqual(r(screw.turn), [0, 0, 4]); // a turn up: 2 mm, on the base's 2 mm top
    assert.deepEqual(r(screw.half), [0, 0, 3]);
    // an assembly's type is read as a link's is: by the table's own entries, never a name every object answers to
    for (const type of ['__proto__', 'constructor', 'toString', 'hasOwnProperty'])
      assert.match(
        run(type).refused ?? '',
        // (the file's form refuses it first: its joint types are the table's, the screw with them)
        new RegExp(`type.* one of .*"?ball"?, "?path"?, "?screw"? \\(got "${type}"\\)`),
        type,
      );
    // and a type given as a list of one name is no type either (a plain lookup reads ["revolute"] as "revolute")
    assert.match(run(['revolute']).refused ?? '', /type.* one of .*\(got \["revolute"\]\)/);
  } finally {
    done();
  }
});

test("the assembly file's schema lists model-link's joint types, the one table of them", () => {
  const file = JSON.parse(fs.readFileSync(new URL('./schemas/assembly.schema.json', CAD), 'utf8'));
  assert.deepEqual(file.$defs.joint.properties.type.enum, [
    'fixed',
    'revolute',
    'prismatic',
    'cylindrical',
    'ball',
    'path',
  ]);
  return import('@rulecad/model-link').then(({ JOINTS }) =>
    assert.deepEqual(file.$defs.joint.properties.type.enum, Object.keys(JOINTS)),
  );
});

// What a file may hold is said twice: by the code that builds each thing, which refuses a field it has not and lists
// those it takes, and by the file's schema, which cad check reads first. A field in the one and not the other is either
// written by cad and then refused (a belt clamp's carriageDepth, issue #1147) or listed and never read. So each builder
// is given a field it cannot have, and the list in its refusal is held to the schema, both ways: a field added to a
// builder tomorrow fails here until the schema says what it means. Left out are the objects whose code reads the fields
// it knows and refuses no other, so that no list of theirs can be read here: a motor, a repeat, a fit, a fasten, a joint,
// a load, the task, the gait and the like. (A frame's heaters are of that kind too, and are held by what is read of one.)

// what a builder says it takes, from its refusal of the field zzz, which nothing has: "it takes load (N) and limit (mm)"
const takes = (what, build) => {
  let said = 'it took the field';
  try {
    build();
  } catch (e) {
    said = e.message;
  }
  const list = /\btakes ([\w$]+(?: \([^()]*\))?(?:(?:, | and )[\w$]+(?: \([^()]*\))?)*)/.exec(said);
  assert.ok(/zzz/.test(said) && list, `${what} refuses a field it has not and lists those it takes: ${said}`);
  return list[1].replace(/ \([^()]*\)/g, '').split(/, | and /);
};
// what a kind of fitting takes beside its kind (and its part and pose, read before its own model is given the rest)
const fittingTakes = (kind, fittingModel, context) =>
  takes(`fitting ${kind}`, () =>
    fittingModel(
      {
        kind,
        ...(NO_PROFILE.includes(kind) ? {} : { profile: PROFILE }),
        ...(kind === 'device-mount' ? { device: 'supply-24v' } : {}),
        zzz: 1,
      },
      context,
    ),
  );
const PROFILE = '2020-misumi-hfs5',
  NO_PROFILE = ['handle', 'gasket-strip', 'belt-clamp'],
  // whole rule sets, which a program hands a model and a file only ever names (profiles, a printer, thread sets)
  PROGRAMS = ['given', 'printer', 'sets'];

test('every field a builder of an assembly takes is in its schema, and every field in the schema is one a builder takes', async () => {
  const lib = (f) => import(new URL(`./lib/${f}`, CAD).href);
  const [{ schema }, { FITTING_KINDS, fittingModel }, { beamOf, framesContext }, { frameOptions }, { FRAME_KINDS }] =
    await Promise.all(
      ['schema.mjs', 'fittings.mjs', 'beams.mjs', 'framecheck.mjs'].map(lib).concat(import('@rulecad/frames')),
    );
  const [{ expandJoins }, { expandGuides }, { expandPanels }, { expandServices }, { pinOfFit }, { magnetOfFit }] =
    await Promise.all(['joins.mjs', 'guides.mjs', 'panels.mjs', 'services.mjs', 'pins.mjs', 'magnets.mjs'].map(lib));
  const [{ frameModel, OPS }, { cutToleranceOf }, { frameHeatChecks }, { sizeOption }] = await Promise.all([
    import('@rulecad/frames'),
    ...['framebuild.mjs', 'frameheat.mjs', 'framesize.mjs'].map(lib),
  ]);
  const file = schema('assembly'),
    item = file.$defs.item.properties,
    guide = file.properties.guides.items.properties,
    frame = file.properties.frame.properties;
  const none = { zzz: 1 }, // (a field nothing has)
    num = Number,
    profile = PROFILE,
    beam = (id, from, to) => ({ id, beam: { profile }, from, to }),
    tee = [beam('x1', [0, 0, 0], [400, 0, 0]), beam('y1', [150, 0, 10], [150, 0, 210])],
    bay = [
      beam('x1', [0, 0, 0], [400, 0, 0]),
      beam('x2', [0, 0, 300], [400, 0, 300]),
      beam('z1', [10, 0, 10], [10, 0, 290]),
      beam('z2', [390, 0, 10], [390, 0, 290]),
    ],
    sheet = { sheet: 'acrylic', thickness: 3, bay: ['x1', 'z2', 'x2', 'z1'], out: [0, -1, 0] },
    box = (more) => frameModel('box', { inside: [300, 300, 300], profile, join: 'blind', ...more });
  // a built assembly with these options of a frame, and no beams; the heat's check says its refusals as findings
  const asked = (options) => ({ a: { frame: options }, num, objects: [], parts: [], items: [] }),
    heat = (h) =>
      frameHeatChecks(asked({ heat: h }), (level, text) => {
        if (level === 'fail') throw new Error(text);
      });
  // (a heater's stray field is not refused, so each field read of one is written down as it is read)
  const heaterReads = [];
  heat({
    heaters: [
      new Proxy(
        { at: [0, 0, 0], temperature: 60, reach: 40 },
        {
          get: (x, k) => {
            if (typeof k === 'string') heaterReads.push(k);
            return x[k];
          },
        },
      ),
    ],
  });
  /** @type {[string, Record<string, any>, string[], string[]][]} what, the schema's fields, those taken, those known of beside */
  const held = [
    [
      'fitting',
      item.fitting.properties,
      FITTING_KINDS.flatMap((kind) => fittingTakes(kind, fittingModel, framesContext())),
      ['kind', 'profile', 'part', 'pose'], // (read before the kind's own model is given the rest)
    ],
    [
      'join',
      file.$defs.join.properties,
      takes('join', () =>
        expandJoins({ items: tee, joins: [{ kind: 'blind', a: 'y1.a', b: 'x1.top@150', ...none }] }, num),
      ),
      [],
    ],
    [
      'guide',
      guide,
      guide.kind.enum.flatMap((kind) =>
        takes(`guide ${kind}`, () => expandGuides({ items: tee, guides: [{ kind, ...none }] }, num)),
      ),
      [],
    ],
    [
      'panel',
      item.panel.properties,
      takes('panel', () => expandPanels({ items: [...bay, { id: 'p', panel: { ...sheet, ...none } }] }, num)),
      [],
    ],
    [
      'door',
      item.panel.properties.door.properties,
      takes('door', () =>
        expandPanels({ items: [...bay, { id: 'p', panel: { ...sheet, door: { hinge: 'z1', ...none } } }] }, num),
      ),
      [],
    ],
    [
      'mount',
      item.mount.properties,
      takes('mount', () =>
        expandServices(
          { items: [...tee, { id: 'psu', bought: 'supply-24v', mount: { on: 'x1.top@90', ...none } }] },
          num,
        ),
      ),
      [],
    ],
    [
      'run of a wire',
      file.properties.wires.items.properties.via.items.anyOf[1].properties,
      takes('run', () =>
        expandServices(
          { items: tee, wires: [{ from: 'x1.a', to: 'x1.b', via: [{ along: 'x1.top', from: 1, to: 9, ...none }] }] },
          num,
        ),
      ),
      [],
    ],
    [
      'beam',
      item.beam.properties,
      takes('beam', () => beamOf({ id: 'x1', beam: { profile, length: 100, ...none } }, num)),
      [],
    ],
    [
      'printed beam',
      item.beam.properties.printed.oneOf[1].properties,
      takes('printed beam', () => beamOf({ id: 'x1', beam: { profile, length: 100, printed: { ...none } } }, num)),
      [],
    ],
    ['beam op', file.$defs.beamOp.properties, Object.values(OPS).flatMap((o) => o.keys), ['op', 'at']],
    [
      'pins',
      file.$defs.pins.properties,
      takes('pins', () => pinOfFit({ a: 'a', b: 'b', fastener: { pin: 'snap pin 4x6', ...none } })),
      [],
    ],
    [
      'magnets',
      file.$defs.magnets.properties,
      takes('magnets', () => magnetOfFit({ a: 'a', b: 'b', fastener: { magnet: 'disc magnet 8x3', ...none } }, {})),
      [],
    ],
    [
      'frame',
      frame,
      [...takes('frame', () => frameOptions({ a: { frame: none } })), ...takes('generated frame', () => box(none))],
      ['kind'],
    ],
    [
      "generated frame's join",
      frame.join.oneOf[1].properties,
      takes("a frame's join", () => box({ join: { kind: 'blind', ...none } })),
      [],
    ],
    [
      "generated frame's castor feet",
      frame.feet.oneOf[1].properties,
      takes("a frame's feet", () => box({ feet: { kind: 'castor', ...none } })),
      ['kind'],
    ],
    [
      "generated frame's panels",
      frame.panels.properties,
      takes("a frame's panels", () => box({ panels: { sheet: 'acrylic', thickness: 3, ...none } })),
      [],
    ],
    [
      "a rods guide's endstop",
      guide.endstop.properties,
      takes('endstop', () =>
        expandGuides(
          {
            items: [beam('x1', [0, 0, 0], [0, 0, 200])],
            guides: [{ kind: 'rods', on: 'x1.top', from: 60, length: 101, endstop: { at: 'x1.front@84', ...none } }],
          },
          num,
        ),
      ),
      [],
    ],
    ['frame.rack', frame.rack.properties, takes('frame.rack', () => frameOptions(asked({ rack: none }))), []],
    ['frame.cut', frame.cut.properties, takes('frame.cut', () => cutToleranceOf(asked({ cut: none }))), []],
    ['frame.heat', frame.heat.properties, takes('frame.heat', () => heat(none)), []],
    ['a heater of frame.heat', frame.heat.properties.heaters.items.properties, heaterReads, []],
    [
      'frame.printed',
      frame.printed.oneOf[1].properties,
      takes('frame.printed', () => frameOptions(asked({ printed: { material: 'petg', ...none } }))),
      [],
    ],
    ['frame.size', frame.size.properties, takes('frame.size', () => sizeOption(asked({ size: none }))), []],
    [
      'frame.size.limits',
      frame.size.properties.limits.properties,
      takes('frame.size.limits', () => sizeOption(asked({ size: { limits: none } }))),
      [],
    ],
  ];
  assert.deepEqual(frame.kind.enum, Object.keys(FRAME_KINDS));
  assert.deepEqual([...item.fitting.properties.kind.enum].sort(), [...FITTING_KINDS].sort());
  assert.deepEqual(file.$defs.beamOp.properties.op.enum, Object.keys(OPS));
  const wrong = held.flatMap(([what, fields, taken, known]) => {
    const all = new Set([...taken, ...known]);
    return [
      ...[...all]
        .filter((k) => !Object.hasOwn(fields, k) && !PROGRAMS.includes(k))
        .map((k) => `${what}.${k}: taken, and not in the schema`),
      ...Object.keys(fields)
        .filter((k) => !all.has(k))
        .map((k) => `${what}.${k}: in the schema, and nothing takes it`),
    ];
  });
  assert.deepEqual(wrong, []);
  // and a name misspelt by a person is still refused, with the one meant
  const { validate } = await lib('schema.mjs');
  const spelt = (key, value) =>
    validate(
      { title: 'a', items: [{ id: 'c', fitting: { kind: 'belt-clamp', thread: 'M3', [key]: value } }] },
      file,
    ).map((x) => `${x.path}: ${x.message}`);
  assert.deepEqual(spelt('carriageDepth', 3.5), []);
  assert.deepEqual(spelt('cariageDepth', 3.5), [
    'items[0].fitting.cariageDepth: not allowed here (did you mean "carriageDepth"?)',
  ]);
  assert.match(spelt('carriageDepth', 0)[0], /should be more than 0/);
});

// A name in both lists is not enough: the file's schema must take a value in the form the fitting's model asks for (a drag
// chain end's holes were pairs to its model and plain numbers to the schema, so no file could hold one: found in review
// of issue #1147). So here is a whole example of every kind, with every field its model takes, held to both.
const WHOLE = {
  bracket: { brace: true },
  gusset: { shape: 'T', count: 2 },
  splice: { shape: 'splice', count: 2 },
  'panel-clip': { sheet: 3, grip: 12, load: 20 },
  'panel-corner': { sheet: 3, grip: 12, load: 20 },
  'slot-cover': { length: 80 },
  'panel-edge': { sheet: 3, length: 80 },
  'gasket-strip': { gap: 3, length: 80, squeeze: 0.25, material: 'petg' },
  hinge: { sheet: 3, pin: 'M3', screw: 'M4', load: 20, part: 'door' },
  handle: { sheet: 3, thread: 'M5', span: 90, load: 40 },
  latch: { sheet: 3, standoff: 4, edge: 8, load: 15 },
  'magnet-catch': { standoff: 8, edge: 8, magnet: [10, 2] },
  'end-cap': { end: 'b', thickness: 3 },
  foot: { end: 'b', thread: 'M4', load: 100 },
  'levelling-foot': { end: 'b', stud: 'M8', range: 15, load: 100, part: 'pad' },
  'castor-plate': { holes: [40, 40], thread: 'M6', top: 3, end: 'a', load: 100, part: 'plate' },
  'stacking-foot': { end: 'a', depth: 6, load: 100 },
  'device-mount': {
    device: 'supply-24v',
    variant: 'LRS-50-24',
    turn: 90,
    offset: 2,
    standoff: 5,
    screw: 'M3',
    deviceHead: 'cap',
    load: 40,
  },
  'fan-mount': { size: 60, depth: 15, side: -1, load: 10 },
  'drag-chain-end': {
    holes: [
      [-6, 0],
      [6, 0],
    ],
    screw: 'M3',
    flange: 2,
    load: 10,
  },
  'din-rail': { length: 60, load: 20 },
  'cable-clip': { cable: 6, width: 12, load: 5 },
  'tie-anchor': { tie: [4.8, 1.3], load: 20 },
  'spool-holder': { spool: { bore: 52, width: 65, mass: 1.2 }, width: 75, load: 20 },
  'rail-jig': { rail: 'rail-mgn12', length: 40, load: 20 },
  'wheel-plate': { profile: '2040-openbuilds', wheel: 'v-wheel-solid', wheels: 3, pitch: 60, load: 50 },
  slider: { mode: 'over', length: 40, load: 20 },
  'nut-carrier': { thread: 'M2', holds: 'nut', length: 12, count: 3, pitch: 20, load: 50 },
  'rod-holder': {
    end: 'a',
    rod: 'rod-8',
    bearing: 'lm8uu',
    spacing: 60,
    height: 35,
    screw: 't8-screw',
    leadNut: 't8-nut',
    support: 'bearing-608',
    load: 30,
  },
  'rod-carriage': {
    rod: 'rod-8',
    bearing: 'lm8uu',
    spacing: 60,
    height: 35,
    screw: 't8-screw',
    leadNut: 't8-nut',
    flag: { y: 35, z: 20 },
    load: 30,
  },
  'motor-plate': { motor: 'nema17', height: 35, coupler: { length: 25, D: 19 }, load: 30 },
  'endstop-mount': { switch: 'endstop-10t85', toward: -1, load: 5 },
  'belt-plate': {
    motor: 'nema17',
    pulley: 'pulley-gt2-20',
    belt: 'gt2-belt-6',
    across: 0,
    least: 15,
    lift: 2,
    tension: 20,
  },
  'belt-clamp': {
    belt: 'gt2-belt-6',
    carriageHoles: [
      [-10, -10],
      [10, -10],
      [-10, 10],
      [10, 10],
    ],
    carriageDepth: 3.5,
    thread: 'M3',
    width: 27,
    length: 34.7,
    rise: 12,
    tension: 20,
  },
  'belt-idler': {
    idler: 'idler-gt2-toothed-20',
    belt: 'gt2-belt-6',
    rise: 30,
    across: 0,
    stretch: 1,
    tension: 20,
  },
};
// what most kinds take and an example above need not say again
const COMMON = {
  profile: PROFILE,
  other: PROFILE,
  face: 'top',
  otherFace: 'top',
  shape: 'L',
  brace: false,
  load: 60,
  count: 2,
  thread: 'M4',
  head: 'button',
  nut: 'drop-in',
  material: 'pla',
};

test('a whole example of every printed fitting, with every field its model takes, is one its schema takes and its model builds', async () => {
  const lib = (f) => import(new URL(`./lib/${f}`, CAD).href);
  const [{ validate, schema }, { FITTING_KINDS, fittingModel }, { framesContext }] = await Promise.all(
    ['schema.mjs', 'fittings.mjs', 'beams.mjs'].map(lib),
  );
  assert.deepEqual(Object.keys(WHOLE).sort(), [...FITTING_KINDS].sort());
  const context = framesContext(),
    wrong = [];
  const problems = (fitting) =>
    validate({ title: 'a', items: [{ id: 'f', fitting }] }, schema('assembly')).map((x) => `${x.path}: ${x.message}`);
  for (const [kind, own] of Object.entries(WHOLE)) {
    const taken = fittingTakes(kind, fittingModel, context).filter((k) => k !== 'kind' && !PROGRAMS.includes(k)),
      common = NO_PROFILE.includes(kind) ? taken : ['profile', ...taken],
      fitting = { kind, ...Object.fromEntries(common.filter((k) => k in COMMON).map((k) => [k, COMMON[k]])), ...own };
    for (const k of taken) if (!(k in fitting)) wrong.push(`${kind}.${k}: its example does not give it`);
    wrong.push(...problems(fitting).map((x) => `${kind}: ${x}`));
    try {
      fittingModel(fitting, context);
    } catch (e) {
      wrong.push(`${kind}: ${e.message}`);
    }
  }
  assert.deepEqual(wrong, []);
  // the two forms of holes, and neither muddled with the other
  const holes = (v) => problems({ kind: 'drag-chain-end', profile: PROFILE, screw: 'M3', holes: v });
  assert.deepEqual([holes([40, 40]), holes([[0, 0]])], [[], []]);
  for (const v of [[], [40], [40, 40, 40], [[1, 2, 3]], [[1, 'a']], [40, [1, 2]], 'M3'])
    assert.ok(holes(v).length, `holes ${JSON.stringify(v)} is refused`);
});

test('no comparison in cad decides what a joint does by the name of its type', () => {
  // A joint's freedoms, its unit, whether it slides or turns, and its transform are read from model-link's JOINTS
  // through lib/joint-kinds.mjs. What may stay are requirements on a type a check names in its words (a wire runs
  // along a path joint) and the types cad writes into the joints it makes (guides, panels, framegen).
  const lib = new URL('./lib/', CAD);
  const found = [];
  for (const f of fs.readdirSync(lib).filter((x) => x.endsWith('.mjs'))) {
    const text = fs.readFileSync(new URL(f, lib), 'utf8');
    for (const line of text.split('\n'))
      if (/\.type\s*[!=]==?\s*'(fixed|revolute|prismatic|cylindrical|ball|path)'|\bDOFS\b/.test(line))
        found.push(`${f}: ${line.trim()}`);
  }
  assert.deepEqual(found, [
    "wires.mjs: if (typeof v === 'string' && !v.includes('.') && !joints.some((j) => j.id === v && j.type === 'path'))",
  ]);
});
