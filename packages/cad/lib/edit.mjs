// Model edits: change a design's JSON by what the change means (set a variable, add a fit, a joint, an item, a pose),
// keeping the file's layout (lib/jsonedit.mjs), and refusing an edit that leaves the file broken: it must still match
// its schema, an object's variables must still resolve, and an assembly must still read as the next cad check reads
// it (its names, its numbers and the build's own first steps: issue #529). Used by cad set, cad add and cad remove; a
// program can call them too.
import path from '#path';
import { setAt, appendAt, getAt, removeAt } from './jsonedit.mjs';
import { validate, schema, unitFindings } from './schema.mjs';
import { CadError, near } from './errors.mjs';
import { paths, printerOf, ruleSetOf, RULE_DIRS, wsRoot } from './workspace.mjs';
// Every file is read and written through the host (host.mjs), so the edits run on a workspace in memory too; a file of
// the workspace is read only where it really is inside it (readOwnText), and written only through own-files.mjs's
// writeDesign, never through a link
import { host, readOwnText, kitFile } from './host.mjs';
import { plainName, isPlainName } from './names.mjs';
import { locate, readObject, objectSets } from './design.mjs';
import { resolve, peekRuleSet, isName, fmt, noRuleSet } from './rules.mjs';
import { evaluateNamed, namesIn } from './expressions.mjs';
import { variableReads } from './variable-reads.mjs';
import { expandFrame, frameText } from './framegen.mjs';
import { framesContext } from './beams.mjs';
import { plasticNamed, plasticOf, FOOT_NAMES, JOIN_NAMES } from './fittings.mjs';
import { madeMatcher } from './made-names.mjs';
import { REPEAT_NAMES } from './assembly.mjs';
import { expandJoins } from './joins.mjs';
import { MOUNT_NAMES, expandServices } from './services.mjs';
import { PANEL_NAMES, expandPanels } from './panels.mjs';
import { GUIDE_NAMES, expandGuides } from './guides.mjs';
import { WIRE_NAMES, wireId } from './wires.mjs';
import { checkDesign, writeDesign } from './own-files.mjs';
import { nameClash, newNameClash } from './name-clash.mjs';
import { IN_FROM, insideValues, refuseValue, variableInside } from './inside.mjs';
import { top as rootOf } from './helpers.mjs';

/**
 * A value from the command line: a number if it is one, otherwise an expression (or a name) as text
 */
export const parseValue = (s) =>
  s === undefined ? undefined : /^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(String(s).trim()) ? Number(s) : String(s);

/**
 * A value from the command line for a variable, read by the variable's kind: a text, anchor, layout or problem variable
 * keeps the text as typed (a legend 007 stays 007, never the number 7); a choice takes the option named, a number only
 * where that option is one (a turn of 90); any other variable, and a new one, is read as parseValue reads it.
 * @param {object | undefined} d the variable as the object's .json holds it @param {string | undefined} s @returns {any}
 */
export function valueFor(d, s) {
  if (s === undefined || !d || typeof d !== 'object' || !isName(d)) return parseValue(s);
  const t = String(s),
    named = Array.isArray(d.choice) ? d.choice.find((o) => String(o) === t) : undefined;
  return named !== undefined ? named : t;
}

// The edited text, parsed and held to its schema: refused by name, nothing written
function checked(file, text, kind) {
  let json;
  try {
    json = JSON.parse(text);
  } catch (e) {
    throw new CadError('edit.broken', `the edit would break ${file}'s JSON: ${e.message}`, { file });
  }
  const problems = validate(json, schema(kind));
  if (problems.length)
    throw new CadError('schema', `${path.basename(file)}: ${problems[0].path}: ${problems[0].message}`, {
      file,
      path: problems[0].path,
    });
  refuseOtherLengths(json, kind, file, '');
  return json;
}

// A variable given a length unit other than mm, refused by name as cad check fails it (unitFindings: issue #523)
function refuseOtherLengths(json, kind, file, said) {
  if (kind !== 'object' && kind !== 'problem') return;
  const bad = unitFindings(json, path.basename(file)).find((x) => x.level === 'fail');
  if (bad) throw new CadError('units', `${said}${bad.text}`, { file, path: bad.refs.path });
}

/**
 * Set variables of an object: { name: value }, each with optional unit, rule, label; new ones only with create.
 * @param {string} ref project/object @param {Record<string, { value?: any, unit?: string, rule?: string, label?: string }>} changes
 * Every check runs before anything is written; dryRun runs them all and writes nothing.
 * @param {{ create?: boolean, dryRun?: boolean }} [options] @returns {Promise<{ file: string, changed: string[], written: boolean, dryRun?: true,
 *   changes: { op: string, path: string, before?: any, after?: any }[], findings: import('../finding-type.mjs').Finding[] }>}
 *   changed: the names (kept a release beside changes, each change as the other edits give theirs)
 */
export async function setVariables(ref, changes, { create = false, dryRun = false } = {}) {
  const d = locate(ref),
    before = readOwnText(d.json);
  let text = before;
  // each change as the other edits give theirs ({ op, path, before, after }, finish below): a new variable added
  // whole, a field of one there set (issue #505)
  const done = [];
  for (const [name, c] of Object.entries(changes)) {
    const exists = getAt(text, ['variables', name]) !== undefined;
    if (!exists && !create)
      throw new CadError('var.unknown', `${ref} has no variable "${name}" (add it with --new, a unit and a rule)`, {
        file: d.json,
        path: `variables.${name}`,
      });
    if (!exists && (c.value === undefined || !c.rule))
      throw new CadError(
        'edit.incomplete',
        `a new variable needs a value and a rule (why the value is what it is): ${name}`,
        { file: d.json },
      );
    if (!exists) {
      const added = {
        value: c.value,
        ...(c.unit !== undefined ? { unit: c.unit } : {}),
        rule: c.rule,
        ...(c.label ? { label: c.label } : {}),
      };
      text = setAt(text, ['variables', name], added);
      done.push({ op: 'add', path: `variables.${name}`, after: added });
      continue;
    }
    for (const k of ['value', 'unit', 'rule', 'label'])
      if (c[k] !== undefined) {
        const was = getAt(text, ['variables', name, k]);
        text = setAt(text, ['variables', name, k], c[k]);
        done.push({ op: 'set', path: `variables.${name}.${k}`, before: was, after: c[k] });
      }
  }
  const json = checked(d.json, text, 'object');
  try {
    // the variables must still resolve: an unknown name or a loop is refused (the edit changes no uses, so the sets are the file's own)
    const { values } = resolve(json, { sets: (await objectSets(d, readObject(d))).sets, project: d.project });
    // and each changed value must lie within the variable's own range, where it has one (a tweak's min and max)
    for (const name of Object.keys(changes)) {
      const t = json.variables?.[name]?.tweak,
        v = values[name];
      if (!t || typeof v !== 'number') continue;
      const lo = typeof t.min === 'number' ? t.min : -Infinity,
        hi = typeof t.max === 'number' ? t.max : Infinity;
      if (v < lo || v > hi)
        // (set.range, as cad check --set refuses the same value: one code for out of range, issue #504)
        throw new CadError(
          'set.range',
          `${name} = ${fmt(v)} is outside its range, ${t.min ?? '…'} to ${t.max ?? '…'} (change the range first if it should go there)`,
          { file: d.json, path: `variables.${name}` },
        );
    }
  } catch (e) {
    throw Object.assign(e, { file: d.json, message: `not changed: ${e.message}` });
  }
  const written = !dryRun && text !== before;
  if (written) writeDesign(d.json, text); // (whole, never through a link: own-files.mjs)
  return {
    file: d.json,
    changed: Object.keys(changes),
    written,
    ...(dryRun ? { dryRun: true } : {}),
    changes: done,
    // (as cad remove of a variable says it: the variables resolving within their ranges was held above, and refused)
    findings: [{ level: 'pass', text: 'matches the object schema', code: 'schema' }],
  };
}

// Whether an expression names a variable: as a word of its own, never after a dot (x1c.lip is the rule set's)
const escaped = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const readsName = (x, name) => typeof x === 'string' && new RegExp(`(^|[^\\w.$])${escaped(name)}(?![\\w$])`).test(x);

// What of a design's code reads a variable, in words: its own .js (`said`: its name) and each file of its project it
// imports, by file and line (lib/variable-reads.mjs). `steps`: where the variable is in what main is given, ['far-post',
// 'lift'] for v.far-post.lift. A line cad cannot follow the values past is said as that: it may be read there
function readersInCode(js, project, said, steps) {
  const what = `v.${steps.join('.')}`,
    held = ['v', ...steps.slice(0, -1)].join('.'),
    slashed = (file) => path.relative(wsRoot(), file).split(path.sep).join('/'),
    places = Object.values(Object.groupBy(variableReads(js, project, steps), (x) => `${x.lost} ${x.file}`));
  return places.map((at) => {
    const [{ file, lost }] = at,
      shown = at.slice(0, 5).map((x) => x.line),
      more = at.length > shown.length ? ` and ${at.length - shown.length} more` : '',
      lines = `line${at.length > 1 ? 's' : ''} ${shown.join(', ')}${more}`,
      name = file === js ? said : slashed(file);
    if (lost) return `cad cannot follow ${held} past ${lines} of ${name}, so ${what} may be read there`;
    return `${name}${file === js ? '' : `, which ${said} imports,`} reads ${what} on ${lines}`;
  });
}

// What in an object reads one of its variables: another variable's value, a variant, an anchor, its analysis, the
// shape's code
function readersInObject(d, object, name) {
  const readers = [],
    vars = object.variables || {};
  for (const [k, v] of Object.entries(vars))
    if (k !== name && v && typeof v === 'object' && !isName(v) && readsName(v.value, name))
      readers.push(`${k} reads ${name}`);
  for (const [k, set] of Object.entries(object.variants || {}))
    if (
      set &&
      typeof set === 'object' &&
      (Object.hasOwn(set, name) || Object.values(set).some((x) => readsName(x, name)))
    )
      readers.push(`its variant ${k} ${Object.hasOwn(set, name) ? 'sets' : 'reads'} ${name}`);
  for (const { at, x } of placedExprs(object)) if (readsName(x, name)) readers.push(`its ${at} reads ${name}`);
  return [...readers, ...readersInCode(d.js, paths.project(d.project), path.basename(d.js), [name])];
}

// The assemblies of a project as read, by name; one that doesn't read is left out (cad check names it)
function assembliesOf(project) {
  const all = new Map();
  for (const name of ownNames(project, 'assemblies'))
    try {
      all.set(name, JSON.parse(readOwnText(path.join(paths.project(project), 'assemblies', `${name}.json`))));
    } catch {
      continue;
    }
  return all;
}

// Every text under a value that may be an expression, but for the fields named in `not`: [{ at, x }]
function textsIn(v, at, not = []) {
  if (typeof v === 'string') return [{ at, x: v }];
  if (!v || typeof v !== 'object') return [];
  return Object.entries(v).flatMap(([k, x]) => (not.includes(k) ? [] : textsIn(x, `${at}.${k}`)));
}
// The expressions in an object's anchors and its analysis: [{ at, x }]
const placedExprs = (object) => [
  ...textsIn(object.anchors, 'anchors'),
  ...exprsIn(schema('object'), schema('object').properties.analysis, object.analysis, 'analysis').values(),
];
// Every expression an assembly's file holds: [{ at, x }]. The schema says which fields are expressions; the few it
// leaves open (an item's from, a motor's or a bought part's own figures, a pose's values, a joint's errors, a task's
// region, volume and grip) are taken by name
function assemblyExprs(a) {
  const root = schema('assembly'),
    list = (x) => (Array.isArray(x) ? x : []);
  return [
    ...[...exprsIn(root, root, a, '').values()].map(({ at, x }) => ({ at: at.slice(1), x })),
    ...list(a.items).flatMap((it, i) => [
      ...textsIn(it?.from, `items.${i}.from`),
      ...textsIn(it?.motor?.set, `items.${i}.motor.set`),
      ...(it?.bought ? textsIn(it.set, `items.${i}.set`) : []), // (an object's own set takes figures, never expressions)
    ]),
    ...list(a.guides).flatMap((g, i) => textsIn(g?.motor, `guides.${i}.motor`)),
    ...list(a.joints).flatMap((j, i) => textsIn(j?.errors, `joints.${i}.errors`)),
    ...['region', 'volume', 'grip'].flatMap((k) => textsIn(a.task?.[k], `task.${k}`, ['servo', 'material'])),
    ...textsIn(a.poses, 'poses'),
  ];
}

// The names in an item's set or from: on an item that is an assembly, each whole, written as "cap.lift" or item by item
// (lib/inside.mjs); one it cannot read is cad check's to refuse
function namesSet(it, given) {
  if (!it.assembly) return Object.keys(given || {});
  try {
    return Object.keys(insideValues(given, `item ${it.id}`));
  } catch {
    return [];
  }
}
// The variables an item sets, each with the field that does: its set and its from, and what a repeat over a layout gives
// each copy (its width, each, per and rows; in an item that is an assembly, <item>.<variable>)
const setsOf = (it) => [
  ...namesSet(it, it.set).map((k) => ({ k, by: '' })),
  ...(it.object || it.assembly ? namesSet(it, it.from) : []).map((k) => ({ k, by: ' (from)' })), // (a beam's is its end a)
  ...(typeof it.repeat?.width === 'string' ? [{ k: it.repeat.width, by: ' (repeat.width)' }] : []),
  ...['each', 'per', 'rows'].flatMap((f) =>
    Object.keys(it.repeat?.[f] || {}).map((k) => ({ k, by: ` (repeat.${f})` })),
  ),
];
// What in a project's assemblies reads one of an object's variables: an item that sets it, an expression that reads
// it as <item>.<variable> (through an item that is itself an assembly too, <item>.<item>.<variable>), and a pose that
// sets it. An item that pins a release (tray@0.1.0) has that release's variables, so what it sets and reads is let be
function readersInAssemblies(d, name) {
  const readers = [],
    all = assembliesOf(d.project),
    itemsOf = (a) => (Array.isArray(a.items) ? a.items.filter((it) => it?.id != null) : []),
    isCalled = (it, n) => it.id === n || (it.repeat != null && MADE.repeat(n, it.id));
  // whether a name, its parts apart, leads to the variable: from an item, and from an assembly's items
  const reaches = (it, parts, depth = 0) => {
    if (it.assembly) return all.has(it.assembly) && leads(all.get(it.assembly), parts, depth + 1);
    const ours = typeof it.object === 'string' && !it.object.includes('@') && it.object.split(':')[0] === d.name;
    return ours && parts[0] === name;
  };
  const leads = (a, parts, depth = 0) => {
    if (parts.length < 2 || depth > 20) return false; // (assemblies that hold each other: cad check refuses them)
    return itemsOf(a).some((it) => isCalled(it, parts[0]) && reaches(it, parts.slice(1), depth));
  };
  for (const [asm, a] of all) {
    const where = `${d.project}/${asm}`,
      uses = Array.isArray(a.uses) ? a.uses.map(String) : [];
    for (const it of itemsOf(a))
      for (const { k, by } of setsOf(it))
        if (reaches(it, k.split('.'))) readers.push(`item ${it.id} of ${where} sets ${k}${by}`);
    // (a pose names the variable it sets, as a joint is named: "action.travel": 25)
    for (const [pose, values] of Object.entries(a.poses || {}))
      for (const k of Object.keys(values || {}))
        if (leads(a, k.split('.'))) readers.push(`pose ${pose} of ${where} sets ${k}`);
    const isItem = (n) => itemsOf(a).some((it) => isCalled(it, n));
    for (const { at, x } of assemblyExprs(a))
      for (const n of namesIn(x, [...uses, ...itemsNamed(x, isItem)]))
        if (leads(a, n.split('.'))) readers.push(`${at} of ${where} reads ${n}`);
  }
  return readers;
}

// The other objects, of any project, that read one of an object's variables: each names it in its uses
// ("home/tray"), and reads <object>.<variable> in a variable, a variant, an anchor or its analysis, or
// v.<object>.<variable> in its code, from a copy of it too ({ ...v.tray }), which has no guard: a figure missing from
// one would read as nothing, and the part come out another shape (issue #1000). One that names a release (home/tray@0.1.0) reads that release, so it is let be
function readersInObjects(d, name) {
  const readers = [],
    ref = `${d.project}/${d.name}`,
    names = [d.name, d.name.replace(/-/g, '_')], // (far_post.h reads the set named far-post)
    isIt = (n) => names.some((own) => n === `${own}.${name}`);
  for (const project of host.list(paths.projects).filter(isPlainName).sort())
    for (const other of ownNames(project, 'objects')) {
      const file = path.join(paths.project(project), 'objects', other);
      let o;
      try {
        o = JSON.parse(readOwnText(`${file}.json`));
        readOwnText(`${file}.js`);
      } catch {
        continue; // (an object that doesn't read: cad check names it)
      }
      const uses = Array.isArray(o?.uses) ? o.uses.map(String) : [];
      if (!uses.some((u) => u.split(/[:@]/)[0] === ref && !/@\d+\.\d+\.\d+$/.test(u))) continue;
      const exprs = [
        ...Object.entries(o.variables || {})
          .filter(([, v]) => v && typeof v === 'object' && !isName(v))
          .map(([k, v]) => ({ at: `variables.${k}`, x: v.value })),
        ...Object.entries(o.variants || {}).flatMap(([k, set]) => textsIn(set, `variants.${k}`)),
        ...placedExprs(o),
      ];
      const sets = uses.map((u) => u.split('/').pop().split(/[:@]/)[0]); // (every one, so my-post.h is not read as post.h)
      for (const { at, x } of exprs)
        if (typeof x === 'string' && namesIn(x, sets).some(isIt))
          readers.push(`${at} of ${project}/${other} reads ${d.name}.${name}`);
      readers.push(...readersInCode(`${file}.js`, paths.project(project), `${project}/${other}.js`, [d.name, name]));
    }
  return readers;
}

/**
 * Take a variable out of an object: refused by name while anything reads it (another variable's value, a variant, an
 * anchor, its analysis, the shape's code, the files of the project it imports included, an item, an expression or a
 * pose of one of the project's assemblies, or an object of any project that uses this one), listing each, and where the
 * code hands its values on past what cad can follow, or the variables left no longer resolve. dryRun checks it all and writes nothing.
 * @param {string} ref project/object @param {string} name @param {{ dryRun?: boolean }} [options]
 * @returns {Promise<{ file: string, written: boolean, dryRun?: true, changes: object[], findings: object[] }>}
 */
export async function removeVariable(ref, name, { dryRun = false } = {}) {
  const d = locate(ref),
    before = readOwnText(d.json),
    object = JSON.parse(before),
    vars = object.variables || {};
  if (!Object.hasOwn(vars, name)) {
    const m = near(String(name), Object.keys(vars));
    throw new CadError(
      'var.unknown',
      `${ref} has no variable "${name}"${m ? ` (did you mean "${m}"?)` : ''} (variables: ${Object.keys(vars).join(', ') || 'none'})`,
      { file: d.json, path: `variables.${name}` },
    );
  }
  const readers = [...readersInObject(d, object, name), ...readersInAssemblies(d, name), ...readersInObjects(d, name)];
  if (readers.length) {
    const unsure = readers.some((r) => r.startsWith('cad cannot follow'))
      ? ` (where you can see nothing there reads it, take ${name} out of ${path.basename(d.json)} by hand, then run cad check)`
      : '';
    throw Object.assign(
      new CadError(
        'var.referenced',
        `not changed: ${readers.join('; ')}: change ${readers.length === 1 ? 'it' : 'them'} first, then remove ${name}${unsure}`,
        { file: d.json, path: `variables.${name}` },
      ),
      { refs: readers },
    );
  }
  const text = removeAt(before, ['variables', name]),
    json = checked(d.json, text, 'object');
  try {
    resolve(json, { sets: (await objectSets(d, readObject(d))).sets, project: d.project }); // (what is left must still resolve)
  } catch (e) {
    throw Object.assign(e, { file: d.json, path: `variables.${name}`, message: `not changed: ${e.message}` });
  }
  const written = !dryRun;
  if (written) writeDesign(d.json, text); // (whole, never through a link: own-files.mjs)
  return {
    file: d.json,
    written,
    ...(dryRun ? { dryRun: true } : {}),
    changes: [{ op: 'remove', path: `variables.${name}`, before: vars[name] }],
    findings: [{ level: 'pass', text: 'matches the object schema', code: 'schema' }],
  };
}

const assemblyFile = (ref) => {
  const [project, name] = ref.split('/'),
    file = path.join(paths.project(project), 'assemblies', `${plainName(name, 'assembly name')}.json`); // (from the command line: never ../, nor ..\ on Windows)
  if (!host.exists(file))
    throw new CadError('assembly.missing', `no assembly at ${path.relative(paths.project(project), file)}`, { file });
  return file;
};

/**
 * Add to an assembly: a fit, a joint, an item, a loop, a fasten, a join, a guide or a load (appended to its list), or a
 * pose (by name). The names it gives are checked against the assembly's items, a generated frame's beams among them.
 * @param {string} ref project/assembly @param {'fit' | 'joint' | 'item' | 'loop' | 'fasten' | 'join' | 'guide' | 'load' | 'pose'} what @param {any} entry (a pose: { name, values })
 * @param {{ dryRun?: boolean }} [options] @returns {{ file: string, written: boolean, changes: object[], findings: object[] }}
 */
export function addToAssembly(ref, what, entry, { dryRun = false } = {}) {
  const file = assemblyFile(ref),
    before = readOwnText(file),
    list = LIST_OF[what];
  let text = before,
    at;
  if (what === 'pose') {
    entryProblems('pose', entry, { ref, file, known: knownOf(JSON.parse(text)) });
    if (getAt(text, ['poses']) === undefined) text = setAt(text, ['poses'], {});
    text = setAt(text, ['poses', entry.name], entry.values);
    at = `poses.${entry.name}`;
  } else {
    if (!list) throw new CadError('edit.what', `can't add a ${what} (${Object.keys(LIST_OF).join(', ')} or pose)`);
    if (getAt(text, [list]) === undefined) text = setAt(text, [list], []);
    const json = JSON.parse(text),
      ids = (json[list] || []).map((x) => x.id).filter(Boolean);
    if (entry.id && ids.includes(entry.id))
      throw new CadError('edit.duplicate', `${ref} already has a ${what} "${entry.id}"`, { file });
    const known = knownOf(json);
    if (entry.id && what === 'item' && known.generated.includes(entry.id))
      throw new CadError(
        'edit.duplicate',
        `${ref}'s generated frame already names a part "${entry.id}": give the item another id`,
        { file },
      );
    entryProblems(what, entry, {
      ref,
      file,
      known,
      self: idOf(list, entry, (json[list] || []).length),
      at: `${list}.${(json[list] || []).length}`,
    });
    text = appendAt(text, [list], entry);
    at = `${list}.${(json[list] || []).length}`;
  }
  return finish({
    ref,
    file,
    before,
    text,
    kind: 'assembly',
    changes: [{ op: 'add', path: at, after: entry }],
    dryRun,
  });
}

/**
 * Put a fasten in place of each holes fit and the fit that fastens the same two items (as lib/fasten.mjs's fastenFromFits
 * finds them): the holes fit goes, the fit that fastens goes too, or keeps its gap range (min, max) and its leave to
 * overlap ("overlap": "allowed") with "fastens", "fastener" and "count" taken off, and the fasten is added. A screw
 * given replaces the one found.
 * dryRun checks it all and writes nothing.
 * @param {string} ref project/assembly @param {{ fasten: object, holes: number, fastens: number }[]} found @param {{ screw?: string, dryRun?: boolean }} [options]
 * @returns {{ file: string, added: object[], written: boolean, dryRun?: true }}
 */
export function fastenFromFitsEdit(ref, found, { screw, dryRun = false } = {}) {
  const file = assemblyFile(ref);
  if (!found.length)
    throw new CadError(
      'edit.nothing',
      `${ref} has no holes fit with a fit that fastens the same two items (and no fasten for them yet): nothing to put a fasten in place of`,
      { file },
    );
  let text = readOwnText(file);
  const fits = getAt(text, ['fits']),
    drop = new Set(),
    trim = new Set();
  for (const g of found) {
    drop.add(g.holes);
    const fit = fits[g.fastens];
    (fit.min != null || fit.max != null || fit.overlap != null ? trim : drop).add(g.fastens);
  }
  // last first, so the places of the others hold
  for (const i of [...new Set([...drop, ...trim])].sort((a, b) => b - a)) {
    if (drop.has(i)) {
      text = removeAt(text, ['fits', i]);
      continue;
    }
    for (const k of ['count', 'fastener', 'fastens'])
      if (getAt(text, ['fits', i, k]) !== undefined) text = removeAt(text, ['fits', i, k]);
  }
  if (getAt(text, ['fasten']) === undefined) text = setAt(text, ['fasten'], []);
  const added = found.map((g) => ({ ...g.fasten, ...(screw ? { screw } : {}) }));
  for (const x of added) text = appendAt(text, ['fasten'], x);
  checked(file, text, 'assembly');
  if (!dryRun) writeDesign(file, text); // (whole, never through a link: own-files.mjs)
  return { file, added, written: !dryRun, ...(dryRun ? { dryRun: true } : {}) };
}

// ---------- the workspace's own files: projects and assemblies, made, changed, moved and removed ----------
// Every edit below works the same way: it reads the file, makes the change in its text (lib/jsonedit.mjs keeps the
// layout), holds the result to the file's schema and a quick check of what the change could break, and only then
// writes it. A refusal names what is wrong and writes nothing; --dry-run does all of it and writes nothing either.
// Each returns { file, written, changes: [{ op, path, before, after }], findings }, the shape cad prints with --json.

/** The list each kind of entry goes in. */
export const LIST_OF = {
  fit: 'fits',
  joint: 'joints',
  item: 'items',
  loop: 'loops',
  fasten: 'fasten',
  join: 'joins',
  guide: 'guides',
  load: 'loads',
  wire: 'wires',
};
// The lists whose entries have ids (a guide without one is g1, g2 .. by its place)
const ID_LISTS = ['items', 'joints', 'guides', 'wires'];
const LISTS = [...new Set([...Object.values(LIST_OF), 'planetary'])];
const idOf = (list, x, i) => x?.id ?? (list === 'guides' ? `g${i + 1}` : undefined);

// Numbers in an assembly's expressions, from the rule sets it uses (read, never copied in): enough for a frame's size.
// "printer" reads the project's printer (cad.config.json's where no project is given)
function numFor(a, project) {
  const values = {};
  for (const u of a.uses || []) {
    try {
      values[u] = Object.fromEntries(
        Object.entries(peekRuleSet(ruleSetOf(u, project)).rules || {}).map(([k, r]) => [k, r.value]),
      );
    } catch {
      // (a rule set that can't be read gives no values here: cad check names it)
    }
  }
  const names = Object.keys(values);
  const lookup = (n) => {
    const p = n.split('.');
    let v = values;
    for (const k of p) v = v?.[k];
    if (typeof v === 'string')
      v = evaluateNamed(v, (k) => lookup(k.includes('.') ? k : `${p.slice(0, -1).join('.')}.${k}`), names);
    if (typeof v !== 'number')
      throw Object.assign(new Error(`"${n}" is not a rule this check can read`), { code: 'edit.unread' });
    return v;
  };
  return (x) => evaluateNamed(x, lookup, names);
}

/**
 * What an assembly names, its generated frame expanded: its items (with the frame's beams, ends and panels), the beams
 * among them, the ids the generator gives, its guides' ids and kinds, and the frame's model (or why it did not expand).
 * @param {object} a the assembly as read
 * @returns {{ items: object[], beams: string[], generated: string[], guides: string[], guideKinds: Record<string, unknown>, joints: string[], joins: object[], wires: string[], frame: object | null, refused: Error | null }}
 */
export function knownOf(a) {
  let items = a.items || [],
    joints = a.joints || [],
    joins = a.joins || [],
    frame = null,
    refused = null,
    generated = [];
  if (a.frame && typeof a.frame === 'object' && a.frame.kind != null) {
    try {
      const x = expandFrame(a, numFor(a), framesContext());
      frame = x.frame;
      generated = x.a.items.slice(0, x.a.items.length - items.length).map((it) => it.id);
      items = x.a.items;
      joints = x.a.joints || joints;
      joins = x.a.joins || joins;
    } catch (e) {
      refused = e;
    }
  }
  return {
    items,
    beams: items.filter((x) => x?.beam).map((x) => x.id),
    generated,
    guides: (a.guides || []).map((g, i) => idOf('guides', g, i)),
    guideKinds: Object.fromEntries((a.guides || []).map((g, i) => [idOf('guides', g, i), g?.kind])),
    joints: joints.map((j) => j?.id).filter(Boolean),
    joins: Array.isArray(joins) ? joins : [],
    wires: (Array.isArray(a.wires) ? a.wires : []).map((w, i) => wireId(w, i)),
    frame,
    refused,
  };
}

// The names an assembly's build makes that are not in its file, read from the tables of the modules that make them
// (lib/made-names.mjs): a repeated item's copies (key-0-3; assembly.mjs REPEAT_NAMES), a mounted item's mount
// (psu-mount; services.mjs MOUNT_NAMES), a panel's clips, hinges, leaves, handle and catch (panels.mjs PANEL_NAMES), a
// levelling foot's pad and a join's fitting (y1-x1-bracket; fittings.mjs FOOT_NAMES, JOIN_NAMES), a wire's clips
// (w1-clip; wires.mjs WIRE_NAMES), and a guide's rail, carriages, wheels, holders, rods, bearings and drive parts by its
// kind (g1-carriage-1, g1-belt; guides.mjs GUIDE_NAMES); and the joints the build makes, a guide's sliding joints (g1-1)
// and a panel's hinge or bay (door-hinge). A name that only starts with an item's id and a dash (rail-3, where rail is
// one beam) is none of them. A guide whose kind is not known (none, or one not built) may make any guide's names.
const MADE = {
  repeat: madeMatcher(REPEAT_NAMES),
  mount: madeMatcher(MOUNT_NAMES),
  panel: madeMatcher(PANEL_NAMES),
  panelJoint: madeMatcher(PANEL_NAMES, 'joints'),
  pad: madeMatcher(FOOT_NAMES),
  join: madeMatcher(JOIN_NAMES),
  wire: madeMatcher(WIRE_NAMES),
  guide: Object.fromEntries(Object.entries(GUIDE_NAMES).map(([k, t]) => [k, madeMatcher(t)])),
  guideJoint: Object.fromEntries(Object.entries(GUIDE_NAMES).map(([k, t]) => [k, madeMatcher(t, 'joints')])),
};
/**
 * The items and joints an assembly's build makes from its entries, by name. @param {ReturnType<typeof knownOf>} known
 * @returns {{ item: (n: string) => boolean, joint: (n: string) => boolean }}
 */
export function madeBy(known) {
  const joins = (known.joins || [])
    .filter((j) => j && typeof j.a === 'string' && typeof j.b === 'string')
    .map((j) => `${rootOf(j.a)}-${rootOf(j.b)}`);
  const items = known.items.filter((it) => it?.id != null);
  // a guide's tables: its kind's, or every kind's where its kind is not known
  const byKind = (g, of) => {
    const kind = known.guideKinds?.[g];
    return Object.hasOwn(of, kind) ? [of[kind]] : Object.values(of);
  };
  const item = (n) =>
    items.some(
      (it) =>
        (it.repeat != null && MADE.repeat(n, it.id)) ||
        (it.mount != null && MADE.mount(n, it.id)) ||
        (it.panel != null && MADE.panel(n, it.id)) ||
        (it.fitting?.kind === 'levelling-foot' && MADE.pad(n, it.id)),
    ) ||
    known.guides.some((g) => byKind(g, MADE.guide).some((m) => m(n, g))) ||
    (known.wires || []).some((w) => MADE.wire(n, w)) ||
    joins.some((ab) => MADE.join(n, ab));
  const joint = (n) =>
    known.guides.some((g) => byKind(g, MADE.guideJoint).some((m) => m(n, g))) ||
    items.some((it) => it.panel != null && MADE.panelJoint(n, it.id));
  return { item, joint };
}

// The names of a project's own files of a kind, sorted: its objects (a .json with its .js beside it) or its assemblies
function ownNames(project, kind) {
  const dir = path.join(paths.project(project), kind);
  let names = [];
  try {
    names = host.list(dir).filter((f) => f.endsWith('.json'));
  } catch {
    // (no such folder: the project has none of them)
  }
  return names
    .map((f) => f.slice(0, -'.json'.length))
    .filter((n) => kind !== 'objects' || host.exists(path.join(dir, `${n}.js`)))
    .sort();
}

// An item's object (with its variant) or its assembly must be one of the project's, as the build finds it
// (lib/assembly.mjs: locateIn, variantSet): refused by name, with the name meant where one is a letter or two out.
// A released version (keycap@0.4.0) is read from git by cad check, and not here: its variants are that release's, so
// they are not held to the working copy's
function sourceProblems(entry, { ref, file, at }) {
  const [project] = ref.split('/'),
    item = entry.id != null ? `item ${entry.id}` : 'item',
    where = (k) => (at ? `${at}.${k}` : k),
    meant = (n, names) => {
      const m = near(n, names);
      return m ? ` (did you mean "${m}"?)` : '';
    };
  if (typeof entry.object === 'string') {
    const [own, named] = entry.object.split(':'),
      [name, pin] = own.split('@'),
      variant = named || entry.variant,
      objects = ownNames(project, 'objects');
    if (!objects.includes(name))
      throw new CadError(
        'edit.object',
        `${item}: no object "${name}" in ${project}${meant(name, objects)} (objects: ${objects.join(', ') || 'none'})`,
        { file, path: where('object') },
      );
    if (variant != null && !pin) {
      let variants = null;
      try {
        variants = Object.keys(
          JSON.parse(readOwnText(path.join(paths.project(project), 'objects', `${name}.json`))).variants || {},
        );
      } catch {
        // (an object file that doesn't read: cad check names it)
      }
      if (variants && !variants.includes(String(variant)))
        throw new CadError(
          'edit.object',
          `${item}: ${name} has no variant "${variant}"${meant(String(variant), variants)} (variants: ${variants.join(', ') || 'none'})`,
          { file, path: where(named != null ? 'object' : 'variant') },
        );
    }
  }
  if (typeof entry.assembly === 'string') {
    const assemblies = ownNames(project, 'assemblies');
    if (!assemblies.includes(entry.assembly))
      throw new CadError(
        'edit.object',
        `${item}: no assembly "${entry.assembly}" in ${project}${meant(entry.assembly, assemblies)} (assemblies: ${assemblies.join(', ') || 'none'})`,
        { file, path: where('assembly') },
      );
    // and what it gives the items inside, as the build holds it (an object that is a release is left to cad check)
    for (const field of ['set', 'from']) {
      const said = `${item}: ${field}`;
      for (const [k, v] of Object.entries(insideValues(entry[field], said, { file, path: where(field) }))) {
        const place = { file, path: `${where(field)}${Object.hasOwn(entry[field], k) ? `["${k}"]` : `.${k}`}` },
          d = variableInside(project, entry.assembly, k, `${said} ${k}`, place, { releases: false });
        if (field === 'set') refuseValue(k, d, v, `${said} ${k}`, place, IN_FROM);
      }
    }
  }
}

// The names an entry gives must be there: a fit's parts, a fasten's, a join's beams, a guide's beam and the guide it
// drives, a joint's parent and child items and the joint it follows, a pose's joints, an item's object. self is the
// entry's own id, at its place in the file (items.2), where it has one.
function entryProblems(what, entry, { ref, file, known, self, at }) {
  if (what === 'item') sourceProblems(entry, { ref, file, at });
  const items = known.items,
    ids = items.map((x) => x?.id),
    list = (xs) => xs.join(', ') || 'none';
  const { item: made, joint: madeJoint } = madeBy(known); // what the build makes: g1-carriage-1, psu-mount, key-0-3 (madeBy)
  if (what === 'fit')
    for (const side of ['a', 'b']) {
      const named = entry[side];
      if (typeof named !== 'string') continue;
      const [item, part = 'body'] = named.split('@')[0].split('.'),
        it = items.find((x) => x?.id === item);
      if (!it && made(item)) continue; // a guide's part or a repeated item's copy (key-0-3)
      if (!it)
        throw new CadError('edit.part', `fit ${side}: no item "${item}" in ${ref} (items: ${list(ids)})`, { file });
      if (it.object) {
        const [project] = ref.split('/'),
          own = String(it.object).split(/[@:]/)[0],
          obj = isPlainName(own) && path.join(paths.project(project), 'objects', `${own}.json`); // (a name from the assembly's file: read only where it is plain)
        const parts = obj && host.exists(obj) ? Object.keys(JSON.parse(readOwnText(obj)).parts || { body: {} }) : null;
        if (parts && !parts.includes(part))
          throw new CadError(
            'edit.part',
            `fit ${side}: ${it.object} has no part "${part}" (parts: ${parts.join(', ')})`,
            { file },
          );
      }
    }
  // a fasten names the parts its screw passes and ends in, and where the screws go: each must be an item of the assembly
  if (what === 'fasten') {
    const has = (n) => ids.includes(rootOf(n)) || made(rootOf(n));
    if (!entry.screw)
      throw new CadError('edit.incomplete', 'a fasten needs its screw, by thread and head: --screw "M3 cap"', { file });
    if (!entry.into || !Array.isArray(entry.through))
      throw new CadError(
        'edit.incomplete',
        'a fasten needs the parts the screw passes and the one it ends in: --through bracket --into base',
        { file },
      );
    if ((entry.at == null) === (entry.holes == null))
      throw new CadError(
        'edit.incomplete',
        'a fasten needs where its screws go: --at bracket.h1,bracket.h2 (an anchor each) or --holes bracket.body (a part whose holes they use), one of the two',
        { file },
      );
    for (const n of [
      ...entry.through,
      entry.into,
      ...(entry.holes ? [entry.holes] : []),
      ...(entry.at || []).filter((x) => typeof x === 'string'),
    ])
      if (!has(n))
        throw new CadError('edit.part', `fasten: no item "${rootOf(n)}" in ${ref} (items: ${list(ids)})`, { file });
  }
  // a join names a beam's end and a place on another beam: each must be a beam of the assembly, its frame's included
  if (what === 'join') {
    if (!entry.kind || !entry.a || !entry.b)
      throw new CadError(
        'edit.incomplete',
        'a join needs its kind and the two beams: --kind blind --a y1.a --b x1.back@120',
        { file },
      );
    for (const side of ['a', 'b']) {
      const id = rootOf(entry[side]);
      if (!known.beams.includes(id))
        throw new CadError('edit.part', `join ${side}: no beam "${id}" in ${ref} (beams: ${list(known.beams)})`, {
          file,
        });
    }
  }
  // an item placed at an address, and a load carried at one, name an item that is there
  if (
    (what === 'item' || what === 'load') &&
    typeof entry.at === 'string' &&
    !ids.includes(rootOf(entry.at)) &&
    !made(rootOf(entry.at))
  )
    throw new CadError('edit.part', `${what} at: no item "${rootOf(entry.at)}" in ${ref} (items: ${list(ids)})`, {
      file,
    });
  // a guide runs on a beam's face, and a screw guide drives another guide
  if (what === 'guide') {
    if (entry.on != null && !known.beams.includes(rootOf(entry.on)))
      throw new CadError(
        'edit.part',
        `guide on: no beam "${rootOf(entry.on)}" in ${ref} (beams: ${list(known.beams)})`,
        { file },
      );
    if (entry.guide != null && !known.guides.includes(String(entry.guide)))
      throw new CadError(
        'edit.part',
        `guide: no guide "${entry.guide}" in ${ref} for it to drive (guides: ${list(known.guides)})`,
        { file },
      );
    if (entry.guide != null && self != null && String(entry.guide) === self)
      throw new CadError(
        'edit.part',
        `guide ${self}: it names itself as the guide it drives (guides: ${list(known.guides)})`,
        { file },
      );
  }
  // a joint ties an anchor on its child item to one on its parent (an anchor by item.anchor, or { item, at }), and may
  // follow another joint
  if (what === 'joint') {
    for (const side of ['parent', 'child']) {
      const r = entry[side],
        item = typeof r === 'string' ? rootOf(r) : r && typeof r === 'object' && r.item != null ? String(r.item) : null;
      if (item != null && !ids.includes(item) && !made(item))
        throw new CadError(
          'edit.part',
          `joint ${entry.id ?? ''} ${side}: no item "${item}" in ${ref} (items: ${list(ids)})`.replace('  ', ' '),
          { file },
        );
    }
    if (entry.follow != null && !known.joints.includes(String(entry.follow)))
      throw new CadError(
        'edit.part',
        `joint ${entry.id ?? ''} follow: no joint "${entry.follow}" in ${ref} (joints: ${list(known.joints)})`.replace(
          '  ',
          ' ',
        ),
        { file },
      );
  }
  // a pose gives values to joints by id (its keys with a dot in them are not joints); a guide's and an item's own
  // joints (g1-1, door-hinge) are made as it is built, so a name under one of theirs is taken as theirs
  if (what === 'pose')
    for (const k of Object.keys(entry.values || {})) {
      if (k.includes('.') || known.joints.includes(k) || madeJoint(k)) continue;
      throw new CadError('edit.part', `pose ${entry.name}: no joint "${k}" in ${ref} (joints: ${list(known.joints)})`, {
        file,
      });
    }
  // a wire runs from an anchor to an anchor, by anchors, path joints and runs along a beam's slot (via); a loop closes
  // between two anchors; a load is on a joint or carried at an anchor; a mounted item sits at an address on a beam.
  // An anchor is <item>.<anchor> (or { item, at }): its item must be there, or be one a guide or an item makes (g1-carriage-1,
  // psu-mount, key-0-3)
  const anchorItem = (r) =>
    typeof r === 'string' ? rootOf(r) : r && typeof r === 'object' && r.item != null ? String(r.item) : null;
  const noItem = (label, r) => {
    const item = anchorItem(r);
    if (item != null && !ids.includes(item) && !made(item))
      throw new CadError('edit.part', `${label}: no item "${item}" in ${ref} (items: ${list(ids)})`, { file });
  };
  const noBeam = (label, r) => {
    const id = rootOf(r);
    if (!known.beams.includes(id))
      throw new CadError('edit.part', `${label}: no beam "${id}" in ${ref} (beams: ${list(known.beams)})`, { file });
  };
  const name = entry.id != null ? ` ${entry.id}` : '';
  if (what === 'wire') {
    for (const side of ['from', 'to']) if (entry[side] != null) noItem(`wire${name} ${side}`, entry[side]);
    for (const v of Array.isArray(entry.via) ? entry.via : []) {
      if (typeof v === 'string' && v.includes('.')) noItem(`wire${name} via`, v);
      else if (typeof v === 'string' && !known.joints.includes(v) && !madeJoint(v))
        throw new CadError(
          'edit.part',
          `wire${name} via: no joint "${v}" in ${ref}, and an anchor is <item>.<anchor> (joints: ${list(known.joints)})`,
          { file },
        );
      else if (v && typeof v === 'object' && v.along != null) noBeam(`wire${name} via along`, v.along);
    }
  }
  if (what === 'loop') for (const side of ['a', 'b']) noItem(`loop ${side}`, entry[side]);
  if (what === 'load') {
    if (entry.joint != null && !known.joints.includes(String(entry.joint)) && !madeJoint(String(entry.joint)))
      throw new CadError(
        'edit.part',
        `load joint: no joint "${entry.joint}" in ${ref} (joints: ${list(known.joints)})`,
        { file },
      );
    if (entry.at != null && typeof entry.at === 'object') noItem('load at', entry.at);
  }
  if (what === 'item' && entry.mount && typeof entry.mount === 'object' && entry.mount.on != null)
    noBeam(`item${name} mount on`, entry.mount.on);
}

// Every entry's names, checked as entryProblems checks one: [{ at, key, message }], where key is the same for the same
// problem in the same entry before and after an edit (its place may move, and the lists in its message change)
function namesProblems(json, known, { ref, file }) {
  const out = [],
    one = (at, what, entry, self) => {
      try {
        entryProblems(what, entry, { ref, file, known, self, at });
      } catch (e) {
        out.push({
          at,
          key: `${what}|${JSON.stringify(entry)}|${String(e.message).replace(/ \(.*$/s, '')}`,
          message: e.message,
        });
      }
    };
  for (const [what, list] of Object.entries(LIST_OF))
    (Array.isArray(json[list]) ? json[list] : []).forEach((e, i) => {
      if (e && typeof e === 'object') one(`${list}.${i}`, what, e, idOf(list, e, i));
    });
  for (const [name, values] of Object.entries(json.poses && typeof json.poses === 'object' ? json.poses : {}))
    if (values && typeof values === 'object') one(`poses.${name}`, 'pose', { name, values });
  return out;
}

// ---------- numbers, read as the build reads them ----------
// An expression in an assembly (a fit's min, a load's mass, a guide's length) names rules of the sets in its "uses"
// (x1c.fit) or values of its items (a.width), and the build stops on any other name, or on a rule its set does not have
// (lib/assembly.mjs's lookup). So each expression the schema says is one is read here the same way: a rule's value is
// worked out from its set, an item's is the build's to know and is left to cad check, and where the whole of it can be
// worked out it is held to the bounds the schema gives the field (a mass above 0).
const EXPR = '#/$defs/expr';
const kindOfValue = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);
const derefIn = (root, n) => {
  for (let k = 0; n?.$ref && k < 8; k++)
    n = n.$ref
      .split('/')
      .slice(1)
      .reduce((o, s) => o?.[s], root);
  return n;
};
// whether one branch of a schema's anyOf or oneOf takes a value, by its type alone
function branchTakes(root, node, v) {
  if (node?.$ref === EXPR) return typeof v === 'string' || typeof v === 'number';
  const n = derefIn(root, node) || {};
  if (n.enum) return n.enum.includes(v);
  const types = [n.type].flat().filter(Boolean);
  if (!types.length) return n.properties ? kindOfValue(v) === 'object' : true;
  return types.some((t) => t === kindOfValue(v) || (t === 'integer' && Number.isInteger(v)));
}
// The expressions written as text in a value, by the schema that reads it: [{ at, x, node }]
function exprsIn(root, node, v, at, out = new Map()) {
  if (!node) return out;
  if (node.$ref === EXPR) {
    if (typeof v === 'string') out.set(at, { at, x: v, node });
    return out;
  }
  const n = derefIn(root, node);
  if (!n) return out;
  const branch = [...(n.anyOf || []), ...(n.oneOf || [])].find((b) => branchTakes(root, b, v));
  if (branch) exprsIn(root, branch, v, at, out);
  if (Array.isArray(v) && n.items) v.forEach((x, i) => exprsIn(root, n.items, x, `${at}.${i}`, out));
  else if (v && typeof v === 'object' && !Array.isArray(v) && n.properties)
    for (const [k, x] of Object.entries(v)) if (n.properties[k]) exprsIn(root, n.properties[k], x, `${at}.${k}`, out);
  return out;
}
// The items an expression names, hyphens and all (key-0-1.lift): each run of letters, digits, _ and - before a dot that
// is an item's id, and in one like 2-lid.lift the lid after the minus
const itemsNamed = (x, isItem) =>
  [...String(x).matchAll(/(?<![\w.])(?=([a-z][\w-]*)\.[a-z_])/gi)].map((m) => m[1]).filter((n) => isItem(n));
// What is wrong with one expression, as the build would say it, or null
function exprProblem({ x, node }, { uses, isItem, sets, project }) {
  let fromItem = false;
  const rulesOf = (u) => {
    if (!Object.hasOwn(sets, u)) {
      try {
        sets[u] = peekRuleSet(ruleSetOf(u, project)).rules || {};
      } catch {
        sets[u] = null;
      }
    }
    return sets[u];
  };
  const lookup = (n) => {
    const p = n.split('.');
    if (isItem(p[0])) {
      fromItem = true;
      return 1; // (an item's value: the build's to read)
    }
    if (!uses.includes(p[0])) {
      const there = isPlainName(p[0]) && rulesOf(p[0]);
      throw new Error(
        `"${n}": no item or rule set "${p[0]}" (uses: ${uses.join(', ') || 'none'})${there ? `: add the set to the assembly's uses, as uses=[${[...uses, p[0]].join(', ')}]` : ''}`,
      );
    }
    const rules = rulesOf(p[0]);
    if (!rules) throw new Error(`"${n}": there is ${noRuleSet(p[0])}`); // (the workspace's rules, or the kit's)
    if (!Object.hasOwn(rules, p[1] ?? '')) {
      const m = near(p[1] ?? '', Object.keys(rules));
      throw new Error(`"${n}": ${p[0]} has no rule "${p[1] ?? ''}"${m ? ` (did you mean "${m}"?)` : ''}`);
    }
    let v = rules[p[1]]?.value;
    for (const k of p.slice(2)) v = v?.[k];
    if (typeof v === 'string') v = evaluateNamed(v, (k) => lookup(k.includes('.') ? k : `${p[0]}.${k}`), uses);
    if (typeof v !== 'number') throw new Error(`"${n}" isn't a number`);
    return v;
  };
  let v;
  try {
    v = evaluateNamed(x, lookup, [...uses, ...itemsNamed(x, isItem)]);
  } catch (e) {
    return e.message;
  }
  if (fromItem || typeof v !== 'number') return null;
  const b = node,
    out = (said) => `${x} works out to ${+v.toFixed(6)}, and it should be ${said}`;
  if (typeof b.exclusiveMinimum === 'number' && !(v > b.exclusiveMinimum))
    return out(`more than ${b.exclusiveMinimum}`);
  if (typeof b.minimum === 'number' && v < b.minimum) return out(`at least ${b.minimum}`);
  if (typeof b.exclusiveMaximum === 'number' && !(v < b.exclusiveMaximum))
    return out(`less than ${b.exclusiveMaximum}`);
  if (typeof b.maximum === 'number' && v > b.maximum) return out(`at most ${b.maximum}`);
  return null;
}
// The rule sets an assembly's expressions read, as the build reads them: its uses, and a plate's printer with them
// (lib/assembly.mjs: a plate is checked as a print)
function usesOf(json, project) {
  const uses = Array.isArray(json.uses) ? json.uses.map(String) : [];
  if (json.kind !== 'plate') return uses;
  let printer = null;
  try {
    printer = printerOf(project);
  } catch {
    // (a printer that can't be read: cad check names it)
  }
  return printer && !uses.includes(printer) ? [...uses, printer] : uses;
}
// Every expression's problem in an assembly's entries and its frame: [{ at, key, message }], key the same for the
// same expression with the same problem before and after an edit
function exprProblems(json, known, project) {
  const root = schema('assembly'),
    uses = usesOf(json, project),
    ids = new Set(known.items.map((x) => x?.id).filter((x) => x != null)),
    { item: made } = madeBy(known),
    isItem = (n) => ids.has(n) || made(n),
    sets = {},
    out = [];
  const read = (at, node, v) => {
    for (const e of exprsIn(root, node, v, at).values()) {
      const message = exprProblem(e, { uses, isItem, sets, project });
      if (message) out.push({ at: e.at, key: `${e.x}|${message}`, message: `${e.at}: ${message}` });
    }
  };
  for (const list of LISTS)
    if (Array.isArray(json[list])) json[list].forEach((e, i) => read(`${list}.${i}`, root.properties[list]?.items, e));
  if (json.frame && typeof json.frame === 'object') read('frame', root.properties.frame, json.frame);
  return out;
}

// The build's own first steps on an assembly, taken as buildAssembly takes them before anything is drawn
// (lib/assembly.mjs): its generated frame, then its joins, its panels, its mounts and wire runs, and its guides, each
// expanded into the items, fastens and joints it makes. Each refuses what it cannot build (a guide's stretch past its
// beam's end, a join its profile cannot take), and the edit that leads to one is refused here, not at the next cad
// check. A number only the build knows (an item's value) is not read here, and the step that needs one is left to cad
// check. Returns the refusal, or null.
function buildRefusal(json, project) {
  let a = structuredClone(json);
  const num = numFor({ ...a, uses: usesOf(a, project) }, project);
  try {
    const plastic = plasticOf(project);
    if (a.frame && typeof a.frame === 'object' && !Array.isArray(a.frame))
      ({ a } = expandFrame(a, num, framesContext()));
    if (a.joins != null) ({ a } = expandJoins(a, num, undefined, plastic));
    if ((a.items || []).some((it) => it?.panel)) ({ a } = expandPanels(a, num, undefined, plastic));
    if (
      (a.items || []).some((it) => it?.mount != null) ||
      (a.wires || []).some((w) => (w?.via ?? []).some((v) => v && typeof v === 'object'))
    )
      ({ a } = expandServices(a, num, undefined, plastic));
    if (a.guides != null) ({ a } = expandGuides(a, num, undefined, plastic));
    return null;
  } catch (e) {
    return e?.code === 'edit.unread' || /is not a rule this check can read/.test(String(e?.message)) ? null : e;
  }
}

// An edit's new problems of a kind: those found after it that were not there before it (what was already wrong is left
// to cad check, so an edit that mends one thing is never refused for another)
// (counted, so a second copy of a problem that was there once is new: the copy in a place the edit changed, where
// one is, as edited(at) says)
function newProblems(find, json, known, before, edited = () => false) {
  let was = [];
  if (before) {
    try {
      const b = JSON.parse(before),
        bk = knownOf(b);
      if (!bk.refused) was = find(b, bk);
    } catch {
      // (what was there before doesn't read: every problem found now counts as new)
    }
  }
  const old = new Map();
  for (const p of was) old.set(p.key, (old.get(p.key) ?? 0) + 1);
  const now = find(json, known),
    fresh = new Set();
  // (the places the edit left alone are matched with what was there first)
  for (const p of [...now.filter((q) => !edited(q.at)), ...now.filter((q) => edited(q.at))]) {
    const n = old.get(p.key) ?? 0;
    if (n) old.set(p.key, n - 1);
    else fresh.add(p);
  }
  return now.filter((p) => fresh.has(p));
}

// A changed assembly's numbers and build, checked after its names: an expression the build cannot read, or a step of
// the build that refuses it, is a broken edit, named with the file and the place in it
function buildFindings(json, { ref, file, known, before, touched, changed }) {
  const [project] = ref.split('/'),
    places = [...touched.map(([list, i]) => `${list}.${i}`), ...changed],
    edited = (at) => places.some((p) => at === p || at.startsWith(`${p}.`) || p.startsWith(`${at}.`)),
    bad = newProblems((j, k) => exprProblems(j, k, project), json, known, before, edited);
  if (bad.length)
    throw Object.assign(new CadError('edit.rule', `not changed: ${bad[0].message}`, { file, path: bad[0].at }), {
      refs: bad.map((p) => p.at),
    });
  const now = buildRefusal(json, project);
  if (!now) return [];
  let was = null;
  if (before) {
    try {
      was = buildRefusal(JSON.parse(before), project);
    } catch {
      // (what was there before doesn't read: the refusal counts as new)
    }
  }
  if (was && was.message === now.message) return [];
  const at = touched.length ? `${touched[0][0]}.${touched[0][1]}` : (changed[0] ?? (json.frame ? 'frame' : undefined));
  throw new CadError('edit.build', `not changed: ${now.message}`, { file, ...(at ? { path: at } : {}) });
}

// A changed assembly, checked: its schema, its generated frame still expanding, and the names in each entry it touched
function assemblyFindings(json, { ref, file, touched = [], before = '', changed = [] }) {
  const problems = validate(json, schema('assembly'));
  if (problems.length)
    throw new CadError('schema', `not changed: ${path.basename(file)}: ${problems[0].path}: ${problems[0].message}`, {
      file,
      path: problems[0].path,
    });
  const out = [{ level: 'pass', text: 'matches the assembly schema', code: 'schema' }],
    known = knownOf(json);
  if (known.refused) {
    // a frame the generator refuses is a broken edit; one whose size reads an item's values is left to cad check
    if (/^frame: /.test(known.refused.message))
      throw new CadError('frame.refused', `not changed: ${known.refused.message}`, { file, path: 'frame' });
    out.push({
      level: 'info',
      text: `the frame is not expanded here (${known.refused.message}): cad check ${ref} expands it`,
      code: 'edit.unread',
    });
  } else if (known.frame) {
    const [what, size] = frameText(known.frame);
    out.push({
      level: 'pass',
      text: `the frame expands: ${what}; ${size}`,
      code: 'frame.generated',
      values: {
        inside: known.frame.inside,
        outside: known.frame.outside,
        envelope: known.frame.envelope?.size ?? null,
        beams: known.frame.beams.length,
        joins: known.frame.joins.length,
      },
    });
  }
  const kinds = Object.fromEntries(Object.entries(LIST_OF).map(([k, v]) => [v, k]));
  for (const [list, i] of touched)
    if (kinds[list] && json[list]?.[i])
      entryProblems(kinds[list], json[list][i], {
        ref,
        file,
        known,
        self: idOf(list, json[list][i], i),
        at: `${list}.${i}`,
      });
  // and every other entry: a name it gave that was there before the edit must still be there (a beam renamed or
  // removed, a frame changed or taken out, a guide renumbered). What was already missing is left to cad check
  if (!known.refused) {
    let was = [];
    if (before) {
      try {
        const b = JSON.parse(before),
          bk = knownOf(b);
        if (!bk.refused) was = namesProblems(b, bk, { ref, file });
      } catch {
        // (what was there before doesn't read: every problem found now counts as new)
      }
    }
    const old = new Set(was.map((p) => p.key)),
      fresh = namesProblems(json, known, { ref, file }).filter((p) => !old.has(p.key));
    if (fresh.length)
      throw Object.assign(
        new CadError(
          'edit.dangling',
          `not changed: the edit leaves ${fresh.map((p) => `${p.at} (${p.message.replace(/ \(.*$/s, '')})`).join(', ')} naming what is no longer there: change or remove ${fresh.length === 1 ? 'it' : 'them'} first`,
          { file, path: fresh[0].at },
        ),
        { refs: fresh.map((p) => p.at) },
      );
    // and the numbers, and the build's own first steps, as cad check takes them (no line of its own when they pass:
    // the edit's other checks say what it is)
    buildFindings(json, { ref, file, known, before, touched, changed });
  }
  if (touched.length)
    out.push({
      level: 'pass',
      text: `the names in ${touched.map(([l, i]) => `${l}.${i}`).join(', ')} are all in ${ref}`,
      code: 'edit.refs',
    });
  return out;
}

// Write the edit, or not: the one end of every edit here
function finish({ ref, file, before, text, kind, changes, dryRun, touched, findings: extra = [] }) {
  let json;
  try {
    json = JSON.parse(text);
  } catch (e) {
    throw new CadError('edit.broken', `the edit would break ${file}'s JSON: ${e.message}`, { file });
  }
  // (an assembly that hides an object of its name is not edited, but refused by both names: issue #428)
  const clash = kind === 'assembly' ? nameClash(ref) : null;
  if (clash) throw clash;
  const findings =
    kind === 'assembly'
      ? assemblyFindings(json, {
          ref,
          file,
          before,
          touched: touched ?? changes.map((c) => entryAt(c.path)).filter(Boolean),
          changed: changes.filter((c) => c.op !== 'make' && typeof c.path === 'string').map((c) => c.path),
        })
      : [];
  if (kind !== 'assembly') {
    const problems = validate(json, schema(kind));
    if (problems.length)
      throw new CadError('schema', `not changed: ${path.basename(file)}: ${problems[0].path}: ${problems[0].message}`, {
        file,
        path: problems[0].path,
      });
    refuseOtherLengths(json, kind, file, 'not changed: ');
    findings.push({ level: 'pass', text: `matches the ${kind} schema`, code: 'schema' });
  }
  findings.push(...extra);
  const written = !dryRun && text !== before;
  // A file made (a new project or assembly) or edited is never written through a link (own-files.mjs): an edited one
  // hard-linked to a second name elsewhere, which readOwnText reads, is refused too, not rewritten in place
  if (written) writeDesign(file, text);
  return { file, written, ...(dryRun ? { dryRun: true } : {}), changes, findings };
}
// The list entry a path is in: 'joins.3.kind' → ['joins', 3]
const entryAt = (p) => {
  const m = /^([a-z]+)\.(\d+)/.exec(String(p));
  return m && LISTS.includes(m[1]) ? [m[1], Number(m[2])] : null;
};

/**
 * A value as cad set takes it: JSON where it is JSON (a number, true, null, [300, 300, 350], {"kind": "bracket"}), a
 * list in brackets without quotes ([1515-openbeam, 2020-misumi-hfs5]), and otherwise a number or a piece of text.
 * @param {string} s @returns {any}
 */
export function parseSetting(s) {
  const t = String(s).trim();
  if (/^[[{"]|^(true|false|null)$/.test(t)) {
    try {
      return JSON.parse(t);
    } catch {
      // (not JSON after all: kept as the text it is)
    }
  }
  if (/^\[.*\]$/s.test(t))
    return t
      .slice(1, -1)
      .split(',')
      .map((x) => x.trim())
      .filter((x) => x !== '')
      .map(parseSetting);
  if (/^[{"]/.test(t))
    throw new CadError(
      'edit.value',
      `${t} starts like JSON and isn't: write it as JSON (in single quotes in the shell), or as plain text`,
    );
  return parseValue(t);
}

/**
 * An address's parts: x1.at.0 is ["x1", "at", 0]; a key with a dot in it goes in brackets and quotes, as
 * frame.supports["z1.a"], and joins[3] is joins.3
 */
export const segmentsOf = (a) =>
  [...String(a).matchAll(/\["((?:[^"\\]|\\.)*)"\]|\[(\d+)\]|([^.[\]]+)/g)].map((m) =>
    m[1] != null ? m[1] : m[2] != null ? Number(m[2]) : /^\d+$/.test(m[3]) ? Number(m[3]) : m[3],
  );

// An address in an assembly, as a path into its JSON: x1.at (an entry by its id), joins.3.kind or joins[3].kind (by its
// place), frame.join (a top-level field). Refused by name: an id nothing has, one two lists share, a generated frame's.
function addressPath(json, address, { ref, file, entry = false }) {
  const segs = segmentsOf(address);
  if (!segs.length)
    throw new CadError(
      'edit.address',
      'give what to change, as <id>.<field>, <list>.<n>.<field> or a top-level field',
      { file },
    );
  const rest = (from) => segs.slice(from);
  const [first] = segs;
  if (LISTS.includes(first) && typeof segs[1] === 'number') {
    const n = segs[1],
      len = (json[first] || []).length;
    if (n >= len)
      throw new CadError(
        'edit.address',
        `${ref} has ${len ? `${len} ${first} (${first}.0 to ${first}.${len - 1})` : `no ${first}`}: there is no ${first}.${n}`,
        { file },
      );
    return { path: [first, n, ...rest(2)], entry: [first, n] };
  }
  const hits = ID_LISTS.flatMap((l) =>
    (json[l] || []).map((x, i) => (idOf(l, x, i) === first ? [l, i] : null)).filter(Boolean),
  );
  if (hits.length > 1)
    throw new CadError(
      'edit.ambiguous',
      `"${first}" names ${hits.map(([l, i]) => `${l}.${i}`).join(' and ')}: say which, as ${hits.map(([l, i]) => `${l}.${i}`).join(' or ')}`,
      { file },
    );
  if (hits.length) return { path: [...hits[0], ...rest(1)], entry: hits[0] };
  const known = knownOf(json);
  if (known.generated.includes(first))
    throw new CadError(
      'edit.generated',
      `${first} is made by ${ref}'s generated frame (a ${json.frame.kind}), so it is not in the file to change: change the frame's own fields (frame.profile, frame.inside, frame.join ..), or write the frame out with cad frame ${ref} --expand and change ${first} there`,
      { file, path: first },
    );
  const top = Object.keys(schema('assembly').properties);
  if (!entry && top.includes(first)) return { path: rest(0), entry: null };
  const ids = ID_LISTS.flatMap((l) => (json[l] || []).map((x, i) => idOf(l, x, i))).filter(Boolean);
  throw new CadError(
    'edit.address',
    `${ref} has nothing called "${first}" (ids: ${ids.join(', ') || 'none'}; or a list entry by its place, as joins.0${entry ? '' : `; or a top-level field: ${top.filter((k) => k !== '$schema').join(', ')}`})`,
    { file, path: first },
  );
}

// Set at a path, making the objects it passes through where they are missing; a string where an object is asked for
// stands for its kind ("join": "blind" is { "kind": "blind" }), so frame.join.fitting=printed keeps the blind
function setDeep(text, p, value) {
  for (let k = 1; k < p.length; k++) {
    const up = p.slice(0, k),
      v = getAt(text, up);
    if (v === undefined) {
      if (typeof p[k] === 'number')
        throw new CadError('edit.address', `there is no ${up.join('.')} list to set entry ${p[k]} of`);
      text = setAt(text, up, {});
    } else if (typeof v === 'string' && typeof p[k] === 'string') text = setAt(text, up, { kind: v });
    else if (Array.isArray(v) && typeof p[k] === 'number' && p[k] > v.length - 1)
      throw new CadError(
        'edit.address',
        `${up.join('.')} has ${v.length} entries (0 to ${v.length - 1}): there is no ${up.join('.')}.${p[k]}`,
      );
  }
  return setAt(text, p, value);
}
const shownPath = (p) =>
  p
    .map((k) => (typeof k === 'string' && /[.[\]"]/.test(k) ? `[${JSON.stringify(k)}]` : `.${k}`))
    .join('')
    .replace(/^\./, '');

/**
 * Change fields of an assembly: { address: value }, each address an entry's field by its id (x1.at, hinge.max) or its
 * place (joins.3.kind, fits.0.min), or a top-level field (title, frame.join, frame.inside).
 * @param {string} ref project/assembly @param {Record<string, any>} changes @param {{ dryRun?: boolean }} [options]
 */
export function setInAssembly(ref, changes, { dryRun = false } = {}) {
  const file = assemblyFile(ref),
    before = readOwnText(file);
  let text = before;
  const done = [],
    touched = [];
  for (const [address, value] of Object.entries(changes)) {
    const { path: p, entry } = addressPath(JSON.parse(text), address, { ref, file });
    if (entry && p.length === 2)
      throw new CadError(
        'edit.address',
        `${address} is a whole ${entry[0].replace(/s$/, '')}: set one of its fields (${address}.<field>), or cad remove it and cad add another`,
        { file },
      );
    const up = p.length > 1 ? getAt(text, p.slice(0, -1)) : undefined,
      was = typeof up === 'string' && p.at(-1) === 'kind' ? up : getAt(text, p); // ("join": "blind" is a kind of blind)
    try {
      text = setDeep(text, p, value);
    } catch (e) {
      throw e instanceof CadError
        ? Object.assign(e, { file })
        : new CadError('edit.address', `${address}: ${e.message}`, { file });
    }
    done.push({ op: 'set', path: shownPath(p), ...(was !== undefined ? { before: was } : {}), after: value });
    if (entry) touched.push(entry);
  }
  return finish({ ref, file, before, text, kind: 'assembly', changes: done, dryRun, touched });
}

// Every place in an assembly that names an id (as itself, or as id.anchor, id.face@mm, id@pose): [{ path, value }].
// Values that never name an entry (kinds, profiles, screws, notes ..) are passed over.
const NOT_NAMES = new Set([
  'id',
  'object',
  'assembly',
  'profile',
  'kind',
  'note',
  'label',
  'title',
  'description',
  'screw',
  'nut',
  'material',
  'rail',
  'carriage',
  'model',
  'variant',
  'type',
  'fitting',
  'bought',
  'sheet',
  'thread',
  'op',
  'colour',
  'gauge',
  'mode',
  'shape',
  'rod',
  'bearing',
  'coupler',
  'wheel',
  'size',
  'pose',
  'show',
  '$schema',
  'uses',
  'requires',
  'packed',
  'tool',
]);
function namesOf(json, id, { prefix = false } = {}) {
  const hit = (s) =>
    typeof s === 'string' &&
    (s === id || s.startsWith(`${id}.`) || s.startsWith(`${id}@`) || (prefix && s.startsWith(`${id}-`)));
  const out = [];
  const walk = (v, p) => {
    if (typeof v === 'string') {
      if (hit(v)) out.push({ path: p, value: v });
      return;
    }
    if (Array.isArray(v)) {
      v.forEach((x, i) => walk(x, [...p, i]));
      return;
    }
    if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) {
        if (NOT_NAMES.has(k)) continue;
        if ((p[0] === 'poses' && p.length === 2) || (p[0] === 'frame' && p[1] === 'supports' && p.length === 2)) {
          if (hit(k)) {
            out.push({ path: [...p, k], value: k });
            continue;
          }
        }
        walk(x, [...p, k]);
      }
  };
  walk(json, []);
  return out;
}

/**
 * Remove from an assembly: an entry by its id or place (x1, joins.3), or a field (x1.rotate, frame.feet). Refused by
 * name where other entries name what goes (a join's beam, a fit's part, a load's anchor), unless withRefs, which removes
 * those entries too and lists them; and where taking out a guide without an id would rename the guides after it.
 * @param {string} ref project/assembly @param {string} address @param {{ withRefs?: boolean, dryRun?: boolean }} [options]
 */
export function removeFromAssembly(ref, address, { withRefs = false, dryRun = false } = {}) {
  const file = assemblyFile(ref),
    before = readOwnText(file),
    json = JSON.parse(before);
  const { path: p, entry } = addressPath(json, address, { ref, file });
  const was = getAt(before, p);
  if (was === undefined)
    throw new CadError('edit.address', `${ref} has no ${address} to remove`, { file, path: address });
  if (p.length === 1 && LISTS.includes(p[0]))
    throw new CadError('edit.address', `${address} is a whole list: remove its entries by id or place (${p[0]}.0 ..)`, {
      file,
    });
  const changes = [{ op: 'remove', path: shownPath(p), before: was }],
    drop = [p];
  if (entry && p.length === 2) {
    const [list, i] = entry,
      id = idOf(list, json[list][i], i);
    // a guide with no id is g1, g2 .. by its place, so taking out any guide before one renames it, whether the guide
    // taken out has an id or not
    const renamed =
      list === 'guides' ? json[list].map((g, k) => (k > i && g?.id == null ? k : -1)).filter((k) => k >= 0) : [];
    if (renamed.length)
      throw new CadError(
        'edit.renumber',
        `${address} goes before ${renamed.map((k) => `guides.${k}`).join(', ')}, which ${renamed.length === 1 ? 'has' : 'have'} no id of ${renamed.length === 1 ? 'its' : 'their'} own and so ${renamed.length === 1 ? 'is' : 'are'} named by place: ${renamed.map((k) => `g${k + 1} would become g${k}`).join(', ')}. Give ${renamed.length === 1 ? 'it an id' : 'them ids'} first (cad set ${ref} guides.${renamed[0]}.id=g${renamed[0] + 1})`,
        { file },
      );
    const refs = id
      ? namesOf({ ...json, [list]: json[list].map((x, k) => (k === i ? null : x)) }, id, { prefix: list === 'guides' })
      : [];
    if (refs.length) {
      // each name as what holds it: a list entry, or a pose's or a support's key
      const holders = [
        ...new Map(
          refs.map((r) => {
            const e = entryAt(shownPath(r.path));
            const h = e ? e : r.path[0] === 'poses' || r.path[0] === 'frame' ? r.path.slice(0, 3) : r.path;
            return [shownPath(h), h];
          }),
        ).values(),
      ];
      const said = holders.map((h) => {
        const x = getAt(before, h);
        return `${shownPath(h)}${x && typeof x === 'object' && !Array.isArray(x) && (x.kind || x.a) ? ` (${[x.kind, x.a && `${x.a} to ${x.b}`].filter(Boolean).join(' ')})` : ''}`;
      });
      if (!withRefs)
        throw Object.assign(
          new CadError(
            'edit.referenced',
            `${id} is named by ${said.join(', ')}: remove ${holders.length === 1 ? 'it' : 'them'} first, or add --with-refs to remove ${holders.length === 1 ? 'it' : 'them'} with ${id}`,
            { file, path: shownPath(p) },
          ),
          { refs: said },
        );
      for (const h of holders) {
        drop.push(h);
        changes.push({ op: 'remove', path: shownPath(h), before: getAt(before, h), because: `names ${id}` });
      }
    }
  }
  // the last first, so the places of the others hold
  const order = (a, b) => {
    for (let k = 0; k < Math.min(a.length, b.length); k++) {
      if (a[k] === b[k]) continue;
      return typeof a[k] === 'number' && typeof b[k] === 'number'
        ? b[k] - a[k]
        : String(a[k]).localeCompare(String(b[k]));
    }
    return b.length - a.length;
  };
  let text = before;
  for (const d of [...new Map(drop.map((x) => [shownPath(x), x])).values()].sort(order)) text = removeAt(text, d);
  return finish({ ref, file, before, text, kind: 'assembly', changes, dryRun, touched: [] });
}

/**
 * Move an item or a guide: an item to a point (--at x,y,z: a beam placed by its ends moves both, as one) or to an
 * address on a beam (--to x1.top@50%), turned by rotate; a guide to another face (--to x3.top) or along it (--at 100).
 * @param {string} ref project/assembly @param {string} id @param {{ at?: any, to?: string, rotate?: any[], dryRun?: boolean }} move
 */
export function moveInAssembly(ref, id, { at, to, rotate, dryRun = false } = {}) {
  const file = assemblyFile(ref),
    before = readOwnText(file),
    json = JSON.parse(before);
  if (at == null && to == null && rotate == null)
    throw new CadError(
      'edit.incomplete',
      'say where it goes: --at x,y,z (a point), --to x1.top@50% (an address on a beam), and or --rotate 0,0,90',
      { file },
    );
  const { entry } = addressPath(json, id, { ref, file, entry: true });
  if (!entry || !['items', 'guides'].includes(entry[0]))
    throw new CadError(
      'edit.move',
      `${id} is ${entry ? `a ${entry[0].replace(/s$/, '')}` : 'not an entry'}: cad move moves items and guides (change others with cad set)`,
      { file },
    );
  const [list, i] = entry,
    x = json[list][i],
    base = [list, i],
    sets = [];
  if (list === 'guides') {
    if (rotate != null)
      throw new CadError(
        'edit.move',
        `${id} is a guide: it lies along its beam's face, so it turns only with the beam`,
        { file },
      );
    if (to != null) {
      if (!/^[a-z][\w-]*\.[\w.-]+$/i.test(String(to)) || String(to).includes('@'))
        throw new CadError(
          'edit.move',
          `a guide goes on a beam's face, as x3.top; how far along it is --at <mm> (got ${to})`,
          { file },
        );
      sets.push([['on'], String(to)]);
    }
    if (at != null) {
      if (Array.isArray(at) || (typeof at === 'string' && Number.isNaN(Number(at))))
        throw new CadError('edit.move', `a guide moves along its face by --at <mm> from the beam's end a (got ${at})`, {
          file,
        });
      sets.push([['from'], Number(at)]);
    }
  } else {
    const ends = Array.isArray(x.from) && Array.isArray(x.to);
    if (ends && (to != null || rotate != null))
      throw new CadError(
        'edit.move',
        `${id} is a beam placed by its two ends: move it with --at x,y,z (where its end a goes; end b keeps its offset), and turn it with cad set ${ref} ${id}.from=… ${id}.to=… or ${id}.roll=90`,
        { file },
      );
    if (at != null && ends) {
      if (!Array.isArray(at) || at.length !== 3 || [...at, ...x.from, ...x.to].some((v) => typeof v !== 'number'))
        throw new CadError(
          'edit.move',
          `${id} is placed by its ends${[...x.from, ...x.to].some((v) => typeof v !== 'number') ? ' as expressions' : ''}: give --at as x,y,z in mm${[...x.from, ...x.to].some((v) => typeof v !== 'number') ? `, or set ${id}.from and ${id}.to` : ''}`,
          { file },
        );
      const d = at.map((v, k) => v - x.from[k]);
      sets.push([['from'], at], [['to'], x.to.map((v, k) => +(v + d[k]).toFixed(6))]);
    } else if (at != null) {
      if (!(Array.isArray(at) && at.length === 3) && typeof at !== 'string')
        throw new CadError(
          'edit.move',
          `--at is a point, x,y,z in mm (got ${JSON.stringify(at)}); an address on a beam is --to`,
          { file },
        );
      sets.push([['at'], at]);
    }
    if (to != null) sets.push([['at'], String(to)]);
    if (rotate != null) sets.push([['rotate'], rotate]);
  }
  let text = before;
  const changes = sets.map(([k, v]) => {
    const p = [...base, ...k],
      was = getAt(text, p);
    text = setAt(text, p, v);
    return { op: 'set', path: shownPath(p), ...(was !== undefined ? { before: was } : {}), after: v };
  });
  return finish({ ref, file, before, text, kind: 'assembly', changes, dryRun, touched: [entry] });
}

const NAME = /^[a-z][a-z0-9-]*$/;
// A new file laid out as cad's edits lay one out: two spaces, short lists of numbers on one line
const laidOut = (json) => Object.entries(json).reduce((t, [k, v]) => setAt(t, [k], v), '{}\n');
const projectFile = (project) => path.join(paths.project(project), 'project.json');
// The kit's printers: its rule sets that give a bed, a nozzle and a line (x1c, mk4, …), read from the kit's folder so a
// printer added there is named without a list kept here
function kitPrinters() {
  const dir = RULE_DIRS.at(-1),
    out = [];
  for (const f of host
    .list(dir)
    .filter((n) => n.endsWith('.json'))
    .sort()) {
    try {
      const r = JSON.parse(host.readText(path.join(dir, f))).rules;
      if (['bed', 'nozzle', 'line'].every((k) => typeof r?.[k]?.value === 'number'))
        out.push(f.slice(0, -'.json'.length));
    } catch {
      // (a file that is no rule set names no printer)
    }
  }
  return out;
}
// A project's own fields checked beyond the schema: its printer must be a rule set, and its material a plastic printed
// fittings can be sized from (pla, petg, or a rule set with strength, modulus and density), as its schema says: every
// frame command reads it (lib/fittings.mjs's plasticOf) as it builds the assembly's joins, guides and panels
function projectFindings(json, project) {
  const out = [];
  if (json.printer != null) {
    let set = null;
    try {
      set = peekRuleSet(json.printer);
    } catch {
      // (no such printer rule set: refused just below)
    }
    if (!set)
      throw new CadError(
        'project.printer',
        `project ${project}: there is no printer rule set "${json.printer}" (rules/${json.printer}.json, or the kit's: ${kitPrinters().join(', ')}). For a printer of your own, cad rules draft printer ${json.printer} writes one to edit, then measure its figures (docs/guides/your-printer.md)`,
        { path: 'printer' },
      );
    out.push({ level: 'pass', text: `prints are checked against ${json.printer}`, code: 'project.printer' });
  }
  if (json.material != null) {
    try {
      const m = plasticNamed(json.material, `project ${project}`);
      out.push({
        level: 'pass',
        text: `printed fittings are sized from ${typeof m === 'string' ? m.toUpperCase() : json.material}`,
        code: 'project.material',
      });
    } catch (e) {
      throw new CadError('project.material', e.message, { path: 'material' });
    }
  }
  return out;
}

/**
 * Make a project: projects/<name>/project.json with its name, and title, description, material (PLA unless given) and
 * printer where given. Run again on a project that is there with the same fields, it changes nothing and says so (a
 * guide's step can be run twice). Refused by name: a name not in lower case with dashes, a project already there given
 * no fields or fields that differ from its own (cad set changes those), a printer with no rule set.
 * @param {string} name @param {{ title?: string, description?: string, material?: string, printer?: string, dryRun?: boolean }} [fields]
 */
export function newProject(name, { dryRun = false, ...fields } = {}) {
  if (!NAME.test(String(name || '')))
    throw new CadError('edit.name', `a project's name is lower case, with dashes (got ${JSON.stringify(name)})`);
  const file = projectFile(name);
  const given = Object.fromEntries(Object.entries(fields).filter(([, v]) => v != null));
  if (host.exists(file)) {
    if (!Object.keys(given).length)
      throw new CadError(
        'project.exists',
        `projects/${name}/project.json is already there: change its fields with cad set ${name} material=PETG ..`,
        { file },
      );
    return {
      file,
      written: false,
      ...(dryRun ? { dryRun: true } : {}),
      changes: [],
      findings: [sameProject(name, given)],
    };
  }
  const json = {
    $schema: 'https://jonibach.github.io/rulecad/schemas/project.schema.json',
    name,
    ...given,
    material: given.material ?? 'PLA',
    objects: [],
  };
  const text = laidOut(json);
  return finish({
    file,
    before: '',
    text,
    kind: 'project',
    changes: [{ op: 'make', path: `projects/${name}/project.json`, after: json }],
    dryRun,
    findings: projectFindings(json, name),
  });
}

// A project that is there, held to the fields given for it (a material by its name in any case, PLA where it gives
// none): a pass finding where each is already its own, refused by name where one differs, naming the cad set that
// changes it
function sameProject(name, given) {
  const file = projectFile(name),
    own = JSON.parse(readOwnText(file));
  const ownOf = (k) => (k === 'material' ? (own.material ?? 'PLA') : own[k]),
    same = (k, v) => (k === 'material' ? String(ownOf(k)).toLowerCase() === String(v).toLowerCase() : ownOf(k) === v);
  const differ = Object.entries(given).filter(([k, v]) => !same(k, v)),
    was = (k) => (ownOf(k) === undefined ? `no ${k}` : `${k} ${ownOf(k)}`);
  if (differ.length)
    throw new CadError(
      'project.exists',
      `projects/${name}/project.json is already there with ${differ.map(([k]) => was(k)).join(' and ')}, so ${differ.map(([k, v]) => `--${k} ${v}`).join(' and ')} would change it: change ${differ.length === 1 ? 'it' : 'them'} with cad set ${name} ${differ.map(([k, v]) => `${k}=${/\s/.test(v) ? JSON.stringify(v) : v}`).join(' ')}`,
      { file },
    );
  return {
    level: 'pass',
    text: `projects/${name}/project.json is already there with ${Object.keys(given).map(was).join(' and ')}: nothing to change`,
    code: 'project.exists',
    values: Object.fromEntries(Object.keys(given).map((k) => [k, ownOf(k)])),
  };
}

/**
 * Change a project's own fields: title, description, material, printer, filaments.<name>.slot. Its objects are kept by
 * cad new <project>/<object>, and refused here. @param {string} project @param {Record<string, any>} changes @param {{ dryRun?: boolean }} [options]
 */
export function setProject(project, changes, { dryRun = false } = {}) {
  const file = projectFile(project);
  if (!host.exists(file))
    throw new CadError(
      'project.missing',
      `there is no project ${project} (projects/${project}/project.json): make it with cad new ${project}`,
      { file },
    );
  const before = readOwnText(file);
  let text = before;
  const done = [],
    fields = Object.keys(schema('project').properties).filter(
      (k) => !['$schema', 'objects', 'name', 'version', 'release'].includes(k),
    );
  for (const [address, value] of Object.entries(changes)) {
    const p = segmentsOf(address);
    if (p[0] === 'objects')
      throw new CadError(
        'edit.address',
        "a project's objects are listed by cad new <project>/<object>, as each is made",
        { file },
      );
    if (p[0] === 'version' || p[0] === 'release')
      throw new CadError(
        'edit.address',
        `a project's ${p[0]} is written by cad release ${project}, as each release is made`,
        { file },
      );
    if (p[0] === 'name')
      throw new CadError(
        'edit.address',
        `a project's name is its folder's: to rename ${project}, rename projects/${project} and its name together`,
        { file },
      );
    if (!fields.includes(p[0]))
      throw new CadError('edit.address', `a project has no field "${p[0]}" (fields: ${fields.join(', ')})`, {
        file,
        path: p[0],
      });
    const was = getAt(text, p);
    text = setDeep(text, p, value);
    done.push({ op: 'set', path: shownPath(p), ...(was !== undefined ? { before: was } : {}), after: value });
  }
  return finish({
    file,
    before,
    text,
    kind: 'project',
    changes: done,
    dryRun,
    findings: projectFindings(JSON.parse(text), project),
  });
}

/**
 * Make an object from the kit's template: projects/<project>/objects/<name>.js and .json, listed in its project's
 * objects; its project is made first where there is none (PLA, as cad new <project> makes one). With dryRun it writes
 * nothing and says what it would make, in the shape the other edits answer in. Refused by name: a name not in lower
 * case with dashes, an object already there.
 * @param {string} ref project/object @param {{ dryRun?: boolean }} [options]
 */
export function newObject(ref, { dryRun = false } = {}) {
  const [project, name] = String(ref || '').split('/');
  if (!NAME.test(project || '') || !NAME.test(name || ''))
    throw new CadError(
      'edit.name',
      `an object is <project>/<name>, each lower case with dashes (got ${JSON.stringify(ref)})`,
    );
  const clash = newNameClash(project, name, 'object'); // (an object an assembly of its name would hide, issue #428)
  if (clash) throw clash;
  const objects = path.join(paths.project(project), 'objects'),
    pj = projectFile(project);
  const files = ['js', 'json'].map((ext) => path.join(objects, `${name}.${ext}`));
  const there = files.find((f) => host.exists(f));
  if (there)
    throw new CadError(
      'object.exists',
      `projects/${project}/objects/${path.basename(there)} is already there: change its variables with cad set ${ref} name=value`,
      { file: there },
    );
  const texts = ['js', 'json'].map((ext) =>
    host.readText(kitFile(`@rulecad/cad/templates/object.${ext}`)).replaceAll('NAME', name),
  );
  const object = JSON.parse(texts[1]);
  const problems = validate(object, schema('object'));
  if (problems.length)
    throw new CadError('schema', `not made: ${name}.json: ${problems[0].path}: ${problems[0].message}`, {
      file: files[1],
      path: problems[0].path,
    });
  // its project: made where there is none, else the object added to its list (keeping the file's layout)
  const made = host.exists(pj) ? null : newProject(project, { dryRun: true });
  const before = made ? '' : readOwnText(pj);
  let text = made ? laidOut(made.changes[0].after) : before,
    listed = [];
  const own = JSON.parse(text);
  if (!Array.isArray(own.objects)) {
    text = setAt(text, ['objects'], [name]);
    listed = [{ op: 'add', path: 'objects.0', after: name }];
  } else if (!own.objects.includes(name)) {
    text = appendAt(text, ['objects'], name);
    listed = [{ op: 'add', path: `objects.${own.objects.length}`, after: name }];
  }
  const changes = [
    ...(made ? made.changes : []),
    ...files.map((f, i) => ({
      op: 'make',
      path: `projects/${project}/objects/${path.basename(f)}`,
      ...(i === 1 ? { after: object } : {}),
    })),
    ...listed,
  ];
  const findings = [
    ...(made ? made.findings.filter((f) => f.code !== 'schema') : []),
    { level: 'pass', text: 'matches the object schema', code: 'schema' },
  ];
  if (!dryRun) {
    // never through a link (own-files.mjs): every file held to the guard before the first is written
    for (const f of text !== before ? [...files, pj] : files) checkDesign(f);
    files.forEach((f, i) => writeDesign(f, texts[i]));
    if (text !== before) writeDesign(pj, text);
  }
  return {
    file: files[1],
    written: !dryRun,
    ...(dryRun ? { dryRun: true } : {}),
    made: [...(made ? [pj] : []), ...files],
    changes,
    findings,
  };
}

/**
 * Make an assembly: projects/<project>/assemblies/<name>.json, empty (items: []) or a generated frame, using the rules
 * of the project's printer (uses: ["printer"], read as printer.fit), checked as it is made; its project is made first where there is none, with the material and printer given for it (checked as cad new
 * <project> checks them). Refused by name: an assembly already there, a kind that is not fit, a frame the generator
 * refuses, a material or printer for a project that is already there with another (cad set <project> changes those).
 * @param {string} ref project/assembly
 * @param {{ title?: string, kind?: string, description?: string, frame?: object, fields?: Record<string, any>, project?: { material?: string, printer?: string }, dryRun?: boolean }} [fields]
 */
export function newAssembly(
  ref,
  { title, kind = 'fit', description, frame, fields = {}, project: forProject = {}, dryRun = false } = {},
) {
  const [project, name] = String(ref || '').split('/');
  if (!NAME.test(project || '') || !NAME.test(name || ''))
    throw new CadError(
      'edit.name',
      `an assembly is <project>/<name>, each lower case with dashes (got ${JSON.stringify(ref)})`,
    );
  const file = path.join(paths.project(project), 'assemblies', `${name}.json`);
  const clash = newNameClash(project, name, 'assembly'); // (one that would hide an object of its name, issue #428)
  if (clash) throw clash;
  if (host.exists(file))
    throw new CadError(
      'assembly.exists',
      `projects/${project}/assemblies/${name}.json is already there: change it with cad set, cad add, cad move and cad remove`,
      { file },
    );
  const projectFields = Object.fromEntries(Object.entries(forProject || {}).filter(([, v]) => v != null)),
    hasProject = host.exists(projectFile(project));
  const same = hasProject && Object.keys(projectFields).length ? sameProject(project, projectFields) : null; // refused where one differs
  if (!hasProject) newProject(project, { ...projectFields, dryRun: true }); // its material and printer refused before anything is written
  if (kind !== 'fit')
    throw new CadError(
      'edit.kind',
      `an assembly's kind is fit (got ${JSON.stringify(kind)}): a mechanism is a fit with joints (cad add joint), a machine a fit with a task, and a plate is written by cad plates`,
      { file },
    );
  // the printer the project prints on, in uses, as the template's assemblies have it: a fit's range can then read its
  // rules (printer.fit) as cad check reads them, whichever printer the project names (issue #445)
  const json = {
    $schema: 'https://jonibach.github.io/rulecad/schemas/assembly.schema.json',
    title: title ?? name,
    kind,
    ...(description ? { description } : {}),
    uses: ['printer'],
    ...(frame ? { frame } : { items: [] }),
  };
  // its other fields as cad set takes them, before it is checked: a portal's supports, its loads
  let text = laidOut(json);
  const top = Object.keys(schema('assembly').properties);
  for (const [address, value] of Object.entries(fields)) {
    const p = segmentsOf(address);
    if (!top.includes(p[0]))
      throw new CadError(
        'edit.address',
        `an assembly has no field "${p[0]}" (fields: ${top.filter((k) => k !== '$schema').join(', ')})`,
        { file },
      );
    text = setDeep(text, p, value);
  }
  const args = {
    ref,
    file,
    before: '',
    text,
    kind: 'assembly',
    changes: [{ op: 'make', path: `projects/${project}/assemblies/${name}.json`, after: JSON.parse(text) }],
    touched: [],
  };
  try {
    finish({ ...args, dryRun: true });
  } catch (e) {
    throw Object.assign(e, { message: e.message.replace(/^not changed: /, 'not made: ') });
  } // checked before anything is written, the project too
  if (!dryRun) for (const f of hasProject ? [file] : [file, projectFile(project)]) checkDesign(f); // (nor through a link: own-files.mjs)
  const made = [];
  if (!hasProject) made.push(newProject(project, { ...projectFields, dryRun }));
  const r = finish({ ...args, dryRun });
  return {
    ...r,
    changes: [...made.flatMap((m) => m.changes), ...r.changes],
    findings: [
      ...made.flatMap((m) => m.findings.filter((f) => f.code !== 'schema')),
      ...(same ? [same] : []),
      ...r.findings,
    ],
    made: [...made.map((m) => m.file), r.file],
  };
}
