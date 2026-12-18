// Dependabot's configuration (issue #455): it watches the npm packages and the GitHub Actions the workflows use, so
// that a fix for an advisory in what rulecad installs arrives as a pull request instead of waiting for someone to
// notice. Read from .github/dependabot.yml as text, as the workflows' own tests do (no YAML library is installed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, '.github', 'dependabot.yml');

/** Each `- package-ecosystem:` entry of the file as its own text, comments dropped, keyed by its ecosystem. */
function entries() {
  assert.ok(fs.existsSync(FILE), '.github/dependabot.yml is there');
  const lines = fs
    .readFileSync(FILE, 'utf8')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => !l.trim().startsWith('#'));
  const out = {};
  let name = null;
  for (const l of lines) {
    const m = l.match(/^\s*-\s*package-ecosystem:\s*["']?([\w-]+)["']?/);
    if (m) {
      name = m[1];
      out[name] = '';
    }
    if (name) out[name] += `${l}\n`;
  }
  return out;
}

test('the configuration is version 2 and watches npm and GitHub Actions', () => {
  assert.match(fs.readFileSync(FILE, 'utf8'), /^version:\s*2\s*$/m);
  const e = entries();
  assert.ok(e.npm, 'an entry for npm');
  assert.ok(e['github-actions'], 'an entry for GitHub Actions');
});

test('both look at the repository root, weekly', () => {
  for (const [name, text] of Object.entries(entries())) {
    // The root: npm's workspaces are all installed from the root's package.json and package-lock.json, and
    // Dependabot reads .github/workflows itself for Actions when given "/"
    assert.match(text, /directory:\s*["']?\/["']?\s*$/m, `${name}: directory "/"`);
    assert.match(text, /interval:\s*["']?weekly["']?\s*$/m, `${name}: weekly`);
  }
});

test('updates come grouped, so a week of them is a pull request or two, not dozens', () => {
  for (const [name, text] of Object.entries(entries())) {
    assert.match(text, /^\s*groups:\s*$/m, `${name}: groups`);
    assert.match(text, /^\s*patterns:\s*$/m, `${name}: a group says which updates it takes`);
  }
});

test('the actions stay pinned to commits: every pin carries the version comment Dependabot rewrites with it', () => {
  // Dependabot moves a pinned action to the new release's commit and rewrites the version in the comment after it,
  // when that comment names the tag the commit is at (`@<40 hex> # v5.1.0`). A pin without one would be moved with
  // nothing saying to which version; test/publish-workflow.test.mjs holds the exact form.
  const dir = path.join(ROOT, '.github', 'workflows');
  for (const name of fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
    for (const line of fs
      .readFileSync(path.join(dir, name), 'utf8')
      .split('\n')
      .filter((l) => /^\s*-?\s*uses:/.test(l) && !/uses:\s*\.\//.test(l))) {
      assert.match(line, /@[0-9a-f]{40}\s+#\s*v\d/, `${name}: ${line.trim()}`);
    }
  }
});
