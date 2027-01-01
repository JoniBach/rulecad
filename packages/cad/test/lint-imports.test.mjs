// cad check reads the files a design imports for raw numbers, as it reads the design (issue #414). It read only the
// design's own .js, so a measurement moved into a helper the design imports was never seen: an import was a way round
// the rule that every measurement is a variable. Now each file of the workspace the build says the design imported is
// read too, and its numbers named by file and line. Data a script made (a spring's shape) is let through when its first
// line says `// generated: <script>` and that script is in the workspace and names the file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, object, write } from './helpers.mjs';

const vars = {
  w: { value: 10, unit: 'mm', rule: 'Width' },
  h: { value: 5, unit: 'mm', rule: 'Height' },
};
// A box whose length comes from ./parts/<helper>
const helped = (helper) => `import jscad from '@jscad/modeling'
import { long } from './parts/${helper}'
export function main (v) { return jscad.primitives.cuboid({ size: [long, v.w, v.h], center: [0, 0, v.h / 2] }) }
`;
const parts = 'projects/demo/objects/parts';
const numbersOf = (findings) => findings.filter((f) => f.code === 'lint.numbers');

test("a helper's raw number fails cad check and cad release, named by the helper's file and line", () => {
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'demo/held', { variables: vars }, helped('helper.js'));
    write(
      ws,
      `${parts}/helper.js`,
      '// the length, kept here\nexport const long = width()\nfunction width () { const w = 45; return w }\n',
    );
    const found = numbersOf(cad.findings('check', 'demo/held', '--json')),
      [fail] = found;
    assert.equal(found.length, 1);
    assert.equal(fail.level, 'fail');
    assert.equal(
      fail.text,
      `numbers in ${parts}/helper.js, which held.js imports, that should be variables: line 3: 45. ` +
        "Give each a name and a rule in the design's .json, and pass v.<name> to this file",
    );
    assert.deepEqual(fail.refs.numbers, [{ line: 3, text: '45' }]);
    assert.equal(fail.refs.file, `${parts}/helper.js`);
    cad.refused(`raw number 45 on line 3 of ${parts}/helper.js`, 'release', 'demo/held', '-m', 'First');

    // and a file the helper imports in turn, its numbers named by its own file
    write(ws, `${parts}/helper.js`, "import { w } from './deep.js'\nexport const long = w\n");
    write(ws, `${parts}/deep.js`, 'export const w = (2 + 2) * 2\n');
    const deep = numbersOf(cad.findings('check', 'demo/held', '--json'));
    assert.deepEqual(
      deep.map((f) => [f.level, f.refs.file, f.refs.numbers]),
      [['fail', `${parts}/deep.js`, [{ line: 1, text: '2 + 2', kind: 'sum' }]]],
    );

    // named, it passes, and says it read the imports too
    write(ws, `${parts}/deep.js`, 'export const w = 1\n');
    const [pass] = numbersOf(cad.findings('check', 'demo/held', '--json'));
    assert.equal(pass.level, 'pass');
    assert.match(pass.text, /^every measurement is a variable \(in held\.js and the 2 files it imports\)$/);
    assert.deepEqual(pass.refs.imports, [`${parts}/deep.js`, `${parts}/helper.js`]);
  } finally {
    done();
  }
});

test('a generated header lets a made file through only on its first line, naming a script there that writes it', () => {
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'demo/made', { variables: vars }, helped('shape.mjs'));
    const shape = (header) => write(ws, `${parts}/shape.mjs`, `${header}export const long = 45.25\n`);
    const numbers = () => numbersOf(cad.findings('check', 'demo/made', '--json'));

    // the script is there and names the file it writes: let through
    write(
      ws,
      'projects/demo/make-shape.mjs',
      "import fs from 'node:fs'\nfs.writeFileSync('objects/parts/shape.mjs', '// generated: ../../make-shape.mjs\\n')\n",
    );
    shape('// generated: ../../make-shape.mjs (the shape the solver found)\n');
    const [ok] = numbers();
    assert.equal(ok.level, 'pass', ok.text);
    assert.match(
      ok.text,
      /^every measurement is a variable \(in made\.js and the file it imports, but for one a script made\)$/,
    );
    assert.deepEqual(ok.refs.generated, { [`${parts}/shape.mjs`]: '../../make-shape.mjs' });

    // not on the first line: checked as hand-written
    shape('// the shape the solver found\n// generated: ../../make-shape.mjs\n');
    assert.deepEqual(
      numbers().map((f) => [f.level, f.refs.numbers]),
      [['fail', [{ line: 3, text: '45.25' }]]],
    );

    // a script that isn't there
    shape('// generated: ../../gone.mjs\n');
    const [gone] = numbers();
    assert.equal(gone.level, 'fail');
    assert.match(
      gone.text,
      /line 2: 45\.25 \(its first line names \.\.\/\.\.\/gone\.mjs, but there is no projects\/demo\/gone\.mjs\)/,
    );

    // a script that is there but writes something else (reading the file is not writing it)
    write(ws, 'projects/demo/reader.mjs', "import { long } from './objects/parts/shape.mjs'\nconsole.log(long)\n");
    shape('// generated: ../../reader.mjs\n');
    const [reads] = numbers();
    assert.equal(reads.level, 'fail');
    assert.match(reads.text, /never names objects\/parts\/shape\.mjs, so it can't be what writes it/);

    // the file naming itself
    shape('// generated: ./shape.mjs\n');
    assert.match(numbers()[0].text, /that is the file itself/);

    // a script outside the workspace
    shape('// generated: ../../../../../make-shape.mjs\n');
    assert.match(numbers()[0].text, /is not a file of the workspace/);
  } finally {
    done();
  }
});

test('a .json file a design imports is data, not code: its numbers are not raw numbers', () => {
  const { ws, cad, done } = workspace();
  try {
    object(
      ws,
      'demo/data',
      { variables: vars },
      `import jscad from '@jscad/modeling'
import sizes from './parts/sizes.json' with { type: 'json' }
export function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, v.h], center: [0, 0, v.h / 2] }) }
`,
    );
    write(ws, `${parts}/sizes.json`, '{ "long": 45 }\n');
    const [pass, ...more] = numbersOf(cad.findings('check', 'demo/data', '--json'));
    assert.equal(more.length, 0);
    assert.equal(pass.level, 'pass', pass.text);
    assert.equal(pass.text, 'every measurement is a variable');
  } finally {
    done();
  }
});

test('the finding says what to write for an angle, a count and a sum, and an angle hidden in Math.atan(1) is a warning', () => {
  const { ws, cad, done } = workspace();
  try {
    // A box turned a little, so that each way to write the angle is one line of a design that builds
    const turned = (angle, more = '') => `import jscad from '@jscad/modeling'
export function main (v) {
  const turn = ${angle}${more}
  const box = jscad.primitives.cuboid({ size: [v.w, v.w, v.h], center: [0, 0, v.h / 2] })
  return jscad.transforms.rotateZ(turn, box)
}
`;
    const numbers = (js, variables = vars) => {
      object(ws, 'demo/turned', { variables }, js);
      return numbersOf(cad.findings('check', 'demo/turned', '--json'));
    };
    const [angle, ...others] = numbers(turned('Math.PI / 4'));
    assert.equal(others.length, 0);
    assert.equal(angle.level, 'fail');
    assert.match(
      angle.text,
      /^numbers in turned\.js that should be variables: line 3: 4\. Give each a name and a rule/,
    );
    assert.match(angle.text, /in degrees \("unit": "deg"\) and turn it with jscad\.utils\.degToRad\(v\.<name>\)/);
    assert.match(angle.text, /v\.printer\.overhang/);
    assert.deepEqual(angle.refs.numbers, [{ line: 3, text: '4', kind: 'turn' }]);

    const [count] = numbers(turned('0', '\n  for (let i = 0; i < 4; i++) Math.abs(i)'));
    assert.match(count.text, /A count is a variable as well, with "unit": ""/);
    assert.doesNotMatch(count.text, /degToRad/, 'nothing said of angles where there is none');
    const [sum] = numbers(turned('2 * 2'));
    assert.match(sum.text, /2 \* 2 makes a new number, so it needs a name too/);

    // what the finding says to write passes, either way of turning degrees to radians
    const lean = { ...vars, lean: { value: 45, unit: 'deg', rule: 'Turned to sit across the corner' } };
    for (const way of ['jscad.utils.degToRad(v.lean)', '(v.lean * Math.PI) / 180'])
      assert.deepEqual(
        numbers(turned(way), lean).map((f) => f.level),
        ['pass'],
        way,
      );

    // the way round the rule is seen: a warning, as designs hold it, and no failure
    const [hidden, ...rest] = numbers(turned('Math.atan(1)'));
    assert.equal(rest.length, 0);
    assert.equal(hidden.level, 'warn');
    assert.match(hidden.text, /^turned\.js works out an angle from small numbers/);
    assert.match(hidden.text, /line 3: Math\.atan\(1\)/);
    assert.deepEqual(hidden.refs.angles, [{ line: 3, text: 'Math.atan(1)' }]);
  } finally {
    done();
  }
});
