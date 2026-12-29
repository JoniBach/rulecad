// Refusals carry a code (issue #1002): what evaluate() and checkName() refuse when a program calls them itself has a
// `code`, one this package's codes.mjs lists, with the `field` refused and the value it `got`, so a program branches on
// the code and never on the words. (What resolve() refuses always had a code, and keeps it: the last test here.) One
// refusal of each fault is pinned; then every exported function is handed inputs that are wrong, and whatever it throws
// must carry a listed code: a raw TypeError from reading into null fails it. The words stay as they were.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as variables from '@rulecad/variables';
import { codes } from '@rulecad/variables/codes';

const { evaluate, checkName, resolve } = variables;

const caught = (f) => {
  try {
    f();
  } catch (e) {
    return e;
  }
  assert.fail('expected a refusal');
};

const deep = `${'('.repeat(300)}1${')'.repeat(300)}`,
  long = `${'1+'.repeat(6000)}1`;

test('evaluate and checkName refuse with a code, the field, the value got and the words as they were', () => {
  const lookup = (n) => ({ a: 2, sizes: [5, 6], kind: 'radial' })[n];
  const cases = [
    // [the call, code, field, got, the whole message]
    [() => evaluate('1 +', lookup), 'var.expression', 'src', '1 +', 'ends too soon'],
    [() => evaluate('(1 + 2', lookup), 'var.expression', 'src', '(1 + 2', 'missing )'],
    [() => evaluate('min(1, 2', lookup), 'var.expression', 'src', 'min(1, 2', 'missing )'],
    [() => evaluate('2 2', lookup), 'var.expression', 'src', '2 2', 'unexpected "2"'],
    [() => evaluate('* 2', lookup), 'var.expression', 'src', '* 2', 'unexpected "*"'],
    [() => evaluate('a # 2', lookup), 'var.expression', 'src', 'a # 2', 'can\'t read "# 2"'],
    [() => evaluate('sind(1, 2)'), 'var.expression', 'src', 'sind(1, 2)', 'sind takes one value, not 2'],
    [() => evaluate('1 / 0'), 'var.expression', 'src', '1 / 0', 'is not a finite number'],
    [() => evaluate(Infinity), 'var.expression', 'src', Infinity, 'is not a finite number'],
    [
      () => evaluate('round(7, 0)'),
      'var.expression',
      'src',
      'round(7, 0)',
      'round(7, 0): the step to round to is 0: give a step above 0, such as 0.5',
    ],
    [() => evaluate('b'), 'var.unknown', 'b', undefined, 'no value for "b"'],
    [
      () => evaluate('sizes * 2', lookup),
      'var.list',
      'sizes',
      [5, 6],
      '"sizes" is a list: take min(sizes) or max(sizes), or read it in the design',
    ],
    [
      () => evaluate('kind * 2', lookup),
      'var.text',
      'kind',
      'radial',
      '"kind" is text ("radial"), not a number, so it can\'t be worked out with',
    ],
    [
      () => evaluate(long),
      'var.too-long',
      'src',
      long,
      'is 12,001 characters long: an expression is at most 10,000 (work it out in steps, a variable for each)',
    ],
    [
      () => evaluate(deep),
      'var.too-long',
      'src',
      deep,
      'nests brackets, signs or functions more than 200 deep: write it in steps, a variable for each',
    ],
    [
      () => checkName('fit', { choice: ['press', 'slip'] }, 'loose'),
      'var.choice',
      'fit',
      'loose',
      'fit is one of press, slip (got "loose")',
    ],
    [
      () => checkName('legend', { type: 'text', max: 3 }, 'Enter'),
      'var.choice',
      'legend',
      'Enter',
      'legend is at most 3 characters',
    ],
  ];
  for (const [f, code, field, got, message] of cases) {
    const e = caught(f);
    assert.ok(e instanceof Error);
    assert.equal(e.message, message);
    assert.deepEqual([e.code, e.field, e.got], [code, field, got], message);
    assert.ok(codes[code]?.levels.includes('refused'), `${code} is listed, as refused`);
  }
});

// What is wrong with each argument in turn: nothing, null, a name where an object goes and the other way round, a
// number below 0, an empty list, an object with nothing in it
const WRONG = [
  [],
  [null],
  [{}],
  ['nonsense'],
  [-1],
  [NaN],
  [[]],
  [true],
  [null, null],
  [{}, {}],
  [{}, null],
  ['nonsense', null],
  ['nonsense', {}],
  ['1 +', () => 1],
  ['1', () => 1, null],
  ['fit', null, 'press'],
  ['fit', { choice: ['press'] }, null],
];

// A sound call with one thing inside an argument wrong: [the call, the field refused, the value got]
const WITHIN = [
  [() => evaluate('a*2', () => 1, { sets: 'x1c' }), 'opts.sets', 'x1c'],
  [() => variables.unitsOf('a*2', () => 'mm', { sets: 'x1c' }), 'opts.sets', 'x1c'],
  [() => checkName('fit', { choice: 'press' }, 'press'), 'd.choice', 'press'],
  [() => resolve({ uses: 'm3', variables: {} }), 'uses', 'm3'],
  [() => resolve({ variables: {} }, { set: null }), 'opts.set', null],
  [() => resolve({ variables: { w: { value: 1 } } }, { display: null }), 'opts.display', null],
  [() => variables.checkRuleSet({ rules: { a: { value: 1 } } }, {}), 'vocabulary.units', undefined],
  [
    () => variables.checkRuleSet({ part: 'motor', rules: { a: { value: 1 } } }, { units: ['mm'] }),
    'vocabulary.prefixes',
    undefined,
  ],
  [
    () =>
      variables.checkRuleSet(
        { part: 'motor', rules: { a: { value: 1 } } },
        { units: ['mm'], prefixes: [], fields: {}, parts: { motor: 5 } },
      ),
    'vocabulary.parts.motor',
    5,
  ],
];

test('one thing wrong inside an argument is refused by its name, never a raw TypeError', () => {
  for (const [f, field, got] of WITHIN) {
    const e = caught(f);
    assert.deepEqual([e.code, e.field, e.got], ['var.input', field, got], e.message);
  }
  // a rule that is nothing is a finding, as a rule with no value is
  const found = variables.checkRuleSet({ rules: { a: null } }, { units: ['mm'] });
  assert.deepEqual(
    found.map((f) => [f.code, f.rule]),
    [['rules.value', 'a']],
  );
});

test('the stack of a refusal starts at the line that called evaluate, however deep the expression nests', () => {
  const lookup = (n) => ({ list: [1, 2], word: 'radial' })[n] ?? 1;
  for (const src of ['w +', '(w + 2', '-(1 + (2 * (3 - (4 +', '1+(2+(3+(4+(5+list))))', '1+(2+(3+(4+(5+word))))'])
    assert.match(caught(() => evaluate(src, lookup)).stack.split('\n    at ')[1], /refusal-codes\.test\.mjs/, src);
  assert.match(caught(() => evaluate('1+(2+(3+(4+(5+b))))')).stack.split('\n    at ')[1], /refusal-codes\.test\.mjs/);
  // an error out of the caller's own lookup is the caller's, and keeps its stack
  const broken = new Error('no such figure'),
    { stack } = broken;
  assert.equal(
    caught(() =>
      evaluate('1 + b', () => {
        throw broken;
      }),
    ).stack,
    stack,
  );
});

test("resolve says where a variable's own wrong choice is, and not where one handed in is", () => {
  const fit = { value: 'press', choice: ['press', 'slip'] };
  const own = caught(() => resolve({ variables: { fit: { ...fit, value: 'loose' } } }));
  assert.deepEqual([own.code, own.path], ['var.choice', 'variables.fit.value']);
  const handed = caught(() => resolve({ variables: { fit } }, { set: { fit: 'loose' } }));
  assert.deepEqual([handed.code, handed.path], ['var.choice', undefined]);
  const choice = caught(() => resolve({ variables: { fit: { ...fit, choice: 'press' } } }));
  assert.deepEqual([choice.code, choice.path], ['var.input', 'variables.fit.choice']);
});

test('everything variables exports refuses wrong input with a listed code, null included, never a raw TypeError', () => {
  const uncoded = [];
  let refusals = 0;
  for (const [name, f] of Object.entries(variables)) {
    // (refuse is the helper itself: it throws what it is handed)
    if (typeof f !== 'function' || name === 'refuse') continue;
    for (const args of WRONG)
      try {
        f(...args);
      } catch (e) {
        refusals++;
        const listed = codes[e?.code]?.levels.includes('refused') && typeof e.field === 'string' && 'got' in e;
        if (!listed) uncoded.push(`${name}(${args.map((a) => JSON.stringify(a)).join(', ')}): ${e}`);
      }
  }
  assert.ok(refusals > 50, `the wrong inputs are refused (${refusals})`);
  assert.deepEqual(uncoded, []);
});

test('resolve keeps the codes it gave, and the two faults it gave none for now have one', () => {
  const pick = { choice: ['press', 'slip'], value: 'loose' },
    set = { rules: { lengths: { value: [5, 6], unit: 'mm' } } };
  const of = (vars, opts) => caught(() => resolve({ uses: opts?.sets ? ['m3'] : [], variables: vars }, opts));
  // an expression that cannot be read is var.expression, whatever evaluate said inside it
  for (const value of ['1 +', '1 / 0', 'round(7, 0)', 'sind(1, 2)', '2 2'])
    assert.equal(of({ w: { value } }).code, 'var.expression', value);
  assert.equal(of({ w: { value: long } }).code, 'var.too-long');
  // (a name wrong inside another's expression keeps the code of the expression that reads it)
  assert.equal(of({ w: { value: 'fit * 2' }, fit: pick }).code, 'var.expression');
  // a value that is not one of a variable's names, as written or as set, and a list used as a number, had no code
  const wrong = of({ fit: pick });
  assert.deepEqual([wrong.code, wrong.field, wrong.got], ['var.choice', 'fit', 'loose']);
  assert.equal(of({ fit: { ...pick, value: 'slip' } }, { set: { fit: 'loose' } }).code, 'var.choice');
  const list = of({ w: { value: 'm3.lengths * 2' } }, { sets: { m3: set } });
  assert.deepEqual([list.code, list.field, list.path], ['var.list', 'm3.lengths', 'variables.w.value']);
});
