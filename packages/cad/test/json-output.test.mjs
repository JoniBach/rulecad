// What `cad … --json` answers, held to its published shape (issue #504): schemas/check-output.schema.json, each finding
// against schemas/finding.schema.json. A check of an object and of an assembly, an edit, and refusals each answer
// { format, command, subject, kind, findings } or { format, command, error }; a finding's `at` is always a point and
// the space it covers its `box`; no refusal has the bare code "error", and a value out of range is refused by one code
// whichever command meets it. Every other test that reads a --json check through the helpers is held to the same
// shape (helpers.mjs answerProblems). The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, fastened, answerProblems } from './helpers.mjs';
import { validate, schema } from '../lib/schema.mjs';
import { FORMAT, oneShape } from '../lib/answer.mjs';
import { errorData, REFUSED } from '../lib/errors.mjs';

// The run's answer, after holding it to the published shape
const shaped = (r) => {
  assert.deepEqual(answerProblems(r.json), [], `cad ${r.args.join(' ')}: not in the published shape\n${r.out}`);
  assert.equal(r.json.format, FORMAT, 'every answer names its format and version');
  return r.json;
};
// Every finding's at is a point ([x, y, z], or [x, y]) or a named place, and a box is { lo, hi }
const pointsOnly = (findings) => {
  for (const f of findings) {
    if (f.at !== undefined)
      assert.ok(
        typeof f.at === 'string' || (Array.isArray(f.at) && f.at.every((n) => typeof n === 'number')),
        `${f.code}: at should be a point, got ${JSON.stringify(f.at)}`,
      );
    if (f.box !== undefined) assert.ok(Array.isArray(f.box.lo) && Array.isArray(f.box.hi), `${f.code}: box`);
  }
};

test('cad check, set and a refusal answer --json in the published shape, with a format version', () => {
  const { ws, cad, done } = workspace();
  try {
    const joint = fastened(ws);
    joint.write();

    // an assembly's check: the subject and its sort, the assembly's own kind beside them, the old keys kept a release
    let r = cad.run('check', 'demo/joint', '--json');
    let a = shaped(r);
    assert.equal(a.command, 'check');
    assert.equal(a.subject, 'demo/joint');
    assert.equal(a.kind, 'assembly');
    assert.equal(a.assemblyKind, 'fit');
    assert.equal(a.assembly, 'demo/joint', 'the key it gave before the format, kept for a release');
    pointsOnly(a.findings);
    // the fit's closest point and the fasten's axis are points, as every finding's at is
    const fit = a.findings.find((f) => f.code === 'fit');
    assert.ok(fit?.at, `the fit says where its gap is closest: ${JSON.stringify(fit)}`);
    assert.equal(fit.at.length, 3, 'a point, not a box of one point');
    // (given by the check itself as a point, as checkAssembly gives a program it: not a box of one point turned into
    // one at the output, which would leave a box of no size beside it)
    assert.equal(fit.box, undefined, `the fit's closest point is not a box: ${JSON.stringify(fit.box)}`);
    assert.ok(Array.isArray(a.findings.find((f) => f.code === 'fasten.holes')?.at));

    // an object's check
    a = shaped(cad.run('check', 'demo/base', '--json'));
    assert.deepEqual([a.command, a.subject, a.kind, a.object], ['check', 'demo/base', 'object', 'demo/base']);
    pointsOnly(a.findings);

    // an edit: cad set, its answer in the same shape (dry run: nothing written)
    a = shaped(cad.run('set', 'demo/base', 'hole_depth=8', '--dry-run', '--json'));
    assert.deepEqual([a.command, a.subject, a.kind, a.dryRun], ['set', 'demo/base', 'object', true]);
    a = shaped(cad.run('set', 'demo/joint', 'title=A bracket on its base', '--dry-run', '--json'));
    assert.deepEqual([a.command, a.subject, a.kind], ['set', 'demo/joint', 'assembly']);

    // refusals: a design that is not there, by a code of its own, never the bare word "error"
    r = cad.run('check', 'demo/nothing', '--json');
    assert.equal(r.status, 1);
    a = shaped(r);
    assert.equal(a.command, 'check');
    assert.equal(a.error.code, 'design.missing', 'a design that is not there is refused as design.missing');
    // a value out of its range: one code, set.range, through cad set and through cad check --set alike
    r = cad.run('set', 'demo/base', 'hole_depth=99', '--json');
    assert.equal(r.status, 1);
    assert.equal(shaped(r).error.code, 'set.range', 'cad set refuses a value out of range as set.range');
    r = cad.run('check', 'demo/base', '--set', 'hole_depth=99', '--json');
    assert.equal(r.status, 1);
    assert.equal(shaped(r).error.code, 'set.range', 'cad check --set refuses it by the same code');
    // a command cad doesn't have: refused before any command is known
    r = cad.run('chekc', 'demo/base', '--json');
    a = shaped(r);
    assert.equal(a.command, null);
    assert.notEqual(a.error.code, 'error');
  } finally {
    done();
  }
});

test('a finding that gives a box as its at answers with the box as box and its middle as at', () => {
  const f = { level: 'fail', text: 'runs into the frame', code: 'lamina.frame', at: { lo: [0, 2, 4], hi: [2, 4, 8] } };
  assert.deepEqual(oneShape(f), { ...f, at: [1, 3, 6], box: { lo: [0, 2, 4], hi: [2, 4, 8] } });
  const point = { level: 'pass', text: 'held', at: [1, 2, 3] };
  assert.equal(oneShape(point), point, 'a finding in the shape already is left as it is');
  // the schema refuses the old shape, so a check that brings it back fails its tests
  assert.ok(
    validate(f, schema('finding')).some((x) => x.path === 'at'),
    'a box-shaped at is not a finding the schema takes',
  );
  assert.deepEqual(validate(oneShape(f), schema('finding')), []);
});

test('the answer schema refuses an answer with no format, and a refusal with no code', () => {
  const s = schema('check-output');
  const answer = { format: FORMAT, command: 'check', subject: 'demo/base', kind: 'object', findings: [] };
  assert.deepEqual(validate(answer, s), []);
  assert.ok(validate({ ...answer, format: undefined }, s).length, 'no format');
  assert.ok(validate({ object: 'demo/base', findings: [] }, s).length, 'the shape before the format came in');
  assert.ok(
    validate({ format: FORMAT, command: 'check', error: { message: 'no' } }, s).length,
    'a refusal needs a code',
  );
  // a finding in the answer is read against finding.schema.json ($ref to the other file)
  assert.ok(
    validate({ ...answer, findings: [{ level: 'bad', text: 'x' }] }, s).some((x) => x.path === 'findings[0].level'),
  );
});

test("a refusal's code is cad's own, or cad.refused: never Node's (ENOENT) or the bare word error", () => {
  assert.equal(errorData(new Error('no')).code, REFUSED, 'none of its own');
  assert.equal(errorData(Object.assign(new Error('no slicer'), { code: 'ENOENT' })).code, REFUSED, "Node's");
  assert.equal(errorData(Object.assign(new Error('x'), { code: 'ERR_MODULE_NOT_FOUND' })).code, REFUSED, "Node's");
  assert.equal(errorData(Object.assign(new Error('x'), { code: 'design.missing' })).code, 'design.missing');
  assert.equal(errorData(Object.assign(new Error('x'), { code: 'schema' })).code, 'schema', "cad's own, with no dot");
});
