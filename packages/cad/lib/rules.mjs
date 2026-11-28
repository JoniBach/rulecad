// Rules from files: the variables and expressions of @rulecad/variables, with rule sets read from the workspace's rules/
// (then the tool's) by name. Everything but loading is in @rulecad/variables, which needs no files and runs anywhere.
import path from 'node:path';
import { host, readJson } from './host.mjs';
import { RULE_DIRS, WS } from './workspace.mjs';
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
    host.writeText(own, host.readText(file));
    console.error(`copied the ${name} rule set into rules/${name}.json: yours to keep and edit`);
  }
  return readJson(own);
}
// A rule set read as it is, the workspace's if it has one: for figures a check only reads, leaving the workspace alone
export function peekRuleSet(name) {
  plainName(name, 'rule set name');
  const file = RULE_DIRS.map((d) => path.join(d, `${name}.json`)).find((f) => host.exists(f));
  if (!file) throw new Error(`no rule set "${name}" (rules/${name}.json)`);
  return readJson(file);
}
// resolve() as @rulecad/variables describes it, loading the rule sets it isn't handed
export const resolve = (object, opts = {}) => resolveWith(object, { load: loadRuleSet, ...opts });
