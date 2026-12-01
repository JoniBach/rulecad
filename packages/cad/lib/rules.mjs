// Rules from files: the variables and expressions of @rulecad/variables, with rule sets read from the workspace's rules/
// (then the tool's) by name. Everything but loading is in @rulecad/variables, which needs no files and runs anywhere.
import fs from 'node:fs';
import path from 'node:path';
import { host, readJson } from './host.mjs';
import { RULE_DIRS, WS, readOwnText } from './workspace.mjs';
import { plainName } from './names.mjs';
import { resolve as resolveWith } from '@rulecad/variables';

export { ANCHORS, isName, options, checkName, evaluate, fmt } from '@rulecad/variables';

// dir: one folder (a release's own rules), else the workspace's rules, then the tool's. A rule set the tool provides
// is copied into the workspace the first time it's used: the workspace keeps every rule its designs depend on (so a
// release can record them in git), and your own measurements are edits to your copy. The name is joined into both
// paths, so it must be plain (lib/names.mjs): a name with ../ would read a file from elsewhere and write its copy
// outside the workspace.
export function loadRuleSet(name, dir) {
  plainName(name, 'rule set name');
  const file = (dir ? [dir] : RULE_DIRS).map((d) => path.join(d, `${name}.json`)).find((f) => host.exists(f));
  if (!file) throw new Error(`no rule set "${name}" (rules/${name}.json)`);
  const own = path.join(WS, 'rules', `${name}.json`);
  if (!dir && file !== own) {
    insideWorkspace(own);
    host.writeText(own, readOwnText(file));
    console.error(`copied the ${name} rule set into rules/${name}.json: yours to keep and edit`);
  }
  // (a release's own rules are read from its folder: the workspace's copy may have been measured again since)
  return readJson(dir ? file : own);
}
/**
 * `file` (a rule set about to be written into the workspace's rules/) if no folder or file on its way down from the
 * workspace is a link, else an error naming the link. A workspace can come from anyone, and git can carry a link: a
 * rules/ folder that links to a folder elsewhere, or a rules/<name>.json that links to a file not yet made, would have
 * the copy written outside the workspace.
 * @param {string} file
 * @returns {string}
 */
export function insideWorkspace(file) {
  if (host.name !== 'node') return file; // (a workspace in memory has no links)
  const top = path.resolve(WS); // (the workspace's own folder may be reached by a link: only what is inside it counts)
  for (let p = path.resolve(file); p.startsWith(top + path.sep); p = path.dirname(p)) {
    let link = false;
    try {
      link = fs.lstatSync(p).isSymbolicLink();
    } catch {
      // (not there yet: nothing to follow)
    }
    if (link)
      throw new Error(
        `${path.relative(WS, p)} is a link to somewhere else, so nothing was written to ${path.relative(WS, file)}: it could land outside the workspace. Make ${path.relative(WS, p)} a folder or file of the workspace's own`,
      );
  }
  return file;
}
// A rule set read as it is, the workspace's if it has one: for figures a check only reads, leaving the workspace alone.
// (Both read through readJson, which reads a file of the workspace only where it really is inside it: a rules/x.json
// that is a link to a file elsewhere is refused, code workspace.outside. workspace.mjs ownFile.)
export function peekRuleSet(name) {
  plainName(name, 'rule set name');
  const file = RULE_DIRS.map((d) => path.join(d, `${name}.json`)).find((f) => host.exists(f));
  if (!file) throw new Error(`no rule set "${name}" (rules/${name}.json)`);
  return readJson(file);
}
// resolve() as @rulecad/variables describes it, loading the rule sets it isn't handed
export const resolve = (object, opts = {}) => resolveWith(object, { load: loadRuleSet, ...opts });
