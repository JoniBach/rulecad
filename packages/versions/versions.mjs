// Versions for physical parts: semver where the interface is what fits. A part's interface variables are the
// measurements other parts depend on (a keycap's stem slot), so:
//   major: an earlier print may no longer fit: an interface variable changed or went away, a variant changed, an
//          interface tweak range lost values
//   minor: something added that doesn't break fits: a new interface variable, option, variant or tweak range, an
//          interface tweak range that only gained values, a rule set added to uses
//   patch: anything else (print quality, tolerances that aren't interface, the shape's code, a rule's value, a rule
//          set dropped from uses)
// compare(before, after) reads two snapshots of a design and says which, with a reason for each change. Releases can
// then be git tags, files, anything: this module only reads and compares, it stores nothing. No files, browsers too.
import { fmt } from '@rulecad/variables';
import { project } from '@rulecad/keyboard-layout';

// ---------- semver ----------
/** @typedef {{ object: object, entries: { name: string, value: any }[], js: string, layouts?: Record<string, object>, engine?: string, reads?: Record<string, string | null> }} Snapshot a design: its .json, resolve()'s entries and its code; reads: the text of each other file it read (a helper it imports, a rule set its fixings read), by path, null where the file isn't there */

// Refuses input as every library of the kit does (packages/fea/refuse.mjs): an Error with the words as its message
// and, for programs, its code (codes.mjs), the field refused and the value it got
/** @param {string} code @param {string} text @param {{ field: string, got?: unknown }} refused @returns {never} */
function refuse(code, text, { field, got }) {
  throw Object.assign(new Error(text), { code, field, got });
}

const KINDS = ['patch', 'minor', 'major'];
/** A version's three numbers. @param {string} v '1.2.3' @returns {number[]} */
export const parse = (v) => {
  const m = String(v).match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!m) refuse('versions.input', `"${v}" isn't a version like 1.2.0`, { field: 'version', got: v });
  return m.slice(1).map(Number);
};
/** The next version. @param {string} v '1.2.3' @param {'major' | 'minor' | 'patch'} kind @returns {string} */
export function bump(v, kind) {
  const [a, b, c] = parse(v);
  if (!KINDS.includes(kind))
    refuse('versions.input', `a bump is major, minor or patch (got ${JSON.stringify(kind)})`, {
      field: 'kind',
      got: kind,
    });
  return kind === 'major' ? `${a + 1}.0.0` : kind === 'minor' ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
}
/** Whether version x is after version y. @param {string} x @param {string} y @returns {boolean} */
export const newer = (x, y) => {
  const [p, q] = [parse(x), parse(y)];
  for (let i = 0; i < 3; i++) if (p[i] !== q[i]) return p[i] > q[i];
  return false;
};
/** The bigger of two bumps. @param {'major' | 'minor' | 'patch'} k1 @param {'major' | 'minor' | 'patch'} k2 */
export const bigger = (k1, k2) => (KINDS.indexOf(k1) >= KINDS.indexOf(k2) ? k1 : k2);

// satisfies('0.2.1', '^0.2.0') -> true
/** Whether a version is in a range (^1.2.0, ~1.2.0 or 1.2.0); ^0.2.0 takes 0.3.0. @param {string} version @param {string} range @returns {boolean} */
export function satisfies(version, range) {
  const m = String(range).match(/^([~^]?)(\d+\.\d+\.\d+)$/);
  if (!m)
    refuse('versions.input', `"${range}" isn't a version range like ^1.2.0, ~1.2.0 or 1.2.0`, {
      field: 'range',
      got: range,
    });
  const [a, b, c] = parse(version),
    [x, y, z] = parse(m[2]),
    atLeast = a > x || (a === x && (b > y || (b === y && c >= z)));
  if (m[1] === '^') return a === x && atLeast; // same major: a minor release never breaks a fit, 0.x included
  if (m[1] === '~') return a === x && b === y && c >= z;
  return a === x && b === y && c === z;
}

// ---------- what changed ----------
// A snapshot is refused by name where compare() could not read it: which of the two, and what it lacks
function checkSnapshot(which, s) {
  const no = (needs, field, got) =>
    refuse(
      'versions.input',
      `compare: ${which} is a snapshot of a design, { object, entries, js }: it needs ${needs}`,
      { field, got },
    );
  if (!s || typeof s !== 'object') no('a snapshot', which, s);
  if (!s.object || typeof s.object !== 'object') no("object, the design's .json", `${which}.object`, s.object);
  if (!Array.isArray(s.entries)) no('entries, the list resolve() gives', `${which}.entries`, s.entries);
  if (typeof s.js !== 'string') no("js, the design's code as text", `${which}.js`, s.js);
}
// compare(before, after) -> { kind: 'major'|'minor'|'patch'|null, reasons }
// before/after: { object, entries, js } (entries from resolve(), js the design's source).
/**
 * What changed between two snapshots of a design, and the bump that needs. A snapshot without its object, entries or js
 * is refused, by name.
 * @param {Snapshot} before @param {Snapshot} after
 * @returns {{ kind: 'major' | 'minor' | 'patch' | null, reasons: { kind: 'major' | 'minor' | 'patch', text: string }[] }}
 */
export function compare(before, after) {
  checkSnapshot('before', before);
  checkSnapshot('after', after);
  const reasons = [],
    add = (kind, text) => reasons.push({ kind, text });
  const val = (r, name) => r.entries.find((e) => e.name === name);
  const v = (r, name) => fmt(val(r, name).value); // for reading: 4.2, not 4.199999999999999
  // a change, for reading; where rounding would show the same number twice (4.2 → 4.2), the numbers as they are
  const change = (name) =>
    v(before, name) === v(after, name)
      ? `${val(before, name).value} → ${val(after, name).value}`
      : `${v(before, name)} → ${v(after, name)}`;
  const sorted = (x) =>
    Array.isArray(x)
      ? x.map(sorted)
      : x && typeof x === 'object'
        ? Object.fromEntries(
            Object.keys(x)
              .sort()
              .map((k) => [k, sorted(x[k])]),
          )
        : x; // (the same settings in another order are the same)
  const vars = (r) => r.object.variables || {};
  const same = (a, b) =>
    typeof a === 'number' && typeof b === 'number'
      ? Math.abs(a - b) < 1e-9
      : Array.isArray(a) && Array.isArray(b)
        ? a.length === b.length && a.every((x, i) => same(x, b[i]))
        : a === b; // numbers, choices, or a list rule entry by entry

  for (const [name, d] of Object.entries(vars(before))) {
    const now = vars(after)[name];
    if (d.interface) {
      if (!now) add('major', `interface ${name} removed`);
      else if (!now.interface) add('major', `${name} is no longer interface`);
      else if (!same(val(before, name).value, val(after, name).value))
        add('major', `interface ${name} ${change(name)}`);
      else if ((d.unit || '') !== (now.unit || ''))
        add('major', `interface ${name} is now in ${now.unit || 'no unit'} (was ${d.unit || 'no unit'})`);
    } else if (!now) add('patch', `${name} removed`);
    else if (!same(val(before, name).value, val(after, name).value)) add('patch', `${name} ${change(name)}`);
  }
  for (const [name, d] of Object.entries(vars(after))) {
    const was = vars(before)[name];
    if (d.interface && was && !was.interface)
      add('minor', `${name} is now interface (${v(after, name)}): other parts may depend on it from here`);
    else if (d.interface && !was) add('minor', `interface ${name} added (${v(after, name)})`);
    else if (!was) add('patch', `${name} added`);
    if ((d.type === 'text' || d.type === 'anchor') && !was?.type) add('minor', `${name} can now be set (${d.type})`); // a new input
    if (d.choice) {
      // a choice: options added are new ways to build it; options taken away break what used them
      for (const c of d.choice) if (!was?.choice?.includes(c)) add('minor', `${name} can now be ${c}`);
      for (const c of was?.choice || [])
        if (!d.choice.includes(c)) add(d.interface ? 'major' : 'patch', `${name} can no longer be ${c}`);
    }
    if (d.tweak && !was?.tweak) add('minor', `${name} can now be set (${d.tweak.min} to ${d.tweak.max})`);
    else if (d.tweak && was?.tweak && (d.tweak.min !== was.tweak.min || d.tweak.max !== was.tweak.max)) {
      // A part may have been made at any value in an interface range: a range that loses values can leave it with
      // nothing to fit (major); one that only gains values breaks no fit (minor). Any other range is a patch.
      // Compared as numbers ("10" is above "4"); an end that isn't a plain number can't be shown to have only
      // gained values, so it counts as lost.
      const range = `${name} range now ${d.tweak.min} to ${d.tweak.max} (was ${was.tweak.min} to ${was.tweak.max})`;
      const gained = Number(d.tweak.min) <= Number(was.tweak.min) && Number(d.tweak.max) >= Number(was.tweak.max);
      if (!(d.interface && was.interface)) add('patch', range);
      else if (!gained) add('major', `interface ${range}: a part made at a value it no longer takes may not fit`);
      else add('minor', `interface ${range}`);
    } else if (!d.tweak && was?.tweak)
      add(
        d.interface ? 'major' : 'patch',
        `${name} can no longer be set (it was ${was.tweak.min} to ${was.tweak.max})`,
      );
  }
  // The rule sets it uses: one added is minor (more rules it can be built from), one dropped a patch. An interface
  // value that moved with it is major already, from the variables above.
  const uses = (r) => (Array.isArray(r.object.uses) ? r.object.uses.map(String) : []);
  for (const u of uses(after)) if (!uses(before).includes(u)) add('minor', `now uses rule set ${u}`);
  for (const u of uses(before)) if (!uses(after).includes(u)) add('patch', `no longer uses rule set ${u}`);
  // Values the design builds from that changed without any variable changing: a rule's value
  for (const e of after.entries)
    if (e.name.includes('.')) {
      const b = val(before, e.name);
      if (b && !same(b.value, e.value)) add('patch', `rule ${e.name} ${fmt(b.value)} → ${fmt(e.value)}`);
    }
  // Layouts kept in an object's .json (older designs): moving one into a layout file is no change, if its keys match
  const lay = (r) => r.object.layouts || {},
    fields = (r, n) =>
      Object.values(r.object.variables || {}).find((v) => v.type === 'layout' && (v.choice || []).includes(n))?.fields;
  for (const [k, l] of Object.entries(lay(before))) {
    const now = lay(after)[k] ?? after.layouts?.[k];
    if (!now) add('major', `layout ${k} removed`);
    else if (JSON.stringify(project(l, fields(after, k))) !== JSON.stringify(project(now, fields(after, k))))
      add('major', `layout ${k} changed`);
    else if (!lay(after)[k]) add('patch', `layout ${k} moved to its own file`);
  }
  for (const k of Object.keys(lay(after))) if (!lay(before)[k]) add('minor', `layout ${k} added`);
  if (before.js.trimEnd() !== after.js.trimEnd()) add('patch', 'shape code changed');
  // The files it read besides its own, by their text: the helpers its code imports, the rule sets its fixings and
  // frames read (null: not there). Compared only where both sides list them.
  if (before.reads && after.reads) {
    const was = before.reads,
      now = after.reads;
    for (const f of [...new Set([...Object.keys(was), ...Object.keys(now)])].sort()) {
      const a = was[f],
        b = now[f];
      if (!(f in now)) add('patch', `no longer reads ${f}`);
      else if (!(f in was) || (a == null && b != null)) add('patch', `now reads ${f}`);
      else if (b == null && a != null) add('patch', `${f} is gone`);
      else if (String(a ?? '').trimEnd() !== String(b ?? '').trimEnd()) add('patch', `${f} changed`);
    }
  }
  if (before.engine != null && after.engine != null && before.engine.trimEnd() !== after.engine.trimEnd())
    add('patch', 'board engine changed (footprints, routing)');
  for (const k of ['material', 'orientation', 'title'])
    if (before.object[k] !== after.object[k]) add('patch', `${k} changed`);
  const shown = (o) => JSON.stringify(o.display || o.mirror || {}); // on-screen settings ("display", once "mirror")
  if (shown(before.object) !== shown(after.object)) add('patch', 'display settings changed');
  // Variants: a new one is a new way to build it; changing or removing one changes what was built under that name
  const vb = before.object.variants || {},
    va = after.object.variants || {};
  for (const [k, v] of Object.entries(vb)) {
    if (!va[k]) add('major', `variant ${k} removed`);
    else if (JSON.stringify(sorted(v)) !== JSON.stringify(sorted(va[k]))) add('major', `variant ${k} changed`);
  }
  for (const k of Object.keys(va)) if (!vb[k]) add('minor', `variant ${k} added`);
  // Layout files: compared only on what this object reads of each key (its layout variable's fields), plus positions
  for (const v of Object.values(after.object.variables || {}))
    if (v.type === 'layout') {
      for (const n of v.choice || [v.value]) {
        const b = before.layouts?.[n],
          a = after.layouts?.[n];
        if (!a || !b) continue; // new choices are reported above; a layout moved out of the .json just above
        if (JSON.stringify(project(b, v.fields)) !== JSON.stringify(project(a, v.fields)))
          add('major', `layout ${n} changed (${['positions', ...(v.fields || [])].join(', ')})`);
      }
    }
  const kind = reasons.reduce((k, r) => (k ? bigger(k, r.kind) : r.kind), null);
  return { kind, reasons };
}
