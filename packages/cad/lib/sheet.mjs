// Rule sets looked at: cad rules check holds every set to what makes it traceable, cad rules draw makes a dimension
// drawing from what a set says a part mounts by (so whoever read a datasheet can compare the two by eye), and cad
// rules draft pulls the figures out of a datasheet's text for a person to choose from. Nothing here writes a value
// the kit trusts: a draft is all "estimate" until someone has checked it.
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { checkRuleSet } from '@rulecad/variables';
import {
  profileModel,
  slotModel,
  slotPath,
  outline,
  section,
  profileFindings,
  slotNutModel,
  nutFit,
} from '@rulecad/frames';
import { RULE_DIRS } from './workspace.mjs';
import { readJson } from './host.mjs';
import { schema, validate } from './schema.mjs';
import { distance, near } from './errors.mjs';

const vocabularyFile = fileURLToPath(import.meta.resolve('@rulecad/rules/vocabulary.json'));
const readSet = (f) => readJson(f); // (a set linked in from outside the workspace is refused: host.mjs)
export const vocabulary = () => readSet(vocabularyFile);

// Every set by name, a workspace's own copy before the published one
function allSets() {
  const found = new Map();
  for (const d of RULE_DIRS)
    if (fs.existsSync(d))
      for (const f of fs.readdirSync(d).sort())
        if (f.endsWith('.json') && !['package.json', 'vocabulary.json'].includes(f)) {
          const n = f.slice(0, -5);
          if (!found.has(n)) found.set(n, path.join(d, f));
        }
  return found;
}
function fileOf(name) {
  const all = allSets(),
    file = all.get(name);
  if (!file) throw new Error(unknownSet(name, [...all.keys()]));
  return file;
}

/**
 * The names most like one that is no set's, at most `most`, the likeliest first: those that hold it ("2020-misumi-hfs5"
 * is in "profile-2020-misumi-hfs5") or that it holds, then those a few letters from it, then those that share at least
 * half of its parts between hyphens (profile-2040-misumi-hfs5 shares misumi and hfs5).
 * @param {string} word @param {string[]} names @param {number} [most] @returns {string[]}
 */
export function closeNames(word, names, most = 10) {
  const w = String(word).toLowerCase(),
    far = Math.max(2, Math.floor(w.length / 3)),
    parts = w.split(/[-_\s]+/).filter(Boolean);
  const score = (n) => {
    const l = n.toLowerCase();
    if (l.includes(w) || (w.includes(l) && l.length > 2)) return 0;
    const d = distance(w, l);
    if (d <= far) return 1 + d / 100;
    const own = new Set(l.split(/[-_]+/)),
      shared = parts.filter((p) => own.has(p)).length / parts.length;
    return parts.length > 1 && shared >= 0.5 ? 3 - shared : Infinity;
  };
  return names
    .map((n) => [n, score(n)])
    .filter(([, d]) => d < Infinity)
    .sort((a, b) => a[1] - b[1] || a[0].length - b[0].length || a[0].localeCompare(b[0]))
    .slice(0, most)
    .map(([n]) => n);
}
// What a name that is no set's is told: the one it most likely meant and a few others close to it, never the whole
// kit (over 300 names, issue #528); cad rules list finds the rest
function unknownSet(name, names) {
  const close = closeNames(name, names),
    guess = near(name, names) ?? close[0],
    others = close.filter((n) => n !== guess).slice(0, 9);
  return (
    `no rule set "${name}"${guess ? ` (did you mean "${guess}"?)` : ''}` +
    (others.length ? `; others close to it: ${others.join(', ')}` : '') +
    `. cad rules list lists every set, cad rules find <word> those with the word in their name or what they are`
  );
}

// What a set says it is: the first sentence of its _doc (to a full stop and a space, but not after e.g., i.e. and the
// like; a sentence after it may start in small letters: "kind as in x1c.json", "item names no single alloy")
const firstSentence = (doc) =>
  String(doc ?? '')
    .trim()
    .split(/(?<!\b(?:e\.g|i\.e|approx|etc|vs|No|cf))(?<=[.!?])\s+/)[0] ?? '';
/**
 * The rule sets there are, a workspace's own (in its rules/) before the kit's, each read from its file: its name, its
 * part, what it is (its _doc's first sentence), how many rules it has and of which kinds, and whether it is the
 * workspace's own. A word keeps those with it in their name, part or what they are (any case); a part, those of that
 * part. Read by cad rules list and find, and by scripts/rules-table.mjs for the README's table.
 * @param {{ word?: string, part?: string, kit?: boolean }} [options] kit: the kit's sets alone, not the workspace's
 * @returns {{ name: string, part: string | null, what: string, rules: number, kinds: Record<string, number>, own: boolean }[]}
 */
export function listSets({ word, part, kit = false } = {}) {
  const kitDir = RULE_DIRS.at(-1),
    found = kit
      ? new Map([...allSets()].map(([n]) => [n, path.join(kitDir, `${n}.json`)]).filter(([, f]) => fs.existsSync(f)))
      : allSets(),
    sets = [...found].map(([name, file]) => {
      const set = readSet(file),
        rules = set.rules && typeof set.rules === 'object' ? Object.values(set.rules) : [],
        kinds = {};
      for (const r of rules) {
        const k = typeof r?.kind === 'string' ? r.kind : 'no kind';
        kinds[k] = (kinds[k] ?? 0) + 1;
      }
      return {
        name,
        part: typeof set.part === 'string' ? set.part : null,
        what: firstSentence(set._doc),
        rules: rules.length,
        kinds,
        own: path.dirname(file) !== kitDir,
      };
    });
  if (part != null && !sets.some((s) => s.part === part)) {
    const parts = [...new Set(sets.map((s) => s.part).filter(Boolean))].sort(),
      guess = near(part, parts);
    throw new Error(
      `no rule set is of part "${part}"${guess ? ` (did you mean "${guess}"?)` : ''}: the parts are ${parts.join(', ')}`,
    );
  }
  const w = word == null ? null : String(word).toLowerCase(),
    out = sets
      .filter((s) => part == null || s.part === part)
      .filter((s) => w == null || [s.name, s.part ?? '', s.what].some((t) => t.toLowerCase().includes(w)))
      .sort((a, b) => a.name.localeCompare(b.name));
  if (!out.length && w != null) {
    const names = sets.filter((s) => part == null || s.part === part).map((s) => s.name),
      close = closeNames(word, names),
      guess = near(w, names) ?? close[0],
      others = close.filter((n) => n !== guess).slice(0, 9);
    throw new Error(
      `no rule set matches "${word}"${part != null ? ` of part ${part}` : ''}${guess ? ` (did you mean "${guess}"?)` : ''}${others.length ? `; others close to it: ${others.join(', ')}` : ''}`,
    );
  }
  return out;
}

/** The README's table of the kit's rule sets, from listSets: one row a set, by part, then by name. @returns {string} */
export function setTable() {
  const cell = (t) => String(t).replace(/\|/g, '\\|'),
    sets = listSets({ kit: true }).sort(
      (a, b) => (a.part ?? '').localeCompare(b.part ?? '') || a.name.localeCompare(b.name),
    );
  return [
    '| Set | Part | What | Rules |',
    '|---|---|---|---|',
    ...sets.map((s) => `| \`${s.name}\` | ${s.part ?? ''} | ${cell(s.what)} | ${s.rules} |`),
  ].join('\n');
}

// A workspace's copy of a kit set beside the kit's own, rule by rule. cad copies a kit set into rules/ the first time
// a design uses it and reads only the copy from then on, so a figure the kit corrects later would never reach it. A
// rule of the copy is the kit's to replace when the copy's is not "measured" (a figure taken from the maker's own part
// beats any published one) and was checked before the kit's was (a figure checked on the same day or later is the
// maker's own word, kept). The same figure with only more said of it in the kit's (a range added, say) is the kit's to
// take too. What the kit has and the copy lacks is new; what the copy has and the kit lacks is its own.
const day = (r) => {
  const d = String(r?.checked ?? '');
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/**
 * How a copy of a kit rule set stands against the kit's set.
 * @param {{ rules?: Record<string, any> }} copy the workspace's copy
 * @param {{ rules?: Record<string, any> }} kit the kit's set of the same name
 * @returns {{ changed: string[], refreshed: string[], added: string[], measured: string[], newer: string[], own: string[] }}
 *   changed: a figure the kit has newer than the copy's (the kit's to take); refreshed: the same figure, its words or
 *   date newer in the kit, or more said of it there; added: the kit's rules the copy lacks; measured: the copy's
 *   measured figures that differ from the kit's; newer: the copy's figures that differ from the kit's and were checked
 *   on or after its date (or where neither says when); own: the copy's rules the kit has none of
 */
export function kitDifference(copy, kit) {
  const mine = copy?.rules && typeof copy.rules === 'object' ? copy.rules : {},
    theirs = kit?.rules && typeof kit.rules === 'object' ? kit.rules : {},
    out = { changed: [], refreshed: [], added: [], measured: [], newer: [], own: [] };
  for (const [k, r] of Object.entries(theirs)) {
    if (!(k in mine)) {
      out.added.push(k);
      continue;
    }
    const c = mine[k];
    if (same(c, r)) continue;
    const differs = !same(c?.value, r?.value);
    if (c?.kind === 'measured') {
      if (differs) out.measured.push(k);
    } else if (day(r) && day(c) < day(r)) out[differs ? 'changed' : 'refreshed'].push(k);
    else if (differs) out.newer.push(k);
    else if (c && typeof c === 'object' && Object.entries(c).every(([f, x]) => same(x, r?.[f]))) out.refreshed.push(k); // (the kit's adds to the same figure: its range, say)
  }
  for (const k of Object.keys(mine)) if (!(k in theirs)) out.own.push(k);
  return out;
}
/**
 * The copy brought up to date with the kit's set: every rule in the kit's order, the kit's where kitDifference says
 * it is the kit's to take (changed, refreshed or added), the copy's otherwise, then the copy's own rules. The set's
 * other fields are the kit's, with any the copy alone has kept, and its "interface" both together.
 * @param {Record<string, any>} copy
 * @param {Record<string, any>} kit
 * @returns {{ set: Record<string, any>, difference: ReturnType<typeof kitDifference> }}
 */
export function updateFromKit(copy, kit) {
  const difference = kitDifference(copy, kit),
    take = new Set([...difference.changed, ...difference.refreshed, ...difference.added]),
    rules = {};
  for (const [k, r] of Object.entries(kit.rules || {})) rules[k] = take.has(k) ? r : copy.rules[k];
  for (const k of difference.own) rules[k] = copy.rules[k];
  const set = { ...copy, ...kit, rules };
  if (copy.interface || kit.interface) set.interface = { ...copy.interface, ...kit.interface };
  return { set, difference };
}
/**
 * cad rules update's reading: the workspace's copy of a kit set and what bringing it up to date would make of it.
 * Writes nothing. A name the kit has no set of is refused (that set is the workspace's alone); a workspace with no copy
 * gets { file, copy: undefined }.
 * @param {string} name a rule set's name, already held to plainName
 * @returns {{ file: string, copy?: Record<string, any>, kit?: Record<string, any>, set?: Record<string, any>, difference?: ReturnType<typeof kitDifference>, fields?: string[] }}
 *   fields: the set's own fields (its _doc, its interface) the update changes
 */
export function updateSet(name) {
  const kitFile = path.join(RULE_DIRS.at(-1), `${name}.json`),
    file = path.join(RULE_DIRS[0], `${name}.json`);
  if (!fs.existsSync(kitFile))
    throw new Error(
      `the kit has no rule set "${name}", so there is nothing to update rules/${name}.json from: it is this workspace's own`,
    );
  if (RULE_DIRS.length < 2 || !fs.existsSync(file)) return { file };
  const copy = readSet(file),
    kit = readSet(kitFile);
  if (!copy?.rules || typeof copy.rules !== 'object')
    throw new Error(`rules/${name}.json has no "rules" to update: cad rules check ${name} says what is wrong with it`);
  const { set, difference } = updateFromKit(copy, kit),
    fields = [...new Set([...Object.keys(copy), ...Object.keys(set)])].filter(
      (k) => k !== 'rules' && !same(copy[k], set[k]),
    );
  return { file, copy, kit, set, difference, fields };
}

// A figure as a note says it: a number or a word as it is, anything else as JSON
const said = (v) => (typeof v === 'number' || typeof v === 'string' ? String(v) : JSON.stringify(v));
const listed = (list) =>
  list.length > 8 ? `${list.slice(0, 8).join(', ')} and ${list.length - 8} more (--json lists them)` : list.join(', ');

// What a check notes and never fails on. An alias: a name the vocabulary shares across parts (screw_clearance, which a
// motor's mount reads) that a set gives to one of its own rules in "interface". A copy: a workspace's own copy of a
// set the kit has (cad copies a set into rules/ the first time a design uses it), which is used as it is, even after
// the kit's set gains figures or corrects one: it is told which (rules.new, rules.changed), and cad rules update takes
// them. A copy that is the kit's set word for word holds nothing of the workspace's own (rules.same).
function notesOf(set, file) {
  const notes = [],
    kitDir = RULE_DIRS.at(-1),
    name = path.basename(file, '.json');
  for (const [shared, own] of Object.entries(set.interface || {}))
    if (set.rules?.[own])
      notes.push({
        level: 'info',
        code: 'rules.alias',
        text: `${own} is also read as ${shared}, the vocabulary's name for it`,
        rule: own,
        values: { alias: shared },
      });
  const kitFile = path.join(kitDir, `${name}.json`);
  if (
    path.dirname(path.resolve(file)) !== path.resolve(kitDir) &&
    fs.existsSync(kitFile) &&
    set.rules &&
    typeof set.rules === 'object'
  ) {
    const kit = readSet(kitFile),
      { added, changed } = kitDifference(set, kit);
    if (same(set, kit))
      notes.push({
        level: 'info',
        code: 'rules.same',
        text: `rules/${name}.json is the kit's ${name} as it is: nothing in it is yours yet. Unless you mean to put your own figures in it, you can delete it: the next design to use ${name} copies in the kit's as it is then`,
      });
    if (changed.length) {
      const one = changed[0],
        c = set.rules[one],
        k = kit.rules[one];
      notes.push({
        level: 'info',
        code: 'rules.changed',
        text: `the kit's ${name} has a newer figure than your copy for ${one} (${said(c?.value)} here, ${said(k?.value)} in the kit's, checked ${k.checked})${changed.length > 1 ? ` and for ${listed(changed.slice(1))}` : ''}: cad rules update ${name} takes the kit's newer figures and keeps your measured ones`,
        values: { count: changed.length },
        refs: { rules: changed },
      });
    }
    if (added.length)
      notes.push({
        level: 'info',
        code: 'rules.new',
        text: `your copy is used as it is; the kit's ${name} now also has ${listed(added)}: copy any you want into rules/${name}.json, or cad rules update ${name} adds them all and keeps what is yours`,
        values: { count: added.length },
        refs: { rules: added },
      });
  }
  return notes;
}

// What a profile's model reads beside its own set: any other set by name (its slot family, a thread, its material),
// the workspace's first, and a measured outline in outlines/<name>.json beside the set, held to its schema
function given(name, file, all = allSets()) {
  const load = (n) => (all.has(n) ? readSet(all.get(n)) : undefined),
    at = path.join(path.dirname(file), 'outlines', `${name}.json`),
    problems = [];
  let measured;
  if (fs.existsSync(at)) {
    try {
      measured = readSet(at);
      problems.push(
        ...validate(measured, schema('outline')).map((x) => `outlines/${name}.json: ${x.path}: ${x.message}`),
      );
    } catch (e) {
      problems.push(`outlines/${name}.json isn't JSON: ${e.message}`);
    }
    if (problems.length) measured = undefined;
  }
  return { load, ...(measured ? { outline: measured } : {}), problems };
}
const own = (e) => e.message.replace(/^\w+: /, ''); // a refusal without the function's name: the set's name follows

// A profile, a slot or a slot nut held to sense as well as to the vocabulary: what @rulecad/frames finds in its model
function partFindings(set, name, file, all) {
  const out = [],
    say = (level, code, text, extra = {}) => out.push({ level, code, text, ...extra }),
    g = given(name, file, all);
  for (const p of g.problems) say('fail', 'outline.schema', p);
  try {
    if (set.part === 'profile') out.push(...profileFindings(profileModel(set, {}, g)));
    if (set.part === 'slot') slotModel(set, {}, g);
    if (set.part === 'slot_nut') {
      const r = (k) => set.rules[k]?.value,
        slot = g.load(String(r('slot')));
      if (slot?.part !== 'slot')
        say(
          'warn',
          'slot_nut.slot',
          `slot names the slot family it is made for, and there is no slot set "${r('slot')}": its fit is not checked`,
          { rule: 'slot' },
        );
      else out.push(...nutFit(slotNutModel(set, {}, g), slotModel(slot, {}, g), g));
      if (
        ![...all.values()].some((f) => {
          const t = readSet(f);
          return t.part === 'thread' && (t.name === r('thread') || t.rules.thread?.value === r('thread'));
        })
      )
        say(
          'warn',
          'slot_nut.thread',
          `thread ${JSON.stringify(r('thread'))} is no thread set here (M5, or a set's name)`,
          { rule: 'thread' },
        );
    }
  } catch (e) {
    say('fail', `${set.part}.model`, own(e));
  }
  return out;
}

// A draft's figures not yet read from a sheet: cad rules draft profile writes each with a source that starts "DRAFT"
// (its rule is the field's own sentence, which stays), and cad rules draft from a PDF writes each figure's rule
// "DRAFT: name and check me" while its kind is estimate. A set that still has one checks and draws as it stands, so it
// is said by name until each is filled (a source of its own, or a rule of its own and kind spec) or deleted. A set
// whose every figure it needs (a part's required fields, or all of them for a set with no part) is still the draft's
// is nothing but placeholders, and fails: a script that reads the exit code never takes an untouched draft for a part
const isDraft = (r) =>
  /^DRAFT\b/.test(String(r.source ?? '')) || (/^DRAFT\b/.test(String(r.rule ?? '')) && r.kind === 'estimate');
// cad measure --rules names its figures by where they are on the model (meshcmd.mjs writeDraft): size_x, stretch2_len,
// sectionB_w, sectionA_band1_piece2_w, line1_2_from. Each is a measured number, but until it is renamed for what it is
// (and checked) nothing says which figure of the part it is, so it is said too, and warns rather than fails
const PLACEHOLDER =
  /^(?:size_[xyz]|stretch\d+_(?:from|len)|section[A-Z]+_(?:w|h|band\d+_(?:at|h|piece\d+_w))|line\d+_\d+_(?:from|to))$/;
const isPlaceholder = (k, r) => r.kind === 'estimate' && PLACEHOLDER.test(k);
const firstEight = (names) =>
  names.length > 8 ? `${names.slice(0, 8).join(', ')} and ${names.length - 8} more` : names.join(', ');
function draftLeft(set, parts = {}) {
  // (a set with no rules, or rules that are no object, fails rules.shape: it has no draft left to say)
  const figures = set?.rules && typeof set.rules === 'object' ? set.rules : {},
    rules = Object.entries(figures).filter(([, r]) => r && typeof r === 'object'),
    n = Object.keys(figures).length,
    left = rules.filter(([, r]) => isDraft(r)).map(([k]) => k),
    unnamed = rules.filter(([k, r]) => !isDraft(r) && isPlaceholder(k, r)).map(([k]) => k),
    out = [];
  const needed = (set?.part && parts[set.part]?.filter((k) => figures[k])) || rules.map(([k]) => k);
  if (left.length) {
    const all = needed.length > 0 && needed.every((k) => left.includes(k));
    out.push({
      level: all ? 'fail' : 'warn',
      code: 'rules.draft',
      text: all
        ? `every figure it needs is still the draft's, not read from a sheet (${left.length} of its ${n}: ${firstEight(left)}). Fill each from the maker's sheet (its value, the sheet and page as its source, the date) or delete it`
        : `${left.length} of its ${n} figures are still the draft's, not read from a sheet: ${firstEight(left)}. Fill each from the maker's sheet (its value, the sheet and page as its source, the date) or delete it`,
      values: { count: left.length, total: n },
      refs: { rules: left },
    });
  }
  if (unnamed.length)
    out.push({
      level: 'warn',
      code: 'rules.draft',
      text: `${unnamed.length} of its ${n} figures still have the placeholder names cad measure gave them: ${firstEight(unnamed)}. Rename each for what it is (the vocabulary's name, where it has one), check it against the real part, and change its kind once checked`,
      values: { count: unnamed.length, total: n },
      refs: { rules: unnamed },
    });
  return out;
}

/**
 * Every named set checked (or all of them): [{ name, file, findings, notes? }]. A finding's level is fail, warn or info;
 * notes: what is said and never fails.
 * @param {string[]} [names] the sets to check, by name (every set, when none is given)
 * @returns {{ name: string, file: string, findings: import('../finding-type.mjs').Finding[],
 *   notes?: import('../finding-type.mjs').Finding[] }[]}
 */
export function checkSets(names = []) {
  const v = vocabulary(),
    all = allSets();
  return (names.length ? names.map((n) => [n, fileOf(n)]) : [...all]).map(([name, file]) => {
    const set = readSet(file),
      findings = checkRuleSet(set, v),
      notes = notesOf(set, file);
    if (!findings.length && ['profile', 'slot', 'slot_nut'].includes(set.part))
      findings.push(...partFindings(set, name, file, all));
    findings.push(...draftLeft(set, v.parts));
    return { name, file, findings, ...(notes.length ? { notes } : {}) };
  });
}

// ---------- a dimension drawing ----------
const fig = (x) => String(+Number(x).toFixed(2));
const INK = '#1a1a1a',
  THIN = '#666',
  FILL = '#eceae4',
  METAL = '#c4c8cc';

/** @param {string} name the rule set's name @returns {string} an SVG drawing of what it says the part mounts by */
export function drawSet(name) {
  const file = fileOf(name);
  return drawing(readSet(file), vocabulary(), given(name, file));
}

// The drawing's marks, in sheet units: each adds to out, and span is a dimension with its extension lines, ticks and figure
function pen() {
  const out = [];
  const line = (a, b, c, e, s = INK, sw = 1.2, dash = '') =>
    out.push(
      `<line x1="${fig(a)}" y1="${fig(b)}" x2="${fig(c)}" y2="${fig(e)}" stroke="${s}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`,
    );
  const circle = (x, y, r, fill = 'none', s = INK) =>
    out.push(`<circle cx="${fig(x)}" cy="${fig(y)}" r="${fig(r)}" fill="${fill}" stroke="${s}" stroke-width="1.2"/>`);
  const rect = (x, y, a, b, fill = FILL) =>
    out.push(
      `<rect x="${fig(x)}" y="${fig(y)}" width="${fig(a)}" height="${fig(b)}" fill="${fill}" stroke="${INK}" stroke-width="1.2"/>`,
    );
  const text = (x, y, t, a = 'middle', z = 12) =>
    out.push(
      `<text x="${fig(x)}" y="${fig(y)}" text-anchor="${a}" font-size="${z}" font-family="system-ui, sans-serif" fill="${INK}">${t}</text>`,
    );
  const span = (x1, y1, x2, y2, t, across_ = 14) => {
    // a dimension: extension lines, a line with its ticks, the figure
    const horizontal = Math.abs(y2 - y1) < 1e-6,
      ox = horizontal ? 0 : across_,
      oy = horizontal ? across_ : 0;
    line(x1, y1, x1 + ox, y1 + oy, THIN, 0.6);
    line(x2, y2, x2 + ox, y2 + oy, THIN, 0.6);
    line(x1 + ox, y1 + oy, x2 + ox, y2 + oy, THIN, 0.8);
    for (const [a, b] of [
      [x1 + ox, y1 + oy],
      [x2 + ox, y2 + oy],
    ])
      line(a - 3, b + 3, a + 3, b - 3, THIN, 0.8);
    if (horizontal) text((x1 + x2) / 2, y1 + oy + (across_ > 0 ? 13 : -4), t);
    else text(x1 + ox + (across_ > 0 ? 4 : -4), (y1 + y2) / 2 + 4, t, across_ > 0 ? 'start' : 'end');
  };
  return { out, line, circle, rect, text, span };
}

// The sheet's heading (what's trustworthy) and its frame
function sheet(set, { out, text }, W, H) {
  const kinds = Object.values(set.rules).reduce((m, r) => ({ ...m, [r.kind]: (m[r.kind] || 0) + 1 }), {});
  text(20, 26, set.name, 'start', 16);
  text(
    20,
    44,
    `all in mm. ${Object.entries(kinds)
      .map(([k, c]) => `${c} ${k}`)
      .join(', ')}: compare it with the datasheet`,
    'start',
    11,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fig(W)} ${fig(H + 60)}" width="${fig(W)}" height="${fig(H + 60)}"><rect width="100%" height="100%" fill="#fff"/>${out.join('')}</svg>\n`;
}

// A bearing from its end and in section: bore, outer diameter, width, and the flange or the thrust washers where it has them
function bearingDrawing(set) {
  const n = (k) => set.rules[k]?.value ?? 0,
    thrust = set.rules.type?.value === 'thrust';
  const d = n('bore'),
    D = n('outer_diameter'),
    B = n('width'),
    F = n('flange_diameter'),
    Fw = n('flange_width'),
    d1 = n('shaft_washer_diameter'),
    D1 = n('housing_washer_bore');
  const R = Math.max(D, F) / 2,
    S = Math.max(4, Math.min(20, 90 / R)),
    W = 2 * R * S + B * S + 330,
    H = 2 * R * S + 170;
  const cx = R * S + 70,
    cy = H / 2 + 22,
    sx = cx + R * S + 120,
    top = cy - R * S,
    bottom = cy + R * S;
  const pens = pen(),
    { line, circle, rect, text, span } = pens;
  // ---- from the end ----
  if (F) circle(cx, cy, (F / 2) * S, '#f6f4ee');
  circle(cx, cy, (D / 2) * S, FILL);
  if (D1) circle(cx, cy, (D1 / 2) * S, 'none', THIN);
  circle(cx, cy, (d / 2) * S, '#fff');
  line(cx - R * S - 8, cy, cx + R * S + 8, cy, THIN, 0.5, '8 3 2 3');
  line(cx, cy - R * S - 8, cx, cy + R * S + 8, THIN, 0.5, '8 3 2 3');
  span(cx - (D / 2) * S, bottom + 6, cx + (D / 2) * S, bottom + 6, `Ø${fig(D)}`, 18);
  span(cx - (d / 2) * S, top - 6, cx + (d / 2) * S, top - 6, `bore Ø${fig(d)}`, -14);
  if (F) text(cx, bottom + 66, `flange Ø${fig(F)}, ${fig(Fw)} thick`);
  if (thrust) text(cx, bottom + 66, `shaft washer Ø${fig(d1)}, housing washer bore Ø${fig(D1)}`);
  // ---- the section, axis along the sheet ----
  for (const side of [-1, 1]) {
    const y = (a, b) => (side < 0 ? [cy - b * S, (b - a) * S] : [cy + a * S, (b - a) * S]);
    const [ry, rh] = y(d / 2, D / 2);
    rect(sx, ry, B * S, rh);
    if (F) {
      const [fy, fh] = y(D / 2, F / 2);
      rect(sx, fy, Fw * S, fh, '#ddd9cf');
    }
    if (thrust) line(sx + (B * S) / 2, ry, sx + (B * S) / 2, ry + rh, THIN, 0.8, '4 3');
  }
  line(sx - 12, cy, sx + B * S + 12, cy, THIN, 0.5, '8 3 2 3');
  span(sx, bottom + 6, sx + B * S, bottom + 6, `${fig(B)}`, 18);
  span(sx + B * S + 6, cy - (D / 2) * S, sx + B * S + 6, cy + (D / 2) * S, `Ø${fig(D)}`, 30);
  text(sx + (B * S) / 2, top - 22, `chamfer ${fig(n('chamfer'))}`, 'middle', 11);
  text(
    cx,
    bottom + 86,
    `${set.rules.type?.value || 'bearing'}: ${fig(n('dynamic_rating'))} N dynamic, ${fig(n('static_rating'))} N static${set.rules.radial_play ? `, ${set.rules.radial_play.value}` : ''}`,
    'middle',
    11,
  );
  return sheet(set, pens, W, H);
}

// A driver module from above: the board and its two header rows, at their spacing
function driverDrawing(set) {
  const n = (k) => set.rules[k]?.value ?? 0,
    w = n('body_width'),
    d = n('body_depth'),
    pitch = n('pin_pitch'),
    row = n('row_spacing'),
    count = n('pin_count') / 2;
  const S = 16,
    W = w * S + 260,
    H = d * S + 170,
    cx = W / 2,
    cy = H / 2 + 22,
    X = (x) => cx + x * S,
    Y = (y) => cy - y * S;
  const pens = pen(),
    { line, circle, rect, text, span } = pens;
  rect(X(-w / 2), Y(d / 2), w * S, d * S);
  const pins = Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * pitch);
  for (const y of [-row / 2, row / 2]) for (const x of pins) circle(X(x), Y(y), (pitch / 3.2) * S, METAL);
  line(X(-w / 2) - 10, Y(0), X(w / 2) + 10, Y(0), THIN, 0.5, '8 3 2 3');
  span(X(-w / 2), Y(-d / 2) + 6, X(w / 2), Y(-d / 2) + 6, `${fig(w)}`, 18);
  span(X(-w / 2) - 6, Y(d / 2), X(-w / 2) - 6, Y(-d / 2), `${fig(d)}`, -18);
  span(X(w / 2) + 6, Y(row / 2), X(w / 2) + 6, Y(-row / 2), `rows ${fig(row)}`, 18);
  span(X(pins[0]), Y(d / 2) - 6, X(pins[1]), Y(d / 2) - 6, `pitch ${fig(pitch)}`, -14);
  text(cx, Y(-d / 2) + 66, `${n('pin_count')} pins: ${set.rules.vref_formula?.value ?? ''}`, 'middle', 11);
  text(cx, Y(-d / 2) + 84, `Rs ${n('sense_resistor')} ohm, ${n('vref_gain')} A per volt of Vref`, 'middle', 11);
  return sheet(set, pens, W, H);
}

// A round part from its end and along its axis: linear bearings, nuts, couplers, pulleys, idlers, rods. Each says what it has: flange, hole circle, a dashed pitch circle, the bores of a coupler
function roundDrawing(set, { D, d = 0, L, bores, flange, circle: holeCircle, pitchD, notes = [] }) {
  const R = Math.max(D, flange?.D ?? 0) / 2,
    S = Math.max(3, Math.min(14, 90 / R)),
    W = 2 * R * S + L * S + 340,
    H = 2 * R * S + 190;
  const cx = R * S + 70,
    cy = H / 2 + 22,
    sx = cx + R * S + 120,
    top = cy - R * S,
    bottom = cy + R * S;
  const pens = pen(),
    { line, circle, rect, text, span } = pens;
  // ---- from the end ----
  if (flange) circle(cx, cy, (flange.D / 2) * S, '#f6f4ee');
  circle(cx, cy, (D / 2) * S, FILL);
  if (pitchD) circle(cx, cy, (pitchD / 2) * S, 'none', THIN);
  if (d) circle(cx, cy, (d / 2) * S, '#fff');
  if (holeCircle)
    for (let i = 0; i < holeCircle.count; i++) {
      const a = (2 * Math.PI * i) / holeCircle.count;
      circle(
        cx + (holeCircle.D / 2) * Math.cos(a) * S,
        cy + (holeCircle.D / 2) * Math.sin(a) * S,
        (holeCircle.hole / 2) * S,
        '#fff',
      );
    }
  line(cx - R * S - 8, cy, cx + R * S + 8, cy, THIN, 0.5, '8 3 2 3');
  line(cx, cy - R * S - 8, cx, cy + R * S + 8, THIN, 0.5, '8 3 2 3');
  span(cx - R * S, bottom + 6, cx + R * S, bottom + 6, `Ø${fig(flange?.D ?? D)}`, 18);
  if (d) span(cx - (d / 2) * S, top - 6, cx + (d / 2) * S, top - 6, `bore Ø${fig(d)}`, -14);
  // ---- along the axis ----
  const ring = (x, len, a, b, fill = FILL) => {
    for (const side of [-1, 1])
      rect(x, side < 0 ? cy - (b / 2) * S : cy + (a / 2) * S, len * S, ((b - a) / 2) * S, fill);
  };
  if (bores) {
    ring(sx, L / 2, bores[0], D);
    ring(sx + (L / 2) * S, L / 2, bores[1], D);
  } else if (d) ring(sx, L, d, D);
  else rect(sx, cy - (D / 2) * S, L * S, D * S, METAL);
  if (flange) ring(sx + flange.at * S, flange.w, d, flange.D, '#ddd9cf');
  line(sx - 12, cy, sx + L * S + 12, cy, THIN, 0.5, '8 3 2 3');
  span(sx, bottom + 6, sx + L * S, bottom + 6, `${fig(L)}`, 18);
  span(sx + L * S + 6, cy - (D / 2) * S, sx + L * S + 6, cy + (D / 2) * S, `Ø${fig(D)}`, 30);
  notes.forEach((t, i) => text(cx, bottom + 66 + i * 18, t, 'middle', 11));
  return sheet(set, pens, W, H);
}

// A lead screw from the side: the crest and root, the starts' flanks, and pitch against lead
function leadScrewDrawing(set) {
  const n = (k) => set.rules[k]?.value ?? 0,
    D = n('diameter'),
    root = n('root_diameter'),
    P = n('pitch'),
    lead = n('lead'),
    starts = n('starts') || 1;
  const L = Math.max(3 * lead, 20),
    S = Math.min(14, 420 / L),
    W = L * S + 240,
    H = D * S + 200,
    x0 = 110,
    cy = H / 2 + 12;
  const pens = pen(),
    { line, rect, text, span } = pens;
  rect(x0, cy - (D / 2) * S, L * S, D * S, METAL);
  for (const side of [-1, 1])
    line(x0, cy + side * (root / 2) * S, x0 + L * S, cy + side * (root / 2) * S, THIN, 0.6, '4 3');
  const lean = (D * S * Math.tan((n('helix_angle') * Math.PI) / 180)) / 2;
  for (let i = 0; i * P <= L + 1e-9; i++) {
    const x = x0 + i * P * S;
    if (x - lean >= x0 && x + lean <= x0 + L * S)
      line(
        x - lean,
        cy + (D / 2) * S,
        x + lean,
        cy - (D / 2) * S,
        i % starts === 0 ? INK : THIN,
        i % starts === 0 ? 1.6 : 0.7,
      );
  }
  line(x0 - 12, cy, x0 + L * S + 12, cy, THIN, 0.5, '8 3 2 3');
  const below = cy + (D / 2) * S + 6,
    above = cy - (D / 2) * S - 6;
  span(x0, below, x0 + P * S, below, `pitch ${fig(P)}`, 18);
  span(x0, below, x0 + lead * S, below, `lead ${fig(lead)}`, 44);
  span(x0 + L * S + 6, cy - (D / 2) * S, x0 + L * S + 6, cy + (D / 2) * S, `Ø${fig(D)}`, 30);
  span(x0 - 6, cy - (root / 2) * S, x0 - 6, cy + (root / 2) * S, `root Ø${fig(root)}`, -18);
  text(
    x0 + (L * S) / 2,
    above - 8,
    `${set.rules.thread?.value ?? ''}, ${fig(starts)} start${starts > 1 ? 's' : ''}, helix ${fig(n('helix_angle'))}°`,
    'middle',
    12,
  );
  text(x0 + (L * S) / 2, below + 72, 'each dark line one start, repeating at the lead', 'middle', 11);
  return sheet(set, pens, W, H);
}

// A short length of belt, teeth along it
function beltDrawing(set) {
  const n = (k) => set.rules[k]?.value ?? 0,
    P = n('pitch'),
    w = n('width'),
    L = P * 8,
    S = 12,
    W = L * S + 220,
    H = w * S + 190,
    x0 = 90,
    cy = H / 2 + 10;
  const pens = pen(),
    { line, rect, text, span } = pens;
  rect(x0, cy - (w / 2) * S, L * S, w * S);
  for (let i = 0; i <= 8; i++) line(x0 + i * P * S, cy - (w / 2) * S, x0 + i * P * S, cy + (w / 2) * S, THIN, 0.7);
  span(x0, cy + (w / 2) * S + 6, x0 + P * S, cy + (w / 2) * S + 6, `pitch ${fig(P)}`, 18);
  span(x0 + L * S + 6, cy - (w / 2) * S, x0 + L * S + 6, cy + (w / 2) * S, `${fig(w)}`, 18);
  text(
    x0 + (L * S) / 2,
    cy + (w / 2) * S + 66,
    `${fig(n('stiffness'))} N per unit strain, pitch line ${n('pitch_line_offset')} beyond the teeth`,
    'middle',
    11,
  );
  text(
    x0 + (L * S) / 2,
    cy + (w / 2) * S + 84,
    `rated ${fig(n('rated_tension'))} N, breaks at ${fig(n('breaking_strength'))} N`,
    'middle',
    11,
  );
  return sheet(set, pens, W, H);
}

// A thread set: the screw in each head form it has, its nuts and washer from above and from the side, and its holes,
// every one dimensioned from the set's own figures, to hold against the standard's table. Seats are level across the
// row: a head stands above the line, a countersunk head sits under it, and a length runs from that line to the tip.
function threadDrawing(set) {
  const n = (k) => (typeof set.rules[k]?.value === 'number' ? set.rules[k].value : 0),
    has = (k) => n(k) > 0,
    says = (k) => String(set.rules[k]?.value ?? '');
  const d = n('major_diameter'),
    P = n('pitch'),
    lengths = Array.isArray(set.rules.lengths?.value) ? set.rules.lengths.value : [];
  const L = lengths.find((l) => l >= 2.5 * d) ?? lengths.at(-1) ?? 3 * d; // a length it is sold in, near three diameters
  const heads = [
    has('head') && { name: 'socket cap', form: 'cap', D: n('head'), k: n('head_height'), key: n('head_key') },
    has('button_head') && {
      name: 'button',
      form: 'button',
      D: n('button_head'),
      k: n('button_head_height'),
      key: n('button_key'),
    },
    has('countersunk_head') && {
      name: `countersunk ${fig(n('countersunk_angle'))}°`,
      form: 'countersunk',
      D: n('countersunk_head'),
      k:
        n('countersunk_head_height') ||
        (n('countersunk_head') - d) / 2 / Math.tan((n('countersunk_angle') * Math.PI) / 360),
      key: n('countersunk_key'),
    },
    has('hex_head_flats') && {
      name: 'hexagon',
      form: 'hex',
      D: n('hex_head_flats'),
      k: n('hex_head_height'),
      note: 'across flats',
    },
    has('pan_head') && {
      name: 'pan',
      form: 'pan',
      D: n('pan_head'),
      k: n('pan_head_height'),
      note: says('pan_head_drive'),
    },
  ].filter(Boolean);
  if (!heads.length) heads.push({ name: 'thread', form: 'stud', D: d, k: 0 });
  const nuts = [
    has('nut_flats') && { name: 'hexagon nut', s: n('nut_flats'), m: n('nut_height'), sides: 6 },
    has('square_nut_flats') && { name: 'square nut', s: n('square_nut_flats'), m: n('square_nut_height'), sides: 4 },
    has('lock_nut_height') && {
      name: 'lock nut',
      s: n('lock_nut_flats') || n('nut_flats'),
      m: n('lock_nut_height'),
      sides: 6,
    },
    has('washer_diameter') && {
      name: 'washer',
      s: n('washer_diameter'),
      m: n('washer_thickness'),
      bore: n('washer_bore'),
    },
  ].filter(Boolean);
  const holes = [
    ['tap drill', 'tap_drill'],
    ['close', 'clearance_close'],
    ['normal', 'clearance'],
    ['loose', 'clearance_loose'],
    ['pilot in plastic', 'pilot'],
    ['insert hole', 'insert_hole'],
  ]
    .filter(([, k]) => has(k))
    .map(([name, k]) => ({
      name,
      D: n(k),
      ring:
        k === 'insert_hole'
          ? n('insert_diameter')
          : k === 'pilot'
            ? n('pilot_boss')
            : k.startsWith('clearance')
              ? d
              : 0,
    })); // (dashed round a hole: an insert's knurls, a pilot's boss; grey inside one: the thread passing through)
  const widest = Math.max(
      d,
      ...heads.map((h) => h.D),
      ...nuts.map((x) => x.s),
      ...holes.map((h) => Math.max(h.D, h.ring)),
    ),
    S = Math.max(3, Math.min(16, 90 / widest));
  const col = widest * S + 84,
    count = Math.max(heads.length, nuts.length, 3),
    X = (i) => 60 + col * (i + 0.5);
  const big = Math.max(0, ...holes.map((h) => Math.max(h.D, h.ring))) * S,
    holeCol = Math.max(big + 64, Math.min(col, (count * col) / Math.max(holes.length, 1))),
    HX = (i) => 60 + holeCol * (i + 0.5); // (holes are small: their row is spaced closer, so six fit under four screws)
  const W = Math.max(count * col, holes.length * holeCol) + 80;
  const pens = pen(),
    { out, line, circle, rect, text, span } = pens,
    poly = (pts, fill = FILL) =>
      out.push(
        `<polygon points="${pts.map(([a, b]) => `${fig(a)},${fig(b)}`).join(' ')}" fill="${fill}" stroke="${INK}" stroke-width="1.2"/>`,
      );
  // ---- the screws, from the side ----
  const maxK = Math.max(...heads.map((h) => (h.form === 'countersunk' ? 0 : h.k))),
    yFace = 92 + maxK * S,
    yTip = yFace + L * S,
    root = (has('root_diameter') ? (d - n('root_diameter')) / 2 : 0.6134 * P) * S; // (its root where the set gives one; else an external thread is 0.6134 of its pitch deep: ISO 68-1)
  heads.forEach((h, i) => {
    const cx = X(i),
      r = (h.D / 2) * S,
      kS = h.k * S,
      sunk = h.form === 'countersunk',
      top = sunk ? yFace : yFace - kS,
      under = sunk ? yFace + kS : yFace;
    rect(cx - (d / 2) * S, under, d * S, yTip - under, METAL);
    for (const side of [-1, 1])
      line(cx + side * ((d / 2) * S - root), under + 2, cx + side * ((d / 2) * S - root), yTip, THIN, 0.6, '4 3');
    if (h.form === 'cap' || h.form === 'hex') rect(cx - r, top, 2 * r, kS, METAL);
    if (h.form === 'pan')
      out.push(
        `<rect x="${fig(cx - r)}" y="${fig(top)}" width="${fig(2 * r)}" height="${fig(kS)}" rx="${fig(Math.min(kS, r) * 0.45)}" fill="${METAL}" stroke="${INK}" stroke-width="1.2"/>`,
      );
    if (h.form === 'button') {
      const R = (r * r + kS * kS) / (2 * kS);
      out.push(
        `<path d="M ${fig(cx - r)} ${fig(yFace)} A ${fig(R)} ${fig(R)} 0 0 1 ${fig(cx + r)} ${fig(yFace)} Z" fill="${METAL}" stroke="${INK}" stroke-width="1.2"/>`,
      );
    }
    if (sunk)
      poly(
        [
          [cx - r, top],
          [cx + r, top],
          [cx + (d / 2) * S, under],
          [cx - (d / 2) * S, under],
        ],
        METAL,
      );
    if (h.key) {
      const kw = (h.key / 2) * S,
        deep = Math.min(kS * 0.6, h.key * S);
      for (const side of [-1, 1]) line(cx + side * kw, top, cx + side * kw, top + deep, THIN, 0.7, '3 2');
      line(cx - kw, top + deep, cx + kw, top + deep, THIN, 0.7, '3 2');
    }
    if (h.form !== 'stud') span(cx - r, top - 6, cx + r, top - 6, `${h.form === 'hex' ? '' : 'Ø'}${fig(h.D)}`, -14);
    if (h.k) span(cx + r + 6, top, cx + r + 6, top + kS, fig(h.k), 12);
    if (i === 0) {
      span(cx - (d / 2) * S, yTip + 6, cx + (d / 2) * S, yTip + 6, `Ø${fig(d)}`, 14);
      span(cx - Math.max(r, (d / 2) * S) - 6, yFace, cx - Math.max(r, (d / 2) * S) - 6, yTip, fig(L), -14);
    }
    text(cx, yTip + 58, h.name);
    const under2 = [h.key ? `key ${fig(h.key)}` : '', h.note || ''].filter(Boolean).join(', ');
    if (under2) text(cx, yTip + 74, under2, 'middle', 11);
  });
  line(40, yFace, W - 40, yFace, THIN, 0.5, '8 3 2 3');
  // ---- nuts and the washer: from above, then from the side ----
  const tall = Math.max(0, ...nuts.map((x) => (x.sides === 6 ? (x.s * 2) / Math.sqrt(3) : x.s))) * S,
    yPlan = yTip + 104 + tall / 2,
    ySide = yPlan + tall / 2 + 48,
    maxM = Math.max(0, ...nuts.map((x) => x.m)) * S;
  nuts.forEach((x, i) => {
    const cx = X(i),
      r = (x.s / 2) * S,
      across = x.sides === 6 ? (x.s * S) / Math.sqrt(3) : r;
    if (x.sides === 6)
      poly(
        [
          [r, across / 2],
          [0, across],
          [-r, across / 2],
          [-r, -across / 2],
          [0, -across],
          [r, -across / 2],
        ].map(([a, b]) => [cx + a, yPlan + b]),
      );
    else if (x.sides === 4) rect(cx - r, yPlan - r, 2 * r, 2 * r);
    else circle(cx, yPlan, r, FILL);
    circle(cx, yPlan, ((x.bore || d) / 2) * S, '#fff');
    span(cx - r, yPlan + tall / 2 + 4, cx + r, yPlan + tall / 2 + 4, `${x.sides ? '' : 'Ø'}${fig(x.s)}`, 14);
    const half = x.sides === 6 ? across : r;
    rect(cx - half, ySide, 2 * half, x.m * S, METAL);
    span(cx + half + 6, ySide, cx + half + 6, ySide + x.m * S, fig(x.m), 12);
    text(cx, ySide + maxM + 20, x.name);
    if (x.bore) text(cx, ySide + maxM + 36, `hole Ø${fig(x.bore)}`, 'middle', 11);
    else if (x.sides) text(cx, ySide + maxM + 36, 'across flats', 'middle', 11);
  });
  // ---- the holes ----
  const yHole = (nuts.length ? ySide + maxM + 62 : yTip + 104) + big / 2;
  holes.forEach((h, i) => {
    const cx = HX(i);
    if (h.ring > h.D)
      out.push(
        `<circle cx="${fig(cx)}" cy="${fig(yHole)}" r="${fig((h.ring / 2) * S)}" fill="none" stroke="${THIN}" stroke-width="0.8" stroke-dasharray="4 3"/>`,
      );
    circle(cx, yHole, (h.D / 2) * S, '#fff');
    if (h.ring && h.ring < h.D)
      out.push(
        `<circle cx="${fig(cx)}" cy="${fig(yHole)}" r="${fig((h.ring / 2) * S)}" fill="${METAL}" stroke="${THIN}" stroke-width="0.8"/>`,
      );
    span(cx - (h.D / 2) * S, yHole + big / 2 + 4, cx + (h.D / 2) * S, yHole + big / 2 + 4, `Ø${fig(h.D)}`, 14);
    text(cx, yHole + big / 2 + 50, h.name);
  });
  // ---- what a drawing can't show ----
  const notes = [
    `${says('thread')}, ${says('thread_form')}: pitch ${fig(P)}${has('pitch_fine') ? `, fine ${fig(n('pitch_fine'))}` : ''}${has('set_screw_key') ? `, set screw key ${fig(n('set_screw_key'))}` : ''}${says('thread_form') === 'unified' ? ' (divide by 25.4 for the inch table)' : ''}`,
    lengths.length ? `socket cap lengths: ${lengths.map(fig).join(', ')}` : '',
    has('proof_stress')
      ? `${has('property_class') ? `class ${fig(n('property_class'))}: ` : ''}proof stress ${fig(n('proof_stress'))} MPa${has('stainless_proof_stress') ? `; ${says('stainless_class')}: ${fig(n('stainless_proof_stress'))} MPa` : ''}`
      : '',
    has('insert_hole')
      ? `insert${has('insert_diameter') ? ` Ø${fig(n('insert_diameter'))}` : ''}${has('insert_length') ? ` × ${fig(n('insert_length'))} long` : ''} (dashed) in a Ø${fig(n('insert_hole'))} hole${has('insert_taper') ? `, tapered ${fig(n('insert_taper'))}°` : ''}${has('insert_wall') ? `, ${fig(n('insert_wall'))} of wall round it at least` : ''}`
      : '',
    has('pilot')
      ? `pilot Ø${fig(n('pilot'))}${has('pilot_depth') ? `, ${fig(n('pilot_depth'))} deep at least` : ''}${has('pilot_boss') ? `, in a boss of Ø${fig(n('pilot_boss'))} at least (dashed)` : ''}: a starting figure, your printer's measured one comes first`
      : '',
  ].filter(Boolean);
  const yNotes = holes.length ? yHole + big / 2 + 80 : nuts.length ? ySide + maxM + 66 : yTip + 104;
  notes.forEach((t, i) => text(40, yNotes + i * 17, t, 'start', 11));
  return sheet(set, pens, Math.max(W, 620), yNotes + notes.length * 17 - 50);
}

// ---------- profiles, slots and slot nuts ----------
const pathOf = (loops, X, Y) =>
  loops.map((l) => `M ${l.map(([x, y]) => `${fig(X(x))} ${fig(Y(y))}`).join(' L ')} Z`).join(' ');
const sig = (x, n = 4) => String(+Number(x).toPrecision(n));

// A profile's section to scale, with what a sheet's drawing dimensions (size, slot, bore, corner), and under it the
// sheet's section figures beside what the drawn outline comes to
function profileDrawing(set, g) {
  const m = profileModel(set, {}, g),
    o = outline(m),
    s = section(m),
    W = m.width,
    H = m.height;
  const S = Math.min(18, 380 / Math.max(W, H)),
    sheetW = Math.max(W * S + 330, 640),
    cx = 130 + (W * S) / 2,
    cy = 110 + (H * S) / 2,
    X = (x) => cx + x * S,
    Y = (y) => cy - y * S;
  const pens = pen(),
    { out, line, text, span } = pens;
  out.push(
    `<path d="${pathOf(o.loops, X, Y)}" fill="${METAL}" fill-rule="evenodd" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`,
  );
  line(X(-W / 2) - 10, Y(0), X(W / 2) + 10, Y(0), THIN, 0.5, '8 3 2 3');
  line(X(0), Y(H / 2) - 10, X(0), Y(-H / 2) + 10, THIN, 0.5, '8 3 2 3');
  span(X(-W / 2), Y(-H / 2) + 6, X(W / 2), Y(-H / 2) + 6, fig(W), 22);
  span(X(-W / 2) - 6, Y(H / 2), X(-W / 2) - 6, Y(-H / 2), fig(H), -22);
  // the slot nearest the top right: its opening and cavity above, its lip and depth at the side
  const face = ['top', 'back', 'bottom', 'front'].find((f) => m.faces[f].some((p) => p.slot)),
    notes = [];
  if (face && !o.measured) {
    const p = m.faces[face].filter((q) => q.slot).at(-1),
      sl = m.slots[p.slot],
      top = face === 'top' || face === 'bottom',
      sign = face === 'top' || face === 'back' ? 1 : -1;
    if (top) {
      const y0 = Y(p.at[1]) - sign * 6,
        d = -sign * 14;
      span(X(p.at[0] - sl.mouth / 2), y0, X(p.at[0] + sl.mouth / 2), y0, fig(sl.mouth), d);
      span(
        X(p.at[0] - sl.cavityWidth / 2),
        y0 - sign * 24,
        X(p.at[0] + sl.cavityWidth / 2),
        y0 - sign * 24,
        fig(sl.cavityWidth),
        d,
      );
      const x0 = X(W / 2) + 6;
      span(x0, Y(p.at[1]), x0, Y(p.at[1] - sign * sl.lip), fig(sl.lip), 16);
      span(x0 + 44, Y(p.at[1]), x0 + 44, Y(p.at[1] - sign * sl.cavityDepth), fig(sl.cavityDepth), 16);
    } else {
      const x0 = X(p.at[0]) + sign * 6,
        d = sign * 14;
      span(x0, Y(p.at[1] + sl.mouth / 2), x0, Y(p.at[1] - sl.mouth / 2), fig(sl.mouth), d);
      span(
        x0 + sign * 30,
        Y(p.at[1] + sl.cavityWidth / 2),
        x0 + sign * 30,
        Y(p.at[1] - sl.cavityWidth / 2),
        fig(sl.cavityWidth),
        d,
      );
      const y0 = Y(-H / 2) + 6;
      span(X(p.at[0]), y0 + 40, X(p.at[0] - sign * sl.lip), y0 + 40, fig(sl.lip), 14);
      span(X(p.at[0]), y0 + 70, X(p.at[0] - sign * sl.cavityDepth), y0 + 70, fig(sl.cavityDepth), 14);
    }
    const families = [
      ...new Set(
        Object.values(m.faces)
          .flat()
          .map((q) => q.slot ?? 'closed'),
      ),
    ];
    notes.push(
      `slot: ${families.join(', ')}${families.length > 1 ? ` (${['top', 'bottom', 'front', 'back'].map((f) => `${f} ${m.faces[f].map((q) => q.slot ?? 'closed').join(' | ')}`).join('; ')})` : ''}: ${fig(sl.mouth)} wide, ${fig(sl.cavityWidth)} under lips ${fig(sl.lip)} thick, ${fig(sl.cavityDepth)} deep, floor ${fig(sl.floorWidth)}`,
    );
  }
  if (o.measured) notes.push(`drawn from its outline: ${esc(o.source)}`);
  const kinds = ['cell', 'given', 'corner'].map((w) => m.bores.filter((b) => b.where === w)).filter((l) => l.length);
  for (const list of kinds)
    notes.push(
      `${list.length} × ${list[0].where === 'corner' ? 'corner hole' : 'bore'} Ø${fig(list[0].diameter)}${list[0].thread ? `, taps ${esc(list[0].thread)}${list[0].tapDrill ? ` (tap drill Ø${fig(list[0].tapDrill)})` : ''}` : ''}`,
    );
  if (m.bores.length) {
    const b = m.bores.find((q) => q.where !== 'corner') ?? m.bores[0],
      a = X(b.at[0]) + (b.diameter / 2) * S * 0.7,
      c = Y(b.at[1]) + (b.diameter / 2) * S * 0.7;
    line(a, c, a + 26, c + 26, THIN, 0.8);
    text(a + 30, c + 34, `Ø${fig(b.diameter)}`, 'start');
  }
  if (m.cornerRadius) text(X(W / 2) + 8, Y(H / 2) - 8, `R${fig(m.cornerRadius)}`, 'start', 11);
  if (m.wall) notes.push(`wall ${fig(m.wall)}`);
  if (m.hollows.length) notes.push(`${m.hollows.length} × corner hollow ${fig(m.hollows[0].width)} square`);
  if (m.chambers.length) notes.push(`${m.chambers.length} × hollow between cells, ${fig(m.chambers[0].width)} wide`);
  notes.push(
    `${m.family}${m.cells[0] * m.cells[1] > 1 ? `, ${m.cells[0]} × ${m.cells[1]} cells of ${fig(m.pitch[0])}${m.absent?.length ? ` with ${m.absent.length} not there` : ''}` : ''}${m.material ? `, ${m.material.alloy ? `${esc(m.material.alloy)} (${m.material.name})` : m.material.name}` : ''}`,
  );
  if (m.supply.lengths.length || m.supply.cutMax)
    notes.push(
      [
        m.supply.lengths.length ? `sold as ${m.supply.lengths.map(fig).join(', ')}` : '',
        m.supply.cutMax
          ? `cut ${fig(m.supply.cutMin ?? 0)} to ${fig(m.supply.cutMax)}${m.supply.cutTolerance != null ? ` ±${fig(m.supply.cutTolerance)}` : ''}`
          : '',
        m.supply.straightness != null ? `straight within ${fig(m.supply.straightness)} mm/m` : '',
        m.supply.twist != null ? `twist within ${fig(m.supply.twist)}°/m` : '',
      ]
        .filter(Boolean)
        .join('; '),
    );
  // the table: what the sheet says, what the outline comes to
  const rows = [
    ['area, mm²', 'area', s.area],
    ['second moment about x, mm⁴', 'inertiaX', s.inertiaX],
    ['second moment about y, mm⁴', 'inertiaY', s.inertiaY],
    ['torsion constant, mm⁴', 'torsion', s.torsion],
    ['mass, kg/m', 'massPerMetre', s.massPerMetre],
  ];
  const ty = Y(-H / 2) + 120,
    tx = 40,
    col = [0, 230, 330, 440];
  ['', 'sheet', o.measured ? 'measured' : 'drawn', 'difference'].forEach((t, i) =>
    text(tx + col[i], ty, t, i ? 'end' : 'start', 11),
  );
  line(tx, ty + 6, tx + 450, ty + 6, THIN, 0.6);
  rows.forEach(([label, k, got], i) => {
    const y = ty + 24 + i * 18,
      c = s.sheet[k];
    text(tx, y, label, 'start', 11);
    text(tx + col[1], y, m.sheet[k] != null ? sig(m.sheet[k]) : 'not given', 'end', 11);
    text(tx + col[2], y, got != null ? sig(got) : 'no material', 'end', 11);
    text(tx + col[3], y, c ? `${c.difference >= 0 ? '+' : ''}${(c.difference * 100).toFixed(1)}%` : '', 'end', 11);
  });
  const ny = ty + 24 + rows.length * 18 + 14;
  notes.forEach((t, i) => text(tx, ny + i * 17, t, 'start', 11));
  return sheet(set, pens, sheetW, ny + notes.length * 17 - 44);
}

// A slot cut into a block of metal, every figure of its family dimensioned
function slotDrawing(set, g) {
  const sl = slotModel(set, {}, g),
    block = sl.cavityWidth + 8,
    deep = sl.cavityDepth + 4,
    S = Math.min(30, 380 / block),
    W = block * S + 300,
    x0 = 110 + (block * S) / 2,
    y0 = 110,
    X = (u) => x0 + u * S,
    Y = (v) => y0 + v * S;
  const pens = pen(),
    { out, line, text, span } = pens,
    pts = [[-block / 2, 0], ...slotPath(sl), [block / 2, 0], [block / 2, deep], [-block / 2, deep]];
  out.push(
    `<path d="M ${pts.map(([u, v]) => `${fig(X(u))} ${fig(Y(v))}`).join(' L ')} Z" fill="${METAL}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`,
  );
  line(X(0), Y(0) - 14, X(0), Y(deep) + 10, THIN, 0.5, '8 3 2 3');
  span(X(-sl.opening / 2), Y(0) - 6, X(sl.opening / 2), Y(0) - 6, fig(sl.opening), -14);
  if (sl.trackWidth)
    span(X(-sl.trackWidth / 2), Y(0) - 34, X(sl.trackWidth / 2), Y(0) - 34, `track ${fig(sl.trackWidth)}`, -14);
  span(X(-sl.cavityWidth / 2), Y(deep) + 6, X(sl.cavityWidth / 2), Y(deep) + 6, fig(sl.cavityWidth), 16);
  if (sl.floorWidth < sl.cavityWidth)
    span(X(-sl.floorWidth / 2), Y(deep) + 46, X(sl.floorWidth / 2), Y(deep) + 46, `floor ${fig(sl.floorWidth)}`, 16);
  span(X(block / 2) + 6, Y(0), X(block / 2) + 6, Y(sl.lip), fig(sl.lip), 16);
  span(X(block / 2) + 56, Y(0), X(block / 2) + 56, Y(sl.cavityDepth), fig(sl.cavityDepth), 16);
  const notes = [
    `opening ${fig(sl.opening)}, lip ${fig(sl.lip)}${sl.lipAngle ? ` sloping ${fig(sl.lipAngle)}°` : ''}, ${fig(sl.cavityWidth)} wide under the lips, ${fig(sl.cavityDepth)} deep`,
    sl.floorWidth < sl.cavityWidth
      ? `walls straight to ${fig(sl.straight)} below the face, then flanks at ${fig(sl.flankAngle)}° to a floor of ${fig(sl.floorWidth)}`
      : 'straight walls',
    sl.trackWidth ? `V mouth ${fig(sl.trackWidth)} across at ${fig(sl.trackAngle)}°` : '',
    `takes the nuts of ${esc(sl.nutFamily)}`,
  ].filter(Boolean);
  const ny = Y(deep) + 110;
  notes.forEach((t, i) => text(40, ny + i * 17, t, 'start', 11));
  return sheet(set, pens, Math.max(W, 620), ny + notes.length * 17 - 44);
}

// A slot nut from above and from the side
function nutDrawing(set) {
  const n = (k) => (typeof set.rules[k]?.value === 'number' ? set.rules[k].value : 0),
    says = (k) => String(set.rules[k]?.value ?? ''),
    L = n('length'),
    w = n('width'),
    h = n('height'),
    d = parseFloat(says('thread').replace(/^[^0-9]*/, '')) || 0;
  const S = Math.min(24, 260 / Math.max(L, w, 1)),
    pens = pen(),
    { line, circle, rect, text, span } = pens,
    x0 = 90,
    y0 = 100;
  rect(x0, y0, L * S, w * S, METAL);
  if (d) circle(x0 + (L * S) / 2, y0 + (w * S) / 2, (d / 2) * S, '#fff');
  span(x0, y0 + w * S + 6, x0 + L * S, y0 + w * S + 6, fig(L), 16);
  span(x0 + L * S + 6, y0, x0 + L * S + 6, y0 + w * S, fig(w), 16);
  const y1 = y0 + w * S + 80;
  rect(x0, y1, L * S, h * S, METAL);
  span(x0 + L * S + 6, y1, x0 + L * S + 6, y1 + h * S, fig(h), 16);
  line(x0 + (L * S) / 2, y0 - 10, x0 + (L * S) / 2, y1 + h * S + 10, THIN, 0.5, '8 3 2 3');
  const ny = y1 + h * S + 50;
  [
    `${esc(says('nut_kind'))} nut, ${esc(says('thread'))}, for ${esc(says('slot'))}`,
    says('nut_entry') === 'end' ? 'goes in from an open end of the slot' : 'goes in anywhere along the slot',
  ].forEach((t, i) => text(40, ny + i * 17, t, 'start', 11));
  return sheet(set, pens, Math.max(L * S + 260, 520), ny - 10);
}
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function drawing(set, vocab, g = { load: () => undefined, problems: [] }) {
  if (set.part === 'profile') return profileDrawing(set, g);
  if (set.part === 'slot') return slotDrawing(set, g);
  if (set.part === 'slot_nut') return nutDrawing(set);
  if (set.part === 'thread') return threadDrawing(set);
  if (set.part === 'bearing') return bearingDrawing(set);
  if (set.part === 'driver') return driverDrawing(set);
  const v = (k) => set.rules[k]?.value ?? 0;
  if (set.part === 'leadscrew') return leadScrewDrawing(set);
  if (set.part === 'belt') return beltDrawing(set);
  if (set.part === 'linear_bearing')
    return roundDrawing(set, {
      D: v('outer_diameter'),
      d: v('bore'),
      L: v('length'),
      notes: [`linear bearing: ${fig(v('dynamic_rating'))} N dynamic, ${fig(v('static_rating'))} N static`],
    });
  if (set.part === 'nut') {
    return roundDrawing(set, {
      D: v('body_diameter'),
      d: v('diameter'),
      L: v('length'),
      flange: { D: v('flange_diameter'), w: v('flange_width'), at: v('flange_offset') },
      circle: { D: v('hole_circle'), count: v('hole_count'), hole: v('mount_hole_diameter') || 3.5 },
      notes: [
        `${set.rules.thread?.value ?? ''}, ${set.rules.material?.value ?? ''}, lead ${fig(v('lead'))}`,
        `${fig(v('hole_count'))} × Ø${fig(v('mount_hole_diameter'))} on Ø${fig(v('hole_circle'))}`,
      ],
    });
  }
  if (set.part === 'coupler')
    return roundDrawing(set, {
      D: v('outer_diameter'),
      L: v('length'),
      bores: [v('bore_a'), v('bore_b')],
      d: 0,
      notes: [`bores Ø${fig(v('bore_a'))} and Ø${fig(v('bore_b'))}`, String(set.rules.style?.value ?? '')],
    });
  if (set.part === 'pulley' || set.part === 'idler')
    return roundDrawing(set, {
      D: v('outer_diameter'),
      d: v('bore'),
      L: v('body_width'),
      pitchD: v('pitch_diameter'),
      notes: [
        set.part === 'pulley'
          ? `${fig(v('teeth'))} teeth, pitch circle Ø${fig(v('pitch_diameter'))} (thin), across the teeth Ø${fig(v('tooth_diameter'))}`
          : `${set.rules.toothed?.value === 'yes' ? `${fig(v('teeth'))} teeth` : 'smooth'}, for ${fig(v('belt_width'))} mm belt`,
        set.part === 'pulley' ? `for ${fig(v('belt_width'))} mm belt` : '',
      ],
    });
  if (set.part === 'rod')
    return roundDrawing(set, {
      D: v('diameter'),
      L: 40,
      notes: [`${String(set.rules.tolerance?.value ?? '')}; ${String(set.rules.hardness?.value ?? '')}`],
    });
  const get = (k) => {
      const r = set.rules[set.interface?.[k] ?? k];
      return r?.value;
    },
    n = (k, d = 0) => {
      const x = get(k);
      return typeof x === 'number' ? x : d;
    };
  if (!set.part && !Object.keys(set.interface || {}).some((k) => k.startsWith('body_')))
    throw new Error(
      `rule set "${set.name}" doesn't say what shape it is (no body_ names in it, or "part", or "interface"): there's nothing to draw`,
    );
  const shape = get('body_shape') ?? 'box',
    round = shape === 'round',
    w = round ? n('body_diameter') : n('body_width'),
    d = round ? w : shape === 'square' ? w : n('body_depth', n('body_width'));
  const tabs = n('mount_tab_length'),
    off = n('boss_offset'),
    cx = tabs ? -off : 0,
    cy = tabs ? 0 : -off; // the body's centre, from the shaft
  const spacing = n('mount_hole_spacing'),
    pattern = get('mount_pattern'),
    hole = n('mount_hole_diameter') || parseFloat(String(get('mount_hole_thread') ?? '').slice(1)) || 2;
  const holes = !spacing
    ? []
    : pattern === 'square'
      ? [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([a, b]) => [cx + (a * spacing) / 2, cy + (b * spacing) / 2])
      : [
          [cx - spacing / 2, cy],
          [cx + spacing / 2, cy],
        ];
  const earR = n('mount_ear_radius'),
    reach = Math.max(w / 2, d / 2, spacing / 2 + (earR || hole), tabs / 2) + 2,
    shaftD = n('shaft_diameter'),
    bossD = n('boss_diameter');
  const L = n('body_length'),
    top = n('body_top'),
    bossH = n('boss_height'),
    shaftL = n('shaft_length'),
    flat = n('shaft_flat_length'),
    flats = n('shaft_flats'),
    across = n('shaft_flat_across');
  // scaled so a small part fills the sheet as a large one does
  const scale = 300 / (2 * reach + Math.max(L + top, shaftL + L, 10)) / 1.4,
    S = Math.max(3, Math.min(12, scale));
  const W = 2 * reach * S + (L + Math.max(shaftL, top + bossH) + 8) * S + 200,
    H = Math.max(2 * reach * S + 150, 280);
  const fx = reach * S + 70,
    fy = H / 2 + 8,
    X = (x) => fx + x * S,
    Y = (y) => fy - y * S; // the face view, shaft at the origin
  const sx = fx + reach * S + 90 + L * S,
    SX = (z) => sx + z * S,
    SY = (y) => fy - y * S; // the side view: z along the sheet, the mounting face at z = 0
  const pens = pen(),
    { out, line, circle, rect, text, span } = pens;
  // ---- the face, from the shaft's end ----
  if (tabs) rect(X(cx - tabs / 2), Y(cy + d / 2), tabs * S, d * S, '#f6f4ee');
  for (const [hx, hy] of earR ? holes : []) circle(X(hx), Y(hy), earR * S, '#f6f4ee');
  if (shape === 'square') {
    const c = n('body_corner'),
      h = w / 2;
    const p = [
      [-h + c, -h],
      [h - c, -h],
      [h, -h + c],
      [h, h - c],
      [h - c, h],
      [-h + c, h],
      [-h, h - c],
      [-h, -h + c],
    ]
      .map(([a, b]) => `${fig(X(cx + a))},${fig(Y(cy + b))}`)
      .join(' ');
    out.push(`<polygon points="${p}" fill="${FILL}" stroke="${INK}" stroke-width="1.2"/>`);
  } else if (round) circle(X(cx), Y(cy), (w / 2) * S, FILL);
  else rect(X(cx - w / 2), Y(cy + d / 2), w * S, d * S);
  if (bossD) circle(X(0), Y(0), (bossD / 2) * S, '#ddd9cf');
  if (shaftD) circle(X(0), Y(0), (shaftD / 2) * S, METAL);
  if (flats && across) {
    const a = flats === 2 ? across / 2 : across - shaftD / 2,
      c = Math.sqrt(Math.max(0, (shaftD / 2) ** 2 - a ** 2));
    line(X(-c), Y(a), X(c), Y(a), INK, 1.4);
    if (flats === 2) line(X(-c), Y(-a), X(c), Y(-a), INK, 1.4);
  }
  for (const [hx, hy] of holes) circle(X(hx), Y(hy), (hole / 2) * S, '#fff');
  line(X(-reach), Y(0), X(reach), Y(0), THIN, 0.5, '8 3 2 3');
  line(X(0), Y(-reach), X(0), Y(reach), THIN, 0.5, '8 3 2 3');
  const bottom = Y(Math.min(cy - d / 2, -reach + 2)),
    topY = Y(Math.max(cy + d / 2, 0));
  if (!round && !tabs) span(X(cx - w / 2), bottom, X(cx + w / 2), bottom, `${fig(w)}`, 18);
  if (round) span(X(cx - w / 2), bottom, X(cx + w / 2), bottom, `Ø${fig(w)}`, 18);
  if (tabs) span(X(cx - tabs / 2), bottom, X(cx + tabs / 2), bottom, `tabs ${fig(tabs)}`, 18);
  if (spacing) span(X(holes[0][0]), bottom, X(holes[1][0]), bottom, `holes ${fig(spacing)}`, 40);
  if (bossD) span(X(-bossD / 2), topY, X(bossD / 2), topY, `boss Ø${fig(bossD)}`, -14);
  if (off) {
    text(X(reach), Y(reach) + 2, `shaft ${fig(off)} from centre`, 'end');
  }
  const thread = get('mount_hole_thread'),
    holeNote = thread
      ? `${holes.length} × ${thread}${n('mount_hole_depth') ? `, ${fig(n('mount_hole_depth'))} deep` : ''}`
      : hole
        ? `${holes.length} × Ø${fig(hole)}`
        : '';
  if (holeNote) text(fx, bottom + 78, holeNote);
  // ---- the side, shaft to the right ----
  const halfH = (d / 2) * S;
  if (L) rect(SX(-L), SY(cy + d / 2), L * S, d * S);
  if (top) rect(SX(0), SY(cy + d / 2), top * S, d * S);
  const bossAt = top;
  if (bossH) rect(SX(bossAt), SY(bossD / 2), bossH * S, bossD * S, '#ddd9cf');
  if (shaftL) rect(SX(bossAt), SY(shaftD / 2), (shaftL + (top ? bossH : 0)) * S, shaftD * S, METAL);
  if (flat) {
    const tip = bossAt + (top ? bossH : 0) + shaftL;
    const a = flats === 2 ? across / 2 : across - shaftD / 2;
    line(SX(tip - flat), SY(a), SX(tip), SY(a), INK, 1.2);
    if (flats === 2) line(SX(tip - flat), SY(-a), SX(tip), SY(-a), INK, 1.2);
  }
  line(SX(0), SY(reach), SX(0), SY(-reach), THIN, 0.6, '4 3');
  text(SX(0), SY(reach) - 6, 'mounting face', 'middle', 10);
  const under = SY(cy - d / 2) + halfH * 0 + 6;
  if (L) span(SX(-L), under, SX(0), under, `${fig(L)}`, 14);
  if (shaftL)
    span(SX(top + (top ? bossH : 0)), under, SX(top + (top ? bossH : 0) + shaftL), under, `shaft ${fig(shaftL)}`, 36);
  if (flat)
    span(
      SX(top + (top ? bossH : 0) + shaftL - flat),
      SY(shaftD / 2) - 4,
      SX(top + (top ? bossH : 0) + shaftL),
      SY(shaftD / 2) - 4,
      `flat ${fig(flat)}`,
      -14,
    );
  if (bossH) text(SX(bossAt + bossH / 2), under + 74, `boss ${fig(bossH)} high`, 'middle', 11);
  return sheet(set, pens, W, H);
}

// ---------- a draft from a datasheet's text ----------
// A figure and its unit, as a sheet prints it: "5 mm", "0.59 N m", "160 °C", "2680 ± 130 MPa". A unit with a slash
// is read whole (mm/s, g/cm³, kJ/m²); one the list has no whole for ("g/10 min", "mm/" at a line's end) is no figure,
// never the unit before the slash: "300 mm/s" is a speed, not a length (issue #528). The longer spellings come first,
// so °C is a temperature and only a bare ° an angle. Written as the sheet spells it, but a power spelled as a plain
// digit (g/cm3) is written as the kit's sets write it (g/cm³), and a figure in a unit the kit's sets don't use as
// theirs do (issue #861): GPa and kPa as MPa (2.1 GPa is 2100 MPa), Ω as ohm. Suited to the text of a part's sheet
// (a motor, a bearing, a profile) and a plastic's (strengths, moduli, temperatures, density); a sheet that is a
// picture of its tables has no text to read.
const UNIT_NAMES = [
  'g/cm³',
  'g/cm3',
  'kg/m³',
  'kg/m3',
  'mm/s',
  'kJ/m²',
  'kJ/m2',
  'MPa',
  'GPa',
  'kPa',
  '°C',
  'mm',
  'N\\s?m',
  'N\\.m',
  'Ncm',
  'N\\.cm',
  'kg\\s?cm',
  'kgf?\\.?cm',
  'V',
  'A',
  'mH',
  'Ω',
  '\u2126',
  'ohm',
  'rpm',
  'RPM',
  'Hz',
  'kg',
  'g',
  '°',
];
// A spread is "± 130", "+/- 130" or "+- 130". A figure is never the spread of one ("2,680 ± 130 MPa" is not 130 MPa),
// nor what follows a slash or a comma: "2,680 MPa" and "1,24 g/cm³" are read as nothing, never as 680 MPa or 24
// g/cm³ (a comma in a figure is a thousands mark on one sheet and a decimal point on another). A range is two figures
// joined by a dash or "to" before one unit: "190-230 °C", "190 – 230 °C", "-40 to 85 °C" (issue #861).
const SPREAD = String.raw`(?:±|\+\/-|\+-)`,
  FIGURE = String.raw`(-?\d+(?:\.\d+)?)(?![\d,]\d)`,
  TO = String.raw`\s*(?:[-–—~]|to(?=\s))\s*`;
const UNITS = new RegExp(
  String.raw`(?<![\d.,]|[±\/]-?\s*|\+-\s*|\+(?=-))${FIGURE}(?:${TO}${FIGURE}|\s*${SPREAD}\s*(\d+(?:\.\d+)?))?\s*(?:(%)(?!\/)|(${UNIT_NAMES.join('|')})(?![\p{L}\d\/²³]))`,
  'gu',
);
const SPELLED = { 'g/cm3': 'g/cm³', 'kg/m3': 'kg/m³', 'kJ/m2': 'kJ/m²', Ω: 'ohm', '\u2126': 'ohm' },
  // a unit written as another, by the power of ten it is multiplied by: 2.1 GPa is 2100 MPa, 350 kPa 0.35 MPa
  SCALED = { GPa: ['MPa', 3], kPa: ['MPa', -3] };
const placesOf = (t) => (t.split('.')[1] ?? '').length;
/**
 * Every figure in lines of text, with its unit; low and high where the sheet gives a spread (± 130) or a range
 * (190-230, whose value is then its middle), to the figure's own places (12.2 ± 0.4 is 11.8 to 12.6, not
 * 11.799999999999999). A figure in GPa or kPa comes as MPa and one in Ω as ohm, with "read" saying what the sheet had.
 * @param {string[]} lines
 * @returns {{ value: number, unit: string, low?: number, high?: number, read?: string, line: string }[]}
 */
export function figuresIn(lines) {
  const out = [];
  for (const line of lines)
    for (const m of line.matchAll(UNITS)) {
      const written = m[4] ?? m[5],
        [unit, power] = SCALED[written] ?? [SPELLED[written] ?? written, 0],
        places = Math.max(...[m[1], m[2], m[3]].filter((t) => t != null).map(placesOf)),
        // a number in the unit written, to the places it has there (one more for a range's middle, 22.5)
        at = (n, more = 0) => Number((n * 10 ** power).toFixed(Math.max(0, places + more - power)));
      let x;
      if (m[2] != null) {
        const [low, high] = [Number(m[1]), Number(m[2])].sort((a, b) => a - b);
        x = { value: at((low + high) / 2, 1), unit, low: at(low), high: at(high) };
      } else if (m[3] != null) {
        const value = Number(m[1]);
        x = { value: at(value), unit, low: at(value - Number(m[3])), high: at(value + Number(m[3])) };
      } else x = { value: at(Number(m[1])), unit };
      if (power || (unit === 'ohm' && written !== 'ohm')) x.read = m[0].trim(); // (what the sheet wrote, for the rule to say)
      out.push({ ...x, line });
    }
  return out;
}

// Text drawn in a PDF: its streams unpacked, then the strings shown with Tj and TJ. A datasheet that is a picture has none.
export function pdfText(file) {
  const raw = fs.readFileSync(file),
    latin = raw.toString('latin1'),
    lines = [];
  for (const m of latin.matchAll(/stream\r?\n/g)) {
    const start = m.index + m[0].length,
      end = latin.indexOf('endstream', start);
    if (end < 0) continue;
    const body = raw.subarray(start, end);
    let s;
    try {
      s = zlib.inflateSync(body).toString('latin1');
    } catch {
      s = body.toString('latin1');
    }
    if (!/\b(Tj|TJ)\b/.test(s)) continue;
    for (const block of s.matchAll(/BT([\s\S]*?)ET/g)) {
      const words = [...block[1].matchAll(/\[((?:[^\]\\]|\\.)*)\]\s*TJ|\(((?:[^()\\]|\\.)*)\)\s*Tj/g)].map((x) =>
        x[1] != null ? [...x[1].matchAll(/\(((?:[^()\\]|\\.)*)\)/g)].map((y) => y[1]).join('') : x[2],
      );
      const t = words
        .join(' ')
        .replace(/\\([()\\])/g, '$1')
        .trim();
      if (t) lines.push(t);
    }
  }
  return lines;
}

/**
 * A set with every field the vocabulary gives a part (profile, slot, slot_nut), each a starting value marked estimate,
 * for a person to fill from the maker's sheet. @param {string} part @param {string} name @returns {object | null} null for a part with no draft
 */
export function draftPart(part, name) {
  const v = vocabulary(),
    fields = v.drafts?.[part];
  if (!fields) return null;
  const stamp = new Date().toISOString().slice(0, 10),
    rules = {};
  for (const [k, value] of Object.entries(fields))
    rules[k] = {
      value,
      ...(v.fields[k]?.unit != null ? { unit: v.fields[k].unit } : {}),
      rule: sentence(v.fields[k]?.says ?? k),
      kind: 'estimate',
      source: 'DRAFT, not read from a sheet yet: give the sheet, its page and the date you read it',
      checked: stamp,
    };
  return {
    _doc: `A draft ${part.replace('_', ' ')}: every field the vocabulary has for one, each with a starting value. Put in the figures from the maker's sheet, with the sheet and its page as the source and today's date, and change each kind to spec as you go. Delete what the sheet has no figure for (cad rules check says which a ${part.replace('_', ' ')} needs). Then cad rules check ${name}, and cad rules draw ${name} to hold against the sheet's drawing.`,
    name,
    part,
    rules,
  };
}
const sentence = (t) => {
  const x = String(t).trim();
  return x ? x[0].toUpperCase() + x.slice(1) : x;
};
export const draftParts = () => Object.keys(vocabulary().drafts || {});

// The printer a draft printer set is shaped on: the kit's own X1C, which every check and coupon reads; and the rules
// whose words are the X1C's own, said of any printer
const PRINTER_SHAPE = 'x1c',
  PRINTER_WORDS = {
    nozzle: "The nozzle's diameter",
    line: 'Line width for the nozzle, as the slicer draws it: walls are whole numbers of lines',
  };
/**
 * A printer of your own: the kit's X1C set (packages/rules/x1c.json) with every figure a starting value marked
 * estimate, its source saying to measure it, for a person to set from their printer's specification and the coupons.
 * A rule that is an expression over the others (wall_min, "line * 2") keeps it, and what it says of itself.
 * @param {string} name the new set's name, as the project's "printer" will name it
 * @returns {object}
 */
export function draftPrinter(name) {
  if (name === 'printer')
    throw new Error(
      "\"printer\" names whichever printer a project prints on, so it can't name a printer's rule set: give the printer's own name, as cad rules draft printer mk3s",
    );
  const kit = readSet(path.join(RULE_DIRS.at(-1), `${PRINTER_SHAPE}.json`)),
    stamp = new Date().toISOString().slice(0, 10),
    rules = {};
  for (const [k, r] of Object.entries(kit.rules))
    rules[k] =
      typeof r.value === 'number'
        ? {
            value: r.value,
            ...(r.unit != null ? { unit: r.unit } : {}),
            rule: PRINTER_WORDS[k] ?? r.rule,
            kind: 'estimate',
            source: `DRAFT, the Bambu Lab X1C's figure (${r.kind}) as a start: set it from your printer's specification, or measure it with the coupons (docs/guides/your-printer.md), then give the source and the date`,
            checked: stamp,
          }
        : { ...r };
  return {
    _doc: `A draft printer, ${name}, shaped on the kit's X1C set: every figure is the X1C's, marked estimate, until you set it for your printer. Put in its bed and nozzle from the maker's specification (kind spec, with the document and the date), then print the calibration coupons (cad new coupons, coupons/MEASURE.md) and write what you measure with cad measured printer.<rule>=<figure> (kind measured). Name it in your project: cad set <project> printer=${name}. Then cad rules check ${name}.`,
    name,
    rules,
  };
}

/** Every figure a datasheet's text gives, as a rule set of estimates for a person to name and check. @returns {{ set: object, found: number }} */
export function draftSet(name, file) {
  if (!fs.existsSync(file)) throw new Error(`no file ${file}`);
  const lines = pdfText(file),
    rules = {},
    stamp = new Date().toISOString().slice(0, 10),
    source = path.basename(file);
  let i = 0;
  for (const { value, unit, low, high, read, line } of figuresIn(lines)) {
    i += 1;
    rules[`figure_${String(i).padStart(3, '0')}`] = {
      value,
      unit,
      ...(low != null ? { low, high } : {}),
      rule: `DRAFT: name and check me${read ? ` (the sheet's ${read}, written in ${unit})` : ''}. From: "${line.slice(0, 120)}"`,
      kind: 'estimate',
      source,
      checked: stamp,
    };
  }
  return {
    set: {
      _doc: `A draft from ${source}: rename each figure from vocabulary.json, delete the ones you don't want, and only then change its kind to spec.`,
      name,
      rules,
    },
    found: i,
  };
}
