// Every finding code @rulecad/cad can give, and whether a test builds the fault it names. A check that silently stops
// failing goes unnoticed: nothing goes red. So each code cad's checks and refusals give (fasten.stack, motor.accel,
// edit.part, ...) should have a test that builds a design wrong in that one way and expects the code at fail or warn,
// or as a refusal. This lists the codes that have none. The codes that had none when the guard came in (issue #389)
// are written in test/check-codes.json, a list that may only shrink: a new code with no such test fails the guard,
// and so does a code on the list that now has its test (take it off) or that cad no longer gives.
//
// A code is found in cad's own source (packages/cad/lib and packages/cad/bin), and in the checks cad hands its work to
// (packages/fixings/check.mjs, the screw check, since issue #506; packages/frames/check.mjs and check-tip.mjs, the
// frame's structural check, since issue #507), written as one of
//   code: 'fasten.stack'                 a finding's, or an error's, code
//   new CadError('edit.part', ...)       a refusal
//   say('fasten.slot', ...)              a finding through a file's own helper (say, warn, fail, code)
// A code a check passes on from another package (`code: x.code`) is that package's, and its own tests hold it.
//
// A test counts for a code when a file under packages/cad/test/ (or packages/fixings/test/, or
// packages/frames/test/check.test.mjs, for the checks moved there) names the code in quotes within six lines of the level
// 'fail' or 'warn' in quotes, or of a refusal (cad.refused, assert.throws or rejects, a refusal's error.code); or names
// it in a helper or a name that holds its findings (const tension = (ref) => ..., const seat = f.filter(...)) that a
// later line of the same test, or of the file for a helper of the whole file, uses within six lines of 'fail' or
// 'warn'. Comments do not count, nor a line that holds the code to 'pass' or 'info' or to not being there at all
// (=== undefined, !found.some(...), deep-equal to []), nor the filter a clean design is held to (x.level === 'fail' ||
// x.level === 'warn'); a code of one word (loop, schema) counts only on a line that also says code. A seeded defect
// in test/defects/ (test/defects/README.md) that expects the code at fail or warn counts too.
// This is read from the text, not by running the tests, so it is a guide rather than proof: a reviewer still reads
// the test.
//
// Some codes are only ever a note or a pass (mesh.ratio says a mesh's ratio, poses lists the poses checked): there is
// no fault to build. These are the list's "notes" (issue #390), each given only at info or pass wherever cad gives it
// (which a reviewer reads in the source: the guard cannot). A note that cad no longer gives, or that a test now expects
// at fail or warn (so it is a note no longer), fails the guard. A code new to the notes since the base goes on only
// with a test that holds it at 'pass' or 'info' (on its line, or a later use of the name its line gives), so a code
// with a fault to build cannot be parked there to dodge its test; the pull request still says why it is a note.
//
//   node scripts/check-codes.mjs                 the codes still without a test, by area, then the tally
//   node scripts/check-codes.mjs --json          the same as JSON: { codes, tested, untested, notes, problems }
//   node scripts/check-codes.mjs --base <ref>    also fails when test/check-codes.json lists a code the list at the
//                                                git commit <ref> did not (it may only shrink), or a note new since
//                                                then that no test holds at pass or info; CI gives main
//   node scripts/check-codes.mjs --prune         takes off the list the codes that now have a test or are gone (and
//                                                the notes cad no longer gives, or now tests at fail or warn)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
/** The list of codes that had no test when the guard came in, which may only shrink. */
export const ALLOWED = path.join(ROOT, 'test', 'check-codes.json');
/** Where cad's codes are given, and where its tests are, from the repository's root: folders, or single files. */
export const SOURCES = [
  'packages/cad/lib',
  'packages/cad/bin',
  'packages/fixings/check.mjs',
  'packages/frames/check.mjs',
  'packages/frames/check-tip.mjs',
];
export const TESTS = ['packages/cad/test', 'packages/fixings/test', 'packages/frames/test/check.test.mjs'];
export const DEFECTS = 'test/defects';

// A code: lower-case words joined by dots, each word letters, digits and hyphens (fasten.stack, inplace.first-layer,
// object.no-name), or one word (overlap, loop, schema) as the oldest checks give
const CODE = String.raw`[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*`;
const GIVEN = [
  new RegExp(String.raw`\bcode:\s*'(${CODE})'`, 'g'),
  new RegExp(String.raw`\bCadError\(\s*'(${CODE})'`, 'g'),
  new RegExp(String.raw`\b(?:say|warn|fail|code)\(\s*'(${CODE})'`, 'g'),
  new RegExp(String.raw`\b(?:say|f)\(\s*'(?:fail|warn|pass)',\s*'(${CODE})'`, 'g'), // (sheet.mjs: the level first)
];
// Words in a code's place that are not codes: the levels (a helper that takes the level first), and a table of field
// types in sandbox.mjs ({ code: 'string' })
const NOT_CODES = new Set(['fail', 'warn', 'pass', 'info', 'string', 'number', 'boolean', 'object']);
// What, near a code in a test, says the test expects it to fail or warn (the level, in quotes), or to be refused (cad's
// refused helper, assert.throws or rejects, a refusal's error.code or assert.equal(e.code, '...')). Comments are left out: "the error budget" or
// "a short screw fails by name" in a comment is not an assertion.
const LEVEL = /(['"`])(?:fail|warn)\1/;
const REFUSAL = /\brefused\b|\bthrows\b|\brejects\b|\berror\??\.code\b|\.code,\s*['"`]/;
// A filter for anything at fail or warn, which a test of a clean design expects to find nothing (x.level === 'fail' ||
// x.level === 'warn'): it names the levels but expects none
const NONE = /level\s*===\s*(['"`])(?:fail|warn)\1\s*\|\|\s*[\w.]*level\s*===\s*(['"`])(?:fail|warn)\2/;
// A line that holds a code to pass or info, or holds that it is not there at all (got['fea.part'] === undefined,
// !after.some(...), levelsOf(found, 'motor.loads') deep-equal to []): a test of a pass, a note or a good twin, never of
// a fault, however near a fail or a warn of another code it stands
const PASS = /(['"`])(?:pass|info)\1/;
const ABSENT = /\bundefined\b|!\s*[\w$.]+\.(?:some|find)\(|,\s*\[\]\s*\)/;
const NEAR = 6;

/**
 * Every .mjs file under a folder of the repository, by its path from the root, in name order; a file named alone is
 * itself. @param {string} dir
 */
function filesUnder(dir, root = ROOT, ending = '.mjs') {
  const at = path.join(root, dir);
  if (!fs.existsSync(at)) return [];
  if (fs.statSync(at).isFile()) return dir.endsWith(ending) ? [dir] : [];
  return fs
    .readdirSync(at, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(ending))
    .map((e) =>
      path
        .relative(root, path.join(e.parentPath ?? e.path, e.name))
        .split(path.sep)
        .join('/'),
    )
    .sort();
}

/**
 * The finding and refusal codes cad's source gives, each with the files that give it.
 * @param {{ root?: string, sources?: string[] }} [where]
 * @returns {Map<string, string[]>} code → files, in code order
 */
export function codesGiven({ root = ROOT, sources = SOURCES } = {}) {
  const found = new Map();
  for (const dir of sources)
    for (const file of filesUnder(dir, root)) {
      const text = fs.readFileSync(path.join(root, file), 'utf8');
      for (const re of GIVEN)
        for (const m of text.matchAll(re)) {
          if (NOT_CODES.has(m[1])) continue;
          if (!found.has(m[1])) found.set(m[1], []);
          if (!found.get(m[1]).includes(file)) found.get(m[1]).push(file);
        }
    }
  return new Map([...found].sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * The codes, of those given, that a test expects at fail or warn or as a refusal, each with the first place that does;
 * or, with held, that a test holds at pass or info (a note's test: its line, or a later use of the name its line gives,
 * names pass or info and no fail or warn).
 * @param {Iterable<string>} codes the codes to look for
 * @param {{ root?: string, tests?: string[], defects?: string, held?: boolean }} [where]
 * @returns {Map<string, string>} code → "file:line"
 */
export function codesTested(codes, { root = ROOT, tests = TESTS, defects = DEFECTS, held = false } = {}) {
  const want = new Set(codes),
    seen = new Map();
  const quoted = new RegExp(String.raw`(['"\`])(${CODE})\1`, 'g');
  for (const dir of tests)
    for (const file of filesUnder(dir, root)) {
      const lines = fs
        .readFileSync(path.join(root, file), 'utf8')
        .split(/\r?\n/)
        .map((l) => l.replace(/(^|\s)\/\/.*$/, '$1'));
      // whether the lines round line i expect a fail or a warn (or, with refusals, a refusal)
      const expects = (i, refusals = true) =>
        lines
          .slice(Math.max(0, i - NEAR), i + NEAR + 1)
          .filter((l) => !NONE.test(l))
          .some((l) => LEVEL.test(l) || (refusals && REFUSAL.test(l)));
      // the lines after line i that call or read the name line i gives (seat(...), seat[0], seat.level): to the end of
      // its test, or of the file for a helper of the whole file
      const usesOf = (line, i) => {
        const name = line.match(/^\s*(?:const|let|var|function)\s+([A-Za-z_$][\w$]*)/)?.[1];
        if (!name) return [];
        const use = new RegExp(String.raw`(?:^|[^\w$.])${name.replace(/\$/g, '\\$')}\s*[(.[]`),
          whole = !/^\s/.test(line),
          found = [];
        for (let j = i + 1; j < lines.length && (whole || !/^(?:\}|test\b)/.test(lines[j])); j++)
          if (use.test(lines[j])) found.push(j);
        return found;
      };
      lines.forEach((line, i) => {
        for (const m of line.matchAll(quoted)) {
          const code = m[2];
          if (!want.has(code) || seen.has(code)) continue;
          // (a code of one word, such as loop or fit, is a common word too: it counts only beside the word code)
          if (!code.includes('.') && !/\bcode\b/.test(line)) continue;
          // (held: the line, or a later use of the name it gives, holds the code at pass or info)
          if (held) {
            const at = [i, ...usesOf(line, i)].find((j) => PASS.test(lines[j]) && !LEVEL.test(lines[j]));
            if (at != null) seen.set(code, `${file}:${at + 1}`);
            continue;
          }
          // (a line that holds the code to pass or info, or to not being there, and names no fail, warn or refusal, is
          // a test of a pass, a note or a good twin)
          if ((PASS.test(line) || ABSENT.test(line)) && !LEVEL.test(line) && !REFUSAL.test(line)) continue;
          // the code's own place, and, where the line names what holds its findings (const tension = (ref) => ...,
          // const seat = f.filter(...)), each later line of the same test that calls or reads that name
          // (a refusal near a use is another refusal: the findings a name holds are not refused)
          // (a use that itself holds the findings to pass or info, as said[0].level 'info', is no test of a fault)
          const at = expects(i)
            ? i
            : usesOf(line, i).find((j) => expects(j, false) && !(PASS.test(lines[j]) && !LEVEL.test(lines[j])));
          if (at != null) seen.set(code, `${file}:${at + 1}`);
        }
      });
    }
  // A seeded defect (not its good twin) that expects the code at fail or warn
  if (!held)
    for (const file of filesUnder(defects, root, '.expect.json')) {
      if (file.endsWith('.good.expect.json')) continue;
      let x;
      try {
        x = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
      } catch {
        continue; // (the defects' own runner refuses a file that is not JSON)
      }
      const levels = [x.level].flat();
      if (!levels.some((l) => l === 'fail' || l === 'warn')) continue;
      for (const code of [x.code].flat()) if (want.has(code) && !seen.has(code)) seen.set(code, file);
    }
  return seen;
}

/** The list of codes allowed no test yet, as test/check-codes.json holds it. @param {string} [text] the file's text */
export function readAllowed(text = fs.existsSync(ALLOWED) ? fs.readFileSync(ALLOWED, 'utf8') : '{"codes":[]}') {
  const x = JSON.parse(text);
  if (!Array.isArray(x.codes) || !x.codes.every((c) => typeof c === 'string'))
    throw new Error('test/check-codes.json must hold { "codes": [ "area.name", ... ] }');
  return x.codes;
}

/**
 * The codes that are only ever a note or a pass, as test/check-codes.json holds them ("notes"; none where it has none).
 * @param {string} [text] the file's text
 */
export function readNotes(text = fs.existsSync(ALLOWED) ? fs.readFileSync(ALLOWED, 'utf8') : '{"codes":[]}') {
  const x = JSON.parse(text),
    notes = x.notes ?? [];
  if (!Array.isArray(notes) || !notes.every((c) => typeof c === 'string'))
    throw new Error('test/check-codes.json\'s "notes" must be [ "area.name", ... ]');
  return notes;
}

/**
 * The guard: what cad gives, what is tested, what is not, and what is wrong with the list.
 * @param {{ root?: string, allowed?: string[], notes?: string[], base?: string[] | null, baseNotes?: string[] | null }} [options]
 *   base, baseNotes: the list and its notes at an earlier commit
 * @returns {{ codes: Record<string, string[]>, tested: Record<string, string>, untested: string[], notes: string[], problems: string[] }}
 */
export function guard({
  root = ROOT,
  allowed = readAllowed(),
  notes = root === ROOT ? readNotes() : [], // (another root, a test's small repository, has none unless given)
  base = null,
  baseNotes = null,
} = {}) {
  const given = codesGiven({ root }),
    tested = codesTested(given.keys(), { root }),
    untested = [...given.keys()].filter((c) => !tested.has(c)),
    listed = new Set(allowed),
    isNote = new Set(notes),
    problems = [];
  for (const c of untested)
    if (!listed.has(c) && !isNote.has(c))
      problems.push(
        `${c} (${given.get(c).join(', ')}) has no test that builds its fault and expects it at fail or warn: ` +
          'add one (test/defects/README.md, CONTRIBUTING.md)',
      );
  for (const c of allowed) {
    if (!given.has(c))
      problems.push(`${c} is on test/check-codes.json but cad no longer gives it: take it off (--prune)`);
    else if (tested.has(c))
      problems.push(`${c} now has its test (${tested.get(c)}): take it off test/check-codes.json (--prune)`);
  }
  for (const c of notes) {
    if (listed.has(c)) problems.push(`${c} is on test/check-codes.json's codes and its notes: it is one or the other`);
    if (!given.has(c))
      problems.push(`${c} is on test/check-codes.json's notes but cad no longer gives it: take it off (--prune)`);
    else if (tested.has(c))
      problems.push(
        `${c} is on test/check-codes.json's notes, and a test expects it at fail or warn (${tested.get(c)}): it is no note, take it off (--prune)`,
      );
  }
  if (base) {
    const before = new Set(base),
      notedBefore = new Set([...base, ...(baseNotes ?? [])]);
    for (const c of allowed)
      if (!before.has(c))
        problems.push(
          `${c} was added to test/check-codes.json: the list may only shrink; give the code a test instead`,
        );
    // A code new to the notes (a new code cad gives only as a note or a pass, or one whose test the guard no longer
    // takes for a test of a fault) goes on only with a test that holds it at pass or info
    const added = notes.filter((c) => !notedBefore.has(c)),
      held = codesTested(added, { root, held: true });
    for (const c of added)
      if (!held.has(c))
        problems.push(
          `${c} was added to test/check-codes.json's notes with no test that holds it at pass or info: add one, or give it a test of its fault`,
        );
  }
  return {
    codes: Object.fromEntries(given),
    tested: Object.fromEntries(tested),
    untested,
    notes,
    problems,
  };
}

// The list as it was at a git commit (its codes and its notes), or null where that commit has none (before the guard
// came in)
function listAt(ref) {
  let text;
  try {
    text = execFileSync('git', ['show', `${ref}:test/check-codes.json`], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }
  return { codes: readAllowed(text), notes: readNotes(text) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2),
    flag = (f) => args.includes(f),
    baseRef = args.includes('--base') ? args[args.indexOf('--base') + 1] : null;
  const at = baseRef ? listAt(baseRef) : null;
  const r = guard({ base: at?.codes ?? null, baseNotes: at?.notes ?? null });
  if (flag('--prune')) {
    const keep = readAllowed().filter((c) => r.untested.includes(c)),
      notes = readNotes(),
      keepNotes = notes.filter((c) => c in r.codes && !(c in r.tested)),
      x = JSON.parse(fs.readFileSync(ALLOWED, 'utf8'));
    fs.writeFileSync(
      ALLOWED,
      JSON.stringify({ ...x, codes: keep, ...(x.notes ? { notes: keepNotes } : {}) }, null, 2) + '\n',
    );
    console.log(
      `test/check-codes.json: ${x.codes.length - keep.length} taken off, ${keep.length} left` +
        (x.notes ? `; notes: ${notes.length - keepNotes.length} taken off, ${keepNotes.length} left` : ''),
    );
    process.exit(0);
  }
  if (flag('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    const byArea = new Map(),
      faults = r.untested.filter((c) => !r.notes.includes(c));
    for (const c of faults) {
      const area = c.includes('.') ? c.split('.')[0] : '(one word)';
      byArea.set(area, [...(byArea.get(area) || []), c]);
    }
    console.log('cad finding codes with no test that builds their fault:');
    for (const [area, cs] of byArea)
      console.log(`  ${area}: ${cs.map((c) => (c.startsWith(`${area}.`) ? c.slice(area.length + 1) : c)).join(', ')}`);
    const n = Object.keys(r.codes).length - r.notes.length;
    console.log(`${n - faults.length} of ${n} codes have one; ${faults.length} have none yet`);
    if (r.notes.length)
      console.log(
        `and ${r.notes.length} codes are only ever a note or a pass, with no fault to build (the list's notes)`,
      );
    if (baseRef && !at) console.log(`(${baseRef} has no test/check-codes.json, so the list was not compared with it)`);
    for (const p of r.problems) console.log(`✗ ${p}`);
  }
  process.exitCode = r.problems.length ? 1 : 0;
}
