// The kinds of item an assembly holds, in one table: the field that names each kind, how what it names is built, and
// the fields of what is built that the assembly's object list and item list carry on. Adding a kind is an entry here
// (and its tests): buildAssembly (lib/assembly.mjs) reads its kinds, its refusal and its copies from this table.
import { motorBuilt } from './motors.mjs';
import { boughtBuilt, boughtSets } from './bought.mjs';
import { beamBuilt, framesContext } from './beams.mjs';
import { fittingBuilt, plasticOf } from './fittings.mjs';
import { panelBuilt } from './panels.mjs';
import { guideBuilt } from './guides.mjs';

/**
 * How one kind of item is built. key(it): what it is cached by before it is built, where building it twice would cost
 * (a motor, a bought part); else build gives what is cached by its own key. A kind without build (object, assembly)
 * is built by buildAssembly itself, from the object's or the assembly's file with the item's values and the pose's.
 * guided: an item of this kind marked _guide is a guide's own part, drawn by the guide (GUIDE_ITEM), not by build.
 * @typedef {{ key?: (it: any) => string, build?: (it: any, cx: { num: Function, project: string,
 *   printer: import('./printer.mjs').ProjectPrinter }) => any, guided?: boolean }} ItemKind
 *   printer: the project's, which a printed beam's checks read
 */
/**
 * The kinds, by the field that names each, in the order the refusal names them: an item gives exactly one.
 * @type {Record<string, ItemKind>}
 */
export const ITEMS = {
  object: {},
  assembly: {},
  motor: {
    key: (it) => JSON.stringify(['motor', it.id, it.motor]),
    build: (it, { num }) => motorBuilt(it.motor, num, it.id),
  },
  bought: {
    guided: true, // (a guide's rail, carriages, wheels, screw and nut are bought parts it draws itself)
    key: (it) => JSON.stringify(['bought', it.id, it.bought, it.variant, it.set]),
    build: (it, { num }) =>
      boughtSets().get(it.bought) === 'motor'
        ? motorBuilt({ model: it.bought }, num, it.id)
        : boughtBuilt(it.bought, it, num, it.id),
  },
  // (lib/beams.mjs; a printed one is held to the project's printer)
  beam: {
    build: (it, { num, printer }) =>
      beamBuilt(it, num, it.id, it.beam?.printed ? { ...framesContext(), printer: printer.whole() } : undefined),
  },
  fitting: { build: (it, { project }) => fittingBuilt(it, it.id, framesContext(), plasticOf(project)) }, // (lib/fittings.mjs)
  panel: { build: (it) => panelBuilt(it, it.id) }, // (lib/panels.mjs)
};
/**
 * A guide's own parts (lib/guides.mjs: its rail, carriages, wheels, screw and nut), items marked _guide that also name
 * a kind (bought): built as the guide draws them, not as that kind.
 * @type {ItemKind}
 */
export const GUIDE_ITEM = { build: (it) => guideBuilt(it, it.id) };

/**
 * The fields of what a kind builds that its entry in the assembly's object list carries, each where it is set:
 * what it was made with (set, variant) and what it is (a bought part, a motor, a beam, a fitting or a panel).
 */
export const OBJECT_CARRIES = ['set', 'variant', 'bought', 'motor', 'beam', 'fitting', 'panel'];
/** The fields of what a kind builds that its entry in the assembly's item list carries, each where it is set. */
export const ITEM_CARRIES = ['beam'];

/** Each field of `from` named in `fields` that is set (not empty, zero or false), as an object @param {any} from @param {string[]} fields @returns {Record<string, any>} */
export const carried = (from, fields) => Object.fromEntries(fields.filter((k) => from[k]).map((k) => [k, from[k]]));

/**
 * The kinds an item names (the fields of ITEMS it gives), in the table's order: exactly one makes an item.
 * @param {any} it @returns {string[]}
 */
export const kindsOf = (it) => Object.keys(ITEMS).filter((k) => it[k]);

/** The refusal for an item that names no kind or more than one @param {string} id @returns {string} */
export function oneKind(id) {
  const names = Object.keys(ITEMS).map((k) => `"${k}"`);
  return `item ${id}: give one of ${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
}

/**
 * How an item is built: its kind's entry; a guide's part (marked _guide) as the guide draws it where its kind is
 * guided or has no builder of its own. A motor, beam, fitting or panel is built as its kind says even when it carries
 * _guide (a field an assembly file may hold, though its form does not list it), as it always was. Null for an object
 * or an assembly, which buildAssembly builds from their files.
 * @param {any} it @returns {ItemKind | null}
 */
export function builderOf(it) {
  const [kind] = kindsOf(it);
  const own = ITEMS[kind]?.build ? ITEMS[kind] : null;
  if (it._guide && (!own || own.guided)) return GUIDE_ITEM;
  return own;
}
