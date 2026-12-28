// The STREAMER.md that comes with the arm and the leg says when the firmware job runs, and the test workflow agrees
// (issue #594): the notes said "on every push to the kit" for months after a branch pushed without a pull request
// stopped being tested, so a contributor could believe a branch's firmware was checked when it was not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const NOTES = ['arm', 'leg'].flatMap((m) => [
  `examples/bench/projects/${m}/STREAMER.md`,
  `packages/create-rulecad/machines/${m}/projects/${m}/STREAMER.md`,
]);

test('STREAMER.md says the firmware job runs on every pull request and every push to main, as the workflow has it', () => {
  const workflow = read('.github/workflows/test.yml');
  assert.match(workflow, /^on:\n {2}push:\n {4}branches: \[main\]\n {2}pull_request:$/m, 'when the workflow runs');
  assert.match(workflow, /^ {2}firmware:$/m, 'the firmware job is in it');
  for (const f of NOTES) {
    const words = read(f).replace(/\s+/g, ' ');
    assert.ok(words.includes('on every pull request and every push to main (the `firmware` job'), f);
    assert.ok(!words.includes('every push to the kit'), f);
  }
});
