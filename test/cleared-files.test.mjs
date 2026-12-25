// Files cut into stages stay so (issue #886). islands() (printcheck), fromKicadPcb (pcb), a beam's operations (frames),
// a motor's model and its mount (motors) and a pair of gears' mesh were the kit's longest functions, over the lint's
// cap on how many paths a function may take, and stood on its list of old faults (eslint-suppressions.json). They are
// off it, so the cap holds them; none may come back on the list, where `--suppress-all` would put a new one. fea.mjs and
// layout.mjs (fea) keep every line within the formatter's 120 columns, which the lint now holds them to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('the functions cut into stages are not on the list of old faults', () => {
  const listed = JSON.parse(read('eslint-suppressions.json'));
  for (const file of [
    'packages/frames/ops.mjs',
    'packages/gears/core.mjs',
    'packages/gears/mesh.mjs',
    'packages/motors/motors.mjs',
    'packages/pcb/kicad-board.mjs',
    'packages/printcheck/printcheck.mjs',
  ])
    assert.equal(listed[file]?.complexity, undefined, `${file}: split the function rather than list it`);
});

test('fea.mjs and layout.mjs have no line over 120 columns, and the lint fails one', async () => {
  const eslint = new ESLint({ cwd: fileURLToPath(new URL('..', import.meta.url)) });
  for (const file of ['packages/fea/fea.mjs', 'packages/fea/layout.mjs']) {
    // A checkout on Windows may end its lines with a carriage return too, which is not a column
    const long = read(file)
      .split(/\r?\n/)
      .flatMap((line, i) => (line.length > 120 ? [i + 1] : []));
    assert.deepEqual(long, [], `${file}: these lines are over 120 columns`);
    const [{ messages }] = await eslint.lintText(`// ${'x'.repeat(118)}\n`, { filePath: file });
    assert.deepEqual(
      messages.map((m) => m.ruleId),
      ['max-len'],
      file,
    );
  }
});
