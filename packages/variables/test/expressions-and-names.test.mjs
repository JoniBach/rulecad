// Hardening 9.17 (#539): a typo in a rule's expression is refused, not kept as text; any rule set's name can be read
// as written; long or deep expressions, loose set values, odd names, wrong counts of arguments and mixed engineering
// units are refused with a coded error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, evaluate, unitsOf } from '../variables.mjs';

const err = (fn) => {
  try {
    fn();
  } catch (e) {
    return e;
  }
  assert.fail('expected it to be refused');
};
const printer = (wall) => ({
  name: 'printer',
  rules: { line: { value: 0.42, unit: 'mm' }, wall: { value: wall }, maker: { value: 'Bambu Lab' } },
});

test('a typo in a unitless rule expression is refused with its path and the nearest name', () => {
  const e = err(() => resolve({ uses: ['printer'], variables: {} }, { sets: { printer: printer('lnie * 3') } }));
  assert.equal(e.code, 'var.unknown');
  assert.equal(e.path, 'rules.printer.wall.value');
  assert.match(e.message, /"lnie"/);
  assert.match(e.message, /did you mean "line"\?/);
  // spelt right it is worked out, and words stay text: one word, a hyphenated one, or a phrase that is no expression
  const ok = resolve(
    { uses: ['printer'], variables: {} },
    {
      sets: {
        printer: {
          name: 'printer',
          rules: {
            line: { value: 0.42, unit: 'mm' },
            wall: { value: 'line * 3' },
            kind: { value: 'radial' },
            family: { value: 't-slot' },
            class: { value: 'A2-70' },
            slot: { value: 'slot-6-8020' }, // (reads its own name: still a word)
            maker: { value: 'Bambu Lab' },
            pins: { value: 'EN MS1 MS2 | VMOT GND' },
          },
        },
      },
    },
  ).values.printer;
  assert.equal(ok.wall, 1.26);
  assert.deepEqual(
    [ok.kind, ok.family, ok.class, ok.slot, ok.maker, ok.pins],
    ['radial', 't-slot', 'A2-70', 'slot-6-8020', 'Bambu Lab', 'EN MS1 MS2 | VMOT GND'],
  );
});

test('a variable that reads a rule holding text says it is text, not a number', () => {
  const sets = { printer: printer('line * 3') };
  sets.printer.rules.kind = { value: 'radial' };
  const e = err(() => resolve({ uses: ['printer'], variables: { x: { value: 'printer.kind * 2' } } }, { sets }));
  assert.equal(e.code, 'var.text');
  assert.equal(e.path, 'variables.x.value');
  assert.match(e.message, /"printer.kind" is text \("radial"\), not a number/);
});

test('a rule set whose name starts with a digit, or has hyphens, is read as written', () => {
  const stepper = { name: '28byj48', rules: { shaft_diameter: { value: 5, unit: 'mm' } } };
  const pla = { name: 'pla-prusament', rules: { strength_z: { value: 30, unit: 'MPa', low: 25, high: 35 } } };
  const sets = { '28byj48': stepper, 'pla-prusament': pla };
  const { values } = resolve(
    {
      uses: ['28byj48', 'pla-prusament'],
      variables: {
        x: { value: '28byj48.shaft_diameter * 2' },
        z: { value: 'pla-prusament.strength_z + 1' },
        low: { value: 'pla-prusament.strength_z.low' },
        old: { value: 'pla_prusament.strength_z' }, // (the older way still reads it)
        less: { value: 'x - 28byj48.shaft_diameter' },
      },
    },
    { sets },
  );
  assert.deepEqual([values.x, values.z, values.low, values.old, values.less], [10, 31, 25, 30, 5]);
  // a plain number is still a number, and a minus with spaces is still a minus
  assert.equal(evaluate('28.5 - 3'), 25.5);
  assert.equal(
    resolve({ uses: ['28byj48'], variables: { y: { value: '28 - 28byj48.shaft_diameter' } } }, { sets }).values.y,
    23,
  );
});

test('two rule sets whose names read as one are refused', () => {
  const a = { name: 'pa-cf', rules: { k: { value: 1 } } },
    b = { name: 'pa_cf', rules: { k: { value: 2 } } };
  const e = err(() => resolve({ uses: ['pa-cf', 'pa_cf'], variables: {} }, { sets: { 'pa-cf': a, pa_cf: b } }));
  assert.equal(e.code, 'rules.clash');
  assert.match(e.message, /"pa-cf" and "pa_cf"/);
});

test('a very long or deeply nested expression gets var.too-long, not a stack overflow', () => {
  for (const src of ['('.repeat(20000) + '1' + ')'.repeat(20000), '1+'.repeat(200000) + '1', '-'.repeat(20000) + '1']) {
    const e = err(() => resolve({ variables: { x: { value: src } } }));
    assert.equal(e.code, 'var.too-long', src.slice(0, 10));
    assert.ok(e.message.length < 400, 'the message does not repeat the whole expression');
    assert.equal(err(() => evaluate(src)).code, 'var.too-long');
  }
  // a long but reasonable one still works: 4,999 additions in 9,999 characters, and 150 brackets deep
  assert.equal(evaluate('1+'.repeat(4999) + '1'), 5000);
  assert.equal(evaluate('('.repeat(150) + '2' + ')'.repeat(150)), 2);
});

test('a set value is a finite number or a number written in decimals', () => {
  const o = { variables: { h: { value: 3, tweak: { min: -10, max: 10 } } } };
  for (const v of ['', ' ', true, false, null, ' 0x5 ', '1e1x', [], '5mm', 'Infinity']) {
    const e = err(() => resolve(o, { set: { h: v } }));
    assert.equal(e.code, 'set.range', JSON.stringify(v));
  }
  for (const [v, want] of [
    [5, 5],
    ['5', 5],
    [' 4.5 ', 4.5],
    ['-2', -2],
    ['.5', 0.5],
    ['1e0', 1],
  ])
    assert.equal(resolve(o, { set: { h: v } }).values.h, want, JSON.stringify(v));
});

test('__proto__, constructor and prototype are refused as names', () => {
  for (const name of ['__proto__', 'constructor', 'prototype']) {
    const vars = JSON.parse(`{ "${name}": { "value": 5 } }`);
    const e = err(() => resolve({ variables: vars }));
    assert.equal(e.code, 'var.name', name);
    assert.equal(e.path, `variables.${name}`);
    const rules = JSON.parse(`{ "${name}": { "value": 5 } }`);
    const r = err(() => resolve({ uses: ['p'], variables: {} }, { sets: { p: { name: 'p', rules } } }));
    assert.equal(r.code, 'var.name', name);
  }
});

test('functions take the number of values they need', () => {
  for (const [src, want] of [
    ['sind(30, 99)', /sind takes one value, not 2/],
    ['cosd()', /cosd takes one value, not 0/],
    ['max()', /max takes one value or more, not 0/],
    ['round(1, 2, 3)', /round takes one or two values/],
    ['tand(1, 2)', /tand takes one value/],
  ])
    assert.throws(() => evaluate(src), want, src);
  assert.equal(evaluate('sind(30)').toFixed(6), '0.500000');
  assert.equal(evaluate('min(1, 2, 3)'), 1);
  assert.equal(evaluate('round(7.3)'), 7);
  assert.equal(evaluate('round(7.3, 0.5)'), 7.5);
  assert.throws(() => evaluate('round(7.3, 0)'), /round\(.*0\): the step to round to is 0/);
  const e = err(() => resolve({ variables: { s: { value: 0 }, x: { value: 'round(7.3, s)' } } }));
  assert.match(e.message, /the step to round to is 0/);
});

test('MPa, N m and mm⁴ are units: stress plus length is flagged', () => {
  const units = { s: 'MPa', l: 'mm', f: 'N', a: 'mm²', t: 'N m', i: 'mm⁴', i2: 'mm4', m: 'm', mmn: 'N mm' };
  const of = (n) => units[n];
  assert.deepEqual(unitsOf('s + l', of).problems, ['adds mm to MPa']);
  assert.deepEqual(unitsOf('s + f / a', of).problems, [], 'a stress is a force over an area');
  assert.equal(unitsOf('t + f * m', of).problems.length, 0, 'a torque in N m is a force times metres');
  assert.equal(unitsOf('t + l', of).problems.length, 1);
  assert.equal(unitsOf('i + l * l * l * l', of).problems.length, 0);
  assert.equal(unitsOf('i2 + i', of).problems.length, 0, 'mm4 is mm⁴');
  assert.equal(unitsOf('i + a', of).problems.length, 1);
  assert.equal(unitsOf('t + mmn', of).problems.length, 1, 'N m and N mm are different units');
  // and through resolve: a variable that adds a stress to a length is listed with the units' problems
  const { units: found } = resolve({
    variables: { s: { value: 30, unit: 'MPa' }, l: { value: 2, unit: 'mm' }, x: { value: 's + l' } },
  });
  assert.equal(found.length, 1);
  assert.match(found[0].message, /adds mm to MPa/);
});

test('a rule with no unit: long text stays text, and a function given the wrong number of values is refused', () => {
  const one = (value) =>
    resolve({ uses: ['p'], variables: {} }, { sets: { p: { name: 'p', rules: { a: { value } } } } });
  // a note over 10,000 characters is words, not an expression too long to read
  const note = 'The lead nut sits in the carriage, (flange down) and clear of the belt. '.repeat(160);
  assert.equal(one(note).values.p.a, note);
  assert.equal(one('word '.repeat(3000)).values.p.a, 'word '.repeat(3000));
  // one that is an expression, too long or too deep, is still refused as such
  assert.equal(err(() => one('1+'.repeat(6000) + '1')).code, 'var.too-long');
  assert.equal(err(() => one('('.repeat(300) + '1' + ')'.repeat(300))).code, 'var.too-long');
  for (const src of ['sind(30, 99)', 'cosd()', 'round(1, 2, 3)']) {
    const e = err(() => one(src));
    assert.equal(e.path, 'rules.p.a.value', src);
    assert.match(e.message, /takes/, src);
  }
});

test('a unit with a part the check does not know is held whole, as it was, so it still differs from its first part', () => {
  const units = { v: 'mm/min', l: 'mm', k: 'W/mK', w: 'W', r: 'rpm' };
  const of = (n) => units[n];
  assert.deepEqual(unitsOf('v + l', of).problems, ['adds mm to mm/min']);
  assert.deepEqual(unitsOf('k + w', of).problems, ['adds W to W/mK']);
  assert.deepEqual(unitsOf('r + l', of).problems, [], 'a unit that starts with no physical one is not checked');
});

test('__proto__, constructor and prototype are refused as rule sets in use', () => {
  for (const name of ['__proto__', 'constructor', 'prototype']) {
    const sets = JSON.parse(`{ "${name}": { "rules": { "a": { "value": 1 } } } }`);
    const e = err(() => resolve({ uses: [name], variables: {} }, { sets }));
    assert.equal(e.code, 'var.name', name);
    assert.equal(e.path, 'uses');
  }
});
