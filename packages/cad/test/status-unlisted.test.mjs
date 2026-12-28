// cad status lists the designs a project's objects/ folder holds but its project.json does not name, on a line of their
// own (issue #442): before, it listed only project.json's "objects", so the flexure bench showed 2 of its 11 designs and
// a newcomer browsing `cad status` never found the rest. A design is a pair of files, <name>.js and <name>.json; a
// helper module with no .json beside it, or a .json with no .js, is not one. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, object, write, runNode, BOX, CAD } from './helpers.mjs';

const BENCH = fileURLToPath(new URL('../../examples/bench/', CAD));
const box = {
  variables: {
    w: { value: 10, unit: 'mm', rule: 'W' },
    d: { value: 10, unit: 'mm', rule: 'D' },
    h: { value: 5, unit: 'mm', rule: 'H' },
  },
};

test("cad status names a project's designs that project.json leaves out, under 'not listed', and nothing that is not a design", () => {
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'home/box', box, BOX);
    // two designs in objects/ that project.json does not name, a helper module and a .json with no design beside it
    write(ws, 'projects/home/objects/spare.json', { name: 'spare', title: 'spare', version: '0.1.0', ...box });
    write(ws, 'projects/home/objects/spare.js', BOX);
    write(ws, 'projects/home/objects/another.json', { name: 'another', title: 'another', version: '0.1.0', ...box });
    write(ws, 'projects/home/objects/another.js', BOX);
    write(ws, 'projects/home/objects/parts.js', 'export const w = 2\n');
    write(ws, 'projects/home/objects/notes.json', { about: 'not a design' });
    const out = cad('status', 'home');
    assert.match(out, /^home\n\s+box\s+unreleased/, out);
    assert.match(out, /\n {2}not listed in project\.json: another, spare\n/, out);
    assert.doesNotMatch(out, /parts|notes/, 'a helper module, or a .json with no .js, is not a design');
    // a project whose designs are all listed has no such line
    fs.rmSync(path.join(ws, 'projects/home/objects/spare.js'));
    fs.rmSync(path.join(ws, 'projects/home/objects/another.js'));
    assert.doesNotMatch(cad('status', 'home'), /not listed/);
  } finally {
    done();
  }
});

test("the library's status gives each project's unlisted designs", () => {
  const { ws, done } = workspace();
  try {
    object(ws, 'home/box', box, BOX);
    write(ws, 'projects/home/objects/spare.json', { name: 'spare', title: 'spare', version: '0.1.0', ...box });
    write(ws, 'projects/home/objects/spare.js', BOX);
    const out = runNode(
      'status as a library',
      [
        '--input-type=module',
        '-e',
        `const { status } = await import(${JSON.stringify(new URL('./lib/status.mjs', CAD).href)});
console.log(JSON.stringify((await status('home')).projects[0]));`,
      ],
      { cwd: ws, env: { ...process.env, CAD_WORKSPACE: ws } },
    );
    const p = JSON.parse(out.trim().split('\n').at(-1));
    assert.deepEqual(
      p.objects.map((o) => o.name),
      ['box'],
    );
    assert.deepEqual(p.unlisted, ['spare']);
  } finally {
    done();
  }
});

test('cad status flexures shows every design of the flexure bench, listed or not', () => {
  const { ws, cad, done } = workspace();
  try {
    const from = path.join(BENCH, 'projects', 'flexures');
    fs.cpSync(from, path.join(ws, 'projects', 'flexures'), { recursive: true });
    const files = fs.readdirSync(path.join(from, 'objects'));
    const designs = files
      .filter((f) => f.endsWith('.json') && files.includes(f.replace(/\.json$/, '.js')))
      .map((f) => f.replace(/\.json$/, ''));
    assert.ok(designs.length >= 11, `the flexure bench has its designs (${designs.join(', ')})`);
    const out = cad('status', 'flexures');
    const shown = new Set([
      ...[...out.matchAll(/^ {2}(\S+)\s+(?:unreleased|\d)/gm)].map((m) => m[1]),
      ...(out.match(/^ {2}not listed in project\.json: (.*)$/m)?.[1].split(', ') ?? []),
    ]);
    for (const d of designs) assert.ok(shown.has(d), `cad status flexures shows ${d}:\n${out}`);
  } finally {
    done();
  }
});
