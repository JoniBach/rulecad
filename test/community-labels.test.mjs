// The labels the issue forms put on a new report (issue #593). GitHub leaves off, without a word, a label a form names
// that the repository does not have: the "Correct a rule" form asked for `rules`, no such label existed, and every
// report of a wrong figure arrived unlabelled. A test cannot ask GitHub which labels the repository has, so the labels
// the forms use are kept in one list, .github/labels.yml, which is made in the repository together with each label:
// here every label a form names must be on it. So must every label a workflow or a script looks for on a pull request,
// and every one CONTRIBUTING.md tells an author to use: three of those were read for weeks before they existed, and
// the guards they stand for stayed quiet (issue #1061). The files are read line by line, as test/community.test.mjs
// reads them, since the repository adds no YAML parser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OPT_OUT } from '../scripts/notes-check.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(ROOT, name), 'utf8').replace(/\r\n/g, '\n');
const FORMS = '.github/ISSUE_TEMPLATE';
const LIST = '.github/labels.yml';
const WORKFLOWS = '.github/workflows';

/** A YAML value as written, without the quotes round it, or (unquoted) without the comment after it. */
const plain = (value) => {
  const v = value.trim();
  const quoted = /^(["'])(.*)\1$/.exec(v);
  return quoted ? quoted[2] : v.replace(/\s+#.*$/, '');
};

/**
 * The labels an issue form applies: its top-level "labels:", in each way GitHub takes it. A list in brackets
 * (`labels: [bug, "needs sorting"]`), names with commas between them (`labels: bug, rules`), or a list below it, one
 * `- name` to a line.
 * @param {string} text the form
 * @returns {string[]}
 */
function formLabels(text) {
  const lines = text.split('\n');
  const at = lines.findIndex((line) => /^labels:/.test(line));
  if (at < 0) return [];
  const value = lines[at].slice('labels:'.length).trim();
  if (value && !value.startsWith('#')) {
    const inside = /^\[(.*)\]/.exec(value);
    return (inside ? inside[1] : plain(value)).split(',').map(plain).filter(Boolean);
  }
  const below = [];
  for (const line of lines.slice(at + 1)) {
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item) below.push(plain(item[1]));
    else if (line.trim() && !line.trim().startsWith('#')) break;
  }
  return below;
}

/**
 * The list of labels: each `- name:` with the `description:` on the line after it.
 * @param {string} text .github/labels.yml
 * @returns {{ name: string, description: string }[]}
 */
function listed(text) {
  const out = [];
  for (const line of text.split('\n')) {
    const name = /^- name:(.*)$/.exec(line),
      description = /^ {2}description:(.*)$/.exec(line);
    if (name) out.push({ name: plain(name[1]), description: '' });
    else if (description && out.length) out[out.length - 1].description = plain(description[1]);
  }
  return out;
}

/**
 * The labels a workflow looks for on a pull request, in each way an expression asks for one:
 * `contains(github.event.pull_request.labels.*.name, 'a label')`, or the label just added,
 * `github.event.label.name == 'a label'`. A label asked for in another way is given as "?", for the test to refuse.
 * @param {string} text the workflow
 * @returns {string[]}
 */
function readLabels(text) {
  const lines = text.split('\n').filter((line) => !line.trim().startsWith('#'));
  return [
    ...lines.join('\n').matchAll(/\blabels\.\*\.name\b(?:\s*,\s*'([^']+)')?|\blabel\.name\b(?:\s*[!=]=\s*'([^']+)')?/g),
  ].map((m) => m[1] ?? m[2] ?? '?');
}

const forms = fs.readdirSync(path.join(ROOT, FORMS)).filter((name) => /\.ya?ml$/.test(name) && name !== 'config.yml');

test("a form's labels are read in each way GitHub takes them", () => {
  assert.deepEqual(formLabels('name: A\nlabels: [bug]\nbody:\n'), ['bug']);
  assert.deepEqual(formLabels('name: A\nlabels: [bug, "needs sorting", \'rules\'] # two words\n'), [
    'bug',
    'needs sorting',
    'rules',
  ]);
  assert.deepEqual(formLabels('labels: bug, rules # both\n'), ['bug', 'rules']);
  assert.deepEqual(formLabels('labels: "bug, rules"\n'), ['bug', 'rules']);
  assert.deepEqual(formLabels('labels: "priority: high"\n'), ['priority: high']);
  assert.deepEqual(formLabels('labels:\n  - bug\n  - "needs sorting"\nbody:\n  - type: input\n'), [
    'bug',
    'needs sorting',
  ]);
  // a list may start at the margin, as YAML allows
  assert.deepEqual(formLabels('labels:\n- bug\n- rules\nbody:\n- type: input\n'), ['bug', 'rules']);
  assert.deepEqual(formLabels('name: A\nbody:\n  - type: input\n    attributes:\n      label: Which\n'), []);
});

test('the list of labels gives each label once, with a description', () => {
  assert.ok(fs.existsSync(path.join(ROOT, LIST)), `the repository has ${LIST}, the list of the labels its forms use`);
  const labels = listed(read(LIST));
  assert.ok(labels.length > 0, `${LIST} lists labels, one "- name:" each`);
  const names = labels.map((label) => label.name);
  assert.deepEqual(
    names.filter((name, i) => names.indexOf(name) !== i),
    [],
    'no label is listed twice',
  );
  for (const { name, description } of labels) {
    assert.ok(name, `${LIST}: every entry has a name`);
    assert.ok(description, `${LIST}: "${name}" has a description, as the label in the repository has`);
  }
});

test('every label an issue form applies is on the list of labels, so it is made in the repository too', () => {
  assert.ok(forms.length >= 3, `the forms are read (${forms.join(', ')})`);
  const names = fs.existsSync(path.join(ROOT, LIST)) ? listed(read(LIST)).map((label) => label.name) : [];
  const missing = forms.flatMap((form) =>
    formLabels(read(`${FORMS}/${form}`))
      .filter((label) => !names.includes(label))
      .map((label) => `${form}: ${label}`),
  );
  assert.deepEqual(
    missing,
    [],
    `labels a form applies that ${LIST} lacks. GitHub leaves off a label the repository does not have, and the ` +
      'report arrives unlabelled: make the label in the repository and add it to the list, together',
  );
});

test('every label a workflow or a script looks for on a pull request is on the list of labels', () => {
  assert.deepEqual(
    readLabels("# contains(x.labels.*.name, 'not read')\nif: contains(x.labels.*.name, 'every one')\n"),
    ['every one'],
  );
  assert.deepEqual(readLabels("if: github.event.label.name == 'a b' && !contains(x.labels.*.name,\n  'c')\n"), [
    'a b',
    'c',
  ]);
  assert.deepEqual(readLabels('if: contains(x.labels.*.name, env.LABEL)\n'), ['?']);
  const wanted = [{ where: 'scripts/notes-check.mjs', label: OPT_OUT }];
  for (const name of fs.readdirSync(path.join(ROOT, WORKFLOWS)).filter((n) => /\.ya?ml$/.test(n)))
    for (const label of readLabels(read(`${WORKFLOWS}/${name}`))) wanted.push({ where: name, label });
  for (const label of ['every platform', 'no size change'])
    assert.ok(
      wanted.some((w) => w.where === 'test.yml' && w.label === label),
      `"${label}" is read from test.yml`,
    );
  const names = listed(read(LIST)).map((label) => label.name);
  assert.deepEqual(
    [...new Set(wanted.filter((w) => !names.includes(w.label)).map((w) => `${w.where}: ${w.label}`))],
    [],
    `labels looked for on a pull request that ${LIST} lacks. A label the repository does not have is never on a pull ` +
      'request, and what it stands for never runs: make the label in the repository and add it to the list, together',
  );
});

test('every label CONTRIBUTING.md and the pull request template tell an author to use is on the list of labels', () => {
  const names = listed(read(LIST)).map((label) => label.name);
  for (const page of ['CONTRIBUTING.md', '.github/pull_request_template.md']) {
    const told = [
      ...read(page).matchAll(
        /\blabel(?:led)?\s+(?:(?:the|a|that|it)\s+(?:pull\s+request\s+)?)?(?:`([^`]+)`|"([^"]+)")/g,
      ),
    ].map((m) => m[1] ?? m[2]);
    const known = page === 'CONTRIBUTING.md' ? ['every platform', OPT_OUT, 'no size change'] : [OPT_OUT];
    for (const label of known) assert.ok(told.includes(label), `${page} tells of "${label}" (${told.join(', ')})`);
    assert.deepEqual(
      told.filter((label) => !names.includes(label)),
      [],
      `labels ${page} tells an author to use that ${LIST} lacks`,
    );
  }
});

test('the "Correct a rule" form labels its reports `rules`, and the fault and print forms `bug`', () => {
  assert.deepEqual(formLabels(read(`${FORMS}/correct-a-rule.yml`)), ['rules']);
  for (const form of ['bug.yml', 'print-did-not-match.yml'])
    assert.deepEqual(formLabels(read(`${FORMS}/${form}`)), ['bug'], form);
});

test('CONTRIBUTING.md says a new label goes on the list and in the repository together', () => {
  const contributing = read('CONTRIBUTING.md');
  assert.ok(contributing.includes(LIST), `CONTRIBUTING.md names ${LIST}`);
  assert.match(contributing, /on the list[^.]*and in the repository together/, 'and says the two are done together');
});
