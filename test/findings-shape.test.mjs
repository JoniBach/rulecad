// Every check in the kit gives findings in one shape (#480): a level (pass, info, warn or fail), its words and, for
// programs, a code. The type is written once, in scripts/finding-type.mjs, and `npm run types` copies it into each
// package that declares findings (packages/<name>/finding-type.mjs), so that no package depends on another for it.
// These tests hold the copies to the source, check that each package ships its copy, that a strict typed program
// takes 'info' as a level, and run one check from each package that gives findings to see the shape is kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import jscad from '@jscad/modeling';
import { shippedMatcher } from '../scripts/shipped.mjs';

// (fixings, frames and motors load their rule sets when asked, issue #509: every one is loaded here, as cad loads them)
await Promise.all(['fixings', 'frames', 'motors'].map(async (p) => (await import(`@rulecad/${p}`)).load()));

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(root, 'scripts', 'finding-type.mjs');
const LEVELS = ['pass', 'info', 'warn', 'fail'];

// The packages whose code names finding-type.mjs in a type, read from the code itself: every module git keeps or would
// take, and none it ignores. The viewer's build leaves copies of printcheck, robots and model-link in its site folder,
// and the packages' workers are built too: those are not the package's own code (#997).
const packagesNaming = (at = root) => {
  const files = execFileSync('git', ['ls-files', '-z', '-co', '--exclude-standard', '--', 'packages'], {
    cwd: at,
    encoding: 'utf8',
    maxBuffer: 64 << 20,
  })
    .split('\0')
    .filter((f) => f.endsWith('.mjs'));
  const naming = files.filter((f) => {
    const [, , ...rest] = f.split('/');
    if (rest.some((part) => ['node_modules', 'test', 'templates', 'vendor'].includes(part))) return false;
    if (['finding-type.mjs', 'test.mjs'].includes(rest.at(-1))) return false;
    const p = path.join(at, f);
    // (a file deleted and not yet committed is still listed)
    return rest.length && fs.existsSync(p) && fs.readFileSync(p, 'utf8').includes('finding-type.mjs');
  });
  return [...new Set(naming.map((f) => f.split('/')[1]))].sort();
};

test('the Finding type is written once: each package holds an exact copy of scripts/finding-type.mjs', () => {
  const source = fs.readFileSync(SOURCE, 'utf8');
  const copies = fs
    .readdirSync(path.join(root, 'packages'))
    .filter((name) => fs.existsSync(path.join(root, 'packages', name, 'finding-type.mjs')));
  assert.ok(copies.length >= 12, `only ${copies.join(', ')} hold a copy`);
  for (const name of copies)
    assert.equal(
      fs.readFileSync(path.join(root, 'packages', name, 'finding-type.mjs'), 'utf8'),
      source,
      `packages/${name}/finding-type.mjs differs from scripts/finding-type.mjs: edit the source and run npm run types`,
    );
});

test('every package whose types name finding-type.mjs holds the copy and ships it', () => {
  const naming = packagesNaming();
  for (const name of ['cad', 'fixings', 'flexures', 'frames', 'gears', 'pcb', 'printcheck', 'robots'])
    assert.ok(naming.includes(name), `packages/${name} declares findings but does not use the one Finding type`);
  for (const name of naming) {
    const dir = path.join(root, 'packages', name);
    assert.ok(fs.existsSync(path.join(dir, 'finding-type.mjs')), `packages/${name} has no finding-type.mjs`);
    const ships = shippedMatcher(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')));
    assert.ok(ships('finding-type.mjs'), `packages/${name}/package.json's files leave finding-type.mjs out`);
  }
});

test("a built copy git ignores is not read as the package's own code (#997), and every other module is", () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'finding-type-built-'));
  try {
    const names = "/** @returns {import('./finding-type.mjs').Finding[]} */\nexport const check = () => [];\n";
    for (const [file, text] of [
      ['.gitignore', 'packages/viewer/site/*.mjs\npackages/fea/worker.mjs\n'],
      ['packages/viewer/build.mjs', 'export {};\n'],
      ['packages/viewer/site/printcheck.mjs', names],
      ['packages/fea/worker.mjs', names],
      ['packages/printcheck/lib/islands.mjs', names],
      ['packages/robots/robots.mjs', names],
      ['packages/gears/test/gears.test.mjs', names],
    ]) {
      fs.mkdirSync(path.dirname(path.join(at, file)), { recursive: true });
      fs.writeFileSync(path.join(at, file), text);
    }
    const git = (...args) => execFileSync('git', args, { cwd: at, stdio: 'pipe' });
    git('init', '-q');
    // robots.mjs is new and not added yet: it is still the package's own
    git('add', '.gitignore', 'packages/printcheck');
    assert.deepEqual(packagesNaming(at), ['printcheck', 'robots']);
  } finally {
    fs.rmSync(at, { recursive: true, force: true });
  }
});

test('the copies run anywhere: no imports, nothing but types', () => {
  const source = fs.readFileSync(SOURCE, 'utf8');
  assert.doesNotMatch(source, /^\s*import\s/m);
  assert.match(source, /^export \{\};$/m);
});

test("a strict typed program takes 'info' as a level, and refuses a level that is not one of the four", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'finding-type-'));
  try {
    const at = JSON.stringify(SOURCE);
    fs.writeFileSync(
      path.join(dir, 'ok.mjs'),
      `/** @type {import(${at}).Level[]} */ export const all = ${JSON.stringify(LEVELS)};\n` +
        `/** @type {import(${at}).Finding} */ export const note = { level: 'info', text: 'it weighs 3 g', code: 'x.mass' };\n`,
    );
    fs.writeFileSync(
      path.join(dir, 'bad.mjs'),
      `/** @type {import(${at}).Finding} */ export const odd = { level: 'note', text: 'no such level' };\n`,
    );
    const tsc = (file) =>
      execFileSync(
        process.execPath,
        [
          path.join(root, 'node_modules/typescript/bin/tsc'),
          '--noEmit',
          '--allowJs',
          '--checkJs',
          '--strict',
          '--skipLibCheck',
          '--target',
          'es2022',
          '--module',
          'nodenext',
          '--types',
          'node',
          path.join(dir, file),
        ],
        { encoding: 'utf8', stdio: 'pipe', cwd: root },
      );
    assert.doesNotThrow(() => tsc('ok.mjs'));
    assert.throws(
      () => tsc('bad.mjs'),
      (e) => /TS2322/.test(String(e.stdout)),
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('each typed package that gives findings publishes the type from its main module, as Finding and Level', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'finding-type-'));
  try {
    // the packages whose declarations are made for editors and typed programs (scripts/types.mjs), that give findings
    const typed = [
      'fea',
      'fixings',
      'flexures',
      'frames',
      'gears',
      'model-link',
      'motors',
      'printcheck',
      'robots',
      'variables',
    ];
    const lines = typed.flatMap((name, k) => {
      const pkg = path.join(root, 'packages', name);
      const { exports } = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8'));
      const main = path.join(pkg, (exports['.'] ?? exports).default);
      const at = JSON.stringify(main);
      return [
        `/** @type {import(${at}).Finding} */ export const f${k} = { level: 'info', text: '${name}', code: 'x.y' };`,
        `/** @type {import(${at}).Level} */ export const l${k} = 'warn';`,
      ];
    });
    // only this file is checked (no --checkJs): the packages' own code is read for its types, not judged
    fs.writeFileSync(path.join(dir, 'uses.mjs'), `// @ts-check\n${lines.join('\n')}\n`);
    let said = '';
    try {
      execFileSync(
        process.execPath,
        [
          path.join(root, 'node_modules/typescript/bin/tsc'),
          '--noEmit',
          '--allowJs',
          '--strict',
          '--skipLibCheck',
          '--target',
          'es2022',
          '--module',
          'nodenext',
          '--types',
          'node',
          path.join(dir, 'uses.mjs'),
        ],
        { encoding: 'utf8', stdio: 'pipe', cwd: root },
      );
    } catch (e) {
      said = String(e.stdout);
    }
    const mine = said.split('\n').filter((l) => l.includes('uses.mjs'));
    assert.deepEqual(mine, [], 'a typed program names Finding and Level from each package');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// One finding in the shape: a known level, words, and a code
const shaped = (where, found) => {
  assert.ok(Array.isArray(found) && found.length, `${where} gave no findings`);
  for (const f of found) {
    const said = `${where}: ${JSON.stringify(f).slice(0, 300)}`;
    assert.ok(LEVELS.includes(f.level), `${said}: the level is not one of ${LEVELS.join(', ')}`);
    assert.equal(typeof f.text, 'string', `${said}: no words`);
    assert.ok(f.text.length, `${said}: empty words`);
    assert.ok(typeof f.code === 'string' && f.code.length, `${said}: no code`);
  }
};

const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, 'test/defects', rel), 'utf8'));
const triangles = (solid) =>
  jscad.geometries.geom3.toPolygons(solid).flatMap((p) => {
    const v = p.vertices;
    return v.slice(2).map((_, k) => [v[0], v[k + 1], v[k + 2]].map((q) => [...q]));
  });

test('printcheck: check() on a block', async () => {
  const { check } = await import('@rulecad/printcheck');
  const block = jscad.primitives.cuboid({ size: [20, 10, 8], center: [0, 0, 4] });
  shaped(
    'printcheck check',
    check(triangles(block), { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5 }),
  );
});

test('robots: gait() of one leg', async () => {
  const { leg, gait } = await import('@rulecad/robots');
  const { legs, ...o } = read('gait/knee-drags.good.json');
  shaped('robots gait', gait({ ...o, legs: legs.map(({ name, ...l }) => leg(name, l)) }).findings);
});

test("frames: rodSag() of a rod guide and an end cap's own findings, which carry info notes", async () => {
  const { rodsLayout, rodSag, endCapModel } = await import('@rulecad/frames');
  shaped('frames rodSag', rodSag(rodsLayout('2020-misumi-hfs5'), 20, { span: 300 }).findings);
  const cap = endCapModel('2020-misumi-hfs5').findings;
  shaped('frames endCapModel', cap);
  assert.ok(
    cap.some((f) => f.level === 'info'),
    'an end cap notes its weight at info',
  );
});

test('flexures: a four-bar model', async () => {
  const f = await import('@rulecad/flexures');
  const { params, material } = read('flexure-models/percent-limit.good.json');
  shaped('flexures fourBarModel', (await f.fourBarModel(params, material)).findings);
});

test('fixings: a snap pin', async () => {
  const { pinModel } = await import('@rulecad/fixings');
  shaped('fixings pinModel', pinModel('snap pin 4x6', {}).findings);
});

test('gears: a pair in mesh', async () => {
  const { gearModel, mesh } = await import('@rulecad/gears');
  shaped('gears mesh', mesh(gearModel({ module: 1, teeth: 20 }), gearModel({ module: 1, teeth: 40 })).findings);
});

test('fea: a beam two cells deep gives a coarse-stress warning', async () => {
  const { grid, analyse } = await import('@rulecad/fea');
  const g = grid({ nx: 20, ny: 2, h: 1 }),
    fixed = new Uint8Array(g.dofs),
    load = new Float64Array(g.dofs);
  for (let j = 0; j <= 2; j++) fixed[2 * g.node(0, j)] = fixed[2 * g.node(0, j) + 1] = 1;
  load[2 * g.node(20, 1) + 1] = -1;
  const r = analyse({
    grid: g,
    density: new Float64Array(40).fill(1),
    material: { E: 2680, nu: 0.36 },
    thickness: 5,
    fixed,
    loads: [load],
  });
  shaped('fea analyse', r.findings);
});

test("model-link: check() of a model's data", async () => {
  const { check } = await import('@rulecad/model-link');
  shaped('model-link check', check({ q: 'not a list' }));
});

test('motors: a power budget', async () => {
  const { powerBudget } = await import('@rulecad/motors');
  shaped(
    'motors powerBudget',
    powerBudget([{ name: 'a', current: 1, voltage: 12 }], { voltage: 12, current: 3 }).findings,
  );
});

test('variables: checkRuleSet() of a rule set', async () => {
  const { checkRuleSet } = await import('@rulecad/variables');
  const vocabulary = JSON.parse(
    fs.readFileSync(fileURLToPath(import.meta.resolve('@rulecad/rules/vocabulary.json')), 'utf8'),
  );
  shaped('variables checkRuleSet', checkRuleSet({ name: 'x', rules: { nozzle: { value: -1 } } }, vocabulary));
});

test("cad: a design's units", async () => {
  const { unitFindings } = await import('../packages/cad/lib/schema.mjs');
  shaped('cad unitFindings', unitFindings({ variables: { width: { value: 10, unit: 'cm' } } }, 'part.json'));
});

test('pcb: the board check', async () => {
  const { render, checks } = await import('@rulecad/pcb');
  const rules = (await import('@rulecad/rules/jlcpcb.json', { with: { type: 'json' } })).default.rules;
  const jlcpcb = Object.fromEntries(Object.entries(rules).map(([k, r]) => [k, r.value]));
  const { default: c } = await import('./defects/pcb/narrow-slot.good.mjs');
  shaped('pcb checks', await checks(await render(c.board), { jlcpcb }));
});
