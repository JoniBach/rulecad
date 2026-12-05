// printcheck's findings for a build, kept on disk (issue #514). Slicing a part for its islands and overhangs takes half
// of a warm check of a small part and seconds on a tall or large one; a part that has not changed gives the same
// findings, so they are kept in .cache/print/, by the build's hash (everything the part is made from), the parts as
// checked (their names, roles and sizes: a check of one part with --part is kept apart from the whole), the printer's
// values, and printcheck itself (its version and its code: an upgrade, or a change to it here, checks again).
// CAD_NO_CACHE=1 checks afresh (and keeps what it found), as it builds afresh. Only printcheck's own check() is kept: the checks of parts printed in
// place (lib/inplace.mjs) are run every time.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { check } from '@rulecad/printcheck';
import { paths } from './workspace.mjs';
import { writeCacheFile, readCacheJson } from './cache-file.mjs';

// printcheck as it is here: its version and its code, read once a run
const printcheckId = (() => {
  const entry = fileURLToPath(import.meta.resolve('@rulecad/printcheck'));
  let version = '';
  try {
    version = JSON.parse(fs.readFileSync(path.join(path.dirname(entry), 'package.json'), 'utf8')).version;
  } catch {
    // (no package.json beside it: its code alone tells one printcheck from another)
  }
  return crypto
    .createHash('sha256')
    .update(`${version}\n${fs.readFileSync(entry, 'utf8')}`)
    .digest('hex');
})();

/**
 * printcheck's findings for a build `b` against `printer`, from .cache/print/ when the same build was checked with the
 * same printer and the same printcheck before (unless CAD_NO_CACHE is set), else checked (`slicer`, printcheck's check,
 * by default) and kept. A build without a hash is checked every time.
 * @param {{ hash?: string, triangles: number[][][], parts: { name: string, role?: string, triangles: number[][][] }[] }} b
 * @param {object} printer the printer's values, resolved
 * @param {{ slicer?: typeof check }} [options]
 * @returns {{ findings: object[], cached: boolean }}
 */
export function printFindings(b, printer, { slicer = check } = {}) {
  const file =
    typeof b.hash === 'string'
      ? paths.cache(
          'print',
          `${crypto
            .createHash('sha256')
            .update(
              JSON.stringify([
                printcheckId,
                b.hash,
                b.parts.map((p) => [p.name, p.role || 'part', p.triangles.length]),
                b.triangles.length,
                printer,
              ]),
            )
            .digest('hex')}.json`,
        )
      : null;
  const kept = file && !process.env.CAD_NO_CACHE ? readCacheJson(file) : undefined;
  // (a kept file whose findings are not findings, each with its level and its words, is a miss: checked again)
  if (
    kept &&
    Array.isArray(kept.findings) &&
    kept.findings.every((f) => f && typeof f === 'object' && typeof f.level === 'string' && typeof f.text === 'string')
  )
    return { findings: kept.findings, cached: true };
  const findings = slicer(b.triangles, printer, { parts: b.parts });
  // (kept only where it reads back the same: a figure JSON cannot hold, such as an infinity, is checked again next time)
  if (file) {
    const text = JSON.stringify({ findings });
    if (sameAfterJson(findings, text)) writeCacheFile(file, text); // (one that cannot be written is checked again)
  }
  return { findings, cached: false };
}

// Whether findings read back from their JSON text are the same as they are: no figure lost (an infinity, NaN, a minus
// zero) and nothing left out (a function; a field that is undefined reads back as no field, which is the same to a reader)
function sameAfterJson(findings, text) {
  const same = (a, b) => {
    if (typeof a === 'number') return typeof b === 'number' && Object.is(a, b);
    if (a === null || typeof a !== 'object') return a === b;
    if (b === null || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const ka = Object.keys(a).filter((k) => a[k] !== undefined || Array.isArray(a)),
      kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
  };
  try {
    return same(findings, JSON.parse(text).findings);
  } catch {
    return false;
  }
}
