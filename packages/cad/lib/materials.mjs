// What a part is made of, by the one rule everything in the kit reads (issue #995): the part's own material where it
// names one (an object's "material", a printed beam's, a printed fitting's plastic), else the project's (project.json's
// "material"), else PLA. What judges a part, weighs it, times it, prices it or packs it on a plate asks partMaterials
// here, so no two of them can take one part for two materials; the screw check (@rulecad/fixings/check materialOf) and
// a design's own fixings (design.mjs fixingsContext) follow the same rule and read a name the same way.
//
// A name is read as @rulecad/fixings reads it (util.mjs readMaterialName): the whole of it, then its words, as one of
// the kit's or the workspace's rule sets, or as a class (plastic, aluminium, steel). Where no figure is known for it,
// the one taken in its place is said (`assumed`), never passed off as the material's own. "plastic" alone names no
// plastic, so a part that says it is made of the project's, and a project that says it prints PLA.
import { readMaterialName, materialClass, classOfModulus } from '@rulecad/fixings/internal';
import path from '#path';
import { STANDS_FOR, alloyWanted } from './fixings.mjs';
import { peekRuleSet } from './rules.mjs';
import { paths } from './workspace.mjs';
import { readJson } from './host.mjs';

/** g/cm³ taken for a plastic whose rule set gives no density, or a name nobody can read: between PLA's and PETG's. */
export const ASSUMED_DENSITY = 1.25;

const setOf = (name) => {
  try {
    const set = peekRuleSet(name);
    return typeof set?.rules?.modulus?.value === 'number' ? set : null;
  } catch {
    return null; // (no such set, or no plain name)
  }
};
const readOne = (name) => {
  const set = setOf(name);
  if (set) return { name, cls: classOfModulus(set.rules.modulus.value) };
  try {
    return materialClass('material', name);
  } catch {
    return null;
  }
};

/**
 * @typedef {object} PartMaterial
 * @property {string} name the rule set read ('petg'), or the class ('aluminium'), or the name as written in lower case
 *   where nothing in it is known
 * @property {string} cls plastic, aluminium or steel (a name nobody can read is taken for a plastic)
 * @property {boolean} known whether the name was read
 * @property {boolean} partly whether something in the name was not ('PETG-CF' is read as petg)
 * @property {boolean} printed whether a part of it is a print: a plastic. A metal part is made some other way
 * @property {number} density g/cm³
 * @property {string} [assumed] what was taken in place of a density of its own, in words
 * @property {object} [cost] its set's price a kilogram
 * @property {Record<string, number>} figures its set's figures by name (strength, modulus, poisson, softening, ...); a
 *   metal named by its class has stiffness and density alone; a name nobody can read has none
 */

/** What a material's name, as written, is read as. @param {string | null | undefined} said @returns {PartMaterial} */
export function readMaterial(said) {
  const text = String(said ?? '').trim() || 'pla',
    got = readMaterialName(text, readOne),
    name = got?.name ?? text.toLowerCase(),
    cls = got?.cls ?? 'plastic',
    stand = got && !got.set ? STANDS_FOR[cls] : null,
    rules = (got?.set ? setOf(name) : stand ? setOf(stand) : null)?.rules ?? {},
    figures = Object.fromEntries(
      Object.entries(rules)
        .map(([k, r]) => [k, r?.value])
        .filter(([k, v]) => typeof v === 'number' && (!stand || ['density', 'modulus', 'poisson'].includes(k))),
    ),
    own = figures.density > 0,
    density = own ? figures.density : ASSUMED_DENSITY;
  return {
    name,
    cls,
    known: !!got,
    partly: !!got?.partly,
    printed: cls === 'plastic',
    density,
    ...(stand && own
      ? { assumed: `${name} names no alloy: ${stand}'s ${density} g/cm³ assumed` }
      : own
        ? {}
        : { assumed: `no density known for ${name}: ${density} g/cm³ assumed` }),
    ...(rules.cost && got?.set ? { cost: rules.cost } : {}),
    figures,
  };
}

/** Whether a name says only that a thing is of plastic, not which. @param {PartMaterial} m */
export const anyPlastic = (m) => m.known && m.name === 'plastic' && !(m.figures.modulus > 0);
/** Whether it says only that it is of a metal, not which alloy: no strength is known for it. @param {PartMaterial} m */
export const anyMetal = (m) => m.known && !m.printed && !(m.figures.strength > 0);
// A project's own material, as written: PLA where it names none
const projectReads = (said) => {
  const m = readMaterial(said);
  return anyPlastic(m) ? readMaterial(null) : m;
};

/**
 * The material a project names (project.json's "material"), PLA where it names none.
 * @param {string} project @returns {PartMaterial}
 */
export function projectMaterial(project) {
  let said = null;
  try {
    said = readJson(path.join(paths.project(project), 'project.json')).material;
  } catch {
    // (no project.json to read: PLA)
  }
  return projectReads(typeof said === 'string' ? said : null);
}

/**
 * The material a placed thing names for itself, as written, or null where it names none: a printed beam's, a printed
 * fitting's plastic, else its object's json's.
 * @param {object} o one of a built assembly's objects @returns {string | null}
 */
export function ownMaterial(o) {
  const nameOf = (m) => (typeof m === 'string' ? m : (m?.name ?? null)),
    said = o?.beam ? o.beam.material : o?.fitting?.material ? o.fitting.material : o?.built?.object?.material,
    text = nameOf(said);
  return typeof text === 'string' && text.trim() ? text.trim() : null;
}

/**
 * Each part's material in a built assembly, by the rule: its own where it names one, else the project's ("plastic" alone
 * names none).
 * @param {object} s a built assembly
 * @param {PartMaterial | string} [project] the project's (projectMaterial, read from s.project unless given)
 * @returns {((id: string) => PartMaterial) & { project: PartMaterial }} by a placed thing's id (a part's leaf, or its
 *   item); project: the project's own
 */
export function partMaterials(s, project) {
  const read = new Map(),
    whole = typeof project === 'object' && project ? project : null,
    own = whole ?? (project ? projectReads(project) : projectMaterial(s.project)),
    by = new Map((s.objects ?? []).map((o) => [o.id, o]));
  const of = (id) => {
    const said = ownMaterial(by.get(id));
    if (!said) return own;
    if (!read.has(said)) {
      const m = readMaterial(said);
      read.set(said, anyPlastic(m) ? own : m);
    }
    return read.get(said);
  };
  return Object.assign(of, { project: own });
}

/** The densities assumed among some materials, each said once, in words. @param {PartMaterial[]} list @returns {string[]} */
export const assumedAmong = (list) => [...new Set(list.map((m) => m.assumed).filter(Boolean))];

/**
 * @typedef {{ name: string, strength: number, strength_z?: number, modulus: number, poisson?: number,
 *   softening?: number }} JudgedIn
 */
/**
 * What some drawn parts are judged in, taken as one body: the figures of the weakest of the materials they are made of.
 * A name nobody can read, or a plastic whose set gives no strength, is judged as the project's plastic, as the screw
 * check judges it, and a project's own that has no strength as PLA (or as `otherwise`). A metal named only by its class
 * has no strength anybody can say, so where no part has one, figures is null and `unknown` says so in words.
 * @param {{ leaf?: string, item?: string }[]} parts @param {ReturnType<typeof partMaterials>} materials
 * @param {JudgedIn} [otherwise] the figures taken where neither the part's material nor the project's gives any
 * @returns {{ figures: JudgedIn | null, unknown: string | null }}
 */
export function judgedIn(parts, materials, otherwise) {
  const all = [...new Set(parts.map((p) => materials(p.leaf ?? p.item)))],
    has = (m) => m.figures.strength > 0 && m.figures.modulus > 0,
    figuresOf = (m) => {
      if (has(m)) return { name: m.name, ...m.figures };
      if (!m.printed) return null; // (a metal of no alloy named)
      return has(materials.project)
        ? { name: materials.project.name, ...materials.project.figures }
        : (otherwise ?? { name: 'pla', ...readMaterial('pla').figures });
    },
    known = /** @type {any[]} */ (all.map(figuresOf).filter(Boolean)).sort((a, b) => a.strength - b.strength);
  return {
    figures: known[0] ?? null,
    unknown: known.length ? null : alloyWanted(all.map((m) => m.name)),
  };
}
