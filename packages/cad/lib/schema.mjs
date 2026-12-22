// The file formats' JSON Schemas (schemas/*.schema.json) and a small validator for the parts of JSON Schema they use:
// type, enum, const, pattern, minLength, minimum, maximum, exclusiveMinimum, properties, required,
// additionalProperties, minProperties, items, prefixItems, minItems, maxItems, uniqueItems, anyOf, oneOf and $ref to
// $defs or to another of these schemas by its file name (KEYWORDS; test/schema-keywords.test.mjs fails on a schema that uses any other). Problems come back with the
// path to fix (variables.cap_h.unti: not allowed, did you mean unit?).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { near } from './errors.mjs';
import { JOINTS } from '@rulecad/model-link';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'schemas');
const cache = new Map();
/**
 * A schema by name: one of the files cad reads (object, assembly, project, rules, layout, problem, outline), or of
 * what it answers with --json (check-output, and finding, each finding in it).
 * @param {'object' | 'assembly' | 'project' | 'rules' | 'layout' | 'problem' | 'outline' | 'check-output' | 'finding'} name
 */
export function schema(name) {
  if (!cache.has(name)) cache.set(name, JSON.parse(fs.readFileSync(path.join(DIR, `${name}.schema.json`), 'utf8')));
  const s = cache.get(name);
  // An assembly's joint types are @rulecad/model-link's JOINTS, the one table of them: the file's own list is a copy
  // for editors, held to the table by test/items.test.mjs
  if (name === 'assembly') s.$defs.joint.properties.type.enum = Object.keys(JOINTS);
  return s;
}

/** The keywords validate() implements: a schema that uses another is refused by test/schema-keywords.test.mjs, so no
 * keyword is skipped unseen (beside these, schemas may hold words for people and editors: title, description,
 * defaultSnippets). */
export const KEYWORDS = [
  'type',
  'enum',
  'const',
  'pattern',
  'minLength',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'properties',
  'required',
  'additionalProperties',
  'minProperties',
  'items',
  'prefixItems',
  'minItems',
  'maxItems',
  'uniqueItems',
  'anyOf',
  'oneOf',
  '$ref',
  '$defs',
];

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const fits = (v, t) =>
  t === typeOf(v) || (t === 'number' && typeof v === 'number') || (t === 'integer' && Number.isInteger(v));

// Of the alternatives' problems (anyOf, oneOf), none when one fits; else the alternative that got furthest (the fewest
// problems), so a near miss says what is wrong with it. One the value is not even the type of comes last, and where
// the value is the type of none, that is said once: "should be string or object, not integer".
function bestOf(each, here) {
  if (each.some((e) => !e.length)) return [];
  const wrongType = (e) => e.length === 1 && e[0].path === here && /^should be .+, not \w+$/.test(e[0].message);
  if (each.every(wrongType)) {
    const types = [...new Set(each.map((e) => /^should be (.+), not/.exec(e[0].message)[1]))],
      got = /, not (\w+)$/.exec(each[0][0].message)[1];
    return [{ path: here, message: `should be ${types.join(' or ')}, not ${got}` }];
  }
  return [...each].sort((a, b) => wrongType(a) - wrongType(b) || a.length - b.length)[0];
}

/**
 * Problems with a value against a schema: [{ path, message }], empty when it's valid.
 * @param {any} value @param {object} s a schema @param {object} [root] the schema holding $defs @param {string} [at] the path so far
 * @returns {{ path: string, message: string }[]}
 */
export function validate(value, s, root = s, at = '') {
  const out = [],
    here = at || '(top)',
    p = (k) => (at ? `${at}.${k}` : String(k));
  if (s.$ref) {
    // #/$defs/name in the same schema, or another of these schemas by its file (finding.schema.json), read as its own
    const other = /^([\w-]+)\.schema\.json$/.exec(s.$ref),
      found = other
        ? validate(value, schema(other[1]), schema(other[1]), at)
        : validate(
            value,
            s.$ref
              .replace('#/$defs/', '')
              .split('/')
              .reduce((o, k) => o[k], root.$defs),
            root,
            at,
          );
    if (found.length) return found; // (else the keywords beside it apply too, as JSON Schema has it: a count, at least 1)
  }
  // oneOf is read as anyOf: the schemas' alternatives differ by type, so a value never fits two of them
  for (const alts of [s.anyOf, s.oneOf].filter(Boolean))
    out.push(
      ...bestOf(
        alts.map((x) => validate(value, x, root, at)),
        here,
      ),
    ); // beside other keywords, as JSON Schema has it: each applies (a fit: a and b, or holes and into)
  if ((s.anyOf || s.oneOf) && Object.keys(s).every((k) => k === 'anyOf' || k === 'oneOf' || k === 'description'))
    return out;
  if (s.type) {
    const types = [].concat(s.type);
    if (!types.some((t) => fits(value, t)))
      return [{ path: here, message: `should be ${types.join(' or ')}, not ${typeOf(value)}` }];
  }
  if (s.enum && !s.enum.includes(value))
    out.push({
      path: here,
      message: `should be one of ${s.enum.map((x) => JSON.stringify(x)).join(', ')} (got ${JSON.stringify(value)})`,
    });
  if ('const' in s && JSON.stringify(value) !== JSON.stringify(s.const))
    out.push({ path: here, message: `should be ${JSON.stringify(s.const)} (got ${JSON.stringify(value)})` });
  if (typeof value === 'number') {
    if (s.minimum != null && value < s.minimum)
      out.push({ path: here, message: `should be at least ${s.minimum} (got ${value})` });
    if (s.exclusiveMinimum != null && value <= s.exclusiveMinimum)
      out.push({ path: here, message: `should be more than ${s.exclusiveMinimum} (got ${value})` });
    if (s.maximum != null && value > s.maximum)
      out.push({ path: here, message: `should be at most ${s.maximum} (got ${value})` });
  }
  if (s.minLength != null && typeof value === 'string' && value.length < s.minLength)
    out.push({
      path: here,
      message: s.minLength === 1 ? 'should not be empty' : `should be at least ${s.minLength} characters long`,
    });
  // (a pattern with a description says what it wants in words; one without, the pattern itself)
  if (s.pattern && typeof value === 'string' && !new RegExp(s.pattern).test(value))
    out.push({ path: here, message: `"${value}" isn't in the expected form: ${s.description || s.pattern}` });
  if (typeOf(value) === 'object') {
    for (const k of s.required || []) if (!(k in value)) out.push({ path: here, message: `needs "${k}"` });
    if (s.minProperties != null && Object.keys(value).length < s.minProperties)
      out.push({ path: here, message: `needs at least ${s.minProperties} entr${s.minProperties === 1 ? 'y' : 'ies'}` });
    const props = s.properties || {};
    for (const [k, v] of Object.entries(value)) {
      if (props[k]) out.push(...validate(v, props[k], root, p(k)));
      else if (s.additionalProperties === false) {
        const guess = near(k, Object.keys(props));
        out.push({
          path: p(k),
          message: `not allowed here${guess ? ` (did you mean "${guess}"?)` : ` (allowed: ${Object.keys(props).join(', ')})`}`,
        });
      } else if (s.additionalProperties && typeof s.additionalProperties === 'object')
        out.push(...validate(v, s.additionalProperties, root, p(k)));
    }
  }
  if (Array.isArray(value)) {
    if (s.minItems != null && value.length < s.minItems)
      out.push({ path: here, message: `needs at least ${s.minItems} entries` });
    if (s.maxItems != null && value.length > s.maxItems)
      out.push({ path: here, message: `takes at most ${s.maxItems} entries` });
    if (s.uniqueItems) {
      const first = new Map();
      value.forEach((v, i) => {
        const key = JSON.stringify(v);
        if (!first.has(key)) first.set(key, i);
        else out.push({ path: here, message: `has ${key} twice (entries ${first.get(key)} and ${i})` });
      });
    }
    value.forEach((v, i) => {
      const item = s.prefixItems?.[i] || s.items;
      if (item) out.push(...validate(v, item, root, `${at}[${i}]`));
    });
  }
  return out;
}

/** Problems with a file's JSON as findings (code schema), for cad check; an object's or a problem's variables' units
 * too (code units: unitFindings). @param {any} json @param {'object' | 'assembly' | 'project' | 'rules' | 'layout' | 'problem'} kind @param {string} file */
export function schemaFindings(json, kind, file) {
  return [
    ...validate(json, schema(kind)).map((x) => ({
      level: 'fail',
      text: `${file}: ${x.path}: ${x.message}`,
      code: 'schema',
      refs: { file, path: x.path },
    })),
    ...(kind === 'object' || kind === 'problem' ? unitFindings(json, file) : []),
  ];
}

/**
 * A schema finding that stops a build: anything but a key the schema does not list ("not allowed here"). A key the
 * schema leaves out is passed over by the code that builds, or read by it where the schema lags (a fitting's own
 * settings): cad check still fails it, beside the other findings, as it always has; a wrong type, a value out of range
 * or a missing key would end in a wrong build or a JavaScript error, so it stops the build (issue #523).
 * @param {import('../finding-type.mjs').Finding} x
 */
export const stopsBuild = (x) => x.level === 'fail' && !/: not allowed here\b/.test(x.text);

/**
 * A file read against its schema before anything is made from it: the findings that stop a build (stopsBuild, of
 * schemaFindings and `more`, as an assembly's ids each used once) as one error naming the file and each field, so a
 * mistake in it is never met later as a JavaScript error with no file or field (issue #523). Returns the json when
 * none does.
 * @param {any} json @param {'object' | 'assembly' | 'problem'} kind @param {string} file as said, relative to the workspace
 * @param {import('../finding-type.mjs').Finding[]} [more] @returns {any}
 */
export function refuseMalformed(json, kind, file, more = []) {
  const bad = [...schemaFindings(json, kind, file), ...more].filter(stopsBuild);
  if (!bad.length) return json;
  const shown = bad
    .slice(0, 8)
    .map((x) => `  ${x.text.startsWith(`${file}: `) ? x.text.slice(file.length + 2) : x.text}`);
  if (bad.length > 8) shown.push(`  and ${bad.length - 8} more (cad check lists them all)`);
  throw new Error(
    `${file} is not in the form a${/^[aeiou]/.test(kind) ? 'n' : ''} ${kind} file takes, so nothing is made from it:\n${shown.join('\n')}\nChange what each line names, then try again`,
  );
}

// ---------- units ----------
// rulecad draws every length in millimetres: a length in another unit would be drawn as that many mm, 25.4 or 10 times
// too small. Each such unit, with what one of it is in mm (issue #523)
const OTHER_LENGTHS = {
  in: 25.4,
  inch: 25.4,
  inches: 25.4,
  '"': 25.4,
  ft: 304.8,
  foot: 304.8,
  feet: 304.8,
  cm: 10,
  m: 1000,
  µm: 0.001,
  um: 0.001,
};
/** The units cad knows by name. Any other word passes as the label of a count (keys, pins, segments), unless it is one
 * letter off one of these (mmm, MM), which is warned of as a likely slip. */
export const UNITS = [
  'mm',
  'mm²',
  'mm³',
  'mm/s',
  '°',
  '°C',
  'deg',
  'degree',
  'degrees',
  'rad',
  'g',
  'kg',
  'g/cm³',
  'N',
  'kN',
  'N m',
  'N·m',
  'Nm',
  'N mm',
  'N·mm',
  'Nmm',
  'N/mm',
  'MPa',
  'GPa',
  'kPa',
  'Pa',
  'J',
  'mJ',
  'W',
  'V',
  'A',
  'mA',
  's',
  'ms',
  'Hz',
  'rpm',
  'mAh',
  'Wh',
  '%',
  'u',
];
// Two words one edit apart (a letter added, dropped or changed, in words of two letters or more), or the same but for
// capitals
function oneOff(a, b) {
  if (a.toLowerCase() === b.toLowerCase()) return true;
  if (Math.min(a.length, b.length) < 2 || Math.abs(a.length - b.length) > 1) return false; // (x is no slip for u)
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const rest = (x, k) => x.slice(i + k);
  return (
    rest(a, 1) === rest(b, 1) || // a letter changed
    rest(a, 1) === rest(b, 0) || // one dropped from b
    rest(a, 0) === rest(b, 1) // one added
  );
}
const fmtMm = (x) => String(Math.round(x * 1000) / 1000);

/**
 * An object's or a problem's variables' units: a length in another unit than mm fails, saying the value in mm (the
 * value would be drawn as that many mm); a unit one letter off a known one warns, saying which it may mean.
 * @param {any} json @param {string} file @returns {import('../finding-type.mjs').Finding[]}
 */
export function unitFindings(json, file) {
  const vars = json && typeof json.variables === 'object' && !Array.isArray(json.variables) ? json.variables : {},
    out = [];
  for (const [name, v] of Object.entries(vars)) {
    if (!v || typeof v.unit !== 'string' || !v.unit.trim() || UNITS.includes(v.unit)) continue;
    const at = `variables.${name}.unit`,
      refs = { file, path: at, variable: name },
      m = /^(.+?)([²³])?$/.exec(v.unit.trim()),
      per = OTHER_LENGTHS[m[1]] ** (m[2] === '²' ? 2 : m[2] === '³' ? 3 : 1),
      mm = `mm${m[2] || ''}`;
    if (per) {
      const value =
        typeof v.value === 'number'
          ? `${v.value} ${v.unit} is ${fmtMm(v.value * per)} ${mm}: write "value": ${fmtMm(v.value * per)}, "unit": "${mm}"`
          : `multiply the value by ${fmtMm(per)} and write "unit": "${mm}"`;
      out.push({
        level: 'fail',
        text: `${file}: ${at}: "${v.unit}" is not a unit rulecad draws in. Every length is in millimetres, so this would be drawn ${fmtMm(per)} times too small; ${value}`,
        code: 'units',
        refs,
      });
      continue;
    }
    const meant = UNITS.find((u) => oneOff(v.unit, u));
    if (meant)
      out.push({
        level: 'warn',
        text: `${file}: ${at}: "${v.unit}" is not a unit cad knows (did you mean "${meant}"?). The value is read as it is, as a plain number`,
        code: 'units',
        refs,
      });
  }
  return out;
}

// What a rule set needs to be traced (each rule's kind, source and checked date) and the shape of its variants are
// required by the rules schema, and cad rules check fails a set without them. A design that uses such a set is warned
// of it, not failed: the schema asked for none of it before (issue #387), and its figures are read as they were
const traceOnly = (x) =>
  /^variants\./.test(x.path) ||
  /^rules\.[^.]+\.(?:kind|source|checked)$/.test(x.path) ||
  (/^rules\.[^.]+$/.test(x.path) && /^needs "(?:kind|source|checked)"$/.test(x.message));

/** Problems with a rule set's file as findings, for cad check of a design that uses it: what is missing of its trace
 * (kind, source, checked) warns, anything else fails. @param {any} json @param {string} file */
export function ruleSetSchemaFindings(json, file) {
  return validate(json, schema('rules')).map((x) => ({
    level: traceOnly(x) ? 'warn' : 'fail',
    text: `${file}: ${x.path}: ${x.message}${traceOnly(x) ? ' (cad rules check fails the set until it says this)' : ''}`,
    code: 'schema',
    refs: { file, path: x.path },
  }));
}
