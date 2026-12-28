// A long sum is worked out along its length, not by a call inside a call for each of its parts: 1+1+1... with thousands
// of parts ran out of stack where the machine gives little (macOS, a browser's worker) (issue #1002)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { evaluate, unitsOf } from '../variables.mjs';

const LONG = [
  ['1+'.repeat(4999) + '1', 5000],
  ['1-'.repeat(4999) + '1', -4998],
  ['1*'.repeat(4999) + '1', 1],
  [`min(${'1+'.repeat(2000)}1, 9)`, 9],
];

test('a sum or product of thousands of parts is worked out with a quarter of the usual stack, its units too', () => {
  const src = `import { evaluate, unitsOf } from ${JSON.stringify(new URL('../variables.mjs', import.meta.url).href)};
    const said = ${JSON.stringify(LONG.map(([x]) => x))}.map((x) => evaluate(x));
    console.log(JSON.stringify([said, unitsOf('w+'.repeat(4999) + 'w', () => 'mm').unit]));`;
  // (node's own stack is 984 KB)
  const out = execFileSync(process.execPath, ['--stack-size=246', '--input-type=module', '-e', src], {
    encoding: 'utf8',
  });
  assert.deepEqual(JSON.parse(out), [LONG.map(([, want]) => want), 'mm']);
});

test('the parts of a sum are taken from the left, each worked out once and in turn', () => {
  for (const [src, want] of [
    ['100-10-1', 89],
    ['100/10/2', 5],
    ['2+3*4-6/3', 12],
    ['-2*3+(4-(1-2))', -1],
    ['round(7/2, 1)-max(1, 2-5)*2', 2],
  ])
    assert.equal(evaluate(src), want, src);
  const read = [];
  evaluate('a+b*c-d/e', (n) => (read.push(n), 1));
  assert.deepEqual(read, ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(unitsOf('a*b/c+d', (n) => ({ a: 'mm', b: 'N', c: 'N', d: 'g' })[n]).problems.length, 1);
});
