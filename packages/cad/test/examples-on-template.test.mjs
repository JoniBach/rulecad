// TUTORIAL.md and EXAMPLES.md are followed in the workspace npm create rulecad makes, which comes with designs of its
// own (the soap tray, and the box and lid of the lidded box). Following them must leave those as they were: no file of
// the docs' is one of the workspace's, no assembly takes an object's name, and the workspace's designs still check
// clean with every file of the docs written beside them (issue #428: EXAMPLES chapter 3 wrote its own lid.json and
// lid.js over the template's, and an assembly named box beside the object box). The docs replayed command by command,
// rechecking the template's designs after each chapter, are in examples.test.mjs (replay, in helpers.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAD, ROOT_MODULES, runNode, remove, templateDesignsClean } from './helpers.mjs';

const TEMPLATE = fileURLToPath(new URL('../create-rulecad/template/', CAD));
const DOCS = ['TUTORIAL.md', 'EXAMPLES.md'];

// The files a document writes, as replay() writes them: { file: text }, the last text where it writes one twice
const written = (doc) =>
  Object.fromEntries(
    [
      ...fs
        .readFileSync(fileURLToPath(new URL(`./${doc}`, CAD)), 'utf8')
        .replace(/\r\n/g, '\n')
        .matchAll(/^```(\S*(?: \S+)?)\n([\s\S]*?)^```$/gm),
    ]
      .map(([, info, body]) => [info.split(' ')[1], body])
      .filter(([file]) => file),
  );

// The workspace's own files, as paths from its top
const own = (dir, at = '') =>
  fs
    .readdirSync(path.join(dir, at), { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory() ? own(dir, path.join(at, e.name)) : [path.join(at, e.name).split(path.sep).join('/')],
    );

test('neither TUTORIAL.md nor EXAMPLES.md writes a file the workspace comes with, nor names an assembly like an object', () => {
  const shipped = own(TEMPLATE);
  const files = [...shipped, ...DOCS.flatMap((doc) => Object.keys(written(doc)))];
  for (const doc of DOCS)
    for (const file of Object.keys(written(doc)))
      assert.ok(!shipped.includes(file), `${doc} writes ${file}, which the workspace comes with`);
  const named = (kind) =>
    new Set(
      files
        .map((f) => new RegExp(`^projects/([^/]+)/${kind}/([^/]+)\\.json$`).exec(f))
        .filter(Boolean)
        .map((m) => `${m[1]}/${m[2]}`),
    );
  const objects = named('objects');
  assert.deepEqual(
    [...named('assemblies')].filter((a) => objects.has(a)),
    [],
    'an assembly named like an object of its project',
  );
});

test("every file of TUTORIAL.md and EXAMPLES.md written into a new workspace leaves the workspace's own designs checking clean", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'on-template-')),
    ws = path.join(root, 'my-designs');
  try {
    runNode('the workspace made by npm create rulecad', [
      fileURLToPath(new URL('../create-rulecad/index.mjs', CAD)),
      ws,
      '--no-install',
    ]);
    fs.symlinkSync(ROOT_MODULES, path.join(ws, 'node_modules'), 'junction'); // stands in for npm install
    for (const doc of DOCS)
      for (const [file, text] of Object.entries(written(doc))) {
        fs.mkdirSync(path.dirname(path.join(ws, file)), { recursive: true });
        fs.writeFileSync(path.join(ws, file), text);
      }
    templateDesignsClean(ws, 'every file of the two documents written');
  } finally {
    remove(root);
  }
});
