#!/usr/bin/env node
// Is package-lock.json as the workflows' npm writes it?
//
// npm 10 (Node 22, which the kit supports) writes the lockfile another way than npm 11: without its "libc" fields, and
// with sharp's binaries marked as development packages. The next person on npm 11 then gets a diff that is not theirs,
// and an install without the development packages gets the wrong binaries (issue #1006). The test workflow's lockfile
// job runs
//   node scripts/lockfile-check.mjs [--root <repo>]
// on every pull request, under the Node the workflows use. It has npm write the file again, as npm install would, and
// fails, naming the entries, when anything in it moves. The file is then put back as it was: the check changes nothing.
//
// npm 11 does not put lost "libc" fields back: given a file without them it writes one without them, and when it
// then updates one package it gives them to that package's entries alone. So the check also fails when any entry built
// for musl does not say so. The way back is main's own file, then npm install on that.
//
// One difference is passed over, and said. Dependabot writes the lockfile with npm 11 too, but where a package names a
// dependency by its exact version, both as a peer and for its own tests, it may record ^1.2.3 for 1.2.3 (its update of
// @tscircuit/capacity-autorouter does so, #993). It installs the same, and the next release writes it right.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RELEASE_NODE, RELEASE_NPM, npmVersion, runNpm } from './release.mjs';
import { startedDirectly } from './started.mjs';

const SECTIONS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];

/**
 * How two lockfiles differ. @param {string} before the file as it is @param {string} after as npm writes it
 * @returns {{ moved: string[], carets: string[] }} moved: each entry that differs, with its fields; carets: the ranges
 *   recorded as ^x.y.z where the package gives x.y.z, which are passed over
 */
export function lockfileDiffs(before, after) {
  const was = JSON.parse(before),
    is = JSON.parse(after),
    moved = [],
    carets = [];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const fields = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !same(a[k], b[k]));
  // (a package of the repository, not one installed from npm)
  for (const [key, own] of Object.entries(was.packages ?? {}))
    for (const section of key.includes('node_modules/') ? [] : SECTIONS)
      for (const [name, range] of Object.entries(own[section] ?? {})) {
        const right = is.packages?.[key]?.[section]?.[name];
        if (!/^\d+\.\d+\.\d+$/.test(right ?? '') || range !== `^${right}`) continue;
        own[section][name] = right;
        carets.push(`${key || 'package.json'}: ${name} ${range}, for ${right}`);
      }
  for (const k of fields(was, is).filter((f) => f !== 'packages')) moved.push(k);
  const a = was.packages ?? {},
    b = is.packages ?? {};
  for (const key of fields(a, b)) {
    const name = key || 'the repository itself';
    if (!a[key]) moved.push(`${name} (missing)`);
    else if (!b[key]) moved.push(`${name} (not needed)`);
    else moved.push(`${name} (${fields(a[key], b[key]).join(', ') || 'the order of its fields'})`);
  }
  const lines = (text) => text.replace(/\r\n/g, '\n');
  if (!moved.length && (carets.length ? !same(was, is) : lines(before) !== lines(after))) moved.push('its layout');
  return { moved, carets };
}

/**
 * The entries that show a lockfile has lost "libc" fields, all of them or some: programs built for Linux's musl, by
 * their names, that do not say which C library they are for. Entries built for glibc are not looked at: their names do
 * not always say so, and the packages here that have them have musl ones too, which lose the field with them.
 * @param {string} text the lockfile
 * @returns {string[]}
 */
export function lostLibc(text) {
  return Object.entries(JSON.parse(text).packages ?? {})
    .filter(([key, p]) => /musl/.test(key) && p.os?.includes('linux') && !p.libc)
    .map(([key]) => key);
}

if (startedDirectly(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--root')) {
    console.error('node scripts/lockfile-check.mjs [--root <repo>]');
    process.exit(2);
  }
  const root = args[1] ? path.resolve(args[1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const file = path.join(root, 'package-lock.json');
  const command = 'npm install --package-lock-only --ignore-scripts';
  const say = (text) => {
    console.error(
      process.env.GITHUB_ACTIONS === 'true' ? `::error file=package-lock.json,title=The lockfile::${text}` : text,
    );
    process.exit(1);
  };
  const npm = npmVersion();
  if (Number.parseInt(npm, 10) !== RELEASE_NPM)
    say(
      `this check needs npm ${RELEASE_NPM}, which comes with Node ${RELEASE_NODE}, and found npm ${npm}. If Node ${RELEASE_NODE} now comes with another npm, change RELEASE_NPM in scripts/release.mjs and write the lockfile again with it.`,
    );
  const before = fs.readFileSync(file, 'utf8');
  let after;
  try {
    runNpm([...command.split(' ').slice(1), '--no-audit', '--no-fund'], { cwd: root, stdio: 'inherit' });
    after = fs.readFileSync(file, 'utf8');
  } catch {
    say(`npm could not write package-lock.json from the package.json files (its own words are above): run ${command}`);
  } finally {
    fs.writeFileSync(file, before);
  }
  const right = `Under Node ${RELEASE_NODE}, take main's file (git checkout origin/main -- package-lock.json), run ${command}, and commit it.`;
  const lost = lostLibc(before);
  if (lost.length)
    say(
      `package-lock.json has lost the "libc" fields of some entries, ${lost.join(', ')}: they say which binaries a machine takes. npm 10 leaves them out, and npm ${RELEASE_NPM} does not put them back. ${right}`,
    );
  const { moved, carets } = lockfileDiffs(before, after);
  if (carets.length)
    console.log(`passed over, as Dependabot writes it and the next release puts right: ${carets.join('; ')}`);
  if (moved.length)
    say(
      `package-lock.json is not as npm ${npm} writes it: ${moved.length} of its entries would move, ${moved.slice(0, 8).join(', ')}${moved.length > 8 ? ' and more' : ''}. ${right}`,
    );
  console.log(`package-lock.json is as npm ${npm} writes it`);
}
