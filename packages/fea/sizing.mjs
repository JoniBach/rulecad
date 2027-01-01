// Frame sizing in stages: sizing() in frame.mjs is a pipeline over them.
//
//   readSizing      reads the request and refuses what is wrong with it, by name, before anything is solved
//   sizingDesigns   puts a design (each group's choice) into the frame, solves it and reads every limit's figure
//   searchEvery     ranks every design by mass and takes the first that meets the limits
//   searchSteps     steps each group up to meet the limits, then each down as far as they allow
//   explainSizing   says what was chosen, what it weighs, and which limit set each group
//
// The package does not offer this module (it is not in package.json's exports): frame.mjs's sizing() is the way in,
// and the stages are tested one by one in test/sizing-stages.test.mjs. The solver comes in from frame.mjs
// ({ frame, subdivide }), so this module does not import frame.mjs, which imports it.
//
// A design is a list of indices, one a group: pick[k] is group k's choice, as a place in its list of choices (that
// list in order of mass, or of cost: each group's `list`).

import { material as asMaterial } from './material.mjs';
import { refuse, isVec3, said, onlyKeys } from './frame-refuse.mjs';

/**
 * (types only: these load nothing as the module runs)
 * @typedef {import('./frame.mjs').FrameModel} FrameModel
 * @typedef {import('./frame.mjs').SizingChoice} SizingChoice
 * @typedef {import('./frame.mjs').SizingLimits} SizingLimits
 * @typedef {import('./frame.mjs').SizingCheck} SizingCheck
 * @typedef {import('./frame.mjs').Vec3} Vec3
 */
/**
 * @typedef {object} SizingGroup a group of members that take one choice, as read
 * @property {string} name
 * @property {(string | number)[]} members as given
 * @property {number[]} idx its elements, by place in the frame's elements
 * @property {string[]} allowed the choices it may take, by name
 * @property {number} length mm, its elements' lengths added
 * @property {(c: SizingChoice, key?: 'mass' | 'cost') => number | null} price what a choice weighs (kg) or costs over
 *   the group's length; null by cost where the choice has none
 * @property {SizingChoice[]} list the choices it may take, lightest (or cheapest) first; a design's pick indexes it
 */
/**
 * @typedef {object} SizingCase a load case, as read
 * @property {string} label
 * @property {any[]} [loads] @property {Record<string, number>} [masses] @property {Record<string, number>} [inertia]
 * @property {Vec3} [gravity] @property {string[]} [limits] the limits it is held to, every one where left out
 * @property {Record<string, number>} sum how many times it takes each part (a case that gives its own loads is one
 *   part, taken once)
 */
/**
 * @typedef {object} SizingRequest what readSizing makes of a request: everything the other stages read
 * @property {FrameModel[]} models the frame, then the same frame joined other ways
 * @property {FrameModel} base the frame (models[0])
 * @property {any[]} els the frame's elements
 * @property {'mass' | 'cost'} by @property {number} pieces @property {'every' | 'steps'} search
 * @property {SizingGroup[]} groups
 * @property {SizingLimits} limits as given
 * @property {any[]} deflection each deflection limit, read: its direction (along), and a member's start, direction
 *   and stretch (from, to)
 * @property {SizingCase[]} cases
 * @property {SizingCase[]} judged the cases but for those that say again what an earlier one said: the same loads, held
 *   to the same limits
 * @property {(m: FrameModel) => Record<string, { loads?: any[], gravity?: Vec3, masses?: Record<string, number> }>} parts
 *   the loads the cases are sums of, each solved once in a design, as the frame's combine() takes them
 * @property {((design: Record<string, string>) => { where: string, why: string }[]) | undefined} fits
 * @property {((design: Record<string, string>) => Record<string, any>) | undefined} ends
 */
/**
 * @typedef {object} SizingEvaluation every limit's figures in one design
 * @property {SizingCheck[]} checks each limit's worst figure, one a place (a node, a member, the frame)
 * @property {{ member: string, why: string }[]} unchecked members outside every group the stress limit cannot read
 * @property {boolean} ok every check within its limit
 * @property {boolean} complete every stage solved (a quick look stops at the first that breaks a limit)
 * @property {FrameModel} [model] the design's frame (complete evaluations only)
 */
/**
 * @typedef {object} SizingDesigns what sizingDesigns gives the searches and the explanation
 * @property {(pick: number[], quick?: boolean) => SizingEvaluation} evaluate a design's figures, solved once each;
 *   with quick, the stages in order (statics, then buckling, then the modes) up to the first that breaks a limit
 * @property {(pick: number[]) => number} measure the design's mass (or cost), the grouped members'
 * @property {(pick: number[]) => boolean} fitting its choices go together (fits)
 * @property {(pick: number[]) => { where: string, why: string }[]} misfits what of it does not go together
 * @property {(pick: number[]) => never} noneFits refuses: no design goes together
 * @property {(m: FrameModel, pick: number[]) => FrameModel} apply the frame with the design's choices in place
 * @property {() => number} tried how many designs have been solved
 * @property {() => { loads: number, buckling: number, tests: number }} solves what they took: parts of the loads solved,
 *   cases solved for their buckling factor, and tests that ruled out many cases at once
 */
/**
 * @typedef {{ pick: number[], ok: boolean }} SizingFound a search's design: the lightest that meets the limits (ok),
 *   else the nearest
 */

const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
const named = (v, table) => (typeof v === 'string' ? table?.[v] : v);
const SIZE_LIMITS = ['deflection', 'stress', 'buckling', 'frequency'];
const SIZE_KEYS = 'groups choices only fits ends limits parts cases by pieces search every'.split(' ');
const CASE_KEYS = ['label', 'loads', 'masses', 'inertia', 'gravity', 'limits', 'sum'],
  PART_KEYS = ['loads', 'gravity'];
// a choice's keys: the ones sizing reads, and two a caller may carry along for its own use (profileChoices gives both)
const CHOICE_KEYS = ['name', 'section', 'material', 'mass', 'cost', 'roll', 'profile', 'title'];
const LIMIT_KEYS = { stress: ['margin'], buckling: ['factor', 'euler'], frequency: ['Hz'] },
  DEFLECTION_KEYS = ['node', 'member', 'limit', 'from', 'to', 'along', 'cases', 'held'];

// (what: the value as a message names it; field: as a program does, what by default)
const above0 = (v, what, field = what) => {
  if (!(v > 0) || !Number.isFinite(v)) refuse('input', `${what} is above 0 (got ${said(v)})`, { field: field, got: v });
  return v;
};
// a node named by a deflection limit (or an element's end, when its length is wanted)
const nodeAt = (base, n) => {
  const p = base.nodes[n];
  if (!isVec3(p))
    refuse('node', `a deflection limit names node ${said(n)}, which is not in nodes`, {
      field: 'limits.deflection',
      got: n,
      node: n,
    });
  return p;
};
// which cases each limit is held in: a case's own list, then a deflection limit's
const holds = (c, limit) => !c.limits || c.limits.includes(limit);
const memberOf = (e, i) => String(e.of ?? e.id ?? i);

/**
 * The worst of a design's checks: the one that uses the most of its limit (null with none).
 * @param {SizingCheck[]} checks @returns {SizingCheck | null}
 */
export const worstOf = (checks) => checks.reduce((p, q) => (!p || q.ratio > p.ratio ? q : p), null);
/**
 * How far past the limits a design is in all: what still separates two designs whose worst figures tie.
 * @param {SizingCheck[]} checks @returns {number}
 */
export const excess = (checks) => checks.reduce((t, c) => t + Math.max(0, c.ratio - 1), 0);

// ---- reading the request ----

function readOptions(models, o) {
  const base = models[0];
  if (!base || typeof base !== 'object' || !Array.isArray(base.elements))
    refuse(
      'input',
      'sizing takes a frame, { nodes, elements, supports, loads }, or a list of frames: ' +
        'the first the frame, the rest it joined other ways',
      { field: 'model', got: base },
    );
  if (!o || typeof o !== 'object')
    refuse('input', 'sizing takes { groups, choices, limits }', { field: 'options', got: o });
  for (const k of Object.keys(o))
    if (!SIZE_KEYS.includes(k))
      refuse('input', `sizing has no option "${k}": it takes ${SIZE_KEYS.join(', ')}`, { field: k, got: o[k] });
  const by = o.by ?? 'mass',
    pieces = o.pieces ?? 4,
    every = o.every ?? 512;
  if (!['mass', 'cost'].includes(by))
    refuse('input', `by is 'mass' or 'cost' (got ${said(o.by)})`, { field: 'by', got: o.by });
  if (!(Number.isInteger(pieces) && pieces >= 1))
    refuse('input', `pieces is a whole number from 1 (got ${said(o.pieces)})`, { field: 'pieces', got: o.pieces });
  if (o.search != null && !['every', 'steps'].includes(o.search))
    refuse(
      'input',
      "search is 'every' (rank every design by mass and take the first that meets the limits) or 'steps' " +
        `(got ${said(o.search)})`,
      { field: 'search', got: o.search },
    );
  return { base, by, pieces, every };
}

function readChoices(given, by) {
  if (!Array.isArray(given) || !given.length)
    refuse('input', 'choices is a list of { name, section, material, mass }: the sections a group may be given', {
      field: 'choices',
      got: given,
    });
  const choices = new Map();
  for (let [i, c] of given.entries()) {
    if (!c || typeof c !== 'object' || typeof c.name !== 'string' || !c.name)
      refuse('input', `choice ${i + 1} is ${said(c)}: a choice is { name, section, material, mass, cost, roll }`, {
        field: `choices[${i}]`,
        got: c,
      });
    if (choices.has(c.name))
      refuse('input', `choice ${said(c.name)} is listed twice`, { field: `choices[${i}].name`, got: c.name });
    // (a misspelt key, `mas` for `mass`, would be passed over and the choice weighed from its density instead)
    onlyKeys(c, CHOICE_KEYS, `choice ${said(c.name)}`);
    if (!c.section || typeof c.section !== 'object')
      refuse('section', `choice ${said(c.name)} has no section: { A, Iy, Iz, J } in mm² and mm⁴`, {
        field: `choices[${i}].section`,
        got: c.section,
      });
    for (const key of ['A', 'Iy', 'Iz', 'J'])
      if (!(c.section[key] > 0))
        refuse(
          'section',
          `choice ${said(c.name)}'s section has ${key} = ${said(c.section[key])}: it needs ${key} above 0`,
          { field: `choices[${i}].section.${key}`, got: c.section[key] },
        );
    // (a rule set's { modulus, poisson }, or the rule set itself, read as { E, nu }: material())
    if (c.material != null) c = { ...c, material: asMaterial(c.material) };
    if (c.material != null && !(c.material?.E > 0))
      refuse('material', `choice ${said(c.name)}'s material has no E above 0 (got ${said(c.material)})`, {
        field: `choices[${i}].material`,
        got: c.material,
      });
    for (const key of ['mass', 'cost'])
      if (c[key] != null && !(c[key] >= 0))
        refuse('input', `choice ${said(c.name)}'s ${key} is per metre, 0 or more (got ${said(c[key])})`, {
          field: `choices[${i}].${key}`,
          got: c[key],
        });
    if (c.roll != null && !Number.isFinite(c.roll))
      refuse('axes', `choice ${said(c.name)}'s roll is degrees (got ${said(c.roll)})`, {
        field: `choices[${i}].roll`,
        got: c.roll,
      });
    if (by === 'cost' && !(c.cost >= 0))
      refuse(
        'input',
        `sizing by cost, and choice ${said(c.name)} gives no cost per metre: give every choice a cost, or size by mass`,
        { field: `choices[${i}].cost`, got: c.cost },
      );
    choices.set(c.name, c);
  }
  return choices;
}

// the groups: each member's elements, and the choices each may take
function readGroups(o, els, choices) {
  if (!o.groups || typeof o.groups !== 'object' || Array.isArray(o.groups) || !Object.keys(o.groups).length)
    refuse(
      'input',
      'groups is { name: [members] }: the members that must take one section, ' +
        'by element id or by the member their pieces came from',
      { field: 'groups', got: o.groups },
    );
  const whose = new Map(),
    groups = [];
  for (const [name, list] of Object.entries(o.groups)) {
    if (!Array.isArray(list) || !list.length)
      refuse('input', `group ${said(name)} is a list of members (got ${said(list)})`, {
        field: `groups.${name}`,
        got: list,
      });
    const idx = [];
    for (const m of list) {
      const mine = els
        .map((e, i) => (String(e.of ?? e.id ?? i) === String(m) || String(e.id ?? i) === String(m) ? i : -1))
        .filter((i) => i >= 0);
      if (!mine.length)
        refuse('input', `group ${said(name)} names member ${said(m)}, and no element is it or a piece of it`, {
          field: `groups.${name}`,
          got: m,
        });
      if (whose.has(String(m)))
        refuse(
          'input',
          `member ${said(m)} is in group ${said(whose.get(String(m)))} and in group ${said(name)}: ` +
            'a member takes one section',
          { field: `groups.${name}`, got: m },
        );
      whose.set(String(m), name);
      idx.push(...mine);
    }
    const allowed = o.only?.[name] ?? [...choices.keys()];
    if (!Array.isArray(allowed) || !allowed.length)
      refuse('input', `only.${name} is a list of the choices group ${said(name)} may take`, {
        field: `only.${name}`,
        got: o.only[name],
      });
    for (const c of allowed)
      if (!choices.has(c))
        refuse(
          'input',
          `only.${name} names ${said(c)}, which is not a choice (choices: ${[...choices.keys()].join(', ')})`,
          { field: `only.${name}`, got: c },
        );
    groups.push({ name, members: list, idx, allowed });
  }
  for (const k of Object.keys(o.only ?? {}))
    if (!groups.some((g) => g.name === k))
      refuse('input', `only names group ${said(k)}, and there is no such group`, { field: `only.${k}`, got: k });
  return groups;
}

// the design's own functions: what does not go together (fits), and the end springs that follow it (ends)
function readHooks(o) {
  if (o.fits != null && typeof o.fits !== 'function')
    refuse(
      'input',
      "fits is a function of a design (each group's choice by name) that lists what does not go together, " +
        `each { where, why } (got ${said(o.fits)})`,
      { field: 'fits', got: o.fits },
    );
  if (o.ends != null && typeof o.ends !== 'function')
    refuse(
      'input',
      "ends is a function of a design (each group's choice by name) that gives the element end springs that " +
        `change with it, { [element id]: { a, b } } (got ${said(o.ends)})`,
      { field: 'ends', got: o.ends },
    );
}

// one deflection limit: its direction, and for a member its start, direction and the stretch of it held to the limit
function readDeflection(d, i, base, g0) {
  if (!d || typeof d !== 'object')
    refuse('input', `limits.deflection ${i + 1} is { node, limit } or { member, limit, from, to } (got ${said(d)})`, {
      field: `limits.deflection[${i}]`,
      got: d,
    });
  onlyKeys(d, DEFLECTION_KEYS, `limits.deflection ${i + 1}`);
  above0(d.limit, `limits.deflection ${i + 1}'s limit (mm)`, `limits.deflection[${i}].limit`);
  if (d.along != null && !(isVec3(d.along) && Math.hypot(...d.along) > 0))
    refuse('input', `limits.deflection ${i + 1}'s along is a direction [x, y, z] (got ${said(d.along)})`, {
      field: `limits.deflection[${i}].along`,
      got: d.along,
    });
  if (d.cases != null && !(Array.isArray(d.cases) && d.cases.length && d.cases.every((c) => typeof c === 'string')))
    refuse(
      'input',
      `limits.deflection ${i + 1}'s cases is a list of the load cases it holds in, by label (got ${said(d.cases)})`,
      { field: `limits.deflection[${i}].cases`, got: d.cases },
    );
  const along = d.along ? d.along.map((v) => v / Math.hypot(...d.along)) : g0;
  if (d.node != null) {
    nodeAt(base, d.node);
    return { ...d, along };
  }
  const mine = base.elements.filter((e, k) => memberOf(e, k) === String(d.member));
  if (!mine.length)
    refuse('input', `limits.deflection ${i + 1} names member ${said(d.member)}, and no element is a piece of it`, {
      field: `limits.deflection[${i}].member`,
      got: d.member,
    });
  const start = nodeAt(base, mine[0].a),
    end = nodeAt(base, mine[mine.length - 1].b),
    len = Math.hypot(...end.map((v, k) => v - start[k]));
  if (d.held != null && !(Array.isArray(d.held) && d.held.length && d.held.every((z) => Number.isFinite(z))))
    refuse(
      'input',
      `limits.deflection ${i + 1}'s held is a list of distances from the member's start where it is held, in mm ` +
        `(got ${said(d.held)})`,
      { field: `limits.deflection[${i}].held`, got: d.held },
    );
  const dir = end.map((v, k) => (v - start[k]) / len);
  return {
    ...d,
    along,
    start,
    dir,
    // (each of its elements, by its place in the list: where it starts along the member, and how far along the member a
    // millimetre along it goes)
    spans: mine.map((e) => {
      const a = nodeAt(base, e.a),
        b = nodeAt(base, e.b),
        by = b.map((v, k) => v - a[k]);
      return {
        i: base.elements.indexOf(e),
        z: dot(
          a.map((v, k) => v - start[k]),
          dir,
        ),
        by: dot(by, dir) / Math.hypot(...by),
      };
    }),
    from: d.from ?? 0,
    to: d.to ?? len,
    ...(d.held ? { held: [Math.min(...d.held), Math.max(...d.held)] } : {}),
  };
}

// the limits: each deflection limit read, the others checked
function readLimits(L, base) {
  if (!L || typeof L !== 'object' || !Object.keys(L).length)
    refuse('input', `limits is { ${SIZE_LIMITS.join(', ')} }: at least one`, { field: 'limits', got: L });
  for (const k of Object.keys(L))
    if (!SIZE_LIMITS.includes(k))
      refuse('input', `limits has no "${k}": it takes ${SIZE_LIMITS.join(', ')}`, { field: `limits.${k}`, got: L[k] });
  const g0 =
    base.gravity && Math.hypot(...base.gravity) > 0 ? base.gravity.map((v) => v / Math.hypot(...base.gravity)) : null;
  if (L.deflection != null && !Array.isArray(L.deflection))
    refuse(
      'input',
      `limits.deflection is a list of { node, limit } and { member, limit, from, to } (got ${said(L.deflection)})`,
      { field: 'limits.deflection', got: L.deflection },
    );
  const deflection = (L.deflection ?? []).map((d, i) => readDeflection(d, i, base, g0));
  for (const [k, known] of Object.entries(LIMIT_KEYS))
    if (L[k] != null) {
      if (typeof L[k] !== 'object')
        refuse('input', `limits.${k} is { ${known.join(', ')} } (got ${said(L[k])})`, {
          field: `limits.${k}`,
          got: L[k],
        });
      onlyKeys(L[k], known, `limits.${k}`);
    }
  if (L.stress) above0(L.stress.margin, 'limits.stress.margin');
  if (L.buckling) {
    above0(L.buckling.factor, 'limits.buckling.factor');
    if (L.buckling.euler != null) above0(L.buckling.euler, 'limits.buckling.euler');
  }
  if (L.frequency) above0(L.frequency.Hz, 'limits.frequency.Hz');
  return deflection;
}

// the parts the cases may be sums of: loads and a gravity of their own
function readParts(parts) {
  if (parts === undefined) return;
  if (!parts || typeof parts !== 'object' || Array.isArray(parts))
    refuse('input', `parts is { name: { loads, gravity } }: the loads the cases are sums of (got ${said(parts)})`, {
      field: 'parts',
      got: parts,
    });
  for (const [name, p] of Object.entries(parts)) {
    if (!p || typeof p !== 'object')
      refuse('input', `parts.${name} is { loads, gravity } (got ${said(p)})`, { field: `parts.${name}`, got: p });
    onlyKeys(p, PART_KEYS, `parts.${name}`);
    if (p.gravity !== undefined && !isVec3(p.gravity))
      refuse('input', `parts.${name}'s gravity is [x, y, z] in m/s² (got ${said(p.gravity)})`, {
        field: `parts.${name}.gravity`,
        got: p.gravity,
      });
  }
}

// a case that is a sum of parts: how many times it takes each, and no loads of its own
function readSum(c, i, parts) {
  const name = c.label != null ? said(c.label) : i + 1;
  if (!c.sum || typeof c.sum !== 'object' || Array.isArray(c.sum))
    refuse(
      'input',
      `case ${name}'s sum is how many times it takes each part, { weights: 1, push: -1 } (got ${said(c.sum)})`,
      {
        field: `cases[${i}].sum`,
        got: c.sum,
      },
    );
  for (const k of ['loads', 'masses', 'gravity'])
    if (c[k] !== undefined)
      refuse('input', `case ${name} gives a sum of parts and its own ${k}: a part carries them, or the case does`, {
        field: `cases[${i}].${k}`,
        got: c[k],
      });
  for (const [part, k] of Object.entries(c.sum)) {
    if (!Object.hasOwn(parts ?? {}, part))
      refuse(
        'input',
        `case ${name}'s sum takes ${said(part)}, which is not in parts (${Object.keys(parts ?? {}).join(', ') || 'none given'})`,
        {
          field: `cases[${i}].sum.${part}`,
          got: k,
        },
      );
    if (!Number.isFinite(k))
      refuse('input', `case ${name}'s sum takes ${said(part)} ${said(k)} times: a number`, {
        field: `cases[${i}].sum.${part}`,
        got: k,
      });
  }
}

// Every case as a sum of parts: its own sum, or one part of its own loads, taken once. What a case leaves out is the
// frame's own, and a part's gravity pulls the frame's own lumped masses
function partsOfCases(given, cases) {
  const own = new Map();
  for (const c of cases) {
    if (c.sum) continue;
    const key = `own ${JSON.stringify([c.loads, c.masses, c.gravity])}`;
    if (!own.has(key)) own.set(key, c);
    c.sum = { [key]: 1 };
  }
  return (m) => ({
    ...Object.fromEntries(
      Object.entries(given ?? {}).map(([name, p]) => [
        `part ${name}`,
        { loads: p.loads, gravity: p.gravity, masses: m.masses },
      ]),
    ),
    ...Object.fromEntries(
      [...own].map(([key, c]) => [
        key,
        { loads: c.loads ?? m.loads, gravity: c.gravity ?? m.gravity, masses: c.masses ?? m.masses },
      ]),
    ),
  });
}

// the cases to judge: one that puts the same loads on the frame as an earlier one, held to the same limits, gives the
// same figures, and the earlier one is the one named
function distinct(cases, deflection) {
  const seen = new Set();
  return cases.filter((c) => {
    const held = deflection.map((d) => (d.cases ? +d.cases.has(c.label) : 1)).join(''),
      taken = Object.entries(c.sum)
        .filter(([, k]) => k)
        .sort(([p], [q]) => (p < q ? -1 : 1)),
      key = JSON.stringify([taken, c.limits ?? null, held]);
    return !seen.has(key) && seen.add(key);
  });
}

// the load cases (the model's own, 'as given', if none), and the cases each deflection limit names
function readCases(o, deflection) {
  if (o.cases != null && !Array.isArray(o.cases))
    refuse(
      'input',
      `cases is a list of load cases, { label, loads, masses, inertia, gravity, limits } (got ${said(o.cases)})`,
      { field: 'cases', got: o.cases },
    );
  for (const [i, c] of (o.cases ?? []).entries()) {
    if (!c || typeof c !== 'object')
      refuse(
        'input',
        `case ${i + 1} is ${said(c)}: a load case is { label, loads, masses, inertia, gravity, limits }`,
        { field: `cases[${i}]`, got: c },
      );
    onlyKeys(c, CASE_KEYS, `case ${c.label != null ? said(c.label) : i + 1}`);
    if (c.sum !== undefined) readSum(c, i, o.parts);
  }
  const cases = (o.cases ?? [{}]).map((c, i) => ({
    label: c.label ?? (o.cases ? `case ${i + 1}` : 'as given'),
    loads: c.loads,
    masses: c.masses,
    inertia: c.inertia,
    gravity: c.gravity,
    limits: c.limits,
    sum: c.sum,
  }));
  if (!cases.length) refuse('input', 'cases is a list of load cases, at least one', { field: 'cases', got: o.cases });
  for (const c of cases) {
    if (c.gravity != null && !isVec3(c.gravity))
      refuse('input', `case ${said(c.label)}'s gravity is [x, y, z] in m/s² (got ${said(c.gravity)})`, {
        field: `cases.${c.label}.gravity`,
        got: c.gravity,
      });
    if (
      c.limits != null &&
      !(Array.isArray(c.limits) && c.limits.length && c.limits.every((k) => SIZE_LIMITS.includes(k)))
    )
      refuse(
        'input',
        `case ${said(c.label)}'s limits is a list of the limits it is held to: ${SIZE_LIMITS.join(', ')} ` +
          `(got ${said(c.limits)})`,
        { field: `cases.${c.label}.limits`, got: c.limits },
      );
  }
  const labels = new Set(cases.map((q) => q.label));
  for (const [i, d] of deflection.entries())
    for (const c of d.cases ?? [])
      if (!labels.has(c))
        refuse(
          'input',
          `limits.deflection ${i + 1} names case ${said(c)}, and there is no such case ` +
            `(cases: ${cases.map((q) => q.label).join(', ')})`,
          { field: `limits.deflection[${i}].cases`, got: c },
        );
  // (read many times over: as sets, one for each list given)
  const sets = new Map();
  for (const d of deflection)
    if (d.cases) {
      if (!sets.has(d.cases)) sets.set(d.cases, new Set(d.cases));
      d.cases = sets.get(d.cases);
    }
  return cases;
}

// each group's length, what a choice weighs or costs over it, and its choices lightest (or cheapest) first
function priceGroups(groups, base, by, choices) {
  const els = base.elements;
  const lengthOf = (i) => {
    const e = els[i],
      a = nodeAt(base, e.a),
      b = nodeAt(base, e.b);
    return Math.hypot(...a.map((v, k) => v - b[k]));
  };
  const perMetre = (c, i, key) =>
    key === 'cost'
      ? (c.cost ?? null)
      : (c.mass ?? (c.section.A * ((c.material ?? named(els[i].material, base.materials))?.density ?? 0)) / 1000);
  for (const g of groups) {
    g.length = g.idx.reduce((t, i) => t + lengthOf(i), 0);
    g.price = (c, key = by) => {
      const v = g.idx.map((i) => perMetre(c, i, key));
      return v.some((x) => x == null) ? null : g.idx.reduce((t, i, k) => t + (v[k] * lengthOf(i)) / 1000, 0);
    };
    g.list = g.allowed.map((n) => choices.get(n)).sort((p, q) => g.price(p) - g.price(q));
  }
}

// A stress limit reads each member's peak stress against its material's strength, through its section modulus. A
// choice without either would be passed over, and the lightest come back as meeting the limit: so each choice a group
// may take is asked for both, before anything is solved
function checkStressable(groups, base) {
  const els = base.elements;
  for (const g of groups)
    for (const c of g.list) {
      const s = c.section;
      if (!((s.Wy > 0 || s.cz > 0) && (s.Wz > 0 || s.cy > 0)))
        refuse(
          'section',
          `choice ${said(c.name)}'s section has no section modulus, so its stress cannot be held to limits.stress: ` +
            'give it cy and cz (mm from its centre to its furthest fibre each way) or Wy and Wz (mm³)',
          { field: `choices.${c.name}.section`, got: s, choice: c.name, group: g.name },
        );
      for (const i of g.idx) {
        const mat = c.material ?? named(els[i].material, base.materials);
        if (mat?.strength > 0 && Number.isFinite(mat.strength)) continue;
        const got =
          mat?.strength === undefined ? 'no strength' : `strength ${said(mat.strength)}, not a strength above 0`;
        refuse(
          'material',
          c.material
            ? `choice ${said(c.name)}'s material has ${got}, so its stress cannot be held to limits.stress: ` +
                'give it strength in MPa'
            : `choice ${said(c.name)} has no material of its own, and member ${said(els[i].of ?? els[i].id ?? i)}'s ` +
                `material, which it takes, has ${got}, so its stress cannot be held to limits.stress: ` +
                'give either a strength in MPa',
          { field: `choices.${c.name}.material`, got: mat, choice: c.name, group: g.name },
        );
      }
    }
}

/**
 * Stage 1: read a sizing request, refusing what is wrong with it by name before anything is solved (frame.mjs's
 * sizing() says what is refused). The checks run in a fixed order, so a request with two faults is refused for the
 * same one each time.
 * @param {FrameModel | FrameModel[]} model @param {any} o sizing()'s options
 * @returns {SizingRequest}
 */
export function readSizing(model, o) {
  const models = Array.isArray(model) ? model : [model];
  const { base, by, pieces, every } = readOptions(models, o);
  const choiceMap = readChoices(o.choices, by);
  const groups = readGroups(o, base.elements, choiceMap);
  readHooks(o);
  const deflection = readLimits(o.limits, base);
  readParts(o.parts);
  const cases = readCases(o, deflection);
  priceGroups(groups, base, by, choiceMap);
  if (o.limits.stress) checkStressable(groups, base);
  // every design is ranked where there are few enough of them; else steps
  const combos = groups.reduce((t, g) => t * g.list.length, 1);
  for (const c of cases)
    if (c.sum) c.sum = Object.fromEntries(Object.entries(c.sum).map(([name, k]) => [`part ${name}`, k]));
  const parts = partsOfCases(o.parts, cases);
  return {
    models,
    base,
    els: base.elements,
    by,
    pieces,
    search: o.search ?? (combos <= every ? 'every' : 'steps'),
    groups,
    limits: o.limits,
    deflection,
    cases,
    judged: distinct(cases, deflection),
    parts,
    fits: o.fits,
    ends: o.ends,
  };
}

// ---- evaluating a design ----

// The worst a limit gets to at each place over the cases, kept until all are read: a design is judged under many cases,
// and only the worst of them is a check. `tell` gives the checks, in the order their places were first read
function worstEach() {
  const at = new Map();
  return {
    take(key, ratio, value, c) {
      const was = at.get(key);
      if (!was) at.set(key, { ratio, value, case: c.label });
      else if (ratio > was.ratio) {
        was.ratio = ratio;
        was.value = value;
        was.case = c.label;
      }
    },
    tell: (say) => at.forEach((w, key) => say(key, w)),
  };
}

const sizeOf = (u) => Math.hypot(u[0], u[1], u[2]);
// a deflection limit's figure in one solved case: a node's movement, or the most of a member's along it (each station
// of its elements: where it is, mm from the member's start, and how it moves)
function deflectionOf(d, s) {
  const along = (u) => Math.abs(d.along ? dot(u, d.along) : sizeOf(u));
  if (d.node != null) return along(s.displacements[d.node]);
  const mine = d.spans.map(({ i, z, by }) => {
    const { x, d: moved } = s.elements[i].along;
    return { zs: x.map((v) => z + by * v), moved };
  });
  // held: from the line through its movement where it is held first and last (or the one place)
  const near = (z) => {
    let best = null;
    for (const { zs, moved } of mine)
      zs.forEach((q, k) => {
        if (!best || Math.abs(q - z) < Math.abs(best.z - z)) best = { z: q, u: moved[k] };
      });
    return best;
  };
  const h0 = d.held ? near(d.held[0]) : null,
    h1 = h0 ? near(d.held[1]) : null,
    one = h0 && Math.abs(h1.z - h0.z) < 1e-9;
  const off = [0, 0, 0];
  const own = (u, z) => {
    if (!h0) return u;
    for (let j = 0; j < 3; j++)
      off[j] = u[j] - (one ? h0.u[j] : h0.u[j] + ((h1.u[j] - h0.u[j]) * (z - h0.z)) / (h1.z - h0.z));
    return off;
  };
  let v = 0;
  for (const { zs, moved } of mine)
    zs.forEach((z, k) => {
      if (z >= d.from - 1e-6 && z <= d.to + 1e-6) v = Math.max(v, along(own(moved[k], z)));
    });
  return v;
}

// What the statics of a design are read for, each a reader: `read(c, s)` takes a case and its solve, and `tell()` gives
// the checks once every case is read. (So no more than one case's solve is kept at a time.)
function deflectionReader(req, worse) {
  const worst = worstEach();
  return {
    read(c, s) {
      if (!holds(c, 'deflection')) return;
      for (const d of req.deflection) {
        if (d.cases && !d.cases.has(c.label)) continue;
        const v = deflectionOf(d, s);
        worst.take(d, v / d.limit, v, c);
      }
    },
    tell: () =>
      worst.tell((d, { ratio, value, case: label }) =>
        worse({
          limit: 'deflection',
          where: d.node != null ? String(d.node) : String(d.member),
          value,
          allowed: d.limit,
          ratio,
          case: label,
        }),
      ),
  };
}

// each member's peak stress against its strength, in the frame or another way of joining it; a member with no strength
// or no section modulus is noted in unchecked
function stressReader(req, m, worse, unchecked) {
  const L = req.limits,
    worst = worstEach(),
    strengths = m.elements.map((e) => {
      const mat = named(e.material, m.materials);
      return mat?.strength > 0 ? mat.strength : null;
    });
  return {
    read(c, s) {
      if (!holds(c, 'stress')) return;
      s.elements.forEach((r, i) => {
        const st = strengths[i],
          stress = r.stress;
        if (!stress || !st) {
          // passed over, and said so: a member outside every group (a join's link, a panel) with no strength
          // or no section modulus (so no stress is read in it)
          const id = memberOf(m.elements[i], i),
            u = unchecked.get(id) ?? { strength: false, modulus: false };
          if (!st) u.strength = true;
          if (!stress) u.modulus = true;
          unchecked.set(id, u);
          return;
        }
        worst.take(i, (stress.peak * L.stress.margin) / st, stress.peak, c);
      });
    },
    tell: () =>
      worst.tell((i, { ratio, value, case: label }) =>
        worse({
          limit: 'stress',
          where: memberOf(m.elements[i], i),
          value,
          allowed: strengths[i] / L.stress.margin,
          ratio,
          case: label,
        }),
      ),
  };
}

// each grouped member in compression against Euler's load, π² E I / (K L)², over its whole length
function eulerReader(req, m, worse) {
  const L = req.limits,
    per = new Map(),
    whose = new Map();
  let read = false;
  // a member's length is the sum of its elements' lengths, each counted once
  for (const i of new Set(req.groups.flatMap((g) => g.idx))) whose.set(i, memberOf(m.elements[i], i));
  const members = (s) =>
    s.elements.forEach((r, i) => {
      if (!whose.has(i)) return;
      const p = per.get(whose.get(i)) ?? { N: 0, L: 0, I: Infinity, E: 0, case: null },
        sec = named(m.elements[i].section, m.sections);
      p.L += r.length;
      p.I = Math.min(p.I, sec.Iy, sec.Iz);
      p.E = asMaterial(named(m.elements[i].material, m.materials)).E;
      per.set(whose.get(i), p);
    });
  return {
    read(c, s) {
      if (!holds(c, 'buckling')) return;
      if (!read) members(s);
      read = true;
      for (const [i, id] of whose) {
        const p = per.get(id),
          N = -s.elements[i].axial;
        if (N > p.N) Object.assign(p, { N, case: c.label });
      }
    },
    tell() {
      for (const [id, p] of per)
        if (p.N > 0) {
          const Pcr = (Math.PI ** 2 * p.E * p.I) / (L.buckling.euler * p.L) ** 2;
          worse({
            limit: 'buckling',
            where: `${id} (Euler)`,
            value: Pcr / p.N,
            allowed: L.buckling.factor,
            ratio: (L.buckling.factor * p.N) / Pcr,
            case: p.case,
          });
        }
    },
  };
}

// the whole frame's first buckling factor (or the least it may be, where its loads hold it up as it hangs by less than
// its axial forces tell, and that is under the limit), in the case that buckles it soonest (one with nothing in compression has
// none). `from`: the case it was in the last design, a good one to try first. Gives that of this design
function bucklingChecks(req, solved, worse, from) {
  const L = req.limits,
    held = req.judged.filter((c) => holds(c, 'buckling')),
    w = solved.soonest(
      held.map((c) => c.sum),
      { from },
    );
  if (!w) return null;
  const factor = w.least < L.buckling.factor ? w.least : w.factors[0];
  worse({
    limit: 'buckling',
    where: 'frame',
    value: factor,
    allowed: L.buckling.factor,
    ratio: L.buckling.factor / factor,
    case: held[w.at].label,
  });
  return w;
}

// the lowest mode in each case that holds it, its masses and the inertia that rings without weighing
function frequencyChecks(req, fine, worse) {
  const L = req.limits,
    seen = new Set();
  req.cases.forEach((c) => {
    if (!holds(c, 'frequency')) return;
    const masses = { ...(c.masses ?? req.base.masses ?? {}) };
    for (const [n, kg] of Object.entries(c.inertia ?? {})) masses[n] = (masses[n] ?? 0) + kg;
    // (the loads do not change how the frame rings: cases with the same masses are solved once)
    const key = JSON.stringify(masses);
    if (seen.has(key)) return;
    seen.add(key);
    const hz = fine.modes({ count: 1, masses }).frequencies[0];
    worse({
      limit: 'frequency',
      where: 'frame',
      value: hz,
      allowed: L.frequency.Hz,
      ratio: L.frequency.Hz / hz,
      case: c.label,
    });
  });
}

const uncheckedList = (unchecked) =>
  [...unchecked].map(([member, u]) => ({
    member,
    why:
      u.strength && u.modulus
        ? 'no strength and no section modulus'
        : u.strength
          ? 'no strength'
          : 'no section modulus',
  }));

/**
 * Stage 2: designs, solved. Each design is solved once (and the frame's other ways of joining it, under a stress
 * limit); `fits` and `ends` are asked once a design. The solver comes from frame.mjs.
 * @param {SizingRequest} req readSizing's
 * @param {{ frame: Function, subdivide: Function }} solver frame.mjs's frame() and subdivide()
 * @returns {SizingDesigns}
 */
export function sizingDesigns(req, { frame, subdivide }) {
  const { base, groups, els, limits: L } = req;
  const nameOf = (pick) => Object.fromEntries(groups.map((g, k) => [g.name, g.list[pick[k]].name]));
  const measure = (pick) => groups.reduce((t, g, k) => t + g.price(g.list[pick[k]]), 0);

  // each design's own end springs (ends: a join's spring that follows the beams it joins), asked once a design
  const endsMemo = new Map(),
    elementIds = new Set(els.map((e, i) => String(e.id ?? i)));
  const endsOf = (pick) => {
    const key = pick.join(',');
    if (endsMemo.has(key)) return endsMemo.get(key);
    const r = req.ends(nameOf(pick));
    if (!r || typeof r !== 'object' || Array.isArray(r))
      refuse(
        'input',
        'ends returns the end springs that change with the design, { [element id]: { a, b } }, ' +
          `empty where none does (got ${said(r)})`,
        { field: 'ends', got: r },
      );
    for (const [id, v] of Object.entries(r)) {
      if (!elementIds.has(id))
        refuse('input', `ends names element ${said(id)}, and the frame has no such element`, {
          field: `ends.${id}`,
          got: id,
        });
      if (!v || typeof v !== 'object' || Array.isArray(v))
        refuse('input', `ends.${id} is { a, b }: how each end of the element is joined (got ${said(v)})`, {
          field: `ends.${id}`,
          got: v,
        });
      onlyKeys(v, ['a', 'b'], `ends.${id}`);
    }
    endsMemo.set(key, r);
    return r;
  };
  // a design: the frame with each group's choice in place (and, in the frame itself, the design's own end springs)
  const apply = (m, pick) => {
    const out = m.elements.map((e) => ({ ...e }));
    groups.forEach((g, k) => {
      const c = g.list[pick[k]];
      for (const i of g.idx) {
        const e = out[i],
          mat = { ...(c.material ?? named(els[i].material, base.materials)) };
        if (c.mass != null) mat.density = (c.mass / c.section.A) * 1000; // (kg/m over mm² is g/mm³, a thousand g/cm³)
        e.section = c.section;
        e.material = mat;
        if (c.roll) e.roll = (e.roll ?? 0) + c.roll;
      }
    });
    if (req.ends && m === base) {
      const own = endsOf(pick);
      out.forEach((e, i) => {
        const v = own[String(e.id ?? i)];
        if (v) e.ends = { ...e.ends, ...v };
      });
    }
    return { ...m, elements: out };
  };

  const memo = new Map();
  let tried = 0,
    soonest = 0;
  // what the designs tried took: parts of the loads solved, buckling solved in full, and tests of many cases at once
  const solves = { loads: 0, buckling: 0, tests: 0 };
  const inParts = (f, parts) => {
    solves.loads += Object.keys(parts).length;
    return f.combine(parts);
  };
  // every limit's figures for a design; with quick, stop at the first stage that breaks one
  const evaluate = (pick, quick = false) => {
    const key = pick.join(',') + (quick ? '' : '!');
    if (memo.has(key)) return memo.get(key);
    if (!quick && memo.has(pick.join(',')) && memo.get(pick.join(',')).complete) return memo.get(pick.join(','));
    tried++;
    const m = apply(base, pick),
      checks = [],
      unchecked = new Map(),
      worse = (c) => {
        const was = checks.find((q) => q.limit === c.limit && q.where === c.where);
        if (!was) checks.push(c);
        else if (c.ratio > was.ratio) Object.assign(was, c);
      };
    const broke = () => checks.some((c) => c.ratio > 1);
    const stop = () => {
      const r = { checks, unchecked: uncheckedList(unchecked), ok: false, complete: false };
      memo.set(key, r);
      return r;
    };
    // the first stage: statics, in each case (deflection, stress, Euler's load): each part of the loads solved once, and
    // each case read from their sum
    const readAll = (x, readers, limit) => {
      const solved = inParts(frame(x), req.parts(x));
      for (const c of req.judged) {
        if (limit && !holds(c, limit)) continue;
        const s = solved.statics(c.sum);
        for (const r of readers) r.read(c, s);
      }
      return readers;
    };
    const euler = L.buckling?.euler ? eulerReader(req, m, worse) : null,
      readers = readAll(m, [
        deflectionReader(req, worse),
        ...(L.stress ? [stressReader(req, m, worse, unchecked)] : []),
        ...(euler ? [euler] : []),
      ]).filter((r) => r !== euler);
    if (L.stress)
      for (const b of req.models.slice(1)) {
        const mb = apply(b, pick);
        readers.push(...readAll(mb, [stressReader(req, mb, worse, unchecked)], 'stress'));
      }
    for (const r of euler ? [...readers, euler] : readers) r.tell();
    if (quick && broke()) return stop();
    // the second, buckling; the third, the modes: both on the members cut into pieces
    const cut = L.buckling || L.frequency ? subdivide(m, req.pieces) : null,
      fine = cut && frame(cut);
    if (L.buckling) {
      const w = bucklingChecks(req, inParts(fine, req.parts(cut)), worse, soonest);
      if (w) {
        soonest = w.at;
        solves.buckling += w.solves;
        solves.tests += w.tests;
      }
    }
    if (quick && broke()) return stop();
    if (L.frequency) frequencyChecks(req, fine, worse);
    const r = { checks, unchecked: uncheckedList(unchecked), ok: !broke(), complete: true, model: m };
    memo.set(pick.join(','), r);
    memo.set(key, r);
    return r;
  };

  // what does not go together in a design (fits), asked once a design: a design that does not fit is never solved
  const fitMemo = new Map();
  const misfits = (pick) => {
    if (!req.fits) return [];
    const key = pick.join(',');
    if (!fitMemo.has(key)) {
      const r = req.fits(nameOf(pick));
      if (!Array.isArray(r) || !r.every((x) => x && typeof x.where === 'string' && typeof x.why === 'string'))
        refuse(
          'input',
          'fits returns a list of what does not go together, each { where, why }, empty where the design fits ' +
            `(got ${said(r)})`,
          { field: 'fits', got: r },
        );
      fitMemo.set(key, r);
    }
    return fitMemo.get(key);
  };
  const fitting = (pick) => !misfits(pick).length;
  const noneFits = (pick) => {
    const m = misfits(pick)[0];
    refuse(
      'fit',
      `no design of these choices goes together: ${m ? `${m.where}: ${m.why}` : 'every one is refused by fits'}. ` +
        'Give the groups choices that fit each other (only), or join them another way',
      { field: 'fits', got: undefined, misfits: misfits(pick) },
    );
  };
  return { evaluate, measure, fitting, misfits, noneFits, apply, tried: () => tried, solves: () => ({ ...solves }) };
}

// ---- the two searches ----

/**
 * Stage 3, with few designs: every design, ranked by mass (or cost), the first that meets the limits taken.
 *
 * What it skips, and why that loses nothing:
 * - Every design after the first that meets the limits. They are taken in order of mass, so none after it is
 *   lighter: the first that passes is the lightest that does. Designs of one mass keep the order they were listed in
 *   (the first group's choices slowest), and the first of them that passes is taken.
 * - The later stages of a design that an earlier stage fails (the quick look: statics, then buckling, then the
 *   modes). A limit broken in one stage is broken whatever the later stages say, so a design so cut short never
 *   passes.
 * - Where none passes, the designs that cannot come nearer than the nearest found. A quick look's worst figure is
 *   never more than the whole design's (the later stages only add checks), so the designs are taken in order of their
 *   quick look's worst, and the walk stops at the first whose quick worst is no nearer than the best whole design's.
 * - Designs whose choices do not go together (fits): never solved, and never chosen.
 * @param {SizingRequest} req @param {SizingDesigns} d @returns {SizingFound}
 */
export function searchEvery(req, d) {
  const sizes = req.groups.map((g) => g.list.length);
  const all = [];
  const walk = (k, p) => {
    if (k === sizes.length) {
      all.push(p);
      return;
    }
    for (let i = 0; i < sizes[k]; i++) walk(k + 1, [...p, i]);
  };
  walk(0, []);
  all.sort((p, q) => d.measure(p) - d.measure(q));
  const near = [];
  for (const p of all) {
    if (!d.fitting(p)) continue;
    const r = d.evaluate(p, true);
    if (r.ok && d.evaluate(p).ok) return { pick: p, ok: true };
    near.push({ p, low: worstOf(r.checks)?.ratio ?? 0 });
  }
  if (!near.length) d.noneFits(all[0]);
  // nothing meets the limits: the nearest by every limit's figure, not by the quick look that stops at the first
  // stage that breaks one
  let best = null;
  for (const c of near.sort((a, b) => a.low - b.low)) {
    if (best && c.low >= best.w.ratio) break;
    const w = worstOf(d.evaluate(c.p).checks);
    if (!best || (w && w.ratio < best.w.ratio)) best = { p: c.p, w };
  }
  return { pick: best.p, ok: false };
}

// the lightest design that fits, from q up: each group at its choice in q or a heavier one, group keep kept as it is
// (-1: none kept), found lightest first over the designs from q (each group's list is in order of weight); null where
// none is found in a few thousand
function repair(d, sizes, q, keep) {
  if (d.fitting(q)) return q;
  const seen = new Set([q.join(',')]),
    open = [{ t: q, w: d.measure(q) }];
  for (let n = 0; open.length && n < 4000; n++) {
    let i = 0;
    for (let k = 1; k < open.length; k++) if (open[k].w < open[i].w) i = k;
    const { t } = open.splice(i, 1)[0];
    if (d.fitting(t)) return t;
    sizes.forEach((size, k) => {
      if (k === keep || t[k] + 1 >= size) return;
      const u = [...t];
      u[k]++;
      const key = u.join(',');
      if (!seen.has(key)) {
        seen.add(key);
        open.push({ t: u, w: d.measure(u) });
      }
    });
  }
  return null;
}

// One step up from p: of each group's heavier choices that help, the one that helps most for its mass; null where
// none helps. A group's heavier choices are tried lightest first, and the search stops at the first that helps (and
// those of the same weight, a section turned): a choice heavier but weaker this way (a 30 x 30 after a 20 x 40 on
// edge, a 20 x 60 lying flat) is passed over, and so are the heavier choices past the first that helps. A choice
// helps where it lowers the worst figure; where two groups tie for the worst, neither can alone, so a step that
// leaves the worst as it was and lowers how far past the limits the design is in all helps too (less)
function stepUp(req, d, sizes, p) {
  const r = d.evaluate(p),
    w = worstOf(r.checks)?.ratio ?? 0,
    e = excess(r.checks);
  let step = null;
  req.groups.forEach((g, k) => {
    let found = null;
    for (let j = p[k] + 1; j < sizes[k]; j++) {
      if (found != null && g.price(g.list[j]) > found * (1 + 1e-9)) break;
      let q = [...p];
      q[k] = j;
      // (a choice that does not go with the others' takes them along: the others made to fit it)
      if (!d.fitting(q)) q = repair(d, sizes, q, k);
      if (!q) continue;
      const rq = d.evaluate(q),
        wq = worstOf(rq.checks)?.ratio ?? 0,
        eq = excess(rq.checks),
        dm = Math.max(d.measure(q) - d.measure(p), 1e-12);
      const better =
        wq < w * (1 - 1e-9)
          ? (w - wq) / dm
          : wq <= w * (1 + 1e-9) && eq < e * (1 - 1e-9)
            ? (1e-9 * (e - eq)) / dm
            : null;
      if (better != null) {
        found ??= g.price(g.list[j]);
        if (!step || better > step.gain) step = { q, gain: better };
      }
    }
  });
  return step?.q ?? null;
}

// From a design that meets the limits, each group down as far as the limits allow, the heaviest group first, until
// nothing moves: a group takes the lightest of its lighter choices that still meets them (the others made to fit it)
function stepDown(req, d, sizes, p) {
  const { groups } = req;
  for (let moved = true; moved;) {
    moved = false;
    const order = groups
      .map((g, k) => k)
      .sort((a, b) => groups[b].price(groups[b].list[p[b]]) - groups[a].price(groups[a].list[p[a]]));
    for (const k of order)
      for (let i = 0; i < p[k]; i++) {
        let q = [...p];
        q[k] = i;
        if (!d.fitting(q)) q = repair(d, sizes, q, k);
        if (q && d.measure(q) < d.measure(p) * (1 - 1e-12) && d.evaluate(q).ok) {
          p = q;
          moved = true;
          break;
        }
      }
  }
  return p;
}

/**
 * Stage 3, with many designs: by steps, from the lightest design that fits. Each step takes one group up (stepUp)
 * until the limits are met or nothing helps; then each group comes down as far as the limits allow (stepDown). It
 * comes near the lightest, but is not proven to find it: a step passes over a group's heavier choices past the first
 * that helps, and a lighter design reached only by moving two groups at once is not seen. Where the steps end short
 * of the limits, that design is the nearest.
 * @param {SizingRequest} req @param {SizingDesigns} d @returns {SizingFound}
 */
export function searchSteps(req, d) {
  const sizes = req.groups.map((g) => g.list.length);
  let p = req.groups.map(() => 0);
  // a start that fits, from the lightest
  if (!d.fitting(p)) p = repair(d, sizes, p, -1) ?? d.noneFits(p);
  for (let n = 0; n < 100 * req.groups.length; n++) {
    if (d.evaluate(p).ok) break;
    const q = stepUp(req, d, sizes, p);
    if (!q) break;
    p = q;
  }
  if (!d.evaluate(p).ok) return { pick: p, ok: false };
  return { pick: stepDown(req, d, sizes, p), ok: true };
}

// ---- the explanation ----

// what set one group's choice: the limit its next lighter choice breaks (or the fit it does not make), and the margin
function governing(req, d, final, pick, k) {
  const g = req.groups[k];
  // the next lighter choice: the heaviest that weighs less (one of the same weight, a section turned, is no lighter)
  const c = g.list[pick[k]],
    at = g.list.findLastIndex((x) => g.price(x) < g.price(c) * (1 - 1e-9)),
    lighter = at >= 0 ? g.list[at] : null;
  let governs = null,
    margin = null;
  if (lighter && !d.fitting(Object.assign([...pick], { [k]: at }))) {
    // the lighter choice does not go with the others: that, not a limit, set this group
    const m = d.misfits(Object.assign([...pick], { [k]: at }))[0];
    governs = { limit: 'fit', where: m.where, why: m.why, lighter: lighter.name, broken: null };
  } else if (lighter) {
    const q = [...pick];
    q[k] = at;
    const w = worstOf(d.evaluate(q).checks.filter((x) => x.ratio > 1));
    if (w) {
      const now = final.checks.find((x) => x.limit === w.limit && x.where === w.where);
      governs = { ...(now ?? w), lighter: lighter.name, broken: w.ratio };
      margin = now ? 1 / now.ratio : null;
    }
  }
  // no lighter choice: the margin is the group's own checks', its members' and the nodes its members run between
  const mine = new Set(g.idx.flatMap((i) => [String(req.els[i].a), String(req.els[i].b)]));
  if (margin == null) {
    const own = final.checks.filter(
        (x) =>
          g.members.some((m) => x.where === String(m) || x.where === `${m} (Euler)`) ||
          (x.limit === 'deflection' && mine.has(x.where)),
      ),
      w = worstOf(own.length ? own : final.checks);
    margin = w ? 1 / w.ratio : null;
  }
  return { lighter, governs, margin };
}

/**
 * Stage 4: the result sizing() gives (frame.mjs says what each part of it means), for the design a search found.
 * @param {SizingRequest} req @param {SizingDesigns} d @param {SizingFound} found
 * @returns {ReturnType<typeof import('./frame.mjs').sizing>}
 */
export function explainSizing(req, d, { pick, ok }) {
  const final = d.evaluate(pick);
  const groups = req.groups.map((g, k) => {
    const c = g.list[pick[k]],
      { lighter, governs, margin } = governing(req, d, final, pick, k);
    return {
      name: g.name,
      members: g.members,
      choice: c.name,
      length: g.length,
      mass: g.price(c, 'mass'),
      cost: g.price(c, 'cost'),
      lighter: lighter?.name ?? null,
      governs,
      margin,
    };
  });
  return {
    ok,
    by: req.by,
    search: req.search,
    tried: d.tried(),
    solves: d.solves(),
    total: d.measure(pick),
    groups,
    checks: final.checks,
    unchecked: final.unchecked,
    worst: worstOf(final.checks),
    model: final.model ?? d.apply(req.base, pick),
  };
}
