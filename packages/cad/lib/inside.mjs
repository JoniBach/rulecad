// The values an assembly gives the items of another assembly it holds (issue #1183): an item that is an assembly takes
// them in its "set" and "from", from a repeat's layout, from a pose and from --set, each as <item>.<variable>:
//   { "id": "l", "assembly": "leg", "set": { "foot.w": 16 }, "from": { "knee.pin.d": "axle.d + 0.2" } }
// The first part names an item of that assembly, or goes on through one that is an assembly itself (knee.pin.d), and the
// last a variable of the object there. { "foot": { "w": 16 } } says the same as { "foot.w": 16 }. A name nothing inside
// has, and a value the variable does not take, are refused here by their field: nothing given is dropped.
import path from '#path';
import { resolve } from '@rulecad/variables';
import { host, readJson } from './host.mjs';
import { paths } from './workspace.mjs';
import { CadError, near } from './errors.mjs';
import { isPlainName } from './names.mjs';
import { kindsOf } from './items.mjs';
import { locateIn, readObject } from './design.mjs';
import { materialise } from './versions.mjs';
import { isName } from './rules.mjs';

/** The code of every refusal here (codes.mjs) */
const CODE = 'assembly.set';
const plain = (x) => x != null && typeof x === 'object' && !Array.isArray(x);
const list = (xs) => xs.join(', ') || 'none';
const shown = (v) => (typeof v === 'string' ? JSON.stringify(v) : String(v));

/**
 * Values given to an item that is an assembly, each by its whole name: { foot: { w: 16 } } and { "foot.w": 16 } are both
 * { "foot.w": 16 }. Refused: a name with no item before the variable, and one variable given both ways.
 * @param {unknown} given @param {string} said the field, as a refusal names it ("item l: set") @param {{ file?: string, path?: string }} [where]
 * @returns {Record<string, any>}
 */
export function insideValues(given, said, where = {}) {
  const out = {};
  if (given == null) return out;
  if (!plain(given))
    throw new CadError(
      CODE,
      `${said} on an item that is an assembly is { "<item>.<variable>": value } (got ${JSON.stringify(given)})`,
      where,
    );
  const at = (k) => ({ ...where, ...(where.path ? { path: `${where.path}.${k}` } : {}) });
  const walk = (x, before) => {
    for (const [k, v] of Object.entries(x)) {
      const name = before ? `${before}.${k}` : k;
      if (plain(v)) {
        walk(v, name);
        continue;
      }
      if (!name.includes('.'))
        throw new CadError(
          CODE,
          `${said}: name a component's variable as <item>.<variable>, e.g. cap.units (got ${name})`,
          at(name),
        );
      if (Object.hasOwn(out, name))
        throw new CadError(CODE, `${said} gives ${name} twice, as "${name}" and item by item: give it once`, at(name));
      out[name] = v;
    }
  };
  walk(given, '');
  return out;
}

/**
 * Values by their whole names, by the item each goes to first: { "knee.pin.d": 4 } is { knee: { "pin.d": 4 } }.
 * @param {Record<string, any>} flat @returns {Record<string, Record<string, any>>}
 */
export function byItem(flat) {
  const out = {};
  for (const [name, v] of Object.entries(flat)) {
    const i = name.indexOf('.');
    (out[name.slice(0, i)] ||= {})[name.slice(i + 1)] = v;
  }
  return out;
}

/**
 * An assembly's items as its file has them, or null where there is no such file, or none that reads (the build says so)
 * @param {string} project @param {string} assembly @returns {any[] | null}
 */
export function itemsIn(project, assembly) {
  if (!isPlainName(assembly)) return null;
  const file = path.join(paths.project(project), 'assemblies', `${assembly}.json`);
  try {
    const items = host.exists(file) ? readJson(file).items : null;
    return Array.isArray(items) ? items.filter((it) => typeof it?.id === 'string') : null;
  } catch {
    return null;
  }
}

/**
 * The variable a name inside an assembly leads to, as its object's file has it: refused where no item, or no object,
 * has it. null where a file on the way does not read, or where the object is a release and `releases` is false: the
 * build says what is wrong with those.
 * @param {string} project @param {string} assembly @param {string} name <item>.<variable>, or on through the assemblies inside
 * @param {string} said what gives it, as a refusal names it @param {{ file?: string, path?: string }} [where]
 * @param {{ releases?: boolean }} [options] @returns {Record<string, any> | null}
 */
export function variableInside(project, assembly, name, said, where = {}, { releases = true } = {}) {
  const refuse = (why) => {
    throw new CadError(CODE, `${said}: ${why}`, where);
  };
  const bits = name.split('.');
  let holds = assembly;
  for (let k = 0; ; k++) {
    const items = itemsIn(project, holds);
    if (!items) return null;
    const id = bits[k],
      rest = bits.slice(k + 1),
      ids = items.map((it) => it.id),
      it = items.find((x) => x.id === id);
    if (!it) {
      const of = items.find(
          (x) => x.repeat && id.startsWith(`${x.id}-`) && /^\d+(-\d+)?$/.test(id.slice(x.id.length + 1)),
        ),
        meant = near(id, ids);
      refuse(
        of
          ? `${id} is a copy of ${holds}'s item ${of.id}, whose copies all take one value: name ${of.id}`
          : `the assembly ${holds} has no item "${id}"${meant ? ` (did you mean "${meant}"?)` : ''} (items: ${list(ids)})`,
      );
    }
    if (it.assembly) {
      if (rest.length < 2)
        refuse(
          `${holds}'s item ${id} is itself an assembly, ${it.assembly}: go on to an item of it, as ${[...bits.slice(0, k + 1), '<item>', '<variable>'].join('.')}`,
        );
      holds = String(it.assembly);
      continue;
    }
    if (!it.object)
      refuse(
        `${holds}'s item ${id} is ${kindSaid(it)}, which takes no value from another assembly: change it in ${holds}'s own file, or read it there from an object's variable and set that`,
      );
    const [own, pin] = String(it.object).split(':')[0].split('@');
    if (pin && !releases) return null;
    let vars;
    try {
      const d = locateIn(project, own);
      vars = readObject(pin ? materialise(d, pin) : d).variables || {};
    } catch {
      return null;
    }
    const v = rest.join('.');
    if (!Object.hasOwn(vars, v)) {
      const meant = v.length > 2 && near(v, Object.keys(vars)); // (every short name is a letter or two from another)
      refuse(
        `${holds}'s item ${id} (${own}) has no variable "${v}"${meant ? ` (did you mean "${meant}"?)` : ''} (variables: ${list(Object.keys(vars))})`,
      );
    }
    return vars[v];
  }
}

/** What a refusal adds where a "set" was given an expression, which it does not read */
export const IN_FROM = `. An expression goes in the item's "from"`;

/**
 * Refuse a value a variable does not take, as the build of its object would, but by the field that gives it.
 * @param {string} name @param {Record<string, any> | null | undefined} d the variable (variableInside) @param {unknown} value
 * @param {string} said @param {{ file?: string, path?: string }} [where] @param {string} [hint] added where the value is
 *   text and the variable a number
 */
export function refuseValue(name, d, value, said, where = {}, hint = '') {
  if (!d || typeof d !== 'object') return;
  const v = name.split('.').at(-1);
  // (the variable alone, its own value left out: that may read others, and a value given takes its place)
  const alone = isName(d) ? d : { ...d, value: 0 };
  try {
    resolve({ variables: { [v]: alone } }, { set: { [v]: value } });
  } catch (e) {
    const text = !isName(d) && typeof value === 'string' && / \(got "/.test(e.message);
    throw new CadError(CODE, `${said} is ${shown(value)}: ${e.message}${text ? hint : ''}`, { ...where, cause: e });
  }
}

const WORDS = {
  object: 'an object',
  assembly: 'an assembly',
  motor: 'a motor',
  bought: 'a bought part',
  beam: 'a beam',
  fitting: 'a printed fitting',
  panel: 'a panel',
};
/** What sort of item it is, in words @param {Record<string, any>} it @returns {string} */
export const kindSaid = (it) => WORDS[kindsOf(it)[0]] ?? 'none that is drawn';

// What each kind of item reads of the fields that give an item values; a field a kind does not read is refused by name,
// with where that kind's own figures go. (A beam's "from" is its end a.)
const READS = {
  object: ['set', 'from', 'variant'],
  assembly: ['set', 'from'],
  bought: ['set', 'variant'],
  beam: ['from'],
};
const INSTEAD = {
  assembly: 'give the values themselves in "set", as "<item>.<variable>"',
  motor: 'its figures go in "motor": { "set": { … } }',
  bought: 'its figures go in "set", which takes expressions',
  beam: 'its figures go in "beam"',
  fitting: 'its figures go in "fitting"',
  panel: 'its figures go in "panel"',
};

/**
 * Refuse a field that gives an item values its kind does not read, which the build would pass over: a beam's "set", a
 * variant of an assembly, a layout's values on a bought part.
 * @param {Record<string, any>} it @param {{ file?: string, path?: string }} [where] the item's place
 * @param {(it: any) => boolean} [motor] whether a bought item is a motor, whose figures go in "motor"
 */
export function refuseUnread(it, where = {}, motor = () => false) {
  const [kind] = kindsOf(it);
  if (it._guide) return; // (a guide's own part, as the guide writes it)
  const as = kind === 'bought' && motor(it) ? 'motor' : kind,
    refuse = (field) => {
      throw new CadError(
        CODE,
        `item ${it.id}: "${field}" is not read on ${WORDS[as]}: ${as !== kind ? 'name it as "motor": { "model": … }, and ' : ''}${INSTEAD[as]}`,
        { ...where, ...(where.path ? { path: `${where.path}.${field}` } : {}) },
      );
    };
  for (const field of ['set', 'from', 'variant'])
    if (it[field] != null && !(READS[as] ?? []).includes(field)) refuse(field);
  if (kind !== 'object' && kind !== 'assembly')
    for (const field of ['width', 'each', 'per', 'rows'])
      if (it.repeat?.layout && it.repeat[field] != null) refuse(`repeat.${field}`);
}

/**
 * Refuse a pose's value that goes to no item, or to one that takes none, in whichever pose is built: each names an item
 * of the assembly and a variable of its object ("action.travel"), or goes on inside an item that is an assembly
 * ("left.foot.w"). An object's own variable, and every value, is held as the pose is built.
 * @param {Record<string, any>} a the assembly @param {string} project @param {string} file as said
 */
export function refusePoses(a, project, file) {
  const items = (a.items || []).filter((it) => it?.id != null);
  for (const [pose, sets] of Object.entries(a.poses || {}))
    for (const k of Object.keys(sets || {}).filter((n) => n.includes('.'))) {
      const [id, ...rest] = k.split('.'),
        it = items.find((x) => x.id === id),
        said = `pose ${pose}: ${k}`,
        where = { file, path: `poses.${pose}["${k}"]` },
        refuse = (why) => {
          throw new CadError(CODE, `${said}: ${why}`, where);
        };
      if (!it)
        refuse(
          `no item "${id}" (items: ${list(items.map((x) => x.id))}; a repeated item's copies all take one value, by the item's own id)`,
        );
      if (it.assembly) {
        if (rest.length < 2)
          refuse(`item ${id} is the assembly ${it.assembly}: go on to an item of it, as ${id}.<item>.<variable>`);
        variableInside(project, String(it.assembly), rest.join('.'), said, where);
      } else if (!it.object) refuse(`item ${id} is ${kindSaid(it)}: a pose sets joints, and the variables of objects`);
    }
}
