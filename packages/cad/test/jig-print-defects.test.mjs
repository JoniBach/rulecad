// A jig that does not print clean warns jig.print (issue #390). The kit's jigs are drawn to print clean on any printer
// its rule sets describe: nothing tried for this test made one that printcheck faults (the bridge, overhang, line, layer
// and first-layer figures of the workspace's x1c each changed; seven profiles from 10 to 40 mm). So the fault is seeded
// in the print check's verdict instead: @rulecad/printcheck is loaded, in this file's process only, through a hook that
// adds one warning to what it finds, and cad beams' jigs must pass that warning on as jig.print, by the jig and the
// part, at its level. (printcheck's own tests hold what it finds.) scripts/check-codes.mjs lists every finding code cad
// gives that still has no such case. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { workspace, write, CAD } from './helpers.mjs';

// printcheck as it is, with a warning added to every part it checks
const real = import.meta.resolve('@rulecad/printcheck'),
  seeded = `import { check as checked } from ${JSON.stringify(real)};
export * from ${JSON.stringify(real)};
export function check(...a) { return [...checked(...a), { level: 'warn', code: 'print.seeded', text: 'a seeded fault' }]; }
`,
  hooks = `export async function resolve(specifier, context, next) {
  if (specifier === '@rulecad/printcheck') return { url: ${JSON.stringify(`data:text/javascript,${encodeURIComponent(seeded)}`)}, shortCircuit: true };
  return next(specifier, context);
}
`;

test("a jig printcheck faults warns jig.print, naming the jig, at the fault's level", async () => {
  const { ws, done } = workspace();
  const was = process.cwd();
  try {
    // a post and an arm joined blind: a drill guide, a tap guide, a squaring corner and a length stop
    write(ws, 'projects/tee/project.json', { name: 'tee', material: 'PLA', objects: [] });
    write(ws, 'projects/tee/assemblies/tee.json', {
      title: 'tee',
      kind: 'fit',
      items: [
        { id: 'z1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [0, 0, 300] },
        { id: 'y1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 10, 150], to: [0, 210, 150] },
      ],
      joins: [{ kind: 'blind', a: 'y1.a', b: 'z1.front@150' }],
    });
    register(`data:text/javascript,${encodeURIComponent(hooks)}`);
    process.chdir(ws); // (the workspace is the folder cad runs in)
    const { buildAssembly } = await import(new URL('./lib/assembly.mjs', CAD).href);
    const { writeJigs } = await import(new URL('./lib/jigs.mjs', CAD).href);
    const r = await writeJigs(await buildAssembly('tee/tee'), { write: false }),
      print = r.findings.filter((x) => x.code === 'jig.print');
    assert.ok(print.length >= r.jigs.length, JSON.stringify(r.findings));
    assert.deepEqual([...new Set(print.map((x) => x.level))], ['warn']);
    assert.deepEqual([...new Set(print.map((x) => x.refs.check))], ['print.seeded']);
    assert.deepEqual(
      [...new Set(print.map((x) => x.refs.jig))].sort(),
      r.jigs.map((x) => x.name).sort(),
      'each jig named',
    );
  } finally {
    process.chdir(was);
    done();
  }
});
