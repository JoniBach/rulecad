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
      `numbers in ${parts}/helper.js, which held.js imports, that should be variables: line 3: 45`,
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
      [['fail', `${parts}/deep.js`, [{ line: 1, text: '2 + 2' }]]],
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
