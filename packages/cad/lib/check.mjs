// What cad check finds, as a library (@rulecad/cad/check): the one place an object's findings and an assembly's are put
// together, for the cad command and for any other program that wants them (a web front end, an agent's tool) without
// running the command and reading what it printed. Before issue #498 the command composed them itself, three times
// over (an object's check, a board's and a release's), and the copies had drifted: a board's check left out the
// warnings for variables with no rule.
//   checkObject(d, b, options)    an object's findings, a board's included: { about, findings }
//   checkAssembly(s, options)     an assembly's: { about, findings }
// Each finding is in the kit's one shape (finding-type.mjs). Nothing here prints: the command prints what these give.
// Files are read through the host (lib/host.mjs), as the rest of the core reads them; the analyses write their
// reports next to the previews, as cad check always has, and name them in their findings.
import path from '#path';
import { check as printCheck } from '@rulecad/printcheck';
import { host, readJson } from './host.mjs';
import { wsRoot, withWorkspace, paths, ruleSetOf } from './workspace.mjs';
import { fmt, evaluate, isName } from './rules.mjs';
import { isPlainName, plainName } from './names.mjs';
import { printer, boardChecks } from './design.mjs';
import { printFindings } from './print-cache.mjs';
import { estimatesFinding } from './estimates.mjs';
import { schemaFindings, ruleSetSchemaFindings } from './schema.mjs';
import { rawNumbers, rawFindings } from './raw-numbers.mjs';
import { problemFile } from './optimise.mjs';
import { checkAssembly as assemblyChecks, sweep } from './assembly.mjs';
import { analyses } from './analyses.mjs';
import { nearFindings, printerRules, tooNear } from './plate-near.mjs';
import { readMaterial, projectMaterial, anyPlastic } from './materials.mjs';
import { MATERIALS, MATERIAL_CLASSES } from '@rulecad/fixings';

/** @typedef {import('../finding-type.mjs').Finding} Finding */

const own = (f) => path.relative(wsRoot(), f);

/**
 * Values set for a run (`--set name=value,…`) as they read in the names of files and in a title: `-name=value` each,
 * nothing in it that could name another folder.
 * @param {Record<string, string | undefined>} set
 * @returns {string}
 */
export const setSuffix = (set) =>
  Object.entries(set)
    .map(([k, v]) => `-${k}=${v}`)
    .join('')
    .replace(/[^\w.=+-]/g, '_');

/**
 * Every measurement says why it is what it is, and every object its name: a variable with a value and no rule (or an
 * object with no name) is a warning, not a failure, so an older design still builds.
 * @param {{ variables?: Record<string, any>, name?: string }} object the object's JSON, as built
 * @param {string} file the object's file, from the workspace
 * @returns {Finding[]}
 */
export function unruled(object, file) {
  const out = [],
    none = Object.entries(object.variables || {})
      .filter(([, v]) => v && v.value !== undefined && !v.type && !v.rule)
      .map(([n]) => n);
  if (none.length)
    out.push({
      level: 'warn',
      text: `${none.length === 1 ? 'a variable has' : `${none.length} variables have`} no rule saying why ${none.length === 1 ? 'it is' : 'they are'} what ${none.length === 1 ? 'it is' : 'they are'}: ${none.slice(0, 6).join(', ')}${none.length > 6 ? ', …' : ''}`,
      code: 'var.no-rule',
      refs: { file, variables: none },
    });
  if (!object.name)
    out.push({
      level: 'warn',
      text: 'the object has no "name": give it the file\'s name, so links and releases say what it is',
      code: 'object.no-name',
      refs: { file },
    });
  return out;
}

// Whether a variable's value is a number typed in: written as one (5), or as a sum of numbers alone ("1 / 3",
// "max(3, 4)"), which names no rule and no other variable, so writing a number as a sum does not hide it
function typedNumber(v) {
  if (typeof v?.value === 'number') return true;
  if (typeof v?.value !== 'string' || isName(v)) return false; // (a choice, text or a layout: not a number at all)
  try {
    evaluate(v.value, (name) => {
      throw new Error(`reads ${name}`);
    });
    return true;
  } catch {
    return false; // (it reads a name, or is no sum at all, which the build refuses in its own words)
  }
}

/**
 * How many of an object's variables are bare numbers: a number typed into the design (a sum of numbers alone too), with
 * a sentence beside it at most, rather than an expression on a rule set or on other variables. A number with a source
 * of its own is not bare.
 * It is a note (info), never a fault: some figures are one design's own. It says how much of a design is worked out
 * from figures that say where they come from (issue #544).
 * @param {{ variables?: Record<string, any> }} object the object's JSON, as written
 * @returns {Finding[]} one finding, `vars.literal`, its values { literal, total }; none for an object with no variables
 */
export function literalShare(object) {
  const variables = object?.variables && typeof object.variables === 'object' ? Object.values(object.variables) : [],
    total = variables.length,
    literal = variables.filter((v) => typedNumber(v) && !v.source).length;
  if (!total) return [];
  const count = `${literal} of ${total} variable${total === 1 ? '' : 's'} ${literal === 1 || total === 1 ? 'is a bare number' : 'are bare numbers'}`;
  return [
    {
      level: 'info',
      text: literal
        ? `${count}, not worked out from a rule set or another variable: a figure two designs share belongs in a rule set (rules/<set>.json), with its kind and source`
        : count,
      code: 'vars.literal',
      values: { literal, total },
    },
  ];
}

/**
 * A project's own file read against the project's schema, whole, as cad set <project> holds it (issue #999): a
 * misspelt "materal" or "printr" was passed over, and every part judged for the default plastic or printer with
 * nothing said. Nothing where the project has no file. One that isn't JSON at all is refused by its name as the check
 * reads the project's printer and material.
 * @param {string} dir the project's folder
 * @returns {Finding[]}
 */
function projectFindings(dir) {
  const file = path.join(dir, 'project.json');
  let json;
  try {
    if (!host.exists(file)) return [];
    json = readJson(file);
  } catch {
    return []; // (said by what reads its printer and material: see above)
  }
  return schemaFindings(json, 'project', own(file)).map((x) => ({ ...x, text: projectFault(x, json, own(file)) }));
}
// A fault of a project's file, in words: a printer whose name could lead elsewhere as the build refuses it (names.mjs),
// and a key the schema does not list, which may be misspelt or kept on purpose, with where a note of one's own can go
function projectFault(x, json, file) {
  if (x.refs.path === 'printer' && typeof json.printer === 'string')
    try {
      plainName(json.printer, '"printer" field', file);
    } catch (e) {
      return e.message;
    }
  return / not allowed here \(/.test(x.text)
    ? `${x.text}. If it is your own, cad reads nothing from it: take it out, keeping words in "description" or in a file of your own beside project.json`
    : x.text;
}

/**
 * The files a check of an object reads against their schemas: the object's JSON, its project's own file, the
 * workspace's own rule sets it uses (for "printer", the project's printer's) and the problems it reads. `rules: false`
 * leaves the rule sets out, for the check made before the build.
 * @param {{ project: string, json: string, dir?: string, tree?: string }} d the object, as lib/design.mjs locate
 *   gives it (`dir`: its project's folder; `tree`: for a release, the folder its files were read out into)
 * @param {any} object its JSON, as written
 * @param {{ rules?: boolean }} [options]
 * @returns {Finding[]}
 */
export function fileFindings(d, object, { rules = true } = {}) {
  const names = (list) => (Array.isArray(list) ? list : []),
    setOf = (u) => {
      try {
        return ruleSetOf(u, d.project);
      } catch {
        return null; // (a printer that can't be named: the build says why)
      }
    },
    ruleFiles = rules
      ? names(object.uses)
          .filter((u) => typeof u === 'string' && !u.includes('/'))
          .map(setOf)
          .filter(Boolean)
          .map((u) => path.join(wsRoot(), 'rules', `${u}.json`))
          .filter((f) => host.exists(f))
      : [];
  const problemFiles = [
    ...new Set(
      [
        ...Object.values(object.variables && typeof object.variables === 'object' ? object.variables : {})
          .filter((v) => v?.type === 'problem')
          .flatMap((v) => v.choice || [v.value]),
        ...names(object.analysis).map((a) => a?.problem),
      ]
        .filter((n) => isPlainName(String(n).split(':')[0]))
        .map((n) => problemFile(d.project, String(n).split(':')[0])),
    ),
  ].filter((f) => host.exists(f));
  return [
    ...schemaFindings(object, 'object', own(d.json)),
    // (a release's project as it was, as the build reads it: lib/design.mjs)
    ...projectFindings(d.tree ? path.join(d.tree, 'projects', d.project) : (d.dir ?? paths.project(d.project))),
    ...ruleFiles.flatMap((f) => ruleSetSchemaFindings(readJson(f), own(f))),
    ...problemFiles.flatMap((f) => schemaFindings(readJson(f), 'problem', own(f))),
  ];
}

/**
 * An object's print checks: printcheck's (kept by the build and the printer, lib/print-cache.mjs: `how.cached` says
 * whether they were), and for parts printed in place, theirs (lib/inplace.mjs, run every time).
 * @param {any} b the built object
 * @param {any} d the object, as lib/design.mjs locate gives it
 * @param {{ cached?: boolean }} [how] given `cached`: whether printcheck's findings were kept from an earlier check
 * @returns {Promise<Finding[]>}
 */
export async function printChecks(b, d, how = {}) {
  const pr = printer(b, d),
    { findings: kept, cached } = printFindings(b, pr),
    sliced = kept.map(openFails);
  how.cached = cached;
  return b.object.printInPlace
    ? [...sliced, ...(await (await import('./inplace.mjs')).inPlaceChecks(b, pr, sliced))]
    : sliced;
}
/**
 * printcheck's finding of a surface with holes in it (print.closed, a warning there, with the count of edges that have
 * nothing on their other side) as cad check gives it: a failure, saying what to do (issue #526). A slicer may patch
 * small holes, but it guesses at the shape to do so, so a part that is not closed is not ready to print. Faces turned
 * inside out with no holes, and every other finding, are left as printcheck gives them.
 * @param {Finding} x
 * @returns {Finding}
 */
export function openFails(x) {
  if (x.code !== 'print.closed' || x.level !== 'warn' || !(x.values?.gaps > 0)) return x;
  return {
    ...x,
    level: 'fail',
    text: `${x.text}. cad check fails a surface that is not closed: a slicer would have to guess where the holes' faces go. Make each edge meet another face (a polyhedron needs every face listed; a union of solids that only touch needs them to overlap a little)`,
  };
}

// object.material: what an object's own material was read as, where that is not plain (issue #995). A name nobody can
// read is judged and drawn for in the project's plastic, and weighed at a density assumed, so it is warned of; a name
// read in part, "plastic" alone, and a metal, whose part the kit still draws and checks as a print, are said
function materialSays(project, named) {
  const said = typeof named === 'string' ? named.trim() : '',
    stands = projectMaterial(project),
    mat = said ? readMaterial(said) : stands,
    its = `its "material" is "${said}"`,
    note = (text) => ({ level: 'info', code: 'object.material', text, refs: { material: mat.name } });
  if (!said && mat.printed) return [];
  if (anyPlastic(mat))
    return [
      {
        ...note(`${its}, which names no plastic: it is judged and weighed as ${stands.name}, the project's`),
        refs: { material: stands.name },
      },
    ];
  if (mat.known)
    return [
      ...(said && mat.partly
        ? [
            note(
              `${its}, read as ${mat.name}: the rest of the name is not judged, so if it differs give it a rule set of its own in rules/`,
            ),
          ]
        : []),
      ...(mat.printed
        ? []
        : [
            note(
              `${mat.name} is a metal, and the part is still drawn and checked as a print: its holes take the printer's hole compensation, a press fit is sized for a plastic, and overhangs and the bed are the printer's. Set those sizes for how it will be made${mat.assumed ? `. ${mat.assumed}` : ''}`,
            ),
          ]),
    ];
  return [
    {
      level: 'warn',
      code: 'object.material',
      text: `${its}, which is no material the kit knows: what is judged in it is judged as ${stands.name}, the project's, and it is weighed at ${mat.density} g/cm³, assumed. Name a rule set of the kit's or the workspace's (cad rules list names them: ${MATERIALS.join(', ')} and others), or a metal's class (${MATERIAL_CLASSES.filter((c) => c !== 'plastic').join(', ')})`,
      card: `material "${said}" not known`,
      values: { density: mat.density },
      refs: { material: stands.name },
    },
  ];
}

// What only an object that is printed (not a board) is checked for: how it prints, what its mechanism, fixings, seats
// and pins drew, its analyses, and what rests on estimates
async function madeFindings(d, b, tag, how) {
  return [
    ...(b.object.role === 'reference'
      ? [
          {
            level: 'pass',
            text: `a reference (${(await import('@rulecad/printcheck')).bounds(b.triangles).size.map(fmt).join(' × ')} mm), not printed: no print checks`,
            code: 'print.reference',
          },
        ]
      : await printChecks(b, d, how)),
    ...(b.mechanism?.findings || []), // a lamina mechanism's own: it prints free, stops, holds, clears in every state
    ...(b.fixings || []), // what v.fixings drew: each hole and seat, what it was drawn to and the rule it rests on
    ...(b.seats || []), // what v.shapes' seat helpers drew (a shaft's bore, a bearing's pocket), as v.fixings's
    ...(b.object.role === 'reference' ? [] : materialSays(d.project, b.object.material)),
    // each snap pin the design drew itself, held to the strain a named pin is, in the object's own material (issue #752)
    ...(b.pins
      ? (await import('./drawn-pins.mjs')).drawnPins(
          b.pins,
          (await import('./fasten.mjs')).fixingsOf(d.project, b.object.material),
        )
      : []),
    ...(await analyses(b, d, tag)),
    // what rests on estimates, as an assembly's check says it (an object's check is where one looks first)
    ...[estimatesFinding([b], { ref: `${d.project}/${d.name}` })]
      .filter(Boolean)
      .map(({ short, ...x }) => ({ ...x, card: short })),
  ];
}

/**
 * An object's findings, as `cad check <project>/<object>` gives them, a circuit board's included: its files against
 * their schemas, the units, variables with no rule, the share that are bare numbers, raw numbers in its code, then a printed object's print checks,
 * mechanism, fixings, seats, pins, analyses and estimates, or a board's own checks (design rules, the fab's limits,
 * the matrix). `about` is what the findings are about: the object, its title and version, and for a printed object
 * the values set, its orientation, its parts and whether its print checks were kept from an earlier check.
 * A release (cad release) is refused on any of these that fails.
 * @param {any} d the object, as lib/design.mjs locate gives it
 * @param {any} b the object built (lib/design.mjs build, or pick for one part)
 * @param {{ set?: Record<string, string>, tag?: string, raw?: ReturnType<typeof rawNumbers> }} [options] `set`: the
 *   values the build was given; `tag`: added to the names of the files the analyses write (the variant and the values
 *   set, unless given); `raw`: the design's raw numbers, when the caller has read them already; `workspace`: the
 *   workspace it was built in (workspace.mjs openWorkspace), else the one the call runs in
 * @returns {Promise<{ about: Record<string, any>, findings: Finding[] }>}
 */
export function checkObject(d, b, options = {}) {
  return withWorkspace(options.workspace, () => checkObjectHere(d, b, options));
}
async function checkObjectHere(d, b, { set = {}, tag, raw } = {}) {
  const object = `${d.project}/${d.name}`,
    title = `${b.object.title || b.object.name}${d.variant ? ` (${d.variant})` : ''}`,
    version = b.object.version || '0.0.0';
  // The files first: the object's JSON, the workspace's own rule sets it uses and its problems, against their schemas
  const written = readJson(d.json), // (the file as written: the build adds to the object it reads)
    schemaProblems = fileFindings(d, written);
  const common = [
    ...(schemaProblems.some((x) => x.code === 'schema')
      ? schemaProblems
      : [{ level: 'pass', text: 'files match their schemas', code: 'schema' }, ...schemaProblems]),
    ...(b.units || []).map((u) => ({
      level: 'warn',
      text: `units: ${u.message}`,
      code: 'units',
      refs: { file: own(d.json), path: u.path, variable: u.name },
    })),
    ...unruled(b.object, own(d.json)),
    ...literalShare(written),
    ...rawFindings(raw ?? rawNumbers(d, b)),
  ];
  if (b.circuit) return { about: { object, title, version }, findings: [...common, ...(await boardChecks(b, d))] };
  const how = {}; // (whether printcheck's findings were kept from an earlier check: said in about's refs)
  const findings = [
    ...common,
    ...(await madeFindings(d, b, tag ?? `${d.variant ? `-${d.variant}` : ''}${setSuffix(set)}`, how)),
  ];
  return {
    about: {
      object,
      title,
      version,
      ...(Object.keys(set).length ? { set } : {}),
      orientation: b.object.orientation,
      parts: b.parts.map((p) => ({ name: p.name, role: p.role || 'part' })),
      ...(how.cached != null ? { refs: { print: how.cached ? 'print checks: cached' : 'print checks: sliced' } } : {}),
    },
    findings,
  };
}

/**
 * An assembly's findings in each of its poses (or the one asked for), what is the same in every pose said once and
 * the rest under the pose's name, after its files' schema check: what cad check gives before a sweep, and what cad kit
 * and cad frame --size --write count.
 * @param {any} s the assembly built (lib/assembly.mjs buildAssembly)
 * @param {{ pose?: string, raw?: any, progress?: (e: any) => void }} [options] `pose`: that pose alone; `raw`: the
 *   assembly as it would be written, checked in place of its file's; `progress`: told how far the checks have got
 *   (lib/progress.mjs), each event with its pose where there are several
 * @returns {Finding[]}
 */
export function assemblyFindings(s, { pose, raw, progress } = {}) {
  const a = s.a,
    poses = pose ? [pose] : Object.keys(s.motion.poses);
  const file = path.join(paths.project(s.project), 'assemblies', `${s.name}.json`),
    layouts = new Set((a.items || []).map((i) => i.repeat?.layout).filter((l) => isPlainName(l))); // (object/name is a layout kept in an object; a name that is not plain is refused where the layout is read)
  const schemaProblems = [
    ...(raw || host.exists(file) ? schemaFindings(raw ?? readJson(file), 'assembly', own(file)) : []),
    ...projectFindings(paths.project(s.project)),
    ...[...layouts]
      .map((l) => path.join(paths.project(s.project), 'layouts', `${l}.json`))
      .filter((f) => host.exists(f))
      .flatMap((f) => schemaFindings(readJson(f), 'layout', own(f))),
  ];
  const inPose = (p) => (progress ? (e) => progress({ ...e, pose: p }) : undefined);
  let findings = assemblyChecks(s, { progress: poses.length > 1 ? inPose(s.pose ?? poses[0]) : progress });
  if (poses.length > 1) {
    const each = poses.map((p) => [p, assemblyChecks(s.at(p), { progress: inPose(p) })]),
      same = (x) => each.every(([, list]) => list.some((y) => y.text === x.text && y.level === x.level));
    findings = [
      { level: 'pass', text: `${poses.length} poses checked: ${poses.join(', ')}`, code: 'poses', refs: { poses } },
      ...each[0][1].filter(same),
      ...each.flatMap(([p, list]) =>
        list
          .filter((x) => !same(x))
          .map((x) => ({
            ...x,
            text: `${p}: ${x.text}`,
            ...(x.card ? { card: `${p}: ${x.card}` } : {}),
            refs: { ...x.refs, pose: p },
          })),
      ),
    ];
  }
  findings.unshift(
    ...(schemaProblems.length
      ? schemaProblems
      : [{ level: 'pass', text: 'files match their schemas', code: 'schema' }]),
  );
  return findings;
}

/**
 * What a plate is checked for as a print, by cad check, cad plates and cad kit alike: printcheck's findings over the
 * whole bed (a surface with holes failing: openFails), and each two parts that stand too near each other on the first
 * layer (plate-near.mjs), which printcheck cannot see, as it looks at each part alone. Its word that nothing stands too
 * near is of each part alone too, so it is left out beside one of those.
 * @param {object} s the plate built (lib/assembly.mjs buildAssembly)
 * @returns {Finding[]}
 */
export function plateFindings(s) {
  const printed = s.parts.filter((p) => p.role !== 'reference'),
    near = nearFindings(tooNear(s));
  return [
    ...printCheck(
      printed.flatMap((p) => p.triangles),
      printerRules(s),
      { parts: printed },
    )
      .map(openFails)
      .filter((f) => !(near.length && f.code === 'print.first-layer' && f.level === 'pass')),
    ...near,
  ];
}

/**
 * An assembly's findings, as `cad check <project>/<assembly>` gives them: assemblyFindings, then with `sweep` each
 * joint swept through its travel, and for a plate (kind: plate) the print checks of its parts together (plateFindings).
 * `about` is what they are about: the assembly, its title (with the pose and the values set), its kind and the pose.
 * @param {any} s the assembly built (lib/assembly.mjs buildAssembly)
 * @param {{ ref?: string, pose?: string, set?: Record<string, string>, sweep?: boolean | string, steps?: number,
 *   progress?: (e: any) => void }} [options] `ref`: the assembly as asked for (its project and name unless given);
 *   `pose`: that pose alone; `set`: the values its items were built at; `sweep`: sweep every joint (true) or the one
 *   named, in `steps` steps (24 unless given); `progress`: told how far the checks and the sweep have got;
 *   `workspace`: the workspace it was built in, else the one the call runs in
 * @returns {Promise<{ about: Record<string, any>, findings: Finding[] }>}
 */
export function checkAssembly(s, options = {}) {
  return withWorkspace(options.workspace, () => checkAssemblyHere(s, options));
}
async function checkAssemblyHere(s, { ref, pose, set = {}, sweep: joint, steps = 24, progress } = {}) {
  const a = s.a,
    setTag = setSuffix(set),
    title = `${a.title || s.name}${pose ? ` (${pose})` : ''}${setTag ? ` (${setTag.slice(1)})` : ''}`;
  const findings = assemblyFindings(s, { pose, progress });
  if (joint) findings.push(...sweep(s, { joint: typeof joint === 'string' ? joint : undefined, steps, progress }));
  if (a.kind === 'plate') findings.push(...plateFindings(s));
  return {
    about: { assembly: ref ?? `${s.project}/${s.name}`, title, kind: a.kind || 'fit', ...(pose ? { pose } : {}) },
    findings,
  };
}
