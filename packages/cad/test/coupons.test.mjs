// The coupons in a maker's own workspace (issue #424): cad coupons adds them to a fresh npm create rulecad workspace,
// a figure read off one is written back with no assembly, and what was measured comes out as a diff of the kit's rule
// sets to send upstream. The shared helpers are in ./helpers.mjs; the coupons' own write-backs are tested, on the
// bench, in measure.test.mjs, and cad measured with an assembly in measured.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { workspace, CAD, SLOW, remove } from './helpers.mjs';
import { load as loadFixings, magnetSeatModel } from '@rulecad/fixings';
import pla from '@rulecad/rules/pla.json' with { type: 'json' };

const TEMPLATE = fileURLToPath(new URL('../create-rulecad/template/', CAD)),
  COUPONS = fileURLToPath(new URL('./templates/coupons/', CAD)),
  BENCH = fileURLToPath(new URL('../../examples/bench/projects/benchmarks/', CAD)),
  KIT = fileURLToPath(new URL('../rules/', CAD));
// a fresh workspace as npm create rulecad makes one: the template, copied
const fresh = () => {
  const w = workspace();
  fs.cpSync(TEMPLATE, w.ws, { recursive: true });
  return w;
};
const read = (ws, f) => fs.readFileSync(path.join(ws, f), 'utf8');

test("the coupons cad coupons adds are the bench's, file for file", () => {
  // (the bench in examples/ is where they are designed and printed; the copy in cad's package is what a maker gets)
  for (const f of fs.readdirSync(path.join(COUPONS, 'objects')))
    assert.equal(
      fs.readFileSync(path.join(COUPONS, 'objects', f), 'utf8'),
      fs.readFileSync(path.join(BENCH, 'objects', f), 'utf8'),
      `templates/coupons/objects/${f} is examples/bench/projects/benchmarks/objects/${f}: copy it across again`,
    );
  const project = JSON.parse(fs.readFileSync(path.join(COUPONS, 'project.json'), 'utf8'));
  assert.deepEqual(project.objects, ['fixings-coupon', 'holds-coupon', 'slot-coupon']);
  // every row of the bench sheet the coupons measure is in theirs, under the same number, its commands made the
  // maker's: no assembly, no bench project
  const sheet = fs.readFileSync(path.join(COUPONS, 'MEASURE.md'), 'utf8'),
    rows = (t) => t.split('\n').filter((l) => /^\| \d+ \|/.test(l));
  const want = rows(fs.readFileSync(path.join(BENCH, 'MEASURE.md'), 'utf8')).filter((l) => {
    const n = Number(l.split('|')[1]);
    return (n >= 22 && n <= 33) || (n >= 40 && n <= 47);
  });
  assert.deepEqual(
    rows(sheet).map((l) => l.split('|')[1].trim()),
    want.map((l) => l.split('|')[1].trim()),
  );
  assert.doesNotMatch(
    sheet,
    /benchmarks\/(fixings|slot)-test|cad measured (benchmarks|coupons)\//,
    "no command names the bench's assemblies, nor needs one",
  );
  assert.match(sheet, /cad measured printer\.pilot_m4=<figure>/);
  assert.match(sheet, /cad measured --export/);
});

test("the coupons' magnet row gives the wall's stress and PLA's strength as cad check does", async () => {
  await loadFixings();
  const wall = (magnet) =>
    magnetSeatModel(magnet, { fit: 'press', material: 'pla' }).findings.find((f) => f.code === 'magnet.wall');
  // by hand, p = E i / d / (1 + ν): 2580 × 0.1 / 8 / 1.36 = 23.7 MPa, and on 6 mm 2580 × 0.1 / 6 / 1.36 = 31.6
  const [big, small] = ['disc magnet 8x3', 'disc magnet 6x3'].map((m) => Number(/([\d.]+) MPa/.exec(wall(m).text)[1]));
  assert.deepEqual([big.toFixed(1), small.toFixed(1)], ['23.7', '31.6']);
  for (const dir of [COUPONS, BENCH])
    assert.ok(
      fs
        .readFileSync(path.join(dir, 'MEASURE.md'), 'utf8')
        .includes(
          `(${big.toFixed(1)} MPa for 8 × 3, ${small.toFixed(1)} MPa for 6 × 3, against ${pla.rules.strength.value})`,
        ),
      `${dir}: row 44`,
    );
});

test('a fresh workspace adds the coupons, writes a figure back with no assembly, and exports it as a diff of the kit', () => {
  const { ws, cad, done } = fresh();
  try {
    // the route the guide gives
    assert.match(cad('coupons'), /made projects\/coupons/);
    for (const f of [
      'MEASURE.md',
      'project.json',
      'assemblies/fixings-test.json',
      'assemblies/slot-test.json',
      'objects/fixings-coupon.js',
      'objects/holds-coupon.json',
      'objects/slot-coupon.js',
    ])
      assert.ok(fs.existsSync(path.join(ws, 'projects/coupons', f)), f);
    cad.refused(/projects\/coupons is here already/, 'coupons');

    // a figure off the coupon, with no assembly: written as measured, its source the coupon in this workspace
    const out = cad('measured', 'x1c.pilot_m4=3.3', 'x1c.nut_fit=0.1');
    assert.match(out, /x1c\.pilot_m4: measured 3\.3 mm, predicted 3\.75/);
    assert.match(out, /kept in ledger\.jsonl/);
    const x1c = JSON.parse(read(ws, 'rules/x1c.json')).rules;
    assert.deepEqual(
      [x1c.pilot_m4.value, x1c.pilot_m4.kind, x1c.pilot_m4.source],
      [3.3, 'measured', 'the fixings coupon (projects/coupons/MEASURE.md)'],
    );
    assert.doesNotMatch(JSON.stringify(x1c.pilot_m4), /examples\/bench/, "a path the maker's workspace does not have");
    assert.match(x1c.pilot_m4.rule, /in the plastic it was printed in/, 'no plastic is known without a project');
    assert.equal(x1c.nut_fit.value, 0.1);
    const ledger = read(ws, 'ledger.jsonl').trim().split('\n').map(JSON.parse);
    assert.deepEqual(
      ledger.map((e) => [e.assembly, e.name, e.measured, e.moved]),
      [
        [null, 'x1c.pilot_m4', 3.3, []],
        [null, 'x1c.nut_fit', 0.1, []],
      ],
    );
    assert.match(cad('history'), /x1c\.pilot_m4: measured 3\.3 mm, predicted 3\.75/);
    // a name no rule has, with no assembly to predict it: refused, and how to give one said
    cad.refused(
      /x1c has no rule "nonesuch": --rule "what it is" to add it, or give the assembly/,
      'measured',
      'x1c.nonesuch=1',
    );
    // a slip is still a slip without an assembly
    cad.refused(/is of the other sign/, 'measured', 'x1c.fit=-0.2');
    // and a row struck from the workspace's ledger
    assert.match(cad('measured', '--strike', ledger[1].date, 'x1c.nut_fit'), /struck a row from ledger\.jsonl/);
    assert.equal(read(ws, 'ledger.jsonl').trim().split('\n').length, 1);

    // the export: a diff of the kit's x1c.json that adds the two (nut_fit is still in rules/x1c.json, which the strike
    // leaves as it is), and not the kit's own measured pilot_m3, which the copy holds as the kit does
    const diff = cad('measured', '--export');
    assert.match(diff, /^--- a\/packages\/rules\/x1c\.json\n\+\+\+ b\/packages\/rules\/x1c\.json\n@@ /);
    assert.doesNotMatch(diff, /pilot_m3/);
    const json = cad.json('measured', '--export', '--json');
    assert.deepEqual(
      json.sets.map((x) => [x.file, x.rules.map((r) => [r.name, r.value, r.kit])]),
      [
        [
          'packages/rules/x1c.json',
          [
            ['x1c.pilot_m4', 3.3, null],
            ['x1c.nut_fit', 0.1, null],
          ],
        ],
      ],
    );
    // applied to the kit's own file it gives the kit's set with the two measured figures, and nothing else changed
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-upstream-'));
    try {
      fs.mkdirSync(path.join(repo, 'packages/rules'), { recursive: true });
      fs.copyFileSync(path.join(KIT, 'x1c.json'), path.join(repo, 'packages/rules/x1c.json'));
      fs.writeFileSync(path.join(repo, 'measured.diff'), diff);
      execFileSync('git', ['apply', 'measured.diff'], { cwd: repo });
      const kit = JSON.parse(fs.readFileSync(path.join(KIT, 'x1c.json'), 'utf8')),
        sent = JSON.parse(fs.readFileSync(path.join(repo, 'packages/rules/x1c.json'), 'utf8'));
      assert.deepEqual(sent.rules.pilot_m4, x1c.pilot_m4);
      assert.deepEqual(sent.rules.nut_fit, x1c.nut_fit);
      delete sent.rules.pilot_m4;
      delete sent.rules.nut_fit;
      assert.deepEqual(sent, kit);
    } finally {
      remove(repo);
    }

    // the slot coupon checks clean here, with none of the bench's own rule sets
    const findings = cad.findings('check', 'coupons/slot-test', '--json');
    assert.deepEqual(
      findings.filter((x) => x.level === 'fail'),
      [],
    );
    assert.ok(
      !fs.existsSync(path.join(ws, 'rules/bench.json')) && !fs.existsSync(path.join(ws, 'rules/launcher.json')),
    );
  } finally {
    done();
  }
});

test('the fixings coupons check clean in a fresh workspace', SLOW, () => {
  const { cad, done } = fresh();
  try {
    cad('coupons');
    assert.deepEqual(
      cad.findings('check', 'coupons/fixings-test', '--json').filter((x) => x.level === 'fail'),
      [],
    );
  } finally {
    done();
  }
});
