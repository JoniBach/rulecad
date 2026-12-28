// The strap tensioner's figures in examples/bench/README.md come from its report script, projects/gears/report.mjs,
// which works them out from the built parts' own values (issue #442). Before, the README's table was printed by no
// script, and its grams (86 g, the frame 22) had drifted from what cad check weighs. The script prints the table's
// rows as the README writes them, so this holds the README to it: run the script and every row it prints is in the
// README as it is. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, runNode, CAD } from './helpers.mjs';

const BENCH = fileURLToPath(new URL('../../examples/bench/', CAD));

test("the bench README's tensioner table is what projects/gears/report.mjs prints", () => {
  const { ws, done } = workspace({ printer: 'x1c' });
  try {
    // the gears project, in a workspace of its own (a run in examples/bench would leave the kit's rule sets there)
    fs.cpSync(path.join(BENCH, 'projects', 'gears'), path.join(ws, 'projects', 'gears'), { recursive: true });
    const out = runNode('the tensioner report', [path.join('projects', 'gears', 'report.mjs')], {
      cwd: ws,
      env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') },
    });
    const rows = out.split('\n').filter((l) => l.startsWith('| '));
    assert.equal(rows.length, 7, `the report prints its seven rows:\n${out}`);
    assert.match(out, /\| Material \| \d+ g of PLA: frame [\d.]+, spool shaft [\d.]+/);
    // Windows checks the file out with CRLF line ends: read it as the rows are printed
    const readme = fs.readFileSync(path.join(BENCH, 'README.md'), 'utf8').replace(/\r\n/g, '\n');
    for (const row of rows)
      assert.ok(
        readme.includes(`\n${row}\n`),
        `examples/bench/README.md has the report's row as it prints it (run node projects/gears/report.mjs in examples/bench and copy the table):\n${row}`,
      );
  } finally {
    done();
  }
});
