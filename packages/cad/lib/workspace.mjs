// Where things are. The tool (TOOL: this package: lib/, templates/) and the workspace (WS: your projects, your rules,
// and what's generated) are separate folders.
//   The workspace is $CAD_WORKSPACE, else the nearest folder at or above the current one with a cad.config.json, else
//   the current folder.
//   cad.config.json: { "printer": "x1c", "engine": "manifold", "viewUrl": "https://…/", "targets": { "show": "targets/show.mjs", "shorten": "gist" } }
//     printer   the rule set a print is checked against (bed, overhang, bridges); a project.json's "printer" wins
//     engine    the boolean engine of designs whose object names none: "manifold" (with manifold-3d installed; a new
//               workspace's) or "jscad", the default (design.mjs booleans)
//     viewUrl   the model page that links open (the public one by default: it reads links as data, nothing is uploaded)
//     targets   optional extras: show (put a model on display: a module of your own) and shorten (short links: "gist")
//     designTimeout, designMemory   how long a design may run in the sandbox (seconds) and the memory it may hold
//               (megabytes): sandbox.mjs designLimits; above the defaults, only once the workspace is trusted
import fs from 'node:fs';
import path from 'node:path';
import { host, readJson, guardReads, readOwnText } from './host.mjs';
import { fileURLToPath } from 'node:url';
import { plainName } from './names.mjs';
import { designPlace } from './design-place.mjs';
import { CadError } from './errors.mjs';

/**
 * The cad package's own folder.
 */
export const TOOL = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');

function find() {
  if (process.env.CAD_WORKSPACE) return path.resolve(process.env.CAD_WORKSPACE);
  for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
    if (host.exists(path.join(dir, 'cad.config.json'))) return dir;
    if (dir === path.dirname(dir)) return process.cwd(); // none: where you are
  }
}

/**
 * The workspace's folder: CAD_WORKSPACE where it is set, else the nearest folder up from here with a cad.config.json,
 * else the folder you are in.
 */
export const WS = find();

// Links out of the workspace. A workspace can come from anyone, and git carries symbolic links: a rules/x.json, a
// design's .json or a folder of a project that is a link to a file of the user's elsewhere (a key in their home folder)
// would be read as the workspace's own, and what is read can end up in a model link or an exported file. So the
// workspace's own files are read only where they really are inside it: by the file's real path (every link on its way
// followed) against the workspace's real path. node_modules is left alone: packages are linked in from elsewhere as a
// matter of course (npm link, a workspace of packages), and the sandbox holds what a design may load of them.
let realWs = null;
const wsReal = () => {
  if (realWs == null)
    try {
      realWs = fs.realpathSync(WS);
    } catch {
      realWs = path.resolve(WS);
    }
  return realWs;
};
const within = (dir, f) => {
  const rel = path.relative(dir, f);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
};
/**
 * The error for a link in the workspace that leads out of it: code workspace.outside, naming the link.
 * @param {string} link the link, inside the workspace @param {string} to where it really leads
 */
export function outsideError(link, to) {
  const name = path.relative(WS, link) || link;
  return Object.assign(
    new Error(
      `${name} is a link to ${to}, outside this workspace (${WS}), so it isn't read: a workspace may read only its own files, and a link could hand a file of yours elsewhere to a design or a model link. To share a file between workspaces, copy it into the workspace, or put it in a package and install that`,
    ),
    { code: 'workspace.outside', file: link },
  );
}
/**
 * The refusal for a folder a design may read that can't be listed (it may be passed through, mode 0111, but what is in
 * it can't be read): a link in it can't be looked at, so it is refused as a link out would be (issue #762).
 * @param {string} dir the folder
 * @returns {Error} code workspace.outside, naming the folder
 */
export function unlistedError(dir) {
  const rel = path.relative(within(WS, dir) ? WS : wsReal(), dir),
    name = !rel || rel.startsWith('..') || path.isAbsolute(rel) ? dir : rel;
  return Object.assign(
    new Error(
      `${name} is a folder whose files can't be listed (it may be passed through, but what is in it can't be read), so the design isn't run: in the sandbox a design reads only its own project, and a link in a folder that can't be looked through could hand it a file of another project or of yours elsewhere. Let the folder be listed (chmod u+r on it), or take it out of the project`,
    ),
    { code: 'workspace.outside', file: dir },
  );
}
/**
 * `file`, when it is not the workspace's (one of the kit's rule sets, a package), or when it really is inside the
 * workspace; else an error (code workspace.outside) naming the link on its way that leads out. A file not there yet is
 * returned as it is: reading it finds nothing, and says so.
 * @param {string} file
 * @returns {string}
 */
export function ownFile(file) {
  if (host.name !== 'node') return file; // (a workspace in memory has no links)
  const abs = path.resolve(file),
    base = within(WS, abs) ? WS : within(wsReal(), abs) ? wsReal() : null;
  if (!base) return file; // (not the workspace's)
  // (the workspace's own node_modules only: a project, or any other folder, named node_modules is the workspace's)
  if (path.relative(base, abs).split(path.sep)[0] === 'node_modules') return file;
  let real;
  try {
    real = fs.realpathSync(abs);
  } catch {
    return file;
  }
  if (within(wsReal(), real)) return file;
  // the link that leads out: the first on the way down from the workspace whose real path is outside it
  const parts = path.relative(base, abs).split(path.sep);
  for (let i = 1; i <= parts.length; i++) {
    const p = path.join(base, ...parts.slice(0, i));
    try {
      if (fs.lstatSync(p).isSymbolicLink() && !within(wsReal(), fs.realpathSync(p)))
        throw outsideError(path.join(WS, ...parts.slice(0, i)), fs.realpathSync(p));
    } catch (e) {
      if (e.code === 'workspace.outside') throw e;
    }
  }
  throw outsideError(path.join(WS, ...parts), real);
}
// The folders already looked through this run (by real path): a run builds many designs of one project, and its
// links don't change under it, so each folder is walked once
const walked = new Set();
/**
 * Throws (code workspace.outside, naming the link) if any of these folders of the workspace, or a folder in them,
 * holds a link whose real path is outside the workspace. The sandbox may read the whole workspace, and Node's
 * permission model follows a link even to a place it was not allowed to read: so before a design runs there, the
 * folders it may read (its project, the rule sets) are looked through. A link that stays inside the workspace is
 * followed and its folder looked through too; node_modules is left to the sandbox's import hook (sandbox-hooks.mjs),
 * and a folder outside the workspace (a design named by a path elsewhere) is not the workspace's to look through.
 * @param {string[]} dirs
 */
export function noLinksOut(dirs) {
  if (host.name !== 'node') return;
  const look = (dir, shown) => {
    let real;
    try {
      real = fs.realpathSync(dir);
    } catch {
      return; // (no such folder)
    }
    if (walked.has(real) || !within(wsReal(), real)) return;
    walked.add(real);
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return; // (gone since)
      throw unlistedError(shown); // (a link in it would go unseen: fail closed)
    }
    for (const e of entries) {
      if (e.name === 'node_modules') continue;
      const p = path.join(dir, e.name),
        named = path.join(shown, e.name);
      if (e.isSymbolicLink()) {
        let to;
        try {
          to = fs.realpathSync(p);
        } catch {
          continue; // (a link to nothing: reading it finds nothing)
        }
        if (!within(wsReal(), to)) throw outsideError(named, to);
        if (fs.statSync(p).isDirectory()) look(p, named);
      } else if (e.isDirectory()) look(p, named);
    }
  };
  try {
    for (const d of dirs) {
      if (!d) continue;
      const abs = path.resolve(d);
      if (!within(WS, abs) && !within(wsReal(), abs)) continue;
      ownFile(abs); // (the folder itself, or one on its way, a link out: projects/p or rules/ linked in from elsewhere)
      look(abs, abs);
    }
  } catch (e) {
    walked.clear(); // (looked through afresh next time: the link may be put right by then)
    throw e;
  }
}

// One of the workspace's text files, read only where it really is inside it (ownFile): host.mjs's, held to ownFile below
export { readOwnText };
// Every JSON file the tool reads (readJson) is held to this: the workspace's rule sets, projects, designs, assemblies
guardReads(ownFile);

/**
 * A cad.config.json that doesn't parse is kept as configError for the command to report in its own words: this runs
 * as the tool is loaded, where an error would reach a person as a stack trace
 */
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

/**
 * Rule sets: the workspace's own first (your copies, with your measurements), then the published ones
 * (@rulecad/rules).
 */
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

// Whether a folder is one a design's project may be directly in: the workspace's projects folder, by the workspace's
// path or its real one (macOS spells its temporary folders through /var and /private/var), or, with releases, a
// release's copy of it (.versions/<project>/<name>@<version>/projects, lib/versions.mjs materialise). `also`:
// copies of a workspace elsewhere, whose projects folders count too (host.mjs's copy of a workspace held in memory).
// Never a projects folder inside a project, or one by another name: a projects folder is the workspace's own.
const projectsFolder = ({ also = [], releases = true } = {}) => {
  const roots = [...new Set([WS, wsReal()])],
    copies = also.map((r) => path.resolve(r)),
    folders = [...roots, ...copies].map((r) => path.join(r, 'projects'));
  return (folder) =>
    folders.includes(folder) ||
    (releases &&
      roots.some((r) => {
        const rel = path.relative(path.join(r, '.versions'), folder);
        const steps = rel.split(path.sep);
        return !path.isAbsolute(rel) && steps.length === 3 && steps[2] === 'projects' && !steps.includes('..');
      }));
};
/**
 * The project of a design file (issue #792): `{ project, name, dir }`, dir the project's folder, the one folder of the
 * workspace the sandbox lets the design read. A design file is `projects/<project>/objects/<name>.js`, its .json
 * beside it, in the workspace's projects folder (or a release's copy of it, under .versions/); anything else is
 * refused with code design.place, before it runs, saying where a design file belongs. (It used to be "the folder two
 * above the .js", which for a design file put directly in projects/<name>/ was the whole projects/ folder.) Read from
 * the path alone: a link on the way is the sandbox's to refuse (sandbox.mjs linkOnWay).
 * @param {string} file the design's .js (or .json), by the path it is named by
 * @param {{ also?: string[], releases?: boolean }} [options] also: copies of a workspace elsewhere whose projects
 *   folders count too; releases: false refuses a release's copy (a design named on the command line)
 * @returns {{ project: string, name: string, dir: string }}
 */
export function designProject(file, options) {
  const isProjects = projectsFolder(options),
    at = path.resolve(String(file));
  // (as it is named, or with the folder that would hold its projects folder read by its real path, as macOS spells a
  // temporary folder through /var or /private/var: only that folder, so a link below it is still the sandbox's)
  let place = designPlace(at, isProjects);
  if (!place) {
    const up = path.dirname(path.dirname(path.dirname(path.dirname(at))));
    try {
      place = designPlace(path.join(fs.realpathSync(up), path.relative(up, at)), isProjects);
    } catch {
      // (not on the disk, as in a workspace held in memory: read as it is named)
    }
  }
  if (place) return place;
  const inside = within(WS, at) || within(wsReal(), at),
    shown = inside
      ? path
          .relative(within(WS, at) ? WS : wsReal(), at)
          .split(path.sep)
          .join('/')
      : at;
  throw new CadError(
    'design.place',
    inside
      ? `${shown} is not in a project's objects folder, so the design isn't run: a design file belongs in its project's objects folder, as projects/<project>/objects/<name>.js with its .json beside it, and reads only the files of that project. Move the two files into the objects folder of a project in the workspace's projects folder, and name the design as <project>/<name>`
      : `${shown} is outside this workspace, so the design isn't run: a design file belongs in its project's objects folder in this workspace, as projects/<project>/objects/<name>.js with its .json beside it, and reads only the files of that project. Run cad in that design's own workspace, or copy the design into a project of this one`,
    { file: at },
  );
}

/**
 * The printer a project's prints are checked against: project.json's "printer", else cad.config.json's. Either is a
 * rule set's name, which becomes part of a path (rules/<printer>.json, and the kit's), so it must be a plain name.
 * dir: the project's folder as a release has it (lib/versions.mjs materialise), so it draws for the printer it named
 * then. "printer" itself is not a printer's name: it is the name a design gives whichever printer its project names
 * (below).
 */
export const printerOf = (project, dir = project && paths.project(project)) => {
  const f = dir && path.join(dir, 'project.json');
  const own = f && host.exists(f) && readJson(f).printer;
  const [name, where] = own ? [own, path.relative(WS, f)] : [config.printer, 'cad.config.json'];
  if (name === 'printer')
    throw new CadError(
      'project.printer',
      `${where}: "printer" names whichever printer a project prints on, so it can't be the printer's own name: name its rule set, as x1c or mk4`,
    );
  return plainName(name, '"printer" field', where);
};
// The rule set a name in a design's "uses" reads: its own, or for "printer" the project's printer (printer.line reads
// the line of whichever printer the project names; @rulecad/variables resolve's printer option). A workspace that
// has a rule set of its own called printer (rules/printer.json, made before "printer" named the project's printer)
// keeps reading it, as @rulecad/variables reads a set handed in as sets.printer: its designs draw what they drew.
// dir: the project's folder as a release has it, whose rules/ is two folders up (lib/versions.mjs materialise).
const PRINTER = 'printer';
/**
 * The rule set a name in a design's uses reads: the name itself, or for "printer" the project's printer (a
 * workspace's own rules/printer.json is still read as it was).
 */
export const ruleSetOf = (u, project, dir) => {
  if (u !== PRINTER) return u;
  if (host.exists(path.join(dir ? path.join(dir, '..', '..', 'rules') : RULE_DIRS[0], `${PRINTER}.json`)))
    return PRINTER;
  return printerOf(project, dir);
};
// "printer" as the name of a new rule set: refused, since the workspace's own rules/printer.json would then stand for
// the printer of every project (ruleSetOf, above).
/** Refuse "printer" as a new rule set's name. @param {string} name @param {string} [what] what it would name, for the message */
export function refusePrinterAsSetName(name, what = 'a rule set') {
  if (name === PRINTER)
    throw new CadError(
      'rules.name',
      `"printer" names whichever printer a project prints on, so it can't name ${what}: give it a name of its own, as mk3s (for a printer: cad rules draft printer mk3s)`,
    );
}

// Trust: a workspace that turns the design sandbox off ("sandbox": false) or runs code of its own as a target (any
// name but one of the kit's own, below) runs that code outside the sandbox. (Board designs run in the sandbox, as
// every design does: they ask nothing.) A workspace cloned from elsewhere
// could do that on its first command, so it is asked once: cad trust records this folder, with what it asked for, in
// the user's own list (~/.config/rulecad/trusted.json, or $CAD_TRUSTED); asking for more later is asked again.
import os from 'node:os';
const TRUSTED = () => process.env.CAD_TRUSTED || path.join(os.homedir(), '.config', 'rulecad', 'trusted.json');
/**
 * The kit's own targets, by exact name. A target is the kit's own only if its name is a key here, never because of
 * what its name looks like or because a file of that name happens to be in the kit: anything else in "targets" (a
 * bare name, a path with / or \, a ../ name that reaches one of the kit's modules) is the workspace's code, and asked
 * about.
 */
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
