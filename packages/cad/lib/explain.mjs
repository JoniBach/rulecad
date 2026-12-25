// What an object's numbers are, and why: `cad values` and `cad why`. A value's explanation is the tree of names its
// expression reads, down to the rules (each with its kind and source), following other objects' values into their own
// designs (link.l = keyboard.link_l, explained in the keyboard).
import path from '#path';
import { locate, build, isObjectRef } from './design.mjs';
import { wsRoot, paths } from './workspace.mjs';
import { host } from './host.mjs';

/**
 * What an optimised result is made from, for a problem variable: the problem file, its title and material, the rule
 * sets it uses, its own values, the parts and anchors of other designs it reads, where its filter came from, and the
 * file its densities are kept in (made, or not yet). Change any of these and the result is made again; nothing else.
 * @param {string} project @param {string} ref the problem, name or name:variant
 */
export async function problemInputs(project, ref) {
  const { readProblem, densitiesKey } = await import('./optimise.mjs'),
    r = await readProblem(project, ref);
  const kept = paths.cache('densities', `${densitiesKey(r.problem)}.json`);
  return {
    problem: ref,
    file: path.relative(wsRoot(), r.file).split(path.sep).join('/'),
    title: r.title,
    material: r.material.name,
    ...r.inputs,
    densities: path.relative(wsRoot(), kept).split(path.sep).join('/'),
    made: host.exists(kept),
  };
}

/**
 * An object's own variables, resolved: name, value, unit, expression and rule (all of them, or the names given).
 * @param {{ entries: any[] }} b a build @param {string[]} [names]
 */
export function valuesOf(b, names = []) {
  const own = b.entries.filter((e) => !e.name.includes('.'));
  const pick = names.length
    ? names.map(
        (n) =>
          own.find((e) => e.name === n) ||
          (() => {
            throw Object.assign(new Error(`no variable "${n}" (variables: ${own.map((e) => e.name).join(', ')})`), {
              code: 'var.unknown',
            });
          })(),
      )
    : own;
  return pick.map((e) => ({
    name: e.name,
    value: e.value,
    unit: e.unit || '',
    ...(e.expr ? { expr: e.expr } : {}),
    ...(e.rule ? { rule: e.rule } : {}),
    ...(e.label ? { label: e.label } : {}),
  }));
}

/**
 * Why a value is what it is: { name, value, unit, expr?, rule?, kind?, source?, printer?, object, reads: [...] }
 * (printer: for printer.<rule>, the rule set of the printer it stands for, as x1c), each name its
 * expression reads explained the same way, to `depth` levels. A name met twice is explained once (later: { …, seen: true }).
 * @param {string} ref project/object @param {string} name a variable, or a rule (x1c.line) @param {{ depth?: number }} [options]
 */
export async function why(ref, name, { depth = 12 } = {}) {
  const builds = new Map(),
    seen = new Set();
  const get = async (r) => builds.get(r) || (builds.set(r, await build(locate(r))), builds.get(r));
  // A rule as an expression writes it (pla_prusament.strength_z) is the entry of the set named with a hyphen
  // (pla-prusament), as variables reads it: a - is a minus in an expression
  const entry = (b, n) =>
    b.entries.find((x) => x.name === n) ||
    (n.includes('.')
      ? b.entries.find((x) => x.name === n.slice(0, n.indexOf('.')).replace(/_/g, '-') + n.slice(n.indexOf('.')))
      : undefined);
  const node = async (r, n, d) => {
    const b = await get(r),
      end = /^[^.]+\.[^.]+\.(low|high)$/.exec(n)?.[1],
      base = end && entry(b, n.slice(0, -end.length - 1));
    // An end of a rule's range (pa_cf.strength.low): the rule's own entry, its value that end, reading the rule
    const e = base
      ? {
          ...base,
          value: base[end],
          expr: undefined,
          rule: `the ${end} end of the range ${base.name} is found in (${base.rule})`,
        }
      : entry(b, n);
    if (!e) throw Object.assign(new Error(`${r}: no variable or rule "${n}"`), { code: 'var.unknown' });
    const out = {
      name: n,
      value: e.value,
      unit: e.unit || '',
      object: r,
      ...(e.expr ? { expr: e.expr } : {}),
      ...(e.rule ? { rule: e.rule } : {}),
      ...(e.kind ? { kind: e.kind } : {}),
      ...(e.source ? { source: e.source } : {}),
      ...(e.printer ? { printer: e.printer } : {}),
    };
    const key = `${r}:${n}`;
    if (seen.has(key)) return { ...out, seen: true };
    seen.add(key);
    // Another object's value (keyboard.link_l in the link): explained in that object's own design
    const [set, rest] = n.includes('.') ? [n.slice(0, n.indexOf('.')), n.slice(n.indexOf('.') + 1)] : [null, null];
    const from =
      set && (b.object.uses || []).find((u) => isObjectRef(u) && u.split('/').pop().split(/[:@]/)[0] === set);
    if (from && d > 0) return { ...(await node(from.split(/[:@]/)[0], rest, d - 1)), via: `${r}:${n}` };
    out.reads = d > 0 ? await Promise.all((b.deps?.[n] || []).map((m) => node(r, m, d - 1))) : [];
    // A problem variable: the optimised result it picks, and what that is made from
    if (b.object.variables?.[n]?.type === 'problem' && e.value && e.value !== 'none')
      out.problem = await problemInputs(r.split('/')[0], e.value);
    return out;
  };
  return node(ref, name, depth);
}
