#!/usr/bin/env node
// The arm and the leg that `npm create rulecad -- --machine arm` (or leg) copies into a workspace, made from rulecad's
// own examples (issue #476), so that a change is made once:
//
// 1. The planetary gearbox at every joint of the arm and the leg (its housing, sun, planets, carrier, output, spindle,
//    bridge and clips) is kept once, in examples/bench/gearbox/objects/, and copied into the bench's arm and leg
//    projects (examples/bench/projects/arm/objects/ and leg/objects/). A copy, because cad mounts in an assembly only
//    the objects of its own project, and runs a design with only its own project's folder to read. The gearbox's
//    sizes and its motor are one rule set, examples/bench/rules/gearbox.json, which both machines read.
// 2. The template machines, packages/create-rulecad/machines/arm/ and leg/, are written from the bench's projects and
//    rule sets: every file but those the bench has besides (the gripper, the Z axis, the quadruped: LEAVE below), and
//    three files made fit for a fresh workspace (MADE below).
//
//   node packages/create-rulecad/scripts/machines.mjs           writes both (npm's prepack runs it before every pack)
//   node packages/create-rulecad/scripts/machines.mjs --check   writes nothing; names each file that is not as it
//                                                               would write it, and exits 1 if any
//
// machines/frame/ is the template's own (the bench has no frame), and is left alone. test/templates-match-bench.test.mjs
// and test/gearbox-shared.test.mjs hold the committed files to what this writes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startedDirectly } from '../../../scripts/started.mjs';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
export const BENCH = 'examples/bench';
export const GEARBOX = `${BENCH}/gearbox/objects`;
export const MACHINES_DIR = 'packages/create-rulecad/machines';

/**
 * What each machine's template leaves out of its bench project, with why, and the rule sets it takes from the bench.
 * @type {Record<string, { leave: Record<string, string>, rules: string[] }>}
 */
export const MACHINES = {
  arm: {
    leave: {
      'objects/gripper': 'the gripper, which the bench arm carries in arm-upright',
      'objects/ghorn': "the gripper's servo horn",
      'objects/jaws': "the gripper's jaws",
      'objects/zframe': "the bench arm's Z axis",
      'objects/zcar': "the Z axis's carriage",
      'assemblies/arm-upright': 'the arm stood upright with the gripper',
      'assemblies/arm-z': 'the arm on its Z axis',
      'assemblies/arm-z-belt': 'the arm on a belt-driven Z axis',
      'assemblies/gripper-check': "the gripper's own check",
      'assemblies/jaws-check': "the jaws' own check",
      'drawings/': 'the test drawing, which index.mjs writes for each workspace, sized to its sheet',
    },
    rules: ['arm', 'gearbox'],
  },
  leg: {
    leave: {
      'objects/side': "the quadruped's side plates",
      'objects/beam': "the quadruped's beams",
      'assemblies/crawl': 'the quadruped crawling',
      'assemblies/quadruped': 'the quadruped standing',
    },
    rules: ['leg', 'gearbox'],
  },
};

const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const json = (text) => `${JSON.stringify(text, null, 2)}\n`;
// a replacement that must find what it replaces: a bench file changed under it is said, never passed over
function swap(text, from, to, file) {
  const n = text.split(from).length - 1;
  if (n === 0)
    throw new Error(
      `${file}: "${from}" is no longer there, so the template's copy can't be made from it: change MADE in packages/create-rulecad/scripts/machines.mjs to suit`,
    );
  return text.split(from).join(to);
}
const leftOut = (machine, rel) =>
  Object.keys(MACHINES[machine].leave).some((l) =>
    l.endsWith('/') ? rel.startsWith(l) : rel === `${l}.js` || rel === `${l}.json`,
  );

/**
 * The template's files that are not the bench's word for word, each made from its bench twin: why, and how.
 * test/templates-match-bench.test.mjs compares them with the bench on what must still agree.
 * @type {Record<string, { why: string, make: (text: string, file: string) => string }>}
 */
export const MADE = {
  'arm/projects/arm/assemblies/arm.json': {
    why: 'the bench marks the parts its builder has and sets its own supply; a fresh workspace has neither',
    make: (text, file) => {
      let t = text.replace(/, "have": true \}/g, ' }');
      t = swap(
        t,
        '{ "id": "psu", "bought": "supply-12v", "set": { "output_current": 1.5 }, "at"',
        '{ "id": "psu", "bought": "supply-12v", "variant": "LRS-50-12", "at"',
        file,
      );
      return swap(
        t,
        '"note": "12 V from the bench supply, its current limit at 1.5 A, into the shield\'s motor terminals"',
        '"note": "12 V into the shield\'s motor terminals"',
        file,
      );
    },
  },
  'arm/projects/arm/project.json': {
    why: 'the bench arm also has the gripper and the Z axis',
    make: (text) => projectOf('arm', JSON.parse(text)),
  },
  'leg/projects/leg/project.json': {
    why: 'the bench leg also has the quadruped, and says so in its description',
    make: (text) =>
      projectOf('leg', {
        ...JSON.parse(text),
        description:
          "A leg from the arm's parts, on a stand that reads its stance on a scale. EXAMPLES chapter 14 explains it.",
      }),
  },
};
const projectOf = (machine, p) =>
  json({ ...p, objects: p.objects.filter((o) => !leftOut(machine, `objects/${o}.js`)) });

function filesUnder(rel) {
  const dir = path.join(REPO, rel);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory()
        ? filesUnder(path.posix.join(rel, e.name)).map((f) => path.posix.join(e.name, f))
        : e.name === '.DS_Store'
          ? []
          : [e.name],
    )
    .sort();
}

/**
 * Every file this writes, by its path in the repository, with what it holds: the gearbox's copies in the bench's
 * projects, then the template machines. (A bench project's gearbox file is read from the gearbox's one copy, so the
 * templates follow it even before the bench's copies are written.)
 * @returns {Map<string, string>}
 */
export function planned() {
  const out = new Map(),
    gearbox = filesUnder(GEARBOX);
  if (!gearbox.length) throw new Error(`no gearbox in ${GEARBOX}: run this from rulecad's repository`);
  for (const machine of Object.keys(MACHINES))
    for (const f of gearbox) out.set(`${BENCH}/projects/${machine}/objects/${f}`, read(`${GEARBOX}/${f}`));
  for (const [machine, { rules }] of Object.entries(MACHINES)) {
    const project = `${BENCH}/projects/${machine}`;
    for (const rel of filesUnder(project)) {
      if (leftOut(machine, rel)) continue;
      const from = `${project}/${rel}`,
        key = `${machine}/projects/${machine}/${rel}`,
        text = out.get(from) ?? read(from);
      out.set(`${MACHINES_DIR}/${key}`, MADE[key] ? MADE[key].make(text, from) : text);
    }
    for (const r of rules) out.set(`${MACHINES_DIR}/${machine}/rules/${r}.json`, read(`${BENCH}/rules/${r}.json`));
  }
  return out;
}

/**
 * The files that are not as planned() would write them, and the template files it would take away (in machines/arm
 * and leg, those the bench no longer has).
 * @returns {{ differ: string[], extra: string[] }} paths in the repository
 */
export function differences() {
  const plan = planned();
  const differ = [...plan]
    .filter(
      ([f, text]) =>
        !fs.existsSync(path.join(REPO, f)) || read(f).replace(/\r\n/g, '\n') !== text.replace(/\r\n/g, '\n'),
    )
    .map(([f]) => f);
  const extra = Object.keys(MACHINES)
    .flatMap((m) => filesUnder(`${MACHINES_DIR}/${m}`).map((f) => `${MACHINES_DIR}/${m}/${f}`))
    .filter((f) => !plan.has(f));
  return { differ, extra };
}

function write() {
  const plan = planned(),
    { differ, extra } = differences();
  for (const f of differ) {
    fs.mkdirSync(path.dirname(path.join(REPO, f)), { recursive: true });
    fs.writeFileSync(path.join(REPO, f), plan.get(f));
  }
  for (const f of extra) fs.rmSync(path.join(REPO, f));
  // (said on stderr: npm pack --json prints its JSON on stdout, which anything printed here would break)
  for (const f of differ) console.error(`wrote ${f}`);
  for (const f of extra) console.error(`took away ${f}`);
}

if (startedDirectly(import.meta.url)) {
  try {
    if (process.argv.includes('--check')) {
      const { differ, extra } = differences();
      for (const f of differ) console.error(`not as made from the bench: ${f}`);
      for (const f of extra) console.error(`no longer made from the bench: ${f}`);
      if (differ.length || extra.length) {
        console.error('run node packages/create-rulecad/scripts/machines.mjs to write them');
        process.exitCode = 1;
      }
    } else write();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
