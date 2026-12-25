// The guides in docs/guides replayed (issue #656): each command of their ```sh blocks run in turn, as a reader who
// starts from an empty folder types it, in the workspaces `npm create rulecad` makes. A test gives, for the commands
// whose results the guide tells of, what the guide says and where the command prints it, so a figure that moves in the
// kit fails the test until the guide follows. This differs from helpers.mjs's replay() of TUTORIAL.md and EXAMPLES.md,
// where every command passes clean and prints just what is shown: a guide lets a check fail to show what it says, and
// quotes its figures in sentences and tables.
//
// A block that cannot run in a test (parts to order, a printer, a machine) says why on a line just above its fence, as
// a README's does (scripts/readme-blocks.mjs): <!-- no-run: needs the arm on its serial port -->
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run, runNode, CAD, ROOT_MODULES } from './helpers.mjs';

const CREATE = fileURLToPath(new URL('../create-rulecad/index.mjs', CAD));

/**
 * @typedef {object} Step what the test holds one command of a guide to
 * @property {string} run the command, as the guide writes it (its comment left off)
 * @property {boolean} [fails] the guide says it exits with a failing finding
 * @property {(string | [string, string | RegExp])[]} [says] what the guide says of its result: words that both the
 *   guide and the output hold, or the guide's words and what the output holds in their place
 * @property {(ws: string) => void} [first] what the reader does by hand before it, in the workspace
 * @property {Step[]} [also] commands the guide speaks of after it in a sentence, not in a block, run there too
 */

/** A guide's text, its line ends as on Linux. @param {string} name the guide's file name */
export const guideText = (name) =>
  fs.readFileSync(new URL(`../../docs/guides/${name}`, CAD), 'utf8').replace(/\r\n/g, '\n');

/** A command line's words, its quotes taken off as a shell does. @param {string} line */
const words = (line) =>
  [...line.matchAll(/(?:'[^']*'|"[^"]*"|[^\s'"])+/g)].map((m) => m[0].replace(/'([^']*)'|"([^"]*)"/g, '$1$2'));

/**
 * A guide's fenced blocks that a replay reads: each ```sh block's commands, or its reason not to run; each whole
 * assembly shown as ```json; and each bare block, the output of the command before it.
 * @param {string} text the guide
 * @returns {{ kind: 'sh' | 'json' | 'output', body: string, commands: string[], noRun?: string }[]}
 */
export function guideBlocks(text) {
  const kinds = { sh: 'sh', json: 'json', '': 'output' };
  return [...text.matchAll(/(?:^<!--\s*no-run:\s*(.+?)\s*-->\n)?^```(\S*)\n([\s\S]*?)^```$/gm)]
    .filter((m) => m[2] in kinds)
    .map(([, noRun, info, body]) => ({
      kind: kinds[info],
      body,
      noRun,
      commands:
        info !== 'sh'
          ? []
          : body
              .split('\n')
              .map((l) => l.replace(/(^|\s+)#.*$/, '').trim())
              .filter(Boolean),
    }));
}

/**
 * What a guide and the test's steps disagree on before anything runs: a step the guide has no such command for in that
 * order, or words the guide does not say.
 * @param {string} text the guide @param {Step[]} steps
 * @returns {string[]}
 */
export function stepProblems(text, steps) {
  const commands = guideBlocks(text).flatMap((b) => (b.noRun ? [] : b.commands)),
    said = text.replace(/\s+/g, ' '),
    wrong = [];
  let at = 0;
  for (const s of steps) {
    const i = commands.indexOf(s.run, at);
    if (i < 0) wrong.push(`the guide has no "${s.run}" after the steps before it`);
    else at = i + 1;
    for (const x of [s, ...(s.also ?? [])].flatMap((y) => y.says ?? [])) {
      const phrase = typeof x === 'string' ? x : x[0];
      if (!said.includes(phrase)) wrong.push(`the guide no longer says "${phrase}" (of ${s.run})`);
    }
  }
  return wrong;
}

// One command run as the reader would, in folder `cwd`: { status, out }, and the folder the next one runs in
function runLine(line, cwd) {
  const [program, ...args] = words(line);
  if (program === 'cd') return { status: 0, out: '', cwd: path.join(cwd, args[0]) };
  if (program === 'npm') {
    assert.deepEqual(args.slice(0, 2), ['create', 'rulecad'], line);
    const [name, ...options] = args.slice(2).filter((a) => a !== '--');
    const out = runNode(line, [CREATE, name, ...options, '--no-install'], { cwd });
    fs.symlinkSync(ROOT_MODULES, path.join(cwd, name, 'node_modules'), 'junction'); // stands in for npm install
    return { status: 0, out, cwd };
  }
  if (program === 'node') return { status: 0, out: runNode(line, args, { cwd }), cwd };
  assert.ok(program === 'npx' && args[0] === 'cad', `a guide's command this replay does not know: ${line}`);
  const r = run(cwd, args.slice(1), { CAD_TRUSTED: path.join(cwd, '.trusted.json') });
  return { status: r.status, out: r.out, cwd };
}

/**
 * Whether a command printed `want`, but for the spaces between its words. cad prints some paths as the system writes
 * them, so on Windows a path is read with / as the guide shows it.
 * @param {string} out what it printed @param {string | RegExp} want
 */
export function holds(out, want) {
  const printed = out.replaceAll('\\', '/');
  return want instanceof RegExp ? want.test(printed) : printed.replace(/\s+/g, ' ').includes(want);
}

// The assembly a guide shows whole is the file the commands before it wrote
function sameAssembly(body, cwd) {
  const shown = JSON.parse(body),
    dir = path.join(cwd, 'projects/frame/assemblies');
  const files = fs.readdirSync(dir).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  const written = files.find((a) => a.title === shown.title);
  assert.ok(written, `no assembly is called "${shown.title}"`);
  // (the guide may lay it out shorter, and leaves the schema's address to the first it shows)
  assert.deepEqual({ $schema: written.$schema, ...shown }, written, 'the assembly the guide shows is the one written');
}

/**
 * A guide's commands run in turn, starting in an empty folder: each must succeed, or fail where its step says so, and
 * print what the guide says of it.
 * @param {string} name the guide's file name @param {string} dir an empty folder @param {Step[]} steps
 * @param {{ workspace?: string }} [options] workspace: the guide starts in a workspace the reader has already, made
 *   here by this name
 * @returns {number} how many of the guide's commands ran
 */
export function replayGuide(name, dir, steps, { workspace } = {}) {
  const text = guideText(name),
    left = [...steps];
  assert.deepEqual(stepProblems(text, steps), []);
  let cwd = dir,
    ran = 0,
    last = null; // { line, out }: what the last command printed
  const go = (line, step) => {
    step.first?.(cwd);
    const r = runLine(line, cwd);
    const told = `${name}: ${line}\nexited ${r.status}\n${r.out}`;
    if (step.fails) assert.ok(r.status === 1 && /^\s+✗ /m.test(r.out), `the guide says this fails a check:\n${told}`);
    else assert.equal(r.status, 0, told);
    for (const x of step.says ?? []) {
      const [phrase, want] = typeof x === 'string' ? [x, x] : x;
      assert.ok(holds(r.out, want), `${name} says "${phrase}", but ${want} is not in\n${told}`);
    }
    cwd = r.cwd;
    last = { line, out: r.out };
    for (const more of step.also ?? []) go(more.run, more);
  };
  if (workspace) {
    runLine(`npm create rulecad ${workspace}`, cwd);
    cwd = path.join(cwd, workspace);
  }
  for (const b of guideBlocks(text)) {
    if (b.kind === 'json' && /^\{[\s\S]*"title"/.test(b.body)) sameAssembly(b.body, cwd);
    if (b.kind === 'output')
      for (const l of b.body.split('\n').flatMap((x) => x.split('...'))) {
        const piece = l.trim().replace(/\s+/g, ' '); // (... in a line shown stands for what is left out of it)
        assert.ok(holds(last.out, piece), `${name} shows "${piece}" after ${last.line}, which printed:\n${last.out}`);
      }
    if (b.noRun) continue;
    for (const line of b.commands) {
      const step = left[0]?.run === line ? left.shift() : {};
      go(line, step);
      ran++;
    }
  }
  assert.deepEqual(
    left.map((s) => s.run),
    [],
    'every step was run',
  );
  return ran;
}
