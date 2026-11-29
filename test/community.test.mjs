// The repository's files for people outside it, read as text. The security policy: SECURITY.md exists, says how to
// report a problem privately (GitHub's security advisories, never a public issue) and how soon a reply comes; the
// issue chooser offers that private route; the top README and CONTRIBUTING.md point to the policy. Then the community
// files: a code of conduct, the issue forms and the pull request template (below).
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

// The community files (#444): a code of conduct with a way to reach the maintainers, issue forms for a fault and a
// print that did not match, and a pull request template that carries the project's rules. The forms are read line by
// line, since the repository adds no YAML parser.
test('CODE_OF_CONDUCT.md is the Contributor Covenant 2.1 and says whom to contact', () => {
  assert.ok(
    fs.existsSync(path.join(ROOT, 'CODE_OF_CONDUCT.md')),
    'the repository has a CODE_OF_CONDUCT.md at its root',
  );
  const conduct = read('CODE_OF_CONDUCT.md');
  assert.match(conduct, /Contributor Covenant/, 'it is the Contributor Covenant');
  assert.match(conduct, /version 2\.1/i, 'version 2.1');
  assert.match(conduct, /^## Enforcement$/m, 'it has an Enforcement section');
  const enforcement = conduct.slice(conduct.indexOf('## Enforcement'));
  assert.match(
    enforcement,
    /\]\(https:\/\/[^)]+\)|@[\w.-]+\.\w+/,
    'the Enforcement section gives a link or an address to report to',
  );
});

/** The top-level keys of a simple YAML file (lines that start a key at column 0), with their values. */
const topKeys = (text) =>
  Object.fromEntries(
    text
      .split('\n')
      .filter((line) => /^[A-Za-z_][\w-]*:/.test(line))
      .map((line) => {
        const at = line.indexOf(':');
        return [line.slice(0, at), line.slice(at + 1).trim()];
      }),
  );

test('every issue form has a name, a description and a body of fields, and the fault and print forms exist', () => {
  const dir = path.join(ROOT, '.github/ISSUE_TEMPLATE');
  const forms = fs.readdirSync(dir).filter((name) => /\.ya?ml$/.test(name) && name !== 'config.yml');
  for (const want of ['bug.yml', 'print-did-not-match.yml', 'correct-a-rule.yml'])
    assert.ok(forms.includes(want), `.github/ISSUE_TEMPLATE has ${want}`);
  for (const name of forms) {
    const text = read(`.github/ISSUE_TEMPLATE/${name}`);
    const keys = topKeys(text);
    assert.ok(keys.name, `${name} has a name`);
    assert.ok(keys.description, `${name} has a description`);
    assert.equal(keys.body, '', `${name} has a body (a list under "body:")`);
    assert.match(
      text,
      /^ {2}- type: (input|textarea|dropdown|checkboxes|markdown)$/m,
      `${name}'s body has at least one field`,
    );
    for (const id of text.matchAll(/^ {4}id: (.*)$/gm))
      assert.match(id[1], /^[\w-]+$/, `${name}: field id "${id[1]}" is one word`);
    assert.doesNotMatch(text, /\t/, `${name} is indented with spaces, not tabs`);
  }
  const bug = read('.github/ISSUE_TEMPLATE/bug.yml');
  for (const id of ['command', 'output', 'version'])
    assert.match(bug, new RegExp(`^ {4}id: ${id}$`, 'm'), `bug.yml asks for the ${id}`);
  const print = read('.github/ISSUE_TEMPLATE/print-did-not-match.yml');
  for (const id of ['design', 'printer', 'plastic', 'measured', 'expected'])
    assert.match(print, new RegExp(`^ {4}id: ${id}$`, 'm'), `print-did-not-match.yml asks for the ${id}`);
});

test("the pull request template carries the project's rules", () => {
  const file = '.github/pull_request_template.md';
  assert.ok(fs.existsSync(path.join(ROOT, file)), `the repository has ${file}`);
  const template = read(file);
  assert.match(template, /fail(s|ed)? (before|without) the fix/i, 'a test that fails without the fix');
  assert.match(template, /file of (its|their) own/i, 'new tests in a file of their own');
  assert.match(template, /change note/i, 'a change note');
  assert.match(template, /version/i, 'no version edits');
  assert.match(
    template,
    /\]\(https:\/\/github\.com\/JoniBach\/rulecad\/blob\/main\/CONTRIBUTING\.md\)/,
    'it links CONTRIBUTING.md',
  );
  // A pull request's description is not a file in the repository, so a relative link there leads nowhere.
  for (const link of template.matchAll(/\]\(([^)]+)\)/g))
    assert.match(
      link[1],
      /^(https:\/\/|#)/,
      `the link "${link[1]}" is a full address (relative links break in a pull request)`,
    );
});

test('CONTRIBUTING.md and the top README link the code of conduct and the forms', () => {
  for (const name of ['README.md', 'CONTRIBUTING.md'])
    assert.match(read(name), /\]\(CODE_OF_CONDUCT\.md\)/, `${name} links CODE_OF_CONDUCT.md`);
  const contributing = read('CONTRIBUTING.md');
  for (const form of ['bug.yml', 'print-did-not-match.yml'])
    assert.ok(contributing.includes(`issues/new?template=${form}`), `CONTRIBUTING.md links the ${form} form`);
  assert.ok(
    contributing.includes('.github/pull_request_template.md'),
    'CONTRIBUTING.md names the pull request template',
  );
});

test('the issue chooser sends showcases and questions to Discussions', () => {
  const config = read('.github/ISSUE_TEMPLATE/config.yml');
  assert.match(
    config,
    /^ {4}url: https:\/\/github\.com\/JoniBach\/rulecad\/discussions$/m,
    'config.yml links Discussions',
  );
});
