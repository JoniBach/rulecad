#!/usr/bin/env node
// Make a project's shipped optimisation results again (issue #520): for each problem the project's objects are built
// from (each problem variable's default, in the objects project.json lists), the densities cad optimise finds, written to
// the project's results/<problem>.json for a check to read instead of optimising (packages/cad/lib/optimise.mjs,
// readShipped). Run it when packages/cad/test/shipped-results.test.mjs says a shipped result no longer matches: after
// SOLVER_VERSION is raised, or after a problem, or a rule set one reads, has changed.
//
//   node scripts/shipped-results.mjs [<project folder>] [--only <problem>] [--workspace <folder>]
//
// The project folder is examples/bench/projects/showcase unless one is given. The optimisation runs in a copy of the
// project in a folder of its own, so nothing is written into the kit's folders but the results; --workspace names a
// workspace to run in instead, holding the same project, whose kept densities (from a cad optimise run there, by this
// very code) are used rather than made again (they are then replaced there by the shipped ones, packed, and the shape
// drawn from those). A solid problem takes from minutes to an hour or more: what to expect is printed before each.
// Each file holds the densities, packed to 0.00001, and the shape drawn from them as packed, so a check reads both.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2),
  flag = (name) => {
    const i = args.indexOf(name);
    if (i < 0) return null;
    const v = args[i + 1];
    if (!v || v.startsWith('--')) throw new Error(`${name} takes a value`);
    args.splice(i, 2);
    return v;
  };
const only = flag('--only'),
  given = flag('--workspace');
if (args.some((a) => a.startsWith('--')))
  throw new Error(
    `usage: node scripts/shipped-results.mjs [<project folder>] [--only <problem>] [--workspace <folder>]`,
  );
const folder = path.resolve(args[0] ?? path.join(ROOT, 'examples/bench/projects/showcase')),
  project = path.basename(folder),
  kitWs = path.dirname(path.dirname(folder));
if (path.basename(path.dirname(folder)) !== 'projects' || !fs.existsSync(path.join(folder, 'project.json')))
  throw new Error(`${folder} is not a project folder (projects/<name>/project.json)`);

// The problems the project's objects are built from by default
const listed = JSON.parse(fs.readFileSync(path.join(folder, 'project.json'), 'utf8')).objects || [];
const refs = [
  ...new Set(
    listed.flatMap((o) => {
      const f = path.join(folder, 'objects', `${o}.json`);
      if (!fs.existsSync(f)) return [];
      return Object.values(JSON.parse(fs.readFileSync(f, 'utf8')).variables || {})
        .filter((v) => v.type === 'problem' && v.value && v.value !== 'none')
        .map((v) => String(v.value));
    }),
  ),
].filter((r) => !only || r === only);
if (!refs.length) throw new Error(`no problem to make${only ? ` named ${only}` : ''} in ${folder}`);

// The workspace the optimisation runs in: a copy of the project's (its config and the project, without its results),
// or the one given
let ws = given && path.resolve(given),
  made = false;
if (!ws) {
  ws = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-shipped-'));
  made = true;
  for (const f of ['cad.config.json', 'package.json'])
    if (fs.existsSync(path.join(kitWs, f))) fs.copyFileSync(path.join(kitWs, f), path.join(ws, f));
  fs.cpSync(folder, path.join(ws, 'projects', project), {
    recursive: true,
    filter: (src) => path.basename(src) !== 'results',
  });
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(ws, 'node_modules'), 'junction');
}
process.env.CAD_WORKSPACE = ws; // (read as the optimiser's module loads)
try {
  const lib = pathToFileURL(path.join(ROOT, 'packages/cad/lib/')).href;
  const { optimisation, readProblem, densitiesKey, shippedText, shippedFile, shapeKey } = await import(
      `${lib}optimise.mjs`
    ),
    { discretise } = await import('@rulecad/topopt'),
    { readCacheJson } = await import(`${lib}cache-file.mjs`),
    { paths } = await import(`${lib}workspace.mjs`);
  for (const ref of refs) {
    const r = await readProblem(project, ref),
      kept = paths.cache('densities', `${densitiesKey(r.problem)}.json`);
    // The densities: kept from an earlier run in the workspace by this very code, else optimised now
    if (!readCacheJson(kept))
      await optimisation(project, ref, {
        shipped: false,
        onRun: (why, estimate) => console.error(`optimising ${ref} (${why}): ${estimate}`),
      });
    const o = readCacheJson(kept),
      { grid } = discretise(r.problem);
    if (!o)
      throw new Error(`${ref}: its densities were not kept in ${ws}/.cache (is .cache a link, or the disc full?)`);
    // Then the shape, drawn from the densities as the shipped file packs them (to 0.00001), so a check that reads the
    // file's shape has the one it would draw from the file's densities: the workspace's kept result made way for it
    const inWs = shippedFile(project, ref);
    fs.mkdirSync(path.dirname(inWs), { recursive: true });
    fs.writeFileSync(inWs, shippedText(ref, r, o, grid));
    for (const f of [kept, paths.cache('optimise', `${shapeKey(r)}.json`)]) fs.rmSync(f, { force: true });
    console.error(`drawing ${ref} from its packed densities…`);
    const drawn = await optimisation(project, ref, { shipped: 'densities' });
    if (!drawn.shipped) throw new Error(`${ref}: the packed densities were not read back from ${inWs}`);
    const text = shippedText(ref, r, o, grid, drawn),
      out = path.join(folder, 'results', path.basename(inWs));
    fs.writeFileSync(inWs, text);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, text);
    console.log(
      `${path.relative(ROOT, out)}: ${Math.round(fs.statSync(out).size / 1024)} kB (${o.steps} steps, ${Math.round(o.seconds)} s to make)`,
    );
  }
} finally {
  if (made) {
    fs.unlinkSync(path.join(ws, 'node_modules')); // (the link first, by itself: the kit's own packages stay)
    fs.rmSync(ws, { recursive: true, force: true });
  }
}
