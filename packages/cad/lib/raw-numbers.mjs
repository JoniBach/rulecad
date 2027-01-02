// The raw-number check of cad check and cad release: every measurement in a design is a named variable, in the design's
// own .js and in every file of the workspace it imports (its project's helpers: lid.js's ./box.js), as the build
// listed them. A helper is code the design runs, so an import is no way round the rule.
// One kind of file is let through: data a script made, such as a spring's shape the beam solver found, whose numbers
// come from the script and the job it ran. Such a file says so on its first line, naming the script by its path from
// the file:
//   // generated: ../shape-hinge.mjs wrote this, the sear hinge's shape for the job below
// and it is let through only when that script is a file of the workspace and names the file it writes (outside its
// imports). A file that names no such script is checked as hand-written.
import path from '#path';
import { lint, unnamedAngles, generatedBy } from '@rulecad/variables';
import { wsRoot } from './workspace.mjs';
import { host, readOwnText } from './host.mjs';
import { isWorkspacePath } from './names.mjs';

const posix = (f) => f.split(path.sep).join('/');
// The files read as code: JavaScript (and TypeScript, which Node may run). A .json file a design imports is data, a
// place a measurement may be named (as in the design's own .json), so it is not read for raw numbers
const CODE = /\.[cm]?[jt]s$/i;
const inside = (abs) => posix(path.relative(wsRoot(), abs));

// Why a file's generated header doesn't hold, or null when it does: the script is a file of the workspace, not the file
// itself, and its text names the file by its path from the script's folder, other than in an import
function headerFault(file, by) {
  const abs = path.resolve(wsRoot(), file),
    script = path.resolve(path.dirname(abs), by),
    rel = inside(script);
  if (!isWorkspacePath(rel)) return `${by} is not a file of the workspace`;
  if (script === abs) return 'that is the file itself';
  let text;
  try {
    text = host.exists(script) ? readOwnText(script) : null;
  } catch {
    text = null;
  }
  if (text == null) return `there is no ${rel}`;
  const named = posix(path.relative(path.dirname(script), abs)),
    // (what the script imports is what it reads, not what it writes)
    own = text.replace(/\bfrom\s*(['"`])[^'"`]*\1/g, '').replace(/\bimport\s*\(\s*(['"`])[^'"`]*\1/g, '');
  if (!own.includes(named)) return `${rel} never names ${named}, so it can't be what writes it`;
  return null;
}

// A file's raw numbers (lint), and the lines of them that are a polyhedron's faces (a line naming faces or polyhedron):
// corner numbers, not sizes, which the finding explains, as the rule holds them all the same (issue #526). And the
// angles it works out from small numbers alone (Math.atan(1)), which hide a number rather than name it (issue #1189)
function numbersIn(file, text) {
  const numbers = lint(text),
    rows = text.split('\n'),
    faces = [...new Set(numbers.map((n) => n.line))].filter((l) => /\b(faces|polyhedron)\b/.test(rows[l - 1] ?? ''));
  const angles = unnamedAngles(text);
  return { file, numbers, ...(faces.length ? { faces } : {}), ...(angles.length ? { angles } : {}) };
}
/**
 * The raw numbers in a design and in the files of the workspace it imports.
 * @param {{ js: string }} d the design
 * @param {{ imports?: string[] }} b its build: imports, the files of the workspace it imported (paths inside it, with
 *   forward slashes)
 * @returns {{ file: string, numbers: ReturnType<typeof lint>, faces?: number[], angles?: { line: number, text: string }[], generated?: string, fault?: string,
 *   unread?: string }[]} the design's own .js first, then each file it imports: the numbers in it that should be
 *   variables (faces: the lines of them that list a polyhedron's faces; angles: the angles worked out from small numbers alone,
 *   where there are any), and for a file
 *   that says a script made it, that script (generated) when that holds, else why not (fault); for a file it imports
 *   that could not be read, why (unread)
 */
export function rawNumbers(d, b) {
  const own = inside(path.resolve(d.js)),
    out = [numbersIn(own, readOwnText(d.js))];
  for (const file of b.imports || []) {
    if (file === own || !isWorkspacePath(file)) continue; // (not the workspace's: a package, or the kit's)
    if (!CODE.test(file)) continue; // (data, such as a .json file imported whole: a place numbers may be named)
    let text;
    try {
      text = readOwnText(path.resolve(wsRoot(), file));
    } catch (e) {
      // (a file the build listed that can't be read now: gone since, or not a plain file of the workspace. Said as a
      // finding naming it, never as the system's own error, issue #762)
      out.push({
        file,
        numbers: [],
        unread:
          e.code === 'workspace.outside'
            ? 'it is a link out of the workspace'
            : e.code === 'ENOENT'
              ? 'it is not there'
              : e.code === 'EISDIR'
                ? 'it is a folder'
                : e.code === 'EACCES' || e.code === 'EPERM'
                  ? 'you may not read it'
                  : `it could not be opened: ${e.message}`,
      });
      continue;
    }
    const by = generatedBy(text),
      fault = by ? headerFault(file, by) : null;
    out.push(
      by && !fault
        ? { file, numbers: [], generated: by }
        : { ...numbersIn(file, text), ...(fault ? { fault: `its first line names ${by}, but ${fault}` } : {}) },
    );
  }
  return out;
}

// What to write in place of the numbers a finding names, by the kinds of them lint() saw. Without it, a reader looks
// for a way to hide the number instead (Math.atan(1) for 45 degrees, issue #1189)
const AS_ANGLE =
  'name an angle in degrees ("unit": "deg") and turn it with jscad.utils.degToRad(v.<name>); the steepest overhang the printer prints is v.printer.overhang, with "uses": ["printer"]';
function inPlace(r, own) {
  const numbers = r.numbers.filter((n) => !r.faces?.includes(n.line)), // (a polyhedron's faces have words of their own)
    has = (kind) => numbers.find((n) => n.kind === kind);
  if (!numbers.length) return '';
  return [
    `. Give each a name and a rule in the design's .json, and ${own ? 'write v.<name>' : 'pass v.<name> to this file'}`,
    has('sum') ? `. ${has('sum').text} makes a new number, so it needs a name too` : '',
    has('count') ? '. A count is a variable as well, with "unit": ""' : '',
    has('turn') ? `. For a part of a turn, ${AS_ANGLE}` : '',
  ].join('');
}
/**
 * cad check's findings from rawNumbers: a fail for each file with numbers, naming the file, each number's line and what
 * to write in its place, or one pass; and a warning for each file that works out an angle from small numbers alone.
 * @param {ReturnType<typeof rawNumbers>} files
 * @returns {import('../finding-type.mjs').Finding[]}
 */
export function rawFindings(files) {
  const [own, ...imported] = files,
    name = path.posix.basename(own.file),
    lines = (r) => r.numbers.map((n) => `line ${n.line}: ${n.text}`).join(', ');
  const unread = files
    .filter((r) => r.unread)
    .map((r) => ({
      level: 'fail',
      text: `${r.file}, which ${name} imports, could not be read (${r.unread}), so its numbers were not checked: run the check again, and if it says so again, look at that file`,
      code: 'lint.numbers',
      refs: { file: r.file, unread: r.unread, importedBy: own.file },
    }));
  // (a polyhedron's faces are numbers that count its corners: where to keep them, so the rule still holds)
  const faces = (r) =>
    r.faces
      ? `. ${r.faces.length === 1 ? `Line ${r.faces[0]} lists` : `Lines ${r.faces.join(', ')} list`} a polyhedron's faces, which number its corners rather than measure anything: keep the faces in a .json file beside the design and import it (import shape from './faces.json' with { type: 'json' }): a file a design imports is data, so its numbers are let through`
      : '';
  const fails = files
    .filter((r) => r.numbers.length)
    .map((r) => ({
      level: 'fail',
      text:
        r === own
          ? `numbers in ${name} that should be variables: ${lines(r)}${inPlace(r, true)}${faces(r)}`
          : `numbers in ${r.file}, which ${name} imports, that should be variables: ${lines(r)}${r.fault ? ` (${r.fault})` : ''}${inPlace(r, false)}${faces(r)}`,
      code: 'lint.numbers',
      refs: {
        file: r.file,
        numbers: r.numbers,
        ...(r.faces ? { faces: r.faces } : {}),
        ...(r === own ? {} : { importedBy: own.file }),
      },
    }));
  const warns = files
    .filter((r) => r.angles)
    .map((r) => ({
      level: 'warn',
      text: `${r === own ? name : `${r.file}, which ${name} imports,`} works out an angle from small numbers, so nothing says what it is or why: ${r.angles.map((a) => `line ${a.line}: ${a.text}`).join(', ')}. Instead, ${AS_ANGLE}`,
      code: 'lint.numbers',
      refs: { file: r.file, angles: r.angles, ...(r === own ? {} : { importedBy: own.file }) },
    }));
  if (fails.length || unread.length || warns.length) return [...fails, ...unread, ...warns];
  const made = imported.filter((r) => r.generated),
    howMany = (n) => (n === 1 ? 'the file' : `the ${n} files`),
    also = imported.length
      ? ` (in ${name} and ${howMany(imported.length)} it imports${made.length ? `, but for ${made.length === 1 ? 'one' : made.length} a script made` : ''})`
      : '';
  return [
    {
      level: 'pass',
      text: `every measurement is a variable${also}`,
      code: 'lint.numbers',
      refs: {
        file: own.file,
        ...(imported.length ? { imports: imported.map((r) => r.file) } : {}),
        ...(made.length ? { generated: Object.fromEntries(made.map((r) => [r.file, r.generated])) } : {}),
      },
    },
  ];
}

/**
 * The raw numbers as a release's refusal names them: `raw number 45 on line 3 of objects/box.js`, one for each, and
 * each imported file that could not be read.
 * @param {ReturnType<typeof rawNumbers>} files
 * @returns {string[]}
 */
export const rawTexts = (files) =>
  files.flatMap((r, i) => [
    ...r.numbers.map(
      (n) => `raw number ${n.text} on line ${n.line}${i ? ` of ${r.file}, which the design imports` : ''}`,
    ),
    ...(r.unread ? [`${r.file}, which the design imports, could not be read (${r.unread})`] : []),
  ]);
