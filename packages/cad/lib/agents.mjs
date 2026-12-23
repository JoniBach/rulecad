// The notes for AI agents (issue #427). AGENTS.md is a short core every workspace gets; what only some designs need is
// a topic note, packages/cad/agents/<topic>.md, which `cad agents <topic>` copies into the workspace's agents/ folder
// and links from CLAUDE.md (an agent that reads AGENTS.md alone is told there to read it). Each is written whole and
// never through a link, and one edited here is kept unless --force, as AGENTS.md is: cad keeps a record of what it
// last wrote in .cache. cad check names the command the first time a design uses a topic whose note the workspace
// lacks (topicHints, below), once per topic: a workspace with no AGENTS.md (no agent works there) is told nothing.
import fs from 'node:fs';
import path from 'node:path';
import { wsRoot, TOOL, paths } from './workspace.mjs';
import { insideWorkspace } from './rules.mjs';
import { writeDesign } from './own-files.mjs';
import { writeCacheFile, readCacheText } from './cache-file.mjs';
import { codeOnly } from './code-text.mjs';
import { CadError, near } from './errors.mjs';

const NOTES = path.join(TOOL, 'agents');

/**
 * The topic notes there are, each with what its first heading says it is about, in name order.
 * @returns {{ name: string, about: string }[]}
 */
export function topics() {
  return fs
    .readdirSync(NOTES)
    .filter((f) => f.endsWith('.md'))
    .map((f) => ({
      name: f.slice(0, -3),
      about: (/^# (.*)$/m.exec(fs.readFileSync(path.join(NOTES, f), 'utf8'))?.[1] ?? '').trim(),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// What a design's own code calls, by topic: a word in a comment's line is not a call (code-text.mjs codeOnly)
const CALLS = {
  gears: /\bv\.gears\b|@rulecad\/gears/,
  machines: /\bv\.motors\b|@rulecad\/motors/,
  frames: /\bv\.frames\b|@rulecad\/frames/,
  flexures: /\bv\.flexures\.(?!snapPin\b)|@rulecad\/flexures/,
  enclosures: /\bwallOpening\b|\bv\.shapes\.plug\b/,
};
const some = (list, test) => Array.isArray(list) && list.some((x) => x && typeof x === 'object' && test(x));

/**
 * The topics a design uses, in the order the notes are listed: an assembly's from its file, an object's from its file
 * and its code. An assembly is one of the assemblies note's always.
 * @param {{ assembly?: any, object?: any, source?: string }} design the assembly's JSON, or the object's and its code
 * @returns {string[]}
 */
export function topicsOf({ assembly, object, source = '' }) {
  const used = new Set();
  if (assembly && typeof assembly === 'object') {
    const a = assembly;
    used.add('assemblies');
    if (a.frame || some(a.items, (i) => i.beam || i.panel) || (Array.isArray(a.joins) && a.joins.length))
      used.add('frames');
    if (a.task || a.gait || some(a.items, (i) => i.motor) || (Array.isArray(a.guides) && a.guides.length))
      used.add('machines');
    if (some(a.joints, (j) => j.mesh) || (Array.isArray(a.planetary) && a.planetary.length)) used.add('gears');
  }
  if (object && typeof object === 'object') {
    const code = codeOnly(source);
    if (object.engine === 'pcb') used.add('boards');
    if (
      (Array.isArray(object.analysis) ? object.analysis.length : object.analysis) ||
      Object.values(object.variables && typeof object.variables === 'object' ? object.variables : {}).some(
        (v) => v?.type === 'problem',
      )
    )
      used.add('optimise');
    for (const [topic, call] of Object.entries(CALLS)) if (call.test(code)) used.add(topic);
  }
  const order = [
    'assemblies',
    'measure',
    'flexures',
    'enclosures',
    'gears',
    'boards',
    'frames',
    'machines',
    'optimise',
  ];
  return order.filter((t) => used.has(t));
}

// A file of the workspace as the person sees it from where they are, with / between folders
const said = (file) => path.relative(process.cwd(), path.join(wsRoot(), file)).split(path.sep).join('/') || file;

// A note's name as given on the command line: one of the notes, or refused with the list
function noteNamed(topic) {
  const all = topics().map((t) => t.name);
  if (all.includes(topic)) return topic;
  const guess = near(String(topic), all);
  throw new CadError(
    'agents.unknown',
    `no notes on "${topic}"${guess ? ` (did you mean "${guess}"?)` : ''}: the topics are ${all.join(', ')} (cad agents --list says what each is about)`,
  );
}

// Write one of the kit's notes into the workspace, whole and never through a link; one edited here (or, with no record
// of what cad last wrote, one that is not an earlier copy of ours) is kept unless `force`. CLAUDE.md includes it once.
function writeNote(file, ours, { force, record, again }) {
  const to = insideWorkspace(path.join(wsRoot(), file)),
    claude = insideWorkspace(path.join(wsRoot(), 'CLAUDE.md'));
  const mine = fs.existsSync(to) ? fs.readFileSync(to, 'utf8') : null,
    last = readCacheText(record) ?? null; // (never read through a link out, and only a record this user's cad kept)
  const ourCopy =
    mine === null || mine === ours || (last !== null ? mine === last : mine.startsWith(ours.split('\n')[0]));
  if (!ourCopy && !force)
    throw new Error(`${file} here has been edited (or isn't rulecad's): it is kept as it is (${again} replaces it)`);
  writeDesign(to, ours); // (whole, never through a link: own-files.mjs)
  writeCacheFile(record, ours);
  const include = `@${file}`;
  if (!fs.existsSync(claude)) writeDesign(claude, `${include}\n`);
  else {
    const there = fs.readFileSync(claude, 'utf8');
    if (!there.includes(include)) writeDesign(claude, `${there}\n${include}\n`);
  }
}

/**
 * cad agents: the core notes (AGENTS.md) into the workspace, or with a topic that topic's note (agents/<topic>.md),
 * each included from CLAUDE.md; with `list`, the topics there are. Returns what to print.
 * @param {{ topic?: string, force?: boolean, list?: boolean }} options
 * @returns {string}
 */
export function agents({ topic, force = false, list = false }) {
  if (list) {
    const all = topics(),
      wide = Math.max(...all.map((t) => t.name.length));
    return [
      'Topic notes for AI agents (npx cad agents <topic> writes one into agents/, and CLAUDE.md includes it):',
      ...all.map((t) => `  ${t.name.padEnd(wide)}  ${t.about}`),
    ].join('\n');
  }
  if (topic === undefined) {
    writeNote('AGENTS.md', fs.readFileSync(path.join(TOOL, 'AGENTS.md'), 'utf8'), {
      force,
      record: paths.cache('agents.md'),
      again: 'cad agents --force',
    });
    return `wrote ${said('AGENTS.md')}: how an AI agent should design here (CLAUDE.md includes it)`;
  }
  const name = noteNamed(topic);
  writeNote(`agents/${name}.md`, fs.readFileSync(path.join(NOTES, `${name}.md`), 'utf8'), {
    force,
    record: paths.cache(`agents-${name}.md`),
    again: `cad agents ${name} --force`,
  });
  return `wrote ${said(`agents/${name}.md`)}: notes for an AI agent on ${name} (CLAUDE.md includes it)`;
}

/**
 * cad check's hints: for each topic the design uses whose note the workspace lacks, the first time, an info finding
 * naming the command that writes it (code agents.topic). Only in a workspace with an AGENTS.md; each topic is named
 * once, kept in .cache/agents-hints.json (a cache cleared names them again).
 * @param {string[]} used the topics the design uses (topicsOf)
 * @returns {import('../finding-type.mjs').Finding[]}
 */
export function topicHints(used) {
  if (!used.length || !fs.existsSync(path.join(wsRoot(), 'AGENTS.md'))) return [];
  const record = paths.cache('agents-hints.json');
  let named = [];
  try {
    const kept = JSON.parse(readCacheText(record) ?? '[]');
    if (Array.isArray(kept)) named = kept.filter((x) => typeof x === 'string');
  } catch {
    // (a record that does not read: every topic is named again)
  }
  const missing = used.filter((t) => !named.includes(t) && !fs.existsSync(path.join(wsRoot(), 'agents', `${t}.md`)));
  if (!missing.length) return [];
  writeCacheFile(record, JSON.stringify([...named, ...missing]));
  return missing.map((t) => ({
    level: 'info',
    text: `an AI agent working on this design should read the ${t} note: npx cad agents ${t} writes it (agents/${t}.md)`,
    code: 'agents.topic',
    refs: { topic: t, command: `npx cad agents ${t}` },
  }));
}
