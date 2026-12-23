// The JavaScript examples in a README, run as a reader would run them (issue #431). Each fenced ```js block is
// written to a file of its own in a fresh folder in the system's temporary folder, with the repository's node_modules
// linked in, and run there with node: so a block runs only if it imports everything it uses, as a reader who copies
// it into a file of their own finds. When a ```text block follows it, with nothing but blank lines between, that is
// what the block prints, and the run must print exactly that.
//
// A block that cannot run as written says why in a comment on a line just above its fence (other comments, such as
// the browser test's "not run in a browser", may sit between):
//
//   <!-- no-run: the file's shape, with a comment on each field, not code to run -->
//
// A block that runs as written but takes minutes says so the same way, and runs only with the slowest tests (nightly,
// and with RULECAD_SLOW_TESTS=1; CONTRIBUTING.md):
//
//   <!-- slow: the search takes about seven minutes -->
//
// Every package's test/readme.test.mjs calls readmeTests(), which gives each block a test of its own, named for its
// line. Run it on one README from the command line to see each block's verdict (slow blocks included):
//
//   node scripts/readme-blocks.mjs packages/shapes/README.md
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { strict as assert } from 'node:assert';
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FENCE = /^ *```(js|javascript|mjs)\s*$/;
const NO_RUN = /^<!--\s*no-run:\s*(.+?)\s*-->$/;
const SLOW_BLOCK = /^<!--\s*slow:\s*(.+?)\s*-->$/;

/**
 * @typedef {object} ReadmeBlock
 * @property {number} line the line of its opening fence, counted from 1
 * @property {string} code what is between the fences
 * @property {string} [expected] what it prints, from a ```text block straight after it
 * @property {string} [skip] why it is not run, from a no-run comment just above it
 * @property {string} [slow] why it runs only with the slowest tests, from a slow comment just above it
 */

/**
 * The JavaScript blocks of a README, each with what it prints and why it is not run, where the README says.
 * @param {string} markdown the README's text
 * @returns {ReadmeBlock[]}
 */
export function readmeBlocks(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n'),
    blocks = [];
  for (let i = 0; i < lines.length; i++) {
    // a fence may be indented, inside a list item: its block's lines lose that indent
    const open = lines[i].match(/^( *)(`{3,})/);
    if (!open) continue;
    if (!FENCE.test(lines[i])) {
      // any other fenced block is stepped over whole, so a ```js line inside a ````md block is not read as a fence
      i = closing(lines, i, open[2].length);
      continue;
    }
    const indent = open[1].length,
      end = closing(lines, i, 3),
      block = {
        line: i + 1,
        code:
          lines
            .slice(i + 1, end)
            .map((l) => dedent(l, indent))
            .join('\n') + '\n',
      };
    // the comments just above the fence, blank lines between them allowed
    for (let j = i - 1; j >= 0; j--) {
      const above = lines[j].trim();
      if (!above) continue;
      if (!/^<!--.*-->$/.test(above)) break;
      const skip = above.match(NO_RUN),
        slow = above.match(SLOW_BLOCK);
      if (skip) block.skip = skip[1];
      if (slow) block.slow = slow[1];
    }
    // the output, a text block after nothing but blank lines
    let k = end + 1;
    while (k < lines.length && !lines[k].trim()) k++;
    if (lines[k]?.trim() === '```text') {
      const stop = closing(lines, k, 3);
      block.expected =
        lines
          .slice(k + 1, stop)
          .map((l) => dedent(l, indent))
          .join('\n') + '\n';
    }
    blocks.push(block);
    i = end;
  }
  return blocks;
}

/** the line of the fence that closes the block opened at line i with n backticks (past the end when none does) */
function closing(lines, i, n) {
  for (let j = i + 1; j < lines.length; j++) if (/^ *`+\s*$/.test(lines[j]) && lines[j].trim().length >= n) return j;
  return lines.length;
}

/** a line of an indented block without the indent its fence has (fewer spaces, where it has fewer) */
const dedent = (line, n) => line.slice(Math.min(n, line.length - line.trimStart().length));

/**
 * Run one block as a reader would: in a folder of its own with the repository's node_modules linked in.
 * @param {string} code the block
 * @param {{ timeout?: number, dir?: string }} [options] timeout in milliseconds (two minutes unless given); dir, a
 *   folder to run it in (a fresh one, removed afterwards, unless given)
 * @returns {Promise<{ ok: boolean, stdout: string, stderr: string, error?: string }>}
 */
export async function runBlock(code, { timeout = 2 * 60_000, dir } = {}) {
  const own = !dir;
  dir ??= fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-readme-'));
  try {
    if (!fs.existsSync(path.join(dir, 'node_modules')))
      fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
    const file = path.join(dir, 'example.mjs');
    fs.writeFileSync(file, code);
    return await new Promise((resolve) =>
      execFile(
        process.execPath,
        [file],
        { cwd: dir, encoding: 'utf8', timeout, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024 },
        (err, stdout, stderr) => {
          const out = { ok: !err, stdout: stdout.replace(/\r\n/g, '\n'), stderr: stderr.replace(/\r\n/g, '\n') };
          if (err)
            out.error = err.killed
              ? `it was stopped after ${Math.round(timeout / 1000)} s`
              : (stderr.match(/^\w*Error\b.*$/m)?.[0] ?? stderr.trim().split('\n').slice(-3).join('\n')) ||
                String(err.message);
          resolve(out);
        },
      ),
    );
  } finally {
    if (own) {
      // the link to node_modules goes first, on its own, so that nothing could follow it into the install
      try {
        fs.unlinkSync(path.join(dir, 'node_modules'));
      } catch {
        // (none was made, or Windows will not unlink a junction this way: the removal below unlinks links, never follows them)
      }
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10 });
    }
  }
}

/** the option that keeps a slow block to the run of the slowest tests, when the calling file gives none */
const SLOW_DEFAULT = {
  skip: process.env.RULECAD_SLOW_TESTS
    ? false
    : 'one of the slowest tests: it runs nightly and on release pull requests (RULECAD_SLOW_TESTS=1 runs it here)',
};

/**
 * One test per JavaScript block of a README: it runs as written, and prints what the README shows under it.
 * @param {typeof import('node:test').test} test node's test function, from the calling file
 * @param {URL | string} readme the README
 * @param {{ timeout?: number, slowTimeout?: number, atLeast?: number }} [options] timeout, each block's limit in
 *   milliseconds (two minutes unless given), slowTimeout a slow block's (30 minutes); atLeast, the fewest blocks the
 *   README should hold, so that a README whose fences are misread cannot pass by having none
 * @param {object} [slow] the test option for the blocks marked slow: give the file's SLOW (`readmeTests(test, url,
 *   {}, SLOW)`), so that the run of the slowest tests finds the file (scripts/test.mjs looks for it)
 */
export function readmeTests(test, readme, { timeout, slowTimeout = 30 * 60_000, atLeast = 0 } = {}, slow) {
  const file = readme instanceof URL ? fileURLToPath(readme) : readme,
    name = path.relative(ROOT, file).split(path.sep).join('/'),
    blocks = readmeBlocks(fs.readFileSync(file, 'utf8'));
  test(`${name}: its JavaScript blocks are found, and each that is not run says why`, (t) => {
    assert.ok(blocks.length >= atLeast, `${name} has ${blocks.length} JavaScript blocks, not ${atLeast} or more`);
    for (const b of blocks.filter((x) => x.skip)) t.diagnostic(`line ${b.line} is not run: ${b.skip}`);
    if (!slow) assert.ok(!blocks.some((b) => b.slow), `${name} has a slow block: give readmeTests the file's SLOW`);
  });
  for (const b of blocks) {
    const options = b.skip ? { skip: `no-run: ${b.skip}` } : b.slow ? (slow ?? SLOW_DEFAULT) : {};
    test(
      `${name}:${b.line} runs as written${b.expected != null ? ' and prints what the README shows' : ''}`,
      options,
      async () => {
        const r = await runBlock(b.code, { timeout: b.slow ? slowTimeout : timeout });
        assert.ok(r.ok, `${name}:${b.line} does not run as written: ${r.error}\n${r.stderr}`);
        if (b.expected != null && r.stdout.trimEnd() !== b.expected.trimEnd())
          assert.equal(r.stdout, b.expected, `${name}:${b.line} prints what the README shows under it`);
      },
    );
  }
}

// from the command line: each block's verdict
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let failed = 0;
  for (const readme of process.argv.slice(2)) {
    for (const b of readmeBlocks(fs.readFileSync(readme, 'utf8'))) {
      if (b.skip) {
        console.log(`${readme}:${b.line} not run: ${b.skip}`);
        continue;
      }
      const t0 = Date.now(),
        r = await runBlock(b.code, { timeout: 30 * 60_000 }),
        s = ((Date.now() - t0) / 1000).toFixed(1);
      const same = b.expected == null || r.stdout.trimEnd() === b.expected.trimEnd();
      if (!r.ok || !same) failed++;
      console.log(
        `${readme}:${b.line} ${!r.ok ? `FAILS: ${r.error}` : same ? 'runs' : 'runs, but prints something else'} (${s} s)`,
      );
      if (r.ok && !same) console.log(`  printed:\n${r.stdout.replace(/^/gm, '    ')}`);
    }
  }
  process.exitCode = failed ? 1 : 0;
}
