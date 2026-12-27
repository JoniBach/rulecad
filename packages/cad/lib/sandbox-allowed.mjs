// What a sandboxed design may import by name: the one list (issue #511). The import hook (sandbox-hooks.mjs) refuses
// every other name, the sandbox may read these packages' folders (sandbox.mjs), a kept build is keyed by their code
// (design.mjs), and the documents give the list as it is here (test/sandbox-docs.test.mjs holds them to it).
//
// The rule: a design may import JSCAD, and the modules of the kit's own packages that load with none of Node's own
// modules anywhere in what they import, themselves or through another package, but for those left out below for a
// reason of their own (LEFT_OUT: rules, smooth and model-link whole, and a few modules of cad and pcb). A module on the
// list can make shapes and work sums out, and nothing else: it hands a design no file, no program, no thread and no
// network. A package from outside the kit is not allowed, and no setting allows one: a workspace that needs one turns
// the sandbox off for itself (cad trust), which is the same decision said plainly.
//
// The list is not kept by hand alone. test/sandbox-docs.test.mjs walks what each name below imports, and fails when
// any of it reaches one of Node's own modules, an import made as it runs (import()), the network, or a package from
// outside the kit, but for what that test writes down file by file with its reason; and it fails when a module of the
// kit that passes that walk is neither listed here nor left out below with its reason. So a new package, or a new
// subpath of one, is a decision made here, in words.
//
// This module imports nothing, so it loads wherever cad does (a page too).

/**
 * The packages a design may import, each with the names it may be imported by: '.' is the package's own name and
 * './frame' is '<name>/frame', as the package's exports give them. null: any file of the package, by its path in it
 * (JSCAD, which has no list of exports).
 * @type {Readonly<Record<string, readonly string[] | null>>}
 */
export const MAY_IMPORT = Object.freeze({
  '@jscad/modeling': null,
  '@rulecad/shapes': Object.freeze(['.', './codes']),
  '@rulecad/flexures': Object.freeze(['.', './bistables', './pivots', './lattices', './inputs', './codes']),
  '@rulecad/gears': Object.freeze(['.', './diagram', './codes']),
  '@rulecad/motors': Object.freeze(['.', './diagram', './codes']),
  '@rulecad/frames': Object.freeze(['.', './check', './guides', './panels', './joints', './codes']),
  '@rulecad/fixings': Object.freeze(['.', './internal', './check', './codes']),
  '@rulecad/fea': Object.freeze(['.', './frame', './layout', './geom', './codes']),
  '@rulecad/topopt': Object.freeze(['.', './codes']),
  '@rulecad/robots': Object.freeze(['.', './codes']),
  '@rulecad/printcheck': Object.freeze(['.', './codes']),
  '@rulecad/fit': Object.freeze(['.', './codes']),
  '@rulecad/variables': Object.freeze(['.', './codes']),
  '@rulecad/keyboard-layout': Object.freeze(['.', './codes']),
  '@rulecad/versions': Object.freeze(['.', './codes']),
});

/** The packages a design may import, by name, in the order the documents give them. @type {readonly string[]} */
export const ALLOWED = Object.freeze(Object.keys(MAY_IMPORT));

/**
 * The kit's own packages among them: those a design is handed only named modules of. A kept build is keyed by the
 * code of each (design.mjs buildInputs).
 * @type {readonly string[]}
 */
export const KIT_ALLOWED = Object.freeze(ALLOWED.filter((name) => MAY_IMPORT[name]));

/**
 * The names a design may import a package by ('@rulecad/fea', '@rulecad/fea/frame', ...), or null for a package any
 * file of which may be imported, and for a package that is not allowed at all.
 * @param {string} name a package's name
 * @returns {string[] | null}
 */
export const namesOf = (name) =>
  MAY_IMPORT[name]?.map((entry) => (entry === '.' ? name : `${name}/${entry.slice(2)}`)) ?? null;

/**
 * The kit's packages, and modules of an allowed package, that a design may not import, each with the reason in words:
 * the import hook gives it when it refuses the name. A module that needs one of Node's own modules is not listed
 * (@rulecad/fea/threads): the guard works that out from the code, and when one stops needing Node it fails until the
 * module is allowed above or given its reason here. A package left out whole is left out with every module of it,
 * those that would pass the guard's walk too (the lists of codes of cad, pcb and model-link, cad's ./errors,
 * model-link's ./matrix, and smooth): the guard names them, so each is seen to be a decision and not an oversight.
 * @type {Readonly<Record<string, string>>}
 */
export const LEFT_OUT = Object.freeze({
  '@rulecad/cad':
    'it is the tool that runs the design, and its modules read and write files and start programs: a design is handed what it needs of it as v',
  '@rulecad/pcb':
    'the board engine reads files, and a board design is handed it as v.pcb: no design imports it, or the list of its codes, by name',
  '@rulecad/rules':
    'its one export names every file in the package, so it has no fixed list of modules to hold, and a kept build is keyed only by the sets the helpers read: a design is given its values as v',
  '@rulecad/smooth':
    'cad does not depend on it (only the board engine does), so there is no copy of it that is the tool to hand a design',
  '@rulecad/model-link':
    'it makes and reads links to models, and can ask the network for one, which no design may reach: a design makes shapes, not links to them',
  '@rulecad/viewer': 'it is a web page, with no module to import',
  'create-rulecad': 'it is the command that makes a workspace, and writes files',
  '@rulecad/fea/worker': 'it starts a Web Worker, a thread of its own, and a design gets no threads',
  '@rulecad/fit/worker': 'it starts a Web Worker, a thread of its own, and a design gets no threads',
  '@rulecad/printcheck/worker': 'it starts a Web Worker, a thread of its own, and a design gets no threads',
  '@rulecad/topopt/worker': 'it starts a Web Worker, a thread of its own, and a design gets no threads',
});

/**
 * Why a name is left out, as a note for a refusal: ' (<what> is left out: <why>)', or '' for a name with no reason
 * written (a package from outside the kit, a module that is not there).
 * @param {string} spec the name a design tried to import
 * @returns {string}
 */
export function leftOut(spec) {
  // (the module's own reason before its package's)
  const key = Object.keys(LEFT_OUT)
    .filter((k) => spec === k || spec.startsWith(`${k}/`))
    .sort((a, b) => b.length - a.length)[0];
  return key ? ` (${key} is left out: ${LEFT_OUT[key]})` : '';
}
