// Rules from files: the variables and expressions of @rulecad/variables, with rule sets read from the workspace's rules/
// (then the tool's) by name. Everything but loading is in @rulecad/variables, which needs no files and runs anywhere.
import path from 'node:path';
import { host, readJson, writesInMemory } from './host.mjs';
import { RULE_DIRS, wsRoot, workspace, withWorkspace, readOwnText, ruleSetOf } from './workspace.mjs';
import { plainName } from './names.mjs';
import { checkDesign, inWorkspace, writeDesign } from './own-files.mjs';
import { CadError, near } from './errors.mjs';
import { resolve as resolveWith } from '@rulecad/variables';

export { ANCHORS, isName, options, checkName, evaluate, fmt } from '@rulecad/variables';

// dir: one folder (a release's own rules), else the workspace's rules, then the tool's. A rule set the tool provides
// is copied into the workspace the first time it's used: the workspace keeps every rule its designs depend on (so a
// release can record them in git), and your own measurements are edits to your copy. The name is joined into both
// paths, so it must be plain (lib/names.mjs): a name with ../ would read a file from elsewhere and write its copy
// outside the workspace.
/**
 * Why a rule set can't be found, in words: `no rule set "headphone" (rules/headphone.json)`, and where the folders
 * hold one a letter or two from that name, `: did you mean "headphones"?` (issue #526).
 * @param {string} name the rule set asked for
 * @param {string[]} [dirs] the folders it was looked for in (the workspace's rules, then the kit's, unless given)
 * @returns {string}
 */
export function noRuleSet(name, dirs = RULE_DIRS) {
  const names = [];
  for (const d of dirs)
    try {
      for (const f of host.list(d)) if (f.endsWith('.json')) names.push(f.slice(0, -5));
    } catch {
      // (a folder that isn't there holds none)
    }
  const guess = near(String(name), [...new Set(names)]);
  return `no rule set "${name}" (rules/${name}.json)${guess ? `: did you mean "${guess}"?` : ''}`;
}
/**
 * A rule set by name: from dir if given, else the workspace's own, else the kit's, which is copied into the workspace
 * the first time it is used.
 */
export function loadRuleSet(name, dir) {
  plainName(name, 'rule set name');
  const file = (dir ? [dir] : RULE_DIRS).map((d) => path.join(d, `${name}.json`)).find((f) => host.exists(f));
  if (!file) throw new Error(noRuleSet(name, dir ? [dir] : RULE_DIRS));
  const own = path.join(wsRoot(), 'rules', `${name}.json`);
  if (!dir && file !== own) {
    insideWorkspace(own);
    writeDesign(own, readOwnText(file)); // (whole, never through a link, on any host: own-files.mjs)
    // (said as data, on the workspace's notes: the command prints it; a program shows it, or not)
    workspace().note(`copied the ${name} rule set into rules/${name}.json: yours to keep and edit`);
  }
  // (a release's own rules are read from its folder: the workspace's copy may have been measured again since)
  return readJson(dir ? file : own);
}
/**
 * `file` (a rule set, AGENTS.md or another file about to be written into the workspace) if no folder or file on its way
 * down from the workspace is a link, and the file is not hard-linked to a second name elsewhere; else an error naming
 * the link (code design.link). A workspace can come from anyone, and git can carry a link: a rules/ folder that links
 * to a folder elsewhere, or a rules/<name>.json that links to a file not yet made, would have the copy written outside
 * the workspace. The one guard (cache-file.mjs notOwn, through own-files.mjs checkDesign) for this, the design files
 * and cad's outputs. A file outside the workspace (a path the user gave) is returned as it is.
 * @param {string} file
 * @returns {string}
 */
export function insideWorkspace(file) {
  if (writesInMemory()) return file; // (a workspace in memory has no links: a host that writes to disk, whatever its name, is held to the guard)
  if (!inWorkspace(file)) return file;
  checkDesign(file, {
    refuse: (bad) => {
      throw new CadError(
        'design.link',
        `${path.relative(wsRoot(), bad)} is a link to somewhere else, so nothing was written to ${path.relative(wsRoot(), file)}: it could land outside the workspace (a file with a second name elsewhere, a hard link, counts as a link). Make ${path.relative(wsRoot(), bad)} a plain folder or file of the workspace's own`,
        { file: bad },
      );
    },
  });
  return file;
}
/**
 * A rule set read as it is, the workspace's if it has one: for figures a check only reads, leaving the workspace
 * alone. (Both read through readJson, which reads a file of the workspace only where it really is inside it: a
 * rules/x.json that is a link to a file elsewhere is refused, code workspace.outside. workspace.mjs ownFile.)
 */
export function peekRuleSet(name) {
  plainName(name, 'rule set name');
  const file = RULE_DIRS.map((d) => path.join(d, `${name}.json`)).find((f) => host.exists(f));
  if (!file) throw new Error(noRuleSet(name));
  return readJson(file);
}
// resolve() as @rulecad/variables describes it, loading the rule sets it isn't handed. "printer" in a design's uses
// reads the printer of opts.project (project.json's, else cad.config.json's), unless opts.printer names one
// (workspace: the workspace whose rule sets are read, workspace.mjs openWorkspace; else the one the call runs in)
/** @param {object} object @param {{ project?: string, printer?: string, workspace?: any, [k: string]: any }} [opts] */
export const resolve = (object, { project, workspace: w, ...opts } = {}) =>
  withWorkspace(w, () =>
    resolveWith(object, {
      load: loadRuleSet,
      ...opts,
      printer: opts.printer ?? ((object?.uses || []).includes('printer') ? ruleSetOf('printer', project) : undefined),
    }),
  );
