// The repository's files for people outside it, read as text. The security policy: SECURITY.md exists, says how to
// report a problem privately (GitHub's security advisories, never a public issue) and how soon a reply comes; the
// issue chooser offers that private route; the top README and CONTRIBUTING.md point to the policy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(ROOT, name), 'utf8').replace(/\r\n/g, '\n');
const ADVISORIES = 'https://github.com/JoniBach/rulecad/security/advisories/new';

test('SECURITY.md says how to report a security problem privately, and how soon a reply comes', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'SECURITY.md')), 'the repository has a SECURITY.md at its root');
  const policy = read('SECURITY.md');
  assert.ok(policy.includes(ADVISORIES), `SECURITY.md links the private reporting form (${ADVISORIES})`);
  assert.match(policy, /not .{0,40}public issue/i, 'SECURITY.md asks for no public issue');
  assert.match(policy, /within 7 days/i, 'SECURITY.md says a reply comes within 7 days');
  for (const part of ['sandbox', 'trust', 'model link', 'viewer', 'live view'])
    assert.match(policy, new RegExp(part, 'i'), `SECURITY.md names "${part}" in what it covers`);
  assert.match(policy, /out of scope/i, 'SECURITY.md says what it does not cover');
});

test('the issue chooser offers the private route for security problems', () => {
  const config = read('.github/ISSUE_TEMPLATE/config.yml');
  assert.match(config, /^contact_links:/m, 'config.yml has contact links');
  assert.match(config, /name:\s*Report a security problem/, 'one is named "Report a security problem"');
  assert.ok(config.includes(ADVISORIES), 'it points to the security advisories form');
});

test('the top README and CONTRIBUTING.md point to SECURITY.md', () => {
  for (const name of ['README.md', 'CONTRIBUTING.md'])
    assert.match(read(name), /\]\(SECURITY\.md\)/, `${name} links SECURITY.md`);
});
