// The overlap check on meshes with seams. A JSCAD union can leave a film across a bore where two of its solids meet
// (here a gear's top face and the drum unioned onto it): a face of no thickness, its edges open. JSCAD's intersection of
// that wheel with the shaft in its bore is then the film clipped to the shaft, a flat disc, and JSCAD measures a flat
// disc's "volume" to the world's origin: 19.51 mm² × 6 mm / 3 = 39.018 mm³ at the gear's top, more the higher it sits.
// The check reported that as an overlap, though no material is in the bore. Now a film measures nothing, alone or
// beside a real overlap: the same wheel on a shaft too wide for its bore fails by the same volume as a wheel with no
// film. A real overlap still fails, with Manifold and without it; one under 0.5 mm³ measured only by JSCAD is a warning
// that names Manifold; faces that are no film and close into no solid still fail, as a rough figure.
// The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { workspace, object, write as put, findingsOf, runCad } from './helpers.mjs';

// The wheel: a 36-tooth spur gear with a 5.5 mm bore, a drum and a flared flange unioned on, the bore cut through,
// all in JSCAD; then what the union left at its seams: a film across the bore (a flat 32-sided face at the gear's
// top), two films (that one, and one facing down where the drum meets the flange), a tent (two faces meeting at a
// point, which are no film and enclose nothing either), or nothing
const WHEEL = (seam) => `import jscad from '@jscad/modeling'
const { cylinder, cylinderElliptic } = jscad.primitives
const { geom3, poly3 } = jscad.geometries
export function main (v) {
  const g = v.gears.spur({ module: v.module, teeth: v.teeth, width: v.width, bore: v.bore })
  const drum = cylinder({ radius: 9, height: 12, center: [0, 0, v.width + 6] })
  const flange = cylinderElliptic({ startRadius: [9, 9], endRadius: [13, 13], height: 4, center: [0, 0, v.width + 14] })
  const wheel = v.ops.subtract(v.ops.union(g, drum, flange), cylinder({ radius: v.bore / 2, height: 80, center: [0, 0, 10] }))
  const r = v.bore / 2, z = v.width
  const film = (h) => Array.from({ length: 32 }, (_, i) => [r * Math.cos((i * Math.PI) / 16), r * Math.sin((i * Math.PI) / 16), h])
  const seam = ${
    {
      film: '[film(z)]',
      films: '[film(z), film(z + 12).reverse()]',
      tent: '[[[-r, -1, z], [r, -1, z], [0, 0, z + 1]], [[r, 1, z], [-r, 1, z], [0, 0, z + 1]]]',
      none: '[]',
    }[seam]
  }
  return geom3.create([...geom3.toPolygons(wheel), ...seam.map((p) => poly3.create(p))])
}
`;
const GEAR = {
  variables: {
    module: { value: 1.5, unit: 'mm', rule: 'Tooth size' },
    teeth: { value: 36, rule: 'Teeth' },
    width: { value: 6, unit: 'mm', rule: 'Face width' },
    bore: { value: 5.5, unit: 'mm', rule: 'Shaft bore' },
  },
};
const SHAFT =
  "import jscad from '@jscad/modeling'\nexport function main (v) { return jscad.primitives.cylinder({ radius: v.d / 2, height: 40, center: [0, 0, 20] }) }\n";
const BLOCK =
  "import jscad from '@jscad/modeling'\nexport function main (v) { return jscad.primitives.cuboid({ size: [v.side, v.side, v.side], center: [v.side / 2, v.side / 2, v.side / 2] }) }\n";

// A workspace whose runs can leave Manifold out. manifold-3d is installed in this repository, so it is hidden from a
// run: importing it fails, as it does where it was never installed (as test/flush-overlap.test.mjs does)
function seamed() {
  const { ws, cad, done } = workspace(),
    write = (f, x) => put(ws, f, x);
  write(
    'hooks.mjs',
    "export async function resolve(s, c, next) { if (s === 'manifold-3d' || s.startsWith('manifold-3d/')) throw Object.assign(new Error(`Cannot find package '${s}'`), { code: 'ERR_MODULE_NOT_FOUND' }); return next(s, c); }\n",
  );
  write(
    'hide-manifold.mjs',
    `import { register } from 'node:module';\nregister(${JSON.stringify(pathToFileURL(path.join(ws, 'hooks.mjs')).href)});\n`,
  );
  object(ws, 'winder/block', { variables: { side: { value: 10, unit: 'mm', rule: 'A side' } } }, BLOCK);
  return {
    ws,
    write,
    done,
    manifold: cad,
    jscad: cad.with({ node: ['--import', pathToFileURL(path.join(ws, 'hide-manifold.mjs')).href] }),
  };
}
const pairs = (f) => (f?.refs?.overlaps ?? []).map((x) => `${x.a}/${x.b}`).sort();
const volume = (f, a) => f.refs.overlaps.find((x) => x.a === a).volume;

test("a JSCAD wheel's seam film across its bore is no overlap with its shaft, and hides no real one; a real 1 mm³ overlap fails with Manifold and without; a small one without Manifold warns", () => {
  const { ws, write, done, manifold, jscad } = seamed();
  try {
    for (const seam of ['film', 'films', 'tent', 'none']) object(ws, `winder/${seam}`, GEAR, WHEEL(seam));
    for (const [name, d] of [
      ['shaft', 5],
      ['wide', 6],
    ])
      object(ws, `winder/${name}`, { variables: { d: { value: d, unit: 'mm', rule: 'Shaft' } } }, SHAFT);
    // Each pair well apart from the others. With nothing in the bore but the shaft that fits it: the wheel at the
    // origin, and again higher up (where the film's misread grew, to 92.3 mm³ in the reviewer's assembly), and the
    // wheel with two films. With a real overlap: the wheel with its film, and the wheel with none, each on a shaft
    // 0.5 mm too wide for the bore; two blocks into each other by 1 × 1 × 1 mm at a corner, and two by
    // 0.5 × 0.5 × 1 mm. And the tented wheel on the shaft that fits: faces through the shaft that close into nothing
    write('projects/winder/assemblies/drive.json', {
      title: 'Drive',
      items: [
        { id: 'wheel', object: 'film', at: [0, 0, 0] },
        { id: 's', object: 'shaft', at: [0, 0, -5] },
        { id: 'high', object: 'film', at: [0, 100, 8.2] },
        { id: 'hs', object: 'shaft', at: [0, 100, 3.2] },
        { id: 'two', object: 'films', at: [0, 200, 0] },
        { id: 'os', object: 'shaft', at: [0, 200, -5] },
        { id: 'tight', object: 'film', at: [100, 0, 0], rotate: [30, 20, 0] },
        { id: 'ts', object: 'wide', at: [100, 0, 0], rotate: [30, 20, 0] },
        { id: 'plain', object: 'none', at: [100, 100, 0] },
        { id: 'ps', object: 'wide', at: [100, 100, 0] },
        { id: 'tented', object: 'tent', at: [100, 200, 0] },
        { id: 'es', object: 'shaft', at: [100, 200, -5] },
        { id: 'a', object: 'block', at: [200, 0, 0] },
        { id: 'b', object: 'block', at: [209, 9, 9] },
        { id: 'c', object: 'block', at: [300, 0, 0] },
        { id: 'd', object: 'block', at: [309.5, 9.5, 9] },
      ],
    });
    const overlaps = (c) => findingsOf(c.run('check', 'winder/drive', '--json')).filter((x) => x.code === 'overlap');
    const nothing = /wheel\.body|high\.body|two\.body/;

    // Without Manifold (JSCAD measures every pair)
    const alone = overlaps(jscad);
    const fail = alone.find((x) => x.level === 'fail'),
      warn = alone.find((x) => x.level === 'warn');
    assert.equal(alone.length, 2, JSON.stringify(alone));
    assert.deepEqual(
      pairs(fail),
      ['a.body/b.body', 'plain.body/ps.body', 'tented.body/es.body', 'tight.body/ts.body'],
      JSON.stringify(alone),
    );
    assert.match(fail.text, /a\.body and b\.body overlap by 1 mm³/);
    // the film beside a real overlap changes nothing: the wheel with it, turned in space, measures what the wheel
    // without it does (once only a warning that it "may overlap", by a volume the film had moved)
    assert.match(fail.text, /tight\.body and ts\.body overlap by 97\.402 mm³/);
    assert.match(fail.text, /plain\.body and ps\.body overlap by 97\.402 mm³/);
    assert.ok(Math.abs(volume(fail, 'tight.body') - volume(fail, 'plain.body')) < 1e-6, JSON.stringify(fail.refs));
    // faces that are no film and close into no solid: still a failure, said to be rough, with what settles it
    assert.match(fail.text, /tented\.body and es\.body overlap by about [\d.]+ mm³/);
    assert.deepEqual(
      fail.refs.overlaps.filter((x) => x.rough).map((x) => x.a),
      ['tented.body'],
    );
    assert.match(
      fail.text,
      /"About": JSCAD measured faces there that don't close into a solid.*npm install manifold-3d/,
    );
    assert.deepEqual(pairs(warn), ['c.body/d.body'], JSON.stringify(alone));
    assert.match(warn.text, /c\.body and d\.body may overlap by 0\.25 mm³/);
    assert.match(warn.text, /npm install manifold-3d/);
    assert.match(warn.text, /"engine": "manifold" in cad\.config\.json/);
    assert.deepEqual(warn.refs.overlaps[0].seam, 'small');
    assert.doesNotMatch(JSON.stringify(alone), nothing, 'a film is no overlap');

    // With Manifold: the blocks are measured exactly, and both fail; the wheels with stray faces, which Manifold can't
    // read as closed solids, fall back to JSCAD's measure, as above
    const exact = overlaps(manifold);
    assert.equal(exact.length, 1, JSON.stringify(exact));
    assert.equal(exact[0].level, 'fail');
    assert.deepEqual(
      pairs(exact[0]),
      ['a.body/b.body', 'c.body/d.body', 'plain.body/ps.body', 'tented.body/es.body', 'tight.body/ts.body'],
      JSON.stringify(exact),
    );
    assert.match(exact[0].text, /tight\.body and ts\.body overlap by 97\.402 mm³/);
    assert.match(exact[0].text, /"About".*Manifold couldn't read one part of each such pair as a closed solid/);
    assert.doesNotMatch(JSON.stringify(exact), nothing, 'a film is no overlap');
  } finally {
    done();
  }
});

test('a sweep through a small overlap only JSCAD measured warns that the parts may hit, as the overlap check does of them standing still; through a larger one, or measured by Manifold, it fails', () => {
  const { write, done, manifold, jscad } = seamed();
  try {
    // A block slid down past the corner of another, into it by 0.5 × 0.5 mm × how far it has come: 0.125 mm³ a step
    // of 0.5 mm, so 0.375 mm³ at 1.5 mm and 0.75 mm³ at 3 mm
    const slide = (reach) =>
      write('projects/winder/assemblies/slide.json', {
        title: 'Slide',
        items: [
          { id: 'c', object: 'block' },
          { id: 'd', object: 'block' },
        ],
        joints: [
          {
            id: 'drop',
            type: 'prismatic',
            parent: { at: [9.5, 9.5, 10], axis: [0, 0, 1] },
            child: { item: 'd', at: [0, 0, 0], axis: [0, 0, 1] },
            min: -reach,
            max: 0,
          },
        ],
      });
    const swept = (c) =>
      findingsOf(c.run('check', 'winder/slide', '--sweep', '--steps', '2', '--json')).find((x) => x.code === 'sweep');

    slide(1.5);
    const doubt = swept(jscad);
    assert.equal(doubt.level, 'warn', doubt.text);
    assert.match(
      doubt.text,
      /sweep drop, -1\.5 to 0 mm in 2 steps: -1\.5 to -0\.75 ?mm: c\.body may hit d\.body\. "May hit"/,
    );
    assert.match(doubt.text, /npm install manifold-3d/);
    assert.match(doubt.card, /may collide/);
    const sure = swept(manifold);
    assert.equal(sure.level, 'fail', sure.text);
    assert.match(sure.text, /-1\.5 to -0\.75 ?mm: c\.body hits d\.body$/);

    slide(3);
    const both = swept(jscad);
    assert.equal(both.level, 'fail', both.text);
    assert.match(both.text, /-3 to -1\.5 ?mm: c\.body hits d\.body; c\.body may hit d\.body\. "May hit"/);
    assert.match(both.card, /collides/);
  } finally {
    done();
  }
});

test('the workspace\'s "engine" in cad.config.json: an object\'s own engine wins, and a misspelt one is refused, also for an object that names its own', () => {
  const ENGINE =
    "import jscad from '@jscad/modeling'\nexport function main (v) { console.log(`booleans by ${v.ops.engine}`); return v.ops.union(jscad.primitives.cuboid({ size: [4, 4, 4] })) }\n";
  const { ws, done } = workspace({ engine: 'manifold' });
  try {
    object(ws, 'p/plain', { variables: {} }, ENGINE);
    object(ws, 'p/own', { engine: 'jscad', variables: {} }, ENGINE);
    object(ws, 'p/named', { engine: 'manifold', variables: {} }, ENGINE);
    const env = { CAD_ENGINE: '', CAD_NO_CACHE: '1' };
    assert.match(runCad(ws, ['check', 'p/plain'], { env }).out, /booleans by manifold/);
    assert.match(runCad(ws, ['check', 'p/own'], { env }).out, /booleans by jscad/);
    put(ws, 'cad.config.json', { engine: 'Manifold' });
    for (const ref of ['p/plain', 'p/named']) {
      const r = runCad(ws, ['check', ref, '--json'], { env });
      assert.equal(r.json?.error?.code, 'engine.unknown', r.out);
      assert.match(r.json.error.message, /"engine" in cad\.config\.json is "Manifold": it should be "manifold"/);
    }
  } finally {
    done();
  }
});
