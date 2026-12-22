// A project's shipped optimisation results (issue #520): projects/<project>/results/<problem>.json, read by a check
// instead of optimising while it is for the problem as it reads now and for this cad's SOLVER_VERSION. The kit's own
// (the showcase's) are held to that here, so a change that moves either fails until scripts/shipped-results.mjs has
// made them again; and a results file that came with a workspace from someone else is read only when it is what it
// says it is: one for another problem, one too big, one that does not read, or one behind a link is passed over, said,
// and the result made again. And before an optimisation, what it will take is said; on a check, one past the memory
// cap is refused (optimise.memory).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { workspace, BIN, runNode, remove, SLOW } from './helpers.mjs';

const LIB = pathToFileURL(path.join(path.dirname(BIN), '../lib/optimise.mjs')).href;
const BENCH = fileURLToPath(new URL('../../../examples/bench/', import.meta.url)),
  ROOT = fileURLToPath(new URL('../../../', import.meta.url));
// What a kept file of .cache/ holds past the line that vouches for it as the user's own (lib/cache-file.mjs)
const keptBody = (f) => fs.readFileSync(f, 'utf8').replace(/^rulecad-kept [^\n]*\n/, '');

// The optimiser's module run in a workspace: `code` is the body of an async function given the module as `m`; what it
// returns is printed as JSON and given back
const inWs = (ws, code) =>
  JSON.parse(
    runNode(
      'the optimiser in a workspace',
      [
        '--input-type=module',
        '-e',
        `const m = await import(${JSON.stringify(LIB)});
       console.log(JSON.stringify(await (async () => { ${code} })()));`,
      ],
      { cwd: ws, env: { ...process.env, CAD_WORKSPACE: ws, CAD_TRUSTED: path.join(ws, '.trusted.json') } },
    ),
  );

// The kit's shipped results: each project of the examples with a results/ folder, and its files
const shipped = () =>
  fs
    .readdirSync(path.join(BENCH, 'projects'))
    .filter((p) => fs.existsSync(path.join(BENCH, 'projects', p, 'results')))
    .flatMap((p) => fs.readdirSync(path.join(BENCH, 'projects', p, 'results')).map((f) => ({ project: p, file: f })));

// Each of the kit's shipped files read in a fresh copy of its project, as a check reads it; with `redraw`, its shape
// drawn again here from its densities, as this cad draws it, beside the one it holds
function readKit({ project, file }, redraw) {
  const { ws, done } = workspace();
  try {
    fs.copyFileSync(path.join(BENCH, 'cad.config.json'), path.join(ws, 'cad.config.json'));
    fs.cpSync(path.join(BENCH, 'projects', project), path.join(ws, 'projects', project), { recursive: true });
    const ref = file.replace(/\.json$/, '').replace('.', ':'),
      at = path.join(ws, 'projects', project, 'results', file);
    return inWs(
      ws,
      `const r = await m.readProblem(${JSON.stringify(project)}, ${JSON.stringify(ref)}),
         { discretise } = await import('@rulecad/topopt');
       const s = m.readShipped(${JSON.stringify(project)}, ${JSON.stringify(ref)}, r, discretise(r.problem).grid);
       const text = JSON.parse((await import('node:fs')).readFileSync(${JSON.stringify(at)}, 'utf8'));
       const out = { skipped: s.skipped ?? null, densities: !!s.o, drawn: s.drawn ?? null, key: text.key,
         next: m.shippedKey(r.problem, m.SOLVER_VERSION + 1), size: (await import('node:fs')).statSync(${JSON.stringify(at)}).size };
       if (${!!redraw}) {
         const again = await m.optimisation(${JSON.stringify(project)}, ${JSON.stringify(ref)}, { shipped: 'densities' });
         out.again = Object.fromEntries(Object.keys(s.drawn ?? {}).map((k) => [k, again[k]]));
         out.from = again.shipped ?? null;
       }
       return out;`,
    );
  } finally {
    done();
  }
}
const remake = (project) => `run node scripts/shipped-results.mjs examples/bench/projects/${project}`;

test("the kit's shipped results are each for its problem as it reads now and for this cad's solver version, and the twisted tube's shape is the one this cad draws from its densities: remake them with scripts/shipped-results.mjs when not", () => {
  const all = shipped();
  assert.deepEqual(
    all.filter((s) => s.project === 'showcase').map((s) => s.file),
    ['bin.json', 'tree.json', 'twist.json'],
    'the showcase ships its three parts',
  );
  for (const one of all) {
    const twist = one.project === 'showcase' && one.file === 'twist.json',
      s = readKit(one, twist);
    assert.equal(
      s.skipped,
      null,
      `${one.project}/results/${one.file} no longer matches (${s.skipped}): ${remake(one.project)}`,
    );
    assert.ok(s.densities && s.drawn, `${one.project}/results/${one.file} holds its shape, drawn as it is drawn now`);
    // a solver version raised without the files made again is a miss, not the old densities
    assert.notEqual(s.key, s.next);
    // and they stay small: a few hundred kilobytes each
    assert.ok(s.size < 2 * 1024 * 1024, `${one.file} is ${s.size} bytes`);
    // the shape it ships is the one this cad draws from its densities (the drawing's code is not in the key)
    if (twist) {
      assert.equal(s.from, 'projects/showcase/results/twist.json', 'drawn from the shipped densities');
      assert.deepEqual(s.again, s.drawn, `the twisted tube is drawn otherwise now: ${remake(one.project)}`);
    }
  }
});

test("each of the kit's shipped shapes is the one this cad draws from its densities", SLOW, () => {
  for (const one of shipped()) {
    const s = readKit(one, true);
    assert.deepEqual(
      s.again,
      s.drawn,
      `${one.project}/results/${one.file} is drawn otherwise now: ${remake(one.project)}`,
    );
  }
});

// A small flat problem and a design built from it, for the runs below
function arm(ws) {
  const project = path.join(ws, 'projects', 'beam');
  fs.mkdirSync(path.join(project, 'problems'), { recursive: true });
  fs.mkdirSync(path.join(project, 'objects'), { recursive: true });
  fs.writeFileSync(path.join(project, 'project.json'), JSON.stringify({ name: 'beam', objects: ['arm'] }));
  fs.writeFileSync(
    path.join(project, 'problems', 'arm.json'),
    JSON.stringify({
      title: 'A short arm',
      uses: ['x1c'],
      material: 'pla',
      thickness: 4,
      cell: 1,
      volume: 0.5,
      filter: 1.5,
      steps: 40,
      space: { at: [12, 0], size: [30, 12] },
      keep: [
        { at: [0, 0], r: 4 },
        { at: [24, 0], r: 3 },
      ],
      avoid: [
        { at: [0, 0], r: 1.6 },
        { at: [24, 0], r: 1.2 },
      ],
      supports: [{ at: [0, 0], r: 1.6 }],
      loads: [{ at: [24, 0], r: 1.2, force: [0, -10], case: 'down' }],
    }),
  );
  fs.writeFileSync(
    path.join(project, 'objects', 'arm.json'),
    JSON.stringify({
      name: 'arm',
      version: '0.1.0',
      uses: ['x1c'],
      variables: { problem: { type: 'problem', value: 'arm' }, t: { value: 4, unit: 'mm' } },
    }),
  );
  fs.writeFileSync(
    path.join(project, 'objects', 'arm.js'),
    "import jscad from '@jscad/modeling'\nexport function main (v) { return jscad.extrusions.extrudeLinear({ height: v.t }, v.shapes.optimisedOutline(v.problems[v.problem])) }\n",
  );
  return project;
}

test('a sound shipped result is read in place of optimising; one for another problem, too big, malformed or behind a link is passed over, said, and made again', () => {
  const { ws, cad, done } = workspace();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-shipped-'));
  try {
    const project = arm(ws),
      results = path.join(project, 'results'),
      file = path.join(results, 'arm.json');
    // the result made here, packed as the script packs it, then the workspace's cache cleared
    const first = cad.run('optimise', 'beam/arm');
    assert.equal(first.status, 0, first.out);
    // before it optimised, it said what it would take
    assert.match(
      first.stderr,
      /optimising beam\/arm \(no result yet\): 31 × 12 cells \(372\), up to 40 steps: expect under a minute and \d+ MB of memory/,
    );
    // the script packs it into results/ (its densities kept above, then the shape drawn from them as packed)
    runNode(
      'scripts/shipped-results.mjs',
      [path.join(ROOT, 'scripts', 'shipped-results.mjs'), project, '--workspace', ws],
      {
        cwd: ws,
        env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') },
      },
    );
    const made = { text: fs.readFileSync(file, 'utf8') };
    // A fresh workspace reads it, densities and shape: nothing optimised, nothing drawn
    remove(path.join(ws, '.cache'));
    const read = cad.run('optimise', 'beam/arm');
    assert.equal(read.status, 0, read.out);
    assert.match(read.stdout, /\(from the project's shipped result, projects\/beam\/results\/arm\.json\)/);
    assert.doesNotMatch(read.stderr, /optimising/);
    // and what it keeps is what optimised() keeps when it draws the shape from the same densities itself: under the
    // same name, the same result (the two are put together apart, in lib/optimise.mjs: assembled and shapeKey)
    const keptShape = () => {
      const dir = path.join(ws, '.cache', 'optimise'),
        [name, ...more] = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
      assert.deepEqual(more, []);
      return { name, result: JSON.parse(keptBody(path.join(dir, name))) };
    };
    const fromShape = keptShape();
    remove(path.join(ws, '.cache'));
    assert.equal(
      inWs(ws, `return (await m.optimisation('beam', 'arm', { shipped: 'densities' })).shipped;`),
      'projects/beam/results/arm.json',
    );
    assert.deepEqual(fromShape, keptShape());
    // and a check builds from it, with no optimisation
    remove(path.join(ws, '.cache'));
    assert.doesNotMatch(cad.run('check', 'beam/arm').out, /optimising/);

    // Each file below is passed over with what was wrong with it, and the result made again
    const passed = (want, write) => {
      remove(path.join(ws, '.cache'));
      remove(results);
      fs.mkdirSync(results);
      write();
      const r = cad.run('optimise', 'beam/arm');
      assert.equal(r.status, 0, r.out);
      assert.match(
        r.stderr,
        new RegExp(
          `optimising beam/arm \\(no result yet; its shipped result projects/beam/results/arm\\.json was not used: ${want}`,
        ),
        r.out,
      );
      assert.doesNotMatch(r.stdout, /shipped result/);
    };
    const sound = JSON.parse(made.text),
      as = (change) => () => fs.writeFileSync(file, JSON.stringify({ ...sound, ...change }));
    // for another problem: the problem file changed since (or a key made up for it)
    passed('it was made for another problem', as({ key: '0'.repeat(64) }));
    // made by another solver version
    passed('it was made by solver version 0', as({ solver: 0 }));
    // too big to read
    passed('it is 9 MB, more than the 8 MB', () => fs.writeFileSync(file, ' '.repeat(9 * 1024 * 1024)));
    // malformed: not JSON, not a result, a grid or densities not the problem's, figures not an optimisation's
    passed('it does not read as JSON', () => fs.writeFileSync(file, '{ "kind": '));
    passed('it is not a "rulecad optimisation result"', as({ kind: 'something else' }));
    passed("its grid is not the problem's", as({ grid: { ...sound.grid, nx: sound.grid.nx + 1 } }));
    passed('its densities do not unpack', as({ density: 'not base64 at all!' }));
    passed('its densities do not unpack', as({ density: zlib.deflateRawSync(Buffer.alloc(10)).toString('base64') }));
    // (a small file that would unpack to far more than the grid's cells: stopped there)
    passed(
      'its densities do not unpack',
      as({ density: zlib.deflateRawSync(Buffer.alloc(64 * 1048576)).toString('base64') }),
    );
    passed(
      `its result's "compliance" is not what an optimisation gives`,
      as({ result: { ...sound.result, compliance: 'low' } }),
    );
    passed(
      `its result's "cases" is not what an optimisation gives`,
      as({ result: { ...sound.result, cases: [{ name: 1 }] } }),
    );
    passed(
      `its result's "printed" is not what an optimisation gives`,
      as({ result: { ...sound.result, printed: true } }),
    );
    passed(
      `its result's "steps" is not what an optimisation gives`,
      as({ result: (({ steps, ...x }) => x)(sound.result) }),
    );
    // its shape: one that does not unpack, would unpack past the most, or is not a drawing's
    const shape = (drawn) => as({ shape: { key: sound.shape.key, drawn } });
    passed('its shape does not unpack', shape('not a shape'));
    passed('its shape does not unpack', shape(zlib.deflateRawSync(Buffer.alloc(80 * 1048576, 32)).toString('base64')));
    const packed = (x) => zlib.deflateRawSync(Buffer.from(JSON.stringify(x))).toString('base64');
    passed(`its shape's "outlines" is not what a drawing gives`, shape(packed({ outlines: [[['a', 1]]], area: 1 })));
    passed(`its shape's "area" is not what a drawing gives`, shape(packed({ outlines: [] })));
    passed(`its shape's "mesh" is not what a drawing gives`, shape(packed({ outlines: [], area: 1, mesh: {} })));
    // behind a link: the file, or the results folder, a link to a sound one elsewhere
    fs.writeFileSync(path.join(outside, 'arm.json'), made.text);
    passed('it, or a folder on its way, is a link', () => fs.symlinkSync(path.join(outside, 'arm.json'), file));
    passed('it, or a folder on its way, is a link', () => {
      remove(results);
      fs.symlinkSync(outside, results, 'junction');
    });
    remove(results);
    // (the problem changed for real: the shipped file is for the old one)
    fs.mkdirSync(results);
    fs.writeFileSync(file, made.text);
    const problem = path.join(project, 'problems', 'arm.json');
    fs.writeFileSync(problem, JSON.stringify({ ...JSON.parse(fs.readFileSync(problem, 'utf8')), volume: 0.45 }));
    remove(path.join(ws, '.cache'));
    assert.match(cad.run('optimise', 'beam/arm').stderr, /was not used: it was made for another problem/);
    // A problem with a stress limit (or a mechanism) is never read from a shipped file, even one with its very key: a
    // file keeps no stress report, so the result would read as one never held to the limit; nor is one written
    fs.writeFileSync(problem, JSON.stringify({ ...JSON.parse(fs.readFileSync(problem, 'utf8')), stress: 20 }));
    const forged = inWs(
      ws,
      `const r = await m.readProblem('beam', 'arm'), { discretise } = await import('@rulecad/topopt');
       let refused = null;
       try { m.shippedText('arm', r, { density: [0.5], compliance: 1 }, discretise(r.problem).grid); }
       catch (e) { refused = e.message; }
       return { key: m.shippedKey(r.problem), refused };`,
    );
    assert.match(forged.refused, /a stress limit or a mechanism, which a shipped result does not keep/);
    fs.writeFileSync(file, JSON.stringify({ ...sound, key: forged.key }));
    remove(path.join(ws, '.cache'));
    const limited = cad.run('optimise', 'beam/arm');
    assert.match(
      limited.stderr,
      /was not used: the problem has a stress or strain limit or is a mechanism/,
      limited.out,
    );
    assert.doesNotMatch(limited.stdout, /shipped result/);
  } finally {
    remove(outside);
    done();
  }
});

test("a check's optimisation past the memory cap is refused, naming cad optimise to run it alone; cad optimise itself runs it", () => {
  const { ws, cad, done } = workspace();
  try {
    arm(ws);
    const capped = cad.with({ env: { CAD_OPTIMISE_MEMORY: '16' } });
    capped.refused(/optimise\.memory|optimising arm would hold about \d+ MB of memory/, 'check', 'beam/arm');
    assert.match(capped.refused('optimise.memory', 'check', 'beam/arm', '--json'), /cad optimise beam\/arm/);
    // the cap is a number of megabytes, or unset
    cad.with({ env: { CAD_OPTIMISE_MEMORY: 'lots' } }).refused(/CAD_OPTIMISE_MEMORY is "lots"/, 'check', 'beam/arm');
    // cad optimise is the way round it, and the check then reads what it kept
    assert.equal(capped.run('optimise', 'beam/arm').status, 0);
    assert.doesNotMatch(capped('check', 'beam/arm'), /optimise\.memory/);
  } finally {
    done();
  }
});

test("a check past the memory cap is refused with a shipped result there too: drawing from the file's densities would hold the memory the cap keeps (attack round)", () => {
  const { ws, cad, done } = workspace();
  try {
    const project = arm(ws);
    // a shipped file sound for the problem as it reads (its key, grid and figures), made here without optimising
    inWs(
      ws,
      `const r = await m.readProblem('beam', 'arm'), { discretise } = await import('@rulecad/topopt');
       const spec = discretise(r.problem),
         density = Float64Array.from(spec.passive, (p) => (p === 1 ? 1 : p === 0 ? 0.5 : 0));
       const text = m.shippedText('arm', r, { density, compliance: 1, volume: 0.5, steps: 40, converged: true,
         cases: [{ name: 'down', compliance: 1 }] }, spec.grid);
       (await import('node:fs')).mkdirSync(${JSON.stringify(path.join(project, 'results'))}, { recursive: true });
       (await import('node:fs')).writeFileSync(m.shippedFile('beam', 'arm'), text);
       return true;`,
    );
    const capped = cad.with({ env: { CAD_OPTIMISE_MEMORY: '16' } });
    assert.match(capped.refused('optimise.memory', 'check', 'beam/arm', '--json'), /cad optimise beam\/arm/);
    assert.ok(
      !fs.existsSync(path.join(ws, '.cache', 'densities')) ||
        !fs.readdirSync(path.join(ws, '.cache', 'densities')).some((f) => f.endsWith('.json')),
      'nothing taken from the file',
    );
    // cad optimise, uncapped, reads it, and the check then builds from what it keeps
    assert.match(capped.run('optimise', 'beam/arm').stdout, /from the project's shipped result/);
    assert.doesNotMatch(capped('check', 'beam/arm'), /optimise\.memory/);
  } finally {
    done();
  }
});

test("a solid's shipped shape is held to a drawing's: a face that names a corner it does not have passes the file over", () => {
  const { ws, done } = workspace();
  try {
    fs.copyFileSync(path.join(BENCH, 'cad.config.json'), path.join(ws, 'cad.config.json'));
    fs.cpSync(path.join(BENCH, 'projects', 'showcase'), path.join(ws, 'projects', 'showcase'), { recursive: true });
    const file = path.join(ws, 'projects', 'showcase', 'results', 'twist.json'),
      s = JSON.parse(fs.readFileSync(file, 'utf8')),
      drawn = JSON.parse(zlib.inflateRawSync(Buffer.from(s.shape.drawn, 'base64')).toString('utf8'));
    const read = () =>
      inWs(
        ws,
        `const r = await m.readProblem('showcase', 'twist'), { discretise } = await import('@rulecad/topopt');
         const s = m.readShipped('showcase', 'twist', r, discretise(r.problem).grid);
         return { skipped: s.skipped ?? null, drawn: !!s.drawn };`,
      );
    assert.deepEqual(read(), { skipped: null, drawn: true });
    drawn.mesh.faces[0] = [0, 1, drawn.mesh.vertices.length];
    s.shape.drawn = zlib.deflateRawSync(Buffer.from(JSON.stringify(drawn))).toString('base64');
    fs.writeFileSync(file, JSON.stringify(s));
    assert.match(read().skipped, /twist\.json was not used: its shape's "mesh" is not what a drawing gives/);
    // (attack round) more triangles than cad reads from a mesh file (MESH_LIMITS, two million): a file of a few hundred
    // kilobytes that unpacks to millions held a check for many minutes
    drawn.mesh.faces = Array.from({ length: 2_000_001 }, () => [0, 1, 2]);
    s.shape.drawn = zlib.deflateRawSync(Buffer.from(JSON.stringify(drawn))).toString('base64');
    fs.writeFileSync(file, JSON.stringify(s));
    assert.ok(fs.statSync(file).size < 1024 * 1024);
    assert.match(read().skipped, /twist\.json was not used: its shape's "mesh" is not what a drawing gives/);
  } finally {
    done();
  }
});
