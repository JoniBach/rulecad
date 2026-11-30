// Where things are. The tool (TOOL: this package: lib/, templates/) and the workspace (WS: your projects, your rules,
// and what's generated) are separate folders.
//   The workspace is $CAD_WORKSPACE, else the nearest folder at or above the current one with a cad.config.json, else
//   the current folder.
//   cad.config.json: { "printer": "x1c", "viewUrl": "https://…/", "targets": { "show": "targets/show.mjs", "shorten": "gist" } }
//     printer   the rule set a print is checked against (bed, overhang, bridges); a project.json's "printer" wins
//     viewUrl   the model page that links open (the public one by default: it reads links as data, nothing is uploaded)
//     targets   optional extras: show (put a model on display: a module of your own) and shorten (short links: "gist")
//     designTimeout, designMemory   how long a design may run in the sandbox (seconds) and the memory it may hold
//               (megabytes): sandbox.mjs designLimits; above the defaults, only once the workspace is trusted
import fs from 'node:fs';
import path from 'node:path';
import { host, readJson } from './host.mjs';
import { fileURLToPath } from 'node:url';
import { plainName } from './names.mjs';

export const TOOL = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');

function find() {
  if (process.env.CAD_WORKSPACE) return path.resolve(process.env.CAD_WORKSPACE);
  for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
    if (host.exists(path.join(dir, 'cad.config.json'))) return dir;
    if (dir === path.dirname(dir)) return process.cwd(); // none: where you are
  }
}

export const WS = find();
// A cad.config.json that doesn't parse is kept as configError for the command to report in its own words: this runs
// as the tool is loaded, where an error would reach a person as a stack trace
export let configError = null;
/** The kit's own model page, which links open unless a workspace names another (viewUrl in cad.config.json). */
export const DEFAULT_VIEW = 'https://jonibach.github.io/rulecad/';
export const config = (() => {
  const f = path.join(WS, 'cad.config.json');
  let own = {};
  try {
    if (host.exists(f)) own = readJson(f);
  } catch (e) {
    configError = e;
  }
  return { printer: 'x1c', viewUrl: DEFAULT_VIEW, targets: {}, ...own };
})();

// Rule sets: the workspace's own first (your copies, with your measurements), then the published ones (@rulecad/rules).
export const RULE_DIRS = [
  ...new Set([path.join(WS, 'rules'), path.dirname(fileURLToPath(import.meta.resolve('@rulecad/rules/x1c.json')))]),
];

export const paths = {
  projects: path.join(WS, 'projects'),
  project: (p) => path.join(WS, 'projects', plainName(p, 'project name')), // (a name from a file or the command line: never ../)
  cache: (...p) => path.join(WS, '.cache', ...p),
  preview: (...p) => path.join(WS, '.preview', ...p),
  exports: (...p) => path.join(WS, 'exports', ...p),
  versions: (...p) => path.join(WS, '.versions', ...p),
};

// The printer a project's prints are checked against: project.json's "printer", else cad.config.json's. Either is a
// rule set's name, which becomes part of a path (rules/<printer>.json, and the kit's), so it must be a plain name.
export const printerOf = (project) => {
  const f = project && path.join(paths.project(project), 'project.json');
  const own = f && host.exists(f) && readJson(f).printer;
  if (own) return plainName(own, '"printer" field', path.relative(WS, f));
  return plainName(config.printer, '"printer" field', 'cad.config.json');
};

// Trust: a workspace that turns the design sandbox off ("sandbox": false) or runs code of its own as a target (any
// name but one of the kit's own, below) runs that code outside the sandbox. (Board designs run in the sandbox, as
// every design does: they ask nothing.) A workspace cloned from elsewhere
// could do that on its first command, so it is asked once: cad trust records this folder, with what it asked for, in
// the user's own list (~/.config/rulecad/trusted.json, or $CAD_TRUSTED); asking for more later is asked again.
import os from 'node:os';
const TRUSTED = () => process.env.CAD_TRUSTED || path.join(os.homedir(), '.config', 'rulecad', 'trusted.json');
// The kit's own targets, by exact name. A target is the kit's own only if its name is a key here, never because of
// what its name looks like or because a file of that name happens to be in the kit: anything else in "targets" (a bare
// name, a path with / or \, a ../ name that reaches one of the kit's modules) is the workspace's code, and asked about.
export const OWN_TARGETS = Object.freeze(
  Object.assign(Object.create(null), { gist: new URL('./targets/gist.mjs', import.meta.url).href }),
);
/** Whether a target name in cad.config.json is one of the kit's own (exactly a key of OWN_TARGETS). */
export const isOwnTarget = (name) => typeof name === 'string' && Object.hasOwn(OWN_TARGETS, name);
/** The time a design may run in the sandbox unless the workspace says otherwise, in seconds (sandbox.mjs designLimits). */
export const DESIGN_TIMEOUT = 3600;
/** The memory a design's JavaScript may hold in the sandbox unless the workspace says otherwise, in megabytes. */
export const DESIGN_MEMORY = 4096;
// A design's limits raised above these by cad.config.json are asked about too: a workspace cloned from elsewhere could
// otherwise take the limits away (a month, a million megabytes) and have a design fill the machine on its first command
const above = (v, limit) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n > limit ? n : null;
};
/** What this workspace asks to run outside the sandbox, or past the sandbox's limits: [] when nothing. */
export function asks(cfg = config) {
  const own = Object.entries(cfg.targets || {})
    .filter(([, v]) => v && !isOwnTarget(v))
    .map(([k, v]) => `the ${k} target ${typeof v === 'string' ? v : JSON.stringify(v)}`);
  const time = above(cfg.designTimeout, DESIGN_TIMEOUT),
    memory = above(cfg.designMemory, DESIGN_MEMORY);
  return [
    ...(cfg.sandbox === false ? ['designs run outside the sandbox'] : []),
    ...(time != null ? [`designs run for up to ${time} s`] : []),
    ...(memory != null ? [`designs use up to ${memory} MB`] : []),
    ...own,
  ].sort();
}
const trustList = () => {
  try {
    return JSON.parse(fs.readFileSync(TRUSTED(), 'utf8'));
  } catch {
    return {};
  }
};
/** Whether the user has trusted this workspace for all it asks. */
export const trusted = (cfg = config) => {
  const a = asks(cfg);
  if (!a.length || process.env.CAD_TRUST === '1') return true;
  const t = trustList()[WS];
  return !!t && a.every((x) => t.includes(x));
};
/** Trust this workspace for what it asks now. */
export function trust(cfg = config) {
  const list = trustList();
  list[WS] = asks(cfg);
  fs.mkdirSync(path.dirname(TRUSTED()), { recursive: true });
  fs.writeFileSync(TRUSTED(), JSON.stringify(list, null, 2) + '\n');
  return list[WS];
}
/**
 * Throws, saying what it asks, where it asks it and how to allow it, when this workspace isn't trusted for what it asks.
 * @param {object} [cfg]
 */
export function needTrust(cfg = config) {
  if (trusted(cfg)) return;
  throw Object.assign(
    new Error(
      `this workspace asks for ${asks(cfg).join(' and ')} (cad.config.json). If you trust it, run cad trust once; until then, it isn't done`,
    ),
    { code: 'workspace.untrusted' },
  );
}
