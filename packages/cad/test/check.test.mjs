// cad's tests of cad check: raw numbers, findings as data, schemas. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object, testDesign, BOX } from './helpers.mjs';

test('a raw number in a design fails the check', () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'demo/block');
    const js = path.join(ws, 'projects/demo/objects/block.js');
    fs.writeFileSync(
      js,
      fs.readFileSync(js, 'utf8').replace('export function main', 'const sneaky = 17\nexport function main'),
    );
    cad.refused(/should be variables: line \d+: 17/, 'check', 'demo/block');
  } finally {
    done();
  }
});

test('findings as data (--json), values, and why a value is what it is', () => {
  const { cad, done } = workspace();
  try {
    cad('new', 'bathroom/soap-tray');
    const j = JSON.parse(cad('check', 'bathroom/soap-tray', '--json'));
    assert.equal(j.object, 'bathroom/soap-tray');
    assert.ok(j.findings.some((f) => f.code === 'print.bed' && f.level === 'pass' && f.values.size.length === 3));
    assert.ok(
      j.findings.every((f) => f.code),
      'every finding has a code',
    );
    const v = JSON.parse(cad('values', 'bathroom/soap-tray', 'width', '--json'));
    assert.equal(v.values.length, 1);
    assert.equal(v.values[0].name, 'width');
    const all = JSON.parse(cad('values', 'bathroom/soap-tray', '--json')).values,
      w = all.find((x) => /printer\./.test(x.expr || ''));
    const tree = JSON.parse(cad('why', `bathroom/soap-tray.${w.name}`, '--json'));
    assert.equal(tree.name, w.name);
    const rules = (n) => [n, ...(n.reads || []).flatMap(rules)];
    assert.ok(
      rules(tree).some((n) => n.name.startsWith('printer.') && n.kind),
      'down to the printer rules, with their kind',
    );
    assert.match(cad('why', `bathroom/soap-tray.${w.name}`), new RegExp(`^${w.name} = `));
    const err = JSON.parse(cad.refused('var.unknown', 'values', 'bathroom/soap-tray', 'nope', '--json'));
    assert.equal(err.error.code, 'var.unknown');
  } finally {
    done();
  }
});

test('schemas: every format checked up front, a typo named with its path', async () => {
  const { validate, schema } = await import('../lib/schema.mjs');
  const ok = { variables: { w: { value: 10, unit: 'mm', rule: 'Width' } } };
  assert.deepEqual(validate(ok, schema('object')), []);
  const bad = validate({ variables: { w: { value: 10, unti: 'mm' } }, varibles: {} }, schema('object'));
  assert.ok(bad.some((x) => x.path === 'variables.w.unti' && /did you mean "unit"/.test(x.message)));
  assert.ok(bad.some((x) => x.path === 'varibles' && /did you mean "variables"/.test(x.message)));
  assert.deepEqual(
    validate(
      {
        items: [{ id: 'a', object: 'a' }],
        joints: [{ id: 'j', type: 'revolute', parent: 'a.p', child: { item: 'b', at: [0, 0, 'h'] } }],
      },
      schema('assembly'),
    ),
    [],
  );
  assert.ok(
    validate({ items: [], fits: [{ a: 'x' }] }, schema('assembly')).some(
      (x) => x.path === 'fits[0]' && /needs "b"/.test(x.message),
    ),
  );
  assert.deepEqual(
    validate({ rows: [['Esc', ['Tab', 1.5], { label: 'F', homing: true }, { gap: 0.25 }]] }, schema('layout')),
    [],
  );
  assert.deepEqual(
    validate(
      {
        name: 'p',
        rules: { line: { value: 0.42, unit: 'mm', rule: 'Line', kind: 'spec', source: 'x', checked: '2026-01-01' } },
      },
      schema('rules'),
    ),
    [],
  );
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'bathroom/soap-tray');
    assert.match(cad('check', 'bathroom/soap-tray'), /files match their schemas/);
    const f = path.join(ws, 'projects/bathroom/objects/soap-tray.json'),
      j = JSON.parse(fs.readFileSync(f, 'utf8'));
    j.orientaton = 'typo';
    fs.writeFileSync(f, JSON.stringify(j));
    cad.refused(/orientaton: not allowed here \(did you mean "orientation"\?\)/, 'check', 'bathroom/soap-tray');
  } finally {
    done();
  }
});

test('a check reads the object against its schema first; a measurement with no rule, and an object with no name, are warnings', () => {
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'demo/plain', { variables: { w: { value: 10, unit: 'mm' } } }, BOX.replace(/v\.(d|h)\b/g, 'v.w'));
    const out = cad('check', 'demo/plain');
    assert.match(out, /! a variable has no rule saying why it is what it is: w/);
    const file = path.join(ws, 'projects/demo/objects/plain.json'),
      j = JSON.parse(fs.readFileSync(file, 'utf8'));
    j.variables.w.value = null;
    fs.writeFileSync(file, JSON.stringify(j));
    cad.refused(
      /variables\.w\.value: should be number or string or boolean or array or object, not null/,
      'check',
      'demo/plain',
    );
  } finally {
    done();
  }
});

test("a support drawn nearer than half the printer's support gap is warned of, and in place it fails", () => {
  const { ws, cad, done } = workspace();
  try {
    const size = (value, rule) => ({ value, unit: 'mm', rule });
    const slab = (more) =>
      object(
        ws,
        'demo/slab',
        {
          uses: ['x1c'],
          variables: {
            wide: size(40, 'Both ways'),
            high: size(10, 'Where the slab starts'),
            thick: size(2, 'The slab'),
            gap: size(0.05, 'Between the pad and the slab'),
          },
          ...more,
        },
        testDesign('slab-on-pad'),
      );
    const said = () =>
      cad
        .findings('check', 'demo/slab', '--json')
        .filter((x) => x.code === 'print.breakaway' || x.level === 'warn' || x.level === 'fail');
    slab({ parts: { slab: {}, pad: { role: 'support' } } });
    const near = said();
    assert.deepEqual(
      near.map((x) => [x.level, x.code]),
      [['warn', 'print.breakaway']],
    );
    assert.ok(Math.abs(near[0].values.drawn[0] - 0.05) < 1e-3 && near[0].values.gap === 0.2);
    cad('set', 'demo/slab', 'gap=0.2');
    assert.deepEqual(
      said().map((x) => [x.level, x.code]),
      [['pass', 'print.breakaway']],
    );
    // two parts printed in place, 0.07 mm apart: no support comes out from between them, however near they are
    slab({ parts: { slab: {}, pad: {} }, printInPlace: true });
    for (const gap of [0.07, 0.2]) {
      cad('set', 'demo/slab', `gap=${gap}`);
      assert.ok(
        said().some((x) => x.level === 'fail' && x.code === 'inplace.support' && x.values.was === 'print.breakaway'),
        `${gap} mm apart`,
      );
    }
    // and the same slab and pad as one part's two pieces, beside another part
    fs.writeFileSync(
      path.join(ws, 'projects/demo/objects/slab.js'),
      testDesign('slab-on-pad').replace(
        /return .*/,
        `return {
    slab: jscad.booleans.union(block(v.high, v.thick), block(0, v.high - v.gap)),
    pad: jscad.transforms.translateX(v.wide + v.wide, block(0, v.thick))
  }`,
      ),
    );
    cad('set', 'demo/slab', 'gap=0.07');
    assert.deepEqual(
      said()
        .filter((x) => x.code === 'inplace.support')
        .map((x) => [x.level, x.values.was]),
      [['fail', 'print.pieces']],
    );
  } finally {
    done();
  }
});
