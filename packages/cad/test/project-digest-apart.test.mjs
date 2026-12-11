// projectDigest leaves out only the top-level folders it is told to (a project's assemblies/, which cad writes itself),
// never a folder of that name deeper down, nor in a node_modules package (issue #745).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { projectDigest } from '../lib/design-reads.mjs';
import { remove } from './helpers.mjs';

test('projectDigest: a folder named apart is left out at the top only', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-digest-'));
  try {
    fs.mkdirSync(path.join(dir, 'assemblies'));
    fs.mkdirSync(path.join(dir, 'objects/assemblies'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'objects/a.js'), 'export const a = 1\n');
    fs.writeFileSync(path.join(dir, 'assemblies/plate.json'), '{}');
    fs.writeFileSync(path.join(dir, 'objects/assemblies/h.js'), 'export const h = 1\n');
    const apart = ['assemblies'],
      whole = projectDigest(dir),
      left = projectDigest(dir, apart);
    assert.ok(whole && left && whole !== left, 'the top folder is left out only when named');
    fs.writeFileSync(path.join(dir, 'assemblies/plate.json'), '{"x":1}');
    assert.equal(projectDigest(dir, apart), left, 'a plate written does not change it');
    assert.notEqual(projectDigest(dir), whole);
    fs.writeFileSync(path.join(dir, 'objects/assemblies/h.js'), 'export const h = 2\n');
    assert.notEqual(projectDigest(dir, apart), left, 'a folder of that name lower down is still read');
  } finally {
    remove(dir);
  }
});
