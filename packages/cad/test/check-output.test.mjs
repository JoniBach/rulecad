// How cad check reads (issue #526): a check ends with a tally of its findings, a long one says its warnings and
// failures again at its end, together, and --fails prints only those and the tally; each overlap says where it is (its
// box and centre); and a few mistakes get a did-you-mean or plain words: a rule set, an object or a kind of hole
// mistyped, a hole's depth mistyped, a surface left open, a 3MF that can't be opened, and the live view's stop once the
// run is over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { workspace, write as put, remove } from './helpers.mjs';

const BLOCK = {
  name: 'block',
  title: 'Block',
  version: '0.1.0',
  variables: { side: { value: 10, unit: 'mm', rule: 'A side' } },
};
const BLOCK_JS =
  "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.side, v.side, v.side], center: [v.side / 2, v.side / 2, v.side / 2] }) }\n";

// A row of blocks: a and b run 5 mm into each other in x and 8 mm in y (400 mm³, in the box x 5..10, y 2..10,
// z 0..10), c and d 1 mm into each other in x (100 mm³: x 49..50), and the rest 20 mm apart, each pair of
// neighbours held by a fit that passes: some twenty findings that pass, and one that fails
function row(ws) {
  const write = (f, x) => put(ws, f, x);
  write('projects/home/project.json', { name: 'home', material: 'PLA', objects: ['block'] });
  write('projects/home/objects/block.json', BLOCK);
  write('projects/home/objects/block.js', BLOCK_JS);
  const spaced = Array.from({ length: 22 }, (_, i) => ({ id: `s${i}`, object: 'block', at: [0, 100 + i * 30, 0] }));
  write('projects/home/assemblies/row.json', {
    title: 'A row of blocks',
    items: [
      { id: 'a', object: 'block', at: [0, 0, 0] },
      { id: 'b', object: 'block', at: [5, 2, 0] },
      { id: 'c', object: 'block', at: [40, 0, 0] },
      { id: 'd', object: 'block', at: [49, 0, 0] },
      ...spaced,
    ],
    fits: spaced.slice(1).map((s, i) => ({ a: spaced[i].id, b: s.id, min: 0, max: 100 })),
  });
}
// The lines a check printed that carry a mark: ✓ pass, · note, ! warning, ✗ failure
const marked = (out) => out.split('\n').filter((l) => /^ {2}[✓·!✗] /.test(l));

test('a long check ends with its tally, and its failures said again at the end; --fails prints only those and the tally; --json adds the tally', () => {
  const { ws, cad, done } = workspace();
  try {
    row(ws);
    const r = cad.run('check', 'home/row');
    assert.equal(r.status, 1, r.out);
    const lines = r.stdout.trimEnd().split('\n'),
      all = marked(r.stdout);
    assert.ok(all.length > 20, `a long check (${all.length} findings)`);
    // the tally ends it, with the counts of each level
    const n = (mark) => all.filter((l) => l.startsWith(`  ${mark} `)).length;
    const fails = n('✗') / 2, // (said twice: in its place and at the end)
      passes = n('✓');
    assert.equal(fails, 1, r.stdout);
    assert.match(lines.at(-1), new RegExp(`^ {2}${passes} pass, (\\d+ notes?, )?${fails} fail$`), r.stdout);
    // the failure is said again just before the tally, under a line that says so
    assert.match(lines.at(-3), /^ {2}The one to look at again, together:$/, r.stdout);
    assert.match(lines.at(-2), /^ {2}✗ a\.body and b\.body overlap/, r.stdout);
    assert.ok(lines.indexOf(lines.at(-2)) < lines.length - 2, 'and is in its place among the rest too');

    // --fails: the warnings and failures, and the tally, only
    const f = cad.run('check', 'home/row', '--fails');
    assert.equal(f.status, 1, f.out);
    const shown = f.stdout.trimEnd().split('\n').slice(1); // (after the title)
    assert.deepEqual(shown, [lines.at(-2), lines.at(-1)], f.stdout);

    // --json: the findings as they were, and the tally beside them; --fails with it: only the failure, tallied all
    const j = cad.run('check', 'home/row', '--json').json;
    assert.deepEqual(j.tally, {
      pass: j.findings.filter((x) => x.level === 'pass').length,
      info: j.findings.filter((x) => x.level === 'info').length,
      warn: 0,
      fail: 1,
    });
    assert.equal(j.tally.pass, passes);
    const jf = cad.run('check', 'home/row', '--json', '--fails').json;
    assert.deepEqual(
      jf.findings.map((x) => x.level),
      ['fail'],
    );
    assert.deepEqual(jf.tally, j.tally);
  } finally {
    done();
  }
});

test('a short check ends with its tally, which names only the levels it has, and says nothing twice', () => {
  const { ws, cad, done } = workspace();
  try {
    row(ws);
    const out = cad('check', 'home/block');
    const lines = out.trimEnd().split('\n');
    // (a level with none is left out: nothing failing, no "fail")
    assert.match(lines.at(-1), /^ {2}\d+ pass$/, out);
    assert.doesNotMatch(out, /fail/i, out);
    const all = marked(out);
    assert.equal(new Set(all).size, all.length, out);
  } finally {
    done();
  }
});

// Each overlap: its box and centre in its entry of refs.overlaps and in its words; the finding at the largest's
function overlapsSay(findings) {
  const [o] = findings.filter((x) => x.code === 'overlap');
  assert.equal(o.level, 'fail', JSON.stringify(o));
  const by = Object.fromEntries(o.refs.overlaps.map((x) => [`${x.a} ${x.b}`, x]));
  const ab = by['a.body b.body'],
    cd = by['c.body d.body'];
  assert.ok(ab && cd, JSON.stringify(o.refs.overlaps));
  const near = (x, want) => x.every((v, k) => Math.abs(v - want[k]) < 1e-3);
  assert.ok(near(ab.box.lo, [5, 2, 0]) && near(ab.box.hi, [10, 10, 10]), JSON.stringify(ab));
  assert.ok(near(ab.centre, [7.5, 6, 5]), JSON.stringify(ab));
  assert.ok(near(cd.box.lo, [49, 0, 0]) && near(cd.box.hi, [50, 10, 10]), JSON.stringify(cd));
  assert.ok(near(cd.centre, [49.5, 5, 5]), JSON.stringify(cd));
  // the finding is where the largest is (a and b's: 400 mm³ against c and d's 100)
  assert.ok(ab.volume > cd.volume);
  assert.ok(near(o.at, ab.centre), JSON.stringify(o.at));
  assert.deepEqual(o.box, ab.box);
  assert.match(o.text, /a\.body and b\.body overlap by 400 mm³, centred at \[7\.5, 6, 5\] in a space 5 × 8 × 10 mm/);
  assert.match(o.text, /c\.body and d\.body overlap by 100 mm³, centred at \[49\.5, 5, 5\] in a space 1 × 10 × 10 mm/);
}

test('each overlapping pair says where it is: its box and centre, measured by Manifold and by JSCAD, and kept with its volume', () => {
  const { ws, cad, done } = workspace();
  try {
    row(ws);
    overlapsSay(cad.findings('check', 'home/row', '--json'));
    // kept: each overlap with its box beside its volume (the file's first line vouches for it as the workspace's own),
    // and the second check reads them from there, boxes and all
    const text = fs.readFileSync(path.join(ws, '.cache', 'overlaps.json'), 'utf8'),
      entries = Object.values(JSON.parse(text.slice(text.indexOf('\n') + 1)));
    assert.ok(
      entries.some((x) => x?.volume > 0 && x.box?.lo && x.box?.hi),
      'an overlap is kept with its box',
    );
    overlapsSay(cad.run('check', 'home/row', '--json').json.findings);
    // without manifold-3d, JSCAD's measure gives the same boxes
    put(
      ws,
      'hooks.mjs',
      "export async function resolve(s, c, next) { if (s === 'manifold-3d' || s.startsWith('manifold-3d/')) throw Object.assign(new Error(`Cannot find package '${s}'`), { code: 'ERR_MODULE_NOT_FOUND' }); return next(s, c); }\n",
    );
    put(
      ws,
      'hide-manifold.mjs',
      `import { register } from 'node:module';\nregister(${JSON.stringify(pathToFileURL(path.join(ws, 'hooks.mjs')).href)});\n`,
    );
    const hidden = cad.with({ node: ['--import', pathToFileURL(path.join(ws, 'hide-manifold.mjs')).href] });
    overlapsSay(hidden.findings('check', 'home/row', '--json'));
  } finally {
    done();
  }
});

test('a rule set, an object or a kind of hole one or two letters out, and a hole whose depth is mistyped, each get a did-you-mean', () => {
  const { ws, cad, done } = workspace();
  try {
    const write = (f, x) => put(ws, f, x);
    write('projects/home/project.json', { name: 'home', material: 'PLA', objects: ['block', 'held', 'kinds', 'deep'] });
    write('projects/home/objects/block.json', BLOCK);
    write('projects/home/objects/block.js', BLOCK_JS);
    write('rules/headphones.json', {
      name: 'headphones',
      rules: { band: { value: 38, unit: 'mm', rule: 'The band, measured', source: 'measured' } },
    });
    write('projects/home/objects/held.json', { ...BLOCK, name: 'held', uses: ['headphone'] });
    write('projects/home/objects/held.js', BLOCK_JS);
    cad.refused(
      /no rule set "headphone" \(rules\/headphone\.json\): did you mean "headphones"\?/,
      'check',
      'home/held',
    );
    cad.refused(
      /no design at projects[\\/]home[\\/]objects[\\/]blok\.\{js,json\}: did you mean "block"\?/,
      'check',
      'home/blok',
    );
    const hole = (name, options) => {
      write(`projects/home/objects/${name}.json`, { ...BLOCK, name });
      write(
        `projects/home/objects/${name}.js`,
        `import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return jscad.booleans.subtract(cuboid({ size: [v.side, v.side, v.side], center: [v.side / 2, v.side / 2, v.side / 2] }), v.fixings.hole('M3', { ${options}, at: [v.side / 2, v.side / 2, v.side] })) }\n`,
      );
    };
    hole('kinds', "kind: 'clearnce', depth: v.side");
    cad.refused(/kind is clearance, .* \(got "clearnce": did you mean "clearance"\?\)/, 'check', 'home/kinds');
    hole('deep', 'dpeth: v.side');
    cad.refused(/hole needs depth, .* \(it was given "dpeth": did you mean depth\?\)/, 'check', 'home/deep');
  } finally {
    done();
  }
});

test("cad check fails a surface left open, and says what a polyhedron's faces are where they are raw numbers", () => {
  const { ws, cad, done } = workspace();
  try {
    const write = (f, x) => put(ws, f, x);
    write('projects/home/project.json', { name: 'home', material: 'PLA', objects: ['open'] });
    write('projects/home/objects/open.json', { ...BLOCK, name: 'open' });
    write(
      'projects/home/objects/open.js',
      `import jscad from '@jscad/modeling'
const { polyhedron } = jscad.primitives
export function main (v) {
  const s = v.side
  const points = [[0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0], [0, 0, s], [s, 0, s], [s, s, s], [0, s, s]]
  const faces = [[0, 3, 2, 1], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
  return polyhedron({ points, faces })
}
`,
    );
    const findings = cad.findings('check', 'home/open', '--json');
    const closed = findings.find((x) => x.code === 'print.closed');
    assert.equal(closed.level, 'fail', JSON.stringify(closed));
    assert.match(closed.text, /4 edges with nothing on the other side/);
    assert.match(closed.text, /cad check fails a surface that is not closed/);
    const raw = findings.find((x) => x.code === 'lint.numbers');
    assert.equal(raw.level, 'fail');
    assert.match(raw.text, /Line 6 lists a polyhedron's faces, which number its corners rather than measure anything/);
    assert.deepEqual(raw.refs.faces, [6]);
    // cad plates checks each bed as cad check does: the open part fails there too, on the plate the plates command
    // writes and when that plate is checked by name
    write('projects/home/assemblies/kit.json', {
      title: 'Kit',
      kind: 'fit',
      items: [{ id: 'o', object: 'open', at: [0, 0, 0] }],
    });
    const plates = cad.run('plates', 'home/kit', '--json');
    const onBed = plates.json.checks.flatMap((x) => x.findings).filter((x) => x.code === 'print.closed');
    assert.deepEqual(
      onBed.map((x) => x.level),
      ['fail'],
      JSON.stringify(onBed),
    );
    const plate = plates.json.plates[0].name;
    const checked = cad.findings('check', `home/${plate}`, '--json').filter((x) => x.code === 'print.closed');
    assert.deepEqual(
      checked.map((x) => x.level),
      ['fail'],
      JSON.stringify(checked),
    );
  } finally {
    done();
  }
});

test(
  "cad export --open, where the 3MF can't be opened, says the file is written and what to do, not the program's words alone",
  { skip: process.platform === 'win32' && 'explorer opens any file Windows has' },
  () => {
    const { ws, cad, done } = workspace();
    const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-open-'));
    try {
      const write = (f, x) => put(ws, f, x);
      write('projects/home/project.json', { name: 'home', material: 'PLA', objects: ['block'] });
      write('projects/home/objects/block.json', BLOCK);
      write('projects/home/objects/block.js', BLOCK_JS);
      // the program that opens a file, standing in for one that can't (macOS's open with no Bambu Studio)
      const name = process.platform === 'darwin' ? 'open' : 'xdg-open';
      fs.writeFileSync(
        path.join(bin, name),
        '#!/bin/sh\necho "Unable to find application named \'Bambu Studio\'" >&2\nexit 1\n',
        { mode: 0o755 },
      );
      const out = cad
        .with({ env: { PATH: `${bin}${path.delimiter}${process.env.PATH}` } })
        .refused(/is written, but/, 'export', 'home/block', '--open');
      assert.match(out, /exports[\\/]home[\\/]block@0\.1\.0\.3mf is written, but/, out);
      assert.match(out, /Unable to find application named 'Bambu Studio'/, out);
      assert.match(out, /open the file in the slicer you use/i, out);
      assert.doesNotMatch(out, /Command failed|\n\s+at /, out);
      assert.ok(fs.existsSync(path.join(ws, 'exports/home/block@0.1.0.3mf')));
    } finally {
      remove(bin);
      done();
    }
  },
);

test("the live view's stop, once the run is over and its end is being shown, ends the view at once", async () => {
  const { liveView } = await import('../lib/live.mjs');
  const view = await liveView({ port: 0, title: 'a run' });
  const port = Number(new URL(view.url).port);
  let ended = false;
  const closed = view.close('finished', { hold: 10 * 60e3 }).then(() => (ended = true));
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(ended, false, 'the end is shown for a while');
  const said = await new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method: 'POST',
        path: '/stop',
        headers: { host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}` },
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode, body }));
      },
    );
    req.on('error', reject);
    req.end();
  });
  assert.deepEqual(said, { status: 200, body: 'stopped' });
  await Promise.race([closed, new Promise((_, no) => setTimeout(() => no(new Error('the view kept running')), 5000))]);
  assert.equal(ended, true);
});
