// A link read against the field table (@rulecad/model-link): each field's first fault in words, and the fields the
// table doesn't have, to leave out. encode(), decode(), check() and expand() all read a link here.
import { LIMITS, spread } from './model.mjs';
import { S, MODEL_GONE } from './nodes.mjs';
import { FIELD_NAMES, LINK, CORE, PLACED } from './fields.mjs';
/**
 * @typedef {import('./model-link.mjs').Triangle} Triangle
 * @typedef {import('./model-link.mjs').Model} Model
 */

// a path as text: motion.joints[3].dofs
const pathText = (path) =>
  path
    .map((k, i) =>
      typeof k === 'number'
        ? `[${k}]`
        : /^[A-Za-z_$][\w$]*$/.test(k)
          ? `${i ? '.' : ''}${k}`
          : `[${JSON.stringify(k.length > 40 ? `${k.slice(0, 40)}…` : k)}]`,
    )
    .join('');
const kindOf = (v) =>
  v === null
    ? 'nothing'
    : Array.isArray(v)
      ? 'a list'
      : typeof v === 'object'
        ? 'a group of fields'
        : typeof v === 'string'
          ? 'text'
          : typeof v === 'number'
            ? 'a number'
            : typeof v;
const plainKind = (v) => v === null || ['boolean', 'number', 'string'].includes(typeof v);

// How each kind of node reads a value: null when it fits, else what's wrong (from fault(why, extra)).
const KINDS = {
  text: (v, node, fault) =>
    typeof v !== 'string'
      ? fault(`must be text, not ${kindOf(v)}`)
      : v.length <= (node.max ?? LIMITS.text)
        ? null
        : node.max
          ? fault(`is ${v.length} characters long, more than a link may hold (${node.max})`)
          : fault('', { long: v.length }),
  num: (v, node, fault) =>
    typeof v !== 'number' || !Number.isFinite(v)
      ? fault(`must be a number, not ${kindOf(v)}`)
      : node.above != null && !(v > node.above)
        ? fault(`must be more than ${node.above}`)
        : null,
  int: (v, { min, max }, fault) =>
    Number.isInteger(v) && !(min != null && v < min) && !(max != null && v > max)
      ? null
      : fault(
          min != null && max != null
            ? `must be a whole number from ${min} to ${max}`
            : min != null
              ? `must be a whole number, ${min} or more`
              : 'must be a whole number',
        ),
  one: (v, node, fault) =>
    node.values.includes(v) ? null : fault(`must be ${node.values.map((x) => JSON.stringify(x)).join(' or ')}`),
  list(v, node, fault, path, cx) {
    if (!Array.isArray(v)) return fault(node.why || `must be a list, not ${kindOf(v)}`);
    if (node.length != null && v.length !== node.length)
      return fault(node.why || `must hold ${node.length} entries, not ${v.length}`);
    if (node.least != null && v.length < node.least) return fault(`must hold ${node.least} entries or more`);
    if (node.most != null && v.length > node.most)
      return fault(`holds ${v.length} entries, more than a link may hold (${node.most})`, {
        says: node.says?.replace('{most}', node.most),
      });
    return node.of ? walkAll(v, v.keys(), () => node.of, path, cx) : null;
  },
  tuple(v, node, fault, path, cx) {
    const least = node.items.findLastIndex((x) => !x.optional) + 1;
    if (!Array.isArray(v) || v.length < least) return fault(node.why || `must be a list of ${least} or more`);
    const bad = walkAll(v, node.items.keys(), (i) => node.items[i], path, cx);
    if (bad || v.length <= node.items.length) return bad;
    if (node.rest) return walkAll(v, range(node.items.length, v.length), () => node.rest, path, cx);
    unknownAt(cx, [...path, node.items.length], v, node.items.length);
    return null;
  },
  obj(v, node, fault, path, cx) {
    if (!v || typeof v !== 'object' || Array.isArray(v))
      return fault(node.why || `must be a group of fields, not ${kindOf(v)}`);
    cx.up.push(v);
    const bad = objFields(v, node, fault, path, cx) || objOthers(v, node, fault, path, cx);
    cx.up.pop();
    return bad;
  },
  map(v, node, fault, path, cx) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return fault(`must be a group of fields, not ${kindOf(v)}`);
    cx.up.push(v);
    let bad = null;
    for (const k of Object.keys(v)) {
      path.push(k);
      bad = k.length > LIMITS.text ? fault('', { long: k.length }) : readNode(v[k], node.of, path, cx);
      path.pop();
      if (bad) break;
    }
    cx.up.pop();
    return bad;
  },
  any(v, node, fault, path, cx) {
    const seen = cx.unknown.length;
    let bad = null;
    for (const n of node.nodes) {
      bad = readNode(v, n, path, cx);
      if (!bad) return null;
      cx.unknown.length = seen; // (what a node that didn't fit noted is not the link's)
    }
    // the last kind tried says what's wrong, unless the node has words of its own
    return node.why ? fault(node.why) : bad;
  },
  all(v, node, fault, path, cx) {
    for (const n of node.nodes) {
      const bad = readNode(v, n, path, cx);
      if (bad) return bad;
    }
    return null;
  },
  data: (v, node, fault, path) => dataFault(v, path),
};
// An object's own fields, in the table's order: the first fault
function objFields(v, node, fault, path, cx) {
  for (const [name, field] of Object.entries(node.fields)) {
    const optional = name.endsWith('?'),
      k = optional ? name.slice(0, -1) : name;
    path.push(k);
    const bad = v[k] == null ? (optional ? null : fault('is missing')) : readNode(v[k], field, path, cx);
    path.pop();
    if (bad) return bad;
  }
  return null;
}
// Whether k is one of fields' names: as the link spells it, so 'title' is, and 'title?' (the table's own spelling of an
// optional field) is not: a link's 'title?' is a field the table doesn't have, unknown like any other
const known = (fields, k) => !k.endsWith('?') && (Object.hasOwn(fields, k) || Object.hasOwn(fields, `${k}?`));
// At most this many unknown fields are each named in a warning; one more says how many others there are. (A crafted
// link's long list of rows, each with an extra entry, would otherwise make a warning for every row: millions of them,
// from a link of a few kilobytes.)
const WARNED = 20;
// Notes holder[key] as unknown, at path: every one is left out, the first WARNED + 1 keep their path for the warnings
function unknownAt(cx, path, holder, key) {
  cx.unknown.push([cx.unknown.length <= WARNED ? [...path] : null, holder, key]);
}
// An object's other fields: data in an open one, else noted as unknown (unless skip: another walk reads them)
function objOthers(v, node, fault, path, cx) {
  if (node.skip) return null;
  for (const k of Object.keys(v)) {
    if (known(node.fields, k) || v[k] === undefined) continue;
    path.push(k);
    const bad = k.length > LIMITS.text ? fault('', { long: k.length }) : node.open ? dataFault(v[k], path) : null;
    if (!bad && !node.open) unknownAt(cx, path, v, k);
    path.pop();
    if (bad) return bad;
  }
  return null;
}

// Reads v against node. Returns null when it fits, else what's wrong: { path, why, says?, long? } (long: a piece of
// text's length, over LIMITS.text). path is the walk's own, pushed and popped, so a long list isn't paid for in copies;
// a fault copies it. cx: { root (the link), places (how many parts it has), up (the objects and lists above), unknown
// (where to note what the table doesn't have: [path, holder, key]) }.
function readNode(v, node, path, cx) {
  const fault = (why, extra) => ({ path: [...path], why, ...extra });
  let bad = KINDS[node.is](v, node, fault, path, cx);
  if (!bad && node.test) {
    const r = node.test(v, cx);
    if (r)
      bad = typeof r === 'string' ? fault(r) : { path: [...path, ...(r.at || [])], why: r.why ?? '', says: r.says };
  }
  if (bad && node.says && bad.says == null && !bad.long) bad.says = node.says;
  return bad;
}
const range = (from, to) => Array.from({ length: to - from }, (_, i) => from + i);
// Each of v's entries (by index) against its node, with the list on cx.up; the first fault, or null
function walkAll(v, keys, nodeOf, path, cx) {
  cx.up.push(v);
  let bad = null;
  for (const i of keys) {
    const node = nodeOf(i);
    if (v[i] == null && node.optional) continue;
    path.push(i);
    bad = readNode(v[i], node, path, cx);
    path.pop();
    if (bad) break;
  }
  cx.up.pop();
  return bad;
}
// Only data: text in bounds, finite numbers, booleans, null, and lists or plain objects of those, at most 8 deep and
// not too many: read without recursion, so a deeply nested link can't overflow the stack
function dataFault(v, path) {
  const stack = [[v, [], 0]];
  while (stack.length) {
    const [x, at, depth] = stack.pop(),
      fault = (why, extra) => ({ path: [...path, ...at], why, ...extra });
    if (typeof x === 'string') {
      if (x.length > LIMITS.text) return fault('', { long: x.length });
    } else if (x === null || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x))) continue;
    else if (typeof x !== 'object') return fault(`must be data: text, numbers, true or false, not ${kindOf(x)}`);
    else if (depth > 8) return fault('holds lists and groups more than 8 deep');
    else if (Array.isArray(x) ? x.length > LIMITS.places * 4 : Object.keys(x).length > 200)
      return fault('holds more entries than a link may hold');
    else
      for (const [k, y] of Object.entries(x)) {
        if (k.length > LIMITS.text) return fault('', { long: k.length });
        if (!plainKind(y) || typeof y === 'string')
          stack.push([y, [...at, Array.isArray(x) ? Number(k) : k], depth + 1]);
        else if (typeof y === 'number' && !Number.isFinite(y))
          return { path: [...path, ...at, Array.isArray(x) ? Number(k) : k], why: 'must be a finite number' };
      }
  }
  return null;
}

// A fault in words, for a person opening the link
function message(bad) {
  const where = pathText(bad.path),
    top = bad.path[0],
    name = FIELD_NAMES[top] || top;
  if (bad.long)
    return `a piece of text in the link's ${name} is ${bad.long} characters long, more than a link may hold (${LIMITS.text}), at ${where}: the link may be damaged, or was not made by rulecad`;
  if (bad.says) return bad.says.replace('{path}', where).replace('{why}', bad.why);
  if (!bad.path.length) return bad.why;
  if (top === 'p' || top === 't' || top === 'q' || bad.why === MODEL_GONE) return `${MODEL_GONE}: ${where} ${bad.why}`;
  return `broken ${name}: ${where} ${bad.why}`;
}

// A link read against the table: { findings, unknown, model }. findings: each field's first fault (level 'fail'), then a
// warning for each thing the table doesn't have; unknown: where those are ([path, holder, key]); model: the link's own
// model, or for the placed-shapes form what spread() makes of it (its shapes and places checked first: everything
// after reads them). A fault in the model itself (q, p, t, parts, or shapes and places) is the only finding: the rest
// can't be read without it.
export function inspect(m) {
  const cx = { root: m, places: 1, up: [], unknown: [] },
    placed = Array.isArray(m?.shapes),
    node = placed ? PLACED : LINK,
    first = placed ? ['shapes', 'place'] : ['q', 'p', 't', 'parts'],
    gone = (bad) => ({ findings: [finding(bad)], unknown: [], model: m });
  if (!m || typeof m !== 'object' || Array.isArray(m)) return gone({ path: [], why: MODEL_GONE });
  let bad = readNode(m, S.obj(pickFields(node.fields, first), { skip: true }), [], cx);
  if (bad) return gone(bad);
  const model = placed ? spread(m) : m;
  // (what spread() made is held to the link's limits too: its corners, its parts)
  if (placed && (bad = readNode(model, CORE, [], { ...cx, root: model, unknown: [] }))) return gone(bad);
  cx.places = placed ? m.place.length : (m.parts?.length ?? 1);
  const fails = [];
  cx.up.push(m);
  for (const [name, field] of Object.entries(node.fields)) {
    const k = name.replace(/\?$/, '');
    if (first.includes(k) || m[k] == null) continue;
    if ((bad = readNode(m[k], field, [k], cx))) fails.push(finding(bad));
  }
  cx.up.pop();
  for (const k of Object.keys(m))
    if (!known(node.fields, k) && m[k] !== undefined) unknownAt(cx, [k.length > 40 ? `${k.slice(0, 40)}…` : k], m, k);
  const more = cx.unknown.length - WARNED,
    warnings = cx.unknown.slice(0, more > 1 ? WARNED : WARNED + 1).map(([path]) => ({
      level: 'warn',
      text: `this link holds a field this page doesn't read, at ${pathText(path)}: it is left out (the link may have been made by a newer version of cad)`,
      code: 'link.data',
      values: { path: pathText(path) },
    }));
  if (more > 1)
    warnings.push({
      level: 'warn',
      text: `this link holds ${more} more fields this page doesn't read, the first at ${pathText(cx.unknown[WARNED][0])}: they are left out (the link may have been made by a newer version of cad)`,
      code: 'link.data',
      values: { path: pathText(cx.unknown[WARNED][0]), more },
    });
  return { findings: [...fails, ...warnings], unknown: cx.unknown, model };
}
const pickFields = (fields, names) =>
  Object.fromEntries(Object.entries(fields).filter(([k]) => names.includes(k.replace(/\?$/, ''))));
const finding = (bad) => ({
  level: 'fail',
  text: message(bad),
  code: 'link.data',
  values: { path: pathText(bad.path) },
});

/**
 * What's wrong with a model's data, as findings (the kit's one result shape): the first fault in each field
 * ({ level: 'fail', text, code: 'link.data', values: { path } }, path naming the field, such as
 * 'motion.joints[3].dofs'), then a warning for each field a link doesn't have (level 'warn': decode() leaves those out,
 * encode() refuses them). Empty when it's sound. Takes a model or its placed-shapes form.
 * @param {any} m @returns {{ level: 'fail' | 'warn', text: string, code: string, values: { path: string } }[]}
 */
export function check(m) {
  return inspect(m).findings;
}

// Placed shapes -> one model ({ q, p, t, parts }), each copy its own part. Checked as decode() checks it.
/** @param {any} m the placed-shapes form, { shapes, place, … } @returns {Model} @throws an Error saying what is wrong */
export function expand(m) {
  if (!Array.isArray(m?.shapes)) throw new Error(`${MODEL_GONE}: shapes must be a list`);
  const bad = readNode(m, S.obj(pickFields(PLACED.fields, ['shapes', 'place']), { skip: true }), [], {
    root: m,
    places: 1,
    up: [],
    unknown: [],
  });
  if (bad) throw new Error(message(bad));
  return spread(m);
}
