// One name, one meaning across the kit (#490). A name exported by more than one library meant different things: gears'
// printable took a width, flexures' a material and a model, topopt's rewrote densities; shapes' nutTrap was a lead-screw
// nut's pocket and fixings' a hex nut's slot; frames' beamModel a frame's beam and flexures' a shaped leaf. What one
// library taught misled in the next. Each such name in all but one library was renamed; the old names stay for one
// release as the same functions, marked deprecated. This test reads every library's entries and subpaths and holds
// each name exported by more than one of them to one of: the same meaning everywhere (SAME, with what it means), or an
// old name kept for one release (KEPT), which must be the very function its new name is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { smallPackages, entries } from './browser-promise.mjs';

// Names that mean one thing in every library that exports them, and what that is
const SAME = {
  printable: '(model, printer) to findings: how a part prints, in the kit one shape',
  inside: 'the shape first, then the point (pcb takes it as x, y): is the point inside the shape, true or false',
  bounds: 'the box round some points or polygons, as its lowest and highest corners { lo, hi }',
  triangles: 'a shape or model as a list of triangles in mm, three corners [x, y, z] each',
  signedArea: "a closed loop's area, anticlockwise above 0",
  check: "the package's own input to findings: what is wrong with it",
  refuse: 'throws a refusal with its code, the one helper',
  said: 'a value as a message shows it',
  DEFAULTS: "the package's defaults",
  status: "the package's status and what it covers",
  jsBackend: "fea's solver in JavaScript, passed on",
  snapPin: "flexures' snap pin, passed on by fixings",
  load: "the package's load step (issue #509): await load([names]) loads those rule sets, and what they name, before the calls that read them",
  isLoaded: 'whether the package has loaded a rule set, by its name',
  ruleSets: 'the names of the rule sets the package can load, read from its index (of one part, given its name)',
  snapPinModel: "flexures' snap pin's model, passed on by fixings",
  snapSocket: "flexures' snap pin's socket, passed on by fixings",
  codes: "the package's finding codes, each with its levels, its meaning and what to do (its ./codes entry)",
};

// Old names kept for one release, by library: the name each is now. Take them out in the release after.
const KEPT = {
  '@rulecad/topopt': { printable: 'printableDensities', bounds: 'regionBounds' },
  '@rulecad/shapes': {
    countersink: 'countersinkCut',
    nutPocket: 'nutPocketCut',
    nutTrap: 'nutTrapCut',
    beltClamp: 'beltComb',
    outline: 'rectOutline',
    size: 'planSize',
  },
  '@rulecad/flexures': { beamModel: 'shapedBeamModel' },
  '@rulecad/model-link': { mesh: 'mendMesh', frame: 'frameMatrix' },
  '@rulecad/motors/diagram': { curve: 'torqueCurve' },
  '@rulecad/pcb': { grid: 'keyGrid', mount: 'mountHole', bounds: 'outlineBox' },
  '@rulecad/printcheck': { shape: 'meshPieces' },
};

// Every entry of every library (pcb too, the board engine, whose names a design meets beside the others'), as
// { package, entry, names }
async function exported() {
  const out = [];
  for (const p of [...smallPackages(), 'pcb'])
    for (const { name } of entries(p)) {
      if (name.endsWith('/threads')) continue; // (fea's Node-only extra: its names are fea's own)
      const m = await import(name);
      out.push({ package: p, entry: name, module: m });
    }
  return out;
}

test('every old name kept for one release is the very function its new name is', async () => {
  const all = await exported();
  for (const [entry, names] of Object.entries(KEPT)) {
    const e = all.find((x) => x.entry === entry);
    assert.ok(e, `${entry} is not an entry of the kit`);
    for (const [old, now] of Object.entries(names)) {
      assert.equal(typeof e.module[now], typeof e.module[old], `${entry}: ${now} and ${old}`);
      assert.ok(e.module[now] !== undefined, `${entry} exports no ${now}`);
      assert.equal(e.module[old], e.module[now], `${entry}: ${old} is not ${now}`);
    }
  }
});

test('no two libraries export one name with different meanings', async () => {
  const all = await exported();
  const by = new Map();
  for (const e of all)
    for (const n of Object.keys(e.module)) {
      if (KEPT[e.entry]?.[n]) continue; // an old name, kept for one release
      if (!by.has(n)) by.set(n, new Set());
      by.get(n).add(e.package);
    }
  const clashing = [...by]
    .filter(([n, ps]) => ps.size > 1 && !(n in SAME))
    .map(([n, ps]) => `${n} (${[...ps].join(', ')})`);
  assert.deepEqual(
    clashing,
    [],
    'these names mean different things in different libraries: rename one, keeping the old name for one release ' +
      '(KEPT), or, where they mean one thing, say what in SAME',
  );
});

test('a name said to mean one thing is still exported by more than one library', async () => {
  const all = await exported();
  for (const n of Object.keys(SAME)) {
    const ps = new Set(all.filter((e) => n in e.module && !KEPT[e.entry]?.[n]).map((e) => e.package));
    assert.ok(ps.size > 1, `${n} is exported by ${[...ps].join(', ') || 'none'} alone: take it out of SAME`);
  }
});

// Words in SAME are only as good as what the functions do: the two that differed in what they give back (bounds gave
// { lo, hi }, a centre and a size, or one list of numbers; refuse threw or gave the Error back) are held to it here.
test('every library that exports bounds gives { lo, hi }, and every refuse throws', async () => {
  const all = await exported();
  for (const e of all) {
    if (KEPT[e.entry]?.bounds === undefined && typeof e.module.bounds === 'function') {
      const b = e.module.bounds([
        [
          [0, 0, 0],
          [2, 0, 0],
          [0, 3, 1],
        ],
      ]);
      const flat = e.module.bounds([
        [0, 0],
        [2, 3],
      ]);
      const box = Array.isArray(b?.lo) ? b : flat;
      assert.ok(Array.isArray(box?.lo) && Array.isArray(box?.hi), `${e.entry}: bounds gave ${JSON.stringify(box)}`);
    }
    if (KEPT[e.entry]?.refuse === undefined && typeof e.module.refuse === 'function')
      assert.throws(() => e.module.refuse('test.code', 'words', {}), { code: 'test.code' }, `${e.entry}: refuse`);
  }
});
