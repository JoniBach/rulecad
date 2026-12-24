// cad measured as a maker meets it (issue #420): what a measurement moved, paired like with like; a slip of the pen
// refused before it is written as measured; a ledger row struck; and the table of every figure still to settle. The
// shared helpers are in ./helpers.mjs; the coupons' own write-backs are tested in measure.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, CAD } from './helpers.mjs';

const TEMPLATE = fileURLToPath(new URL('../create-rulecad/template/', CAD)),
  BENCH = fileURLToPath(new URL('../../examples/bench/', CAD));
// a fresh workspace from a folder of the kit's: the template npm create rulecad copies, or the bench
const from = (dir) => {
  const w = workspace();
  fs.cpSync(dir, w.ws, {
    recursive: true,
    filter: (p) => !/[\\/](node_modules|\.cache|\.preview|exports)([\\/]|$)/.test(p.slice(dir.length - 1)),
  });
  return w;
};
const ledgerOf = (ws, project) => {
  const f = path.join(ws, 'projects', project, 'ledger.jsonl');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
};

test('identityOf and pairFindings: a fasten whose screws come in another order is still itself, and siblings that share a code pair in order', async () => {
  const { identityOf, pairFindings, movedBetween } = await import('../lib/measured.mjs');
  const refs = (screws) => ({ fasten: 0, screw: 'M3 cap', through: ['lid'], into: 'box', screws, places: [[0, 0, 1]] });
  const a = { code: 'fasten.clearance', text: "lid's hole measures 3.5 mm", refs: refs(['h1', 'h2']) },
    b = { code: 'fasten.clearance', text: "lid's hole measures 3.55 mm", refs: refs(['h2', 'h1']) };
  assert.equal(identityOf(a), identityOf(b));
  assert.deepEqual(movedBetween([a], [b]), [
    { code: 'fasten.clearance', text: "lid's hole measures 3.55 mm", was: "lid's hole measures 3.5 mm" },
  ]);
  // two findings of one code about one fasten (the hole's and the slot's): each with its own, never across
  const hole = { code: 'fasten.clearance', text: 'hole measures 5.6 mm', refs: { fasten: 3 } },
    lips = { code: 'fasten.clearance', text: 'passes between the lips', refs: { fasten: 3 } },
    other = { code: 'fasten.clearance', text: 'hole measures 5.6 mm', refs: { fasten: 4 } };
  assert.deepEqual(
    pairFindings([hole, lips, other], [hole, lips, other]).map(([y, x]) => [y.text, x.text]),
    [
      ['hole measures 5.6 mm', 'hole measures 5.6 mm'],
      ['passes between the lips', 'passes between the lips'],
      ['hole measures 5.6 mm', 'hole measures 5.6 mm'],
    ],
  );
  assert.deepEqual(movedBetween([hole, lips, other], [hole, lips, other]), []);
  // a finding about one screw of several names it: the screws' order does not pair one screw with another
  const slot = (s, t) => ({ code: 'fasten.slot', text: t, refs: { fasten: 3, screws: [s] } });
  assert.deepEqual(movedBetween([slot('h1', 'one'), slot('h2', 'two')], [slot('h2', 'two'), slot('h1', 'one')]), []);
});

test("cad measured on the template: the hole compensation moves the lid's fasten findings, a slip is refused, a row can be struck, and the table lists x1c.hole_comp and x1c.fit", () => {
  const { ws, cad, done } = from(TEMPLATE);
  try {
    // the table: the figures the lid rests on that no one has measured, with the coupon that measures one
    const table = cad('measured', 'home/lidded-box', '--table');
    const row = table.split('\n').find((l) => l.startsWith('| `x1c.hole_comp` |'));
    assert.match(row, /^\| `x1c\.hole_comp` \| 0\.1 mm: .*\| community \| the fit bar \(MEASURE\.md row 4\) \|/);
    assert.match(row, /\| `cad measured home\/lidded-box x1c\.hole_comp=<value>` \|$/);
    assert.match(
      table,
      /\| `x1c\.fit` \| 0\.2 mm: .*\| community \| .*\| `cad measured home\/lidded-box x1c\.fit=<value>` \|/,
    );
    const rows = JSON.parse(cad('measured', 'home/lidded-box', '--table', '--json')).rows;
    assert.deepEqual(
      ['x1c.hole_comp', 'x1c.fit'].map((name) => rows.find((r) => r.name === name)?.trust),
      ['community', 'community'],
    );
    assert.equal(rows.find((r) => r.name === 'x1c.hole_comp').here, false, 'the box is not the fit bar');

    // slips of the pen, refused, and nothing written
    cad.refused(/x1c\.fit has no figure after its "="/, 'measured', 'home/lidded-box', 'x1c.fit=');
    cad.refused(
      /x1c\.fit=-1 is of the other sign from the 0\.2 mm it replaces/,
      'measured',
      'home/lidded-box',
      'x1c.fit=-1',
    );
    cad.refused(
      /x1c\.hole_comp=5 is 50 times the 0\.1 mm it replaces, outside half to twice it.*--force/,
      'measured',
      'home/lidded-box',
      'x1c.hole_comp=5',
    );
    cad.refused(/x1c\.fit=1000 is 5000 times/, 'measured', 'home/lidded-box', 'x1c.fit=1e3');
    assert.equal(ledgerOf(ws, 'home'), '', 'nothing in the ledger');
    assert.equal(
      JSON.parse(fs.readFileSync(path.join(ws, 'rules/x1c.json'), 'utf8')).rules.fit.kind,
      'community',
      'nothing written as measured',
    );

    // the hole compensation measured: every fasten finding that says the hole's size moves with it
    const r = JSON.parse(cad('measured', 'home/lidded-box', 'x1c.hole_comp=0.15', '--json'));
    const clearance = r.moved.find((m) => m.code === 'fasten.clearance');
    assert.ok(clearance, `fasten.clearance among the moved: ${JSON.stringify(r.moved)}`);
    assert.match(clearance.was, /lid's hole measures 3\.5 mm/);
    assert.match(clearance.text, /lid's hole measures 3\.55 mm/);
    assert.ok(
      r.moved.every((m) => m.figure || m.text.split(':')[0] === m.was.split(':')[0]),
      'each finding against its own',
    );

    // more than twice the figure goes in with --force; then it is struck from the ledger, and the rule set named
    assert.match(
      cad('measured', 'home/lidded-box', 'x1c.fit=0.5', '--force'),
      /x1c\.fit: measured 0\.5 mm, predicted 0\.2 \(community\), ratio 2\.5/,
    );
    const date = new Date().toISOString().slice(0, 10);
    cad.refused(
      /no row for x1c\.fit on 2000-01-01/,
      'measured',
      'home/lidded-box',
      '--strike',
      '2000-01-01',
      'x1c.fit',
    );
    const struck = cad('measured', 'home/lidded-box', '--strike', date, 'x1c.fit');
    assert.match(struck, /struck a row from projects\/home\/ledger\.jsonl/);
    assert.match(struck, /rules\/x1c\.json still holds x1c\.fit = 0\.5 \(measured\)/);
    assert.doesNotMatch(cad('history', 'home/lidded-box'), /x1c\.fit/);
    assert.match(cad('history', 'home/lidded-box'), /x1c\.hole_comp: measured 0\.15/, 'the other row kept');

    // a 0 a coupon in the kit prints (the fixings coupon's nut slots step 0, 0.1, 0.2) is taken as typed; a 0 for a
    // figure no coupon prints is held to the one it replaces
    cad.refused(/x1c\.print_gap=0 is 0 times the 0\.3 mm/, 'measured', 'home/lidded-box', 'x1c.print_gap=0');
    assert.match(cad('measured', 'home/lidded-box', 'x1c.nut_slip=0'), /x1c\.nut_slip: measured 0 mm, predicted 0\.1/);
  } finally {
    done();
  }
});

test('cad measured on the joint rig: a drop moves its own findings, and no sibling finding is paired with another', () => {
  const { cad, done } = from(BENCH);
  try {
    const r = JSON.parse(cad('measured', 'benchmarks/joint-test', 'c1.drop=0.40', '--json'));
    // the drop itself, the join's spring now measured, and what the frame's solve gives on it: nothing else moved
    assert.deepEqual(r.moved.map((m) => m.code).sort(), [
      'frame.deflection',
      'frame.frequency',
      'frame.stress',
      'join.drop',
      'join.stiffness',
    ]);
    assert.deepEqual(
      r.moved.filter((m) => m.figure).map((m) => [m.code, m.from, m.to]),
      [['join.drop', 0.344, 0.4]],
    );
    assert.match(
      r.moved.find((m) => m.code === 'join.stiffness').text,
      /^c1, a blind join: .*bending measured on the joint rig/,
    );
    // the rig is the coupon for the joins it measures: the table says so
    const rows = JSON.parse(cad('measured', 'benchmarks/joint-test', '--table', '--json')).rows;
    assert.ok(rows.find((x) => x.name === 'joins.bracket_printed_share' && x.here && x.trust === 'estimate'));
  } finally {
    done();
  }
});
