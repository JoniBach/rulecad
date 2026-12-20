// The arm and the leg that `npm create rulecad --machine arm` (or leg) copies into a workspace are copies of the bench's
// (examples/bench/projects/arm and leg, and examples/bench/rules), written from it by scripts/machines.mjs, which npm
// runs before it packs (issue #476; until then kept by hand). Every file of the two template machines is held here to
// its bench twin, byte for byte but for the line ends, so that a fix made to one copy and not the other fails here
// rather than reaching new makers stale (issue #475). The bench has more than the template (the gripper, the Z axis,
// the quadruped): those files have no twin to hold, and are left alone.
//
// A few files differ on purpose, each named in INTENDED with why and what of it must still agree: the same files
// scripts/machines.mjs makes (its MADE), compared here on their own terms rather than by remaking them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MADE, differences } from '../scripts/machines.mjs';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const MACHINES = ['arm', 'leg'];

// Where each template file's twin is on the bench (null: none, and it should have one)
function twinOf(machine, rel) {
  const project = `projects/${machine}/`;
  if (rel.startsWith(project)) return `examples/bench/projects/${machine}/${rel.slice(project.length)}`;
  if (rel.startsWith('rules/')) return `examples/bench/${rel}`;
  return null;
}
function filesUnder(dir, rel = '') {
  return fs
    .readdirSync(path.join(dir, rel), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? filesUnder(dir, path.posix.join(rel, e.name)) : [path.posix.join(rel, e.name)]));
}
const text = (file) => fs.readFileSync(path.join(REPO, file), 'utf8').replace(/\r\n/g, '\n');

// A project file: its objects are the bench's less those the template leaves out (the gripper, the Z axis, the
// quadruped's side plates), in the bench's order; the rest the same, but for the fields named
const sameProject =
  (...free) =>
  (t, b) => {
    const strip = (p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== 'objects' && !free.includes(k)));
    assert.deepEqual(strip(t), strip(b), 'the project, but for its objects');
    assert.deepEqual(
      b.objects.filter((o) => t.objects.includes(o)),
      t.objects,
      "the template's objects are the bench's, in its order",
    );
  };
// The whole arm's assembly: the bench's marks what its builder has in hand ("have": true) and gives the supply as set
// on the bench, which a fresh workspace has not. The rest (the parts, the motors, the joints, the wiring) is the same.
const sameArm = (t, b) => {
  const item = (x) => {
    const { have: _have, ...rest } = x;
    return x.id === 'psu' ? { id: rest.id, bought: rest.bought, at: rest.at } : rest;
  };
  const wire = (x) => (x.id === 'power' ? { ...x, note: undefined } : x);
  const norm = (a) => ({
    ...a,
    items: a.items.map(item),
    ...(a.wires ? { wires: a.wires.map(wire) } : {}),
  });
  assert.deepEqual(norm(t), norm(b), 'the arm, but for what is in hand and how the supply is set');
};

// Template files that differ from their bench twin on purpose: why, and how they are still compared
const INTENDED = {
  'arm/projects/arm/assemblies/arm.json': {
    why: 'the bench marks the parts its builder has and sets its own supply; a fresh workspace has neither',
    same: sameArm,
  },
  'arm/projects/arm/project.json': {
    why: 'the bench arm also has the gripper and the Z axis (gripper, ghorn, jaws, zframe, zcar)',
    same: sameProject(),
  },
  'leg/projects/leg/project.json': {
    why: 'the bench leg also has the quadruped (side, beam), and says so in its description',
    same: sameProject('description'),
  },
};

test('every file of the arm and leg templates is its bench twin, or differs on purpose as INTENDED says', () => {
  const differ = [],
    missing = [],
    seen = new Set();
  for (const machine of MACHINES) {
    const root = `packages/create-rulecad/machines/${machine}`;
    for (const rel of filesUnder(path.join(REPO, root))) {
      const key = `${machine}/${rel}`,
        twin = twinOf(machine, rel);
      if (!twin || !fs.existsSync(path.join(REPO, twin))) {
        missing.push(`${root}/${rel}`);
        continue;
      }
      const intended = INTENDED[key];
      if (intended) {
        seen.add(key);
        intended.same(JSON.parse(text(`${root}/${rel}`)), JSON.parse(text(twin)));
      } else if (text(`${root}/${rel}`) !== text(twin)) differ.push(`${root}/${rel} and ${twin}`);
    }
  }
  assert.deepEqual(missing, [], 'template files with no twin on the bench');
  assert.deepEqual(
    differ,
    [],
    'files that differ from their bench twin: make the same change in both copies, or name the file in INTENDED with why',
  );
  assert.deepEqual(
    Object.keys(INTENDED).filter((k) => !seen.has(k)),
    [],
    'INTENDED names files that are no longer there',
  );
});

test('a file that differs on purpose is still held to what must agree', () => {
  // the comparisons of the files that differ on purpose, on pairs they are handed: what must agree still must
  assert.throws(() =>
    INTENDED['leg/projects/leg/project.json'].same(
      { name: 'leg', objects: ['thigh', 'shin'] },
      { name: 'leg', objects: ['shin', 'thigh'] },
    ),
  );
  assert.throws(() =>
    INTENDED['arm/projects/arm/assemblies/arm.json'].same(
      { items: [{ id: 'm1', motor: { model: 'nema17' } }] },
      { items: [{ id: 'm1', motor: { model: '17HS4401' } }] },
    ),
  );
});

test('the template machines are as scripts/machines.mjs writes them from the bench', () => {
  const { differ, extra } = differences();
  assert.deepEqual(
    { differ, extra },
    { differ: [], extra: [] },
    'run node packages/create-rulecad/scripts/machines.mjs: it copies the gearbox into the bench and writes the templates',
  );
  assert.deepEqual(Object.keys(MADE).sort(), Object.keys(INTENDED).sort(), 'the files made differ on purpose here');
});
