// projectDigest with `ownWrites` leaves out only the contents of what cad writes in a project itself: the plain files
// whose names end in .json directly in its assemblies/ folder (issue #745). Their names are kept: one that appears or
// goes changes it. Everything else there (a folder or a link named as such a file among it), and a folder of that name
// anywhere else, is still read, a link by what it leads to, as elsewhere. (That a design can't read what is left out:
// sandbox-assemblies.test.mjs.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { projectDigest } from '../lib/design-reads.mjs';
import { remove } from './helpers.mjs';

const own = { ownWrites: true };

test("projectDigest: what cad's own assembly and plate files hold is left out, not their names, and nothing else", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-digest-'));
  try {
    const at = (f) => path.join(dir, f);
    const put = (f, text) => {
      fs.mkdirSync(path.dirname(at(f)), { recursive: true });
      fs.writeFileSync(at(f), text);
    };
    put('objects/a.js', 'export const a = 1\n');
    put('assemblies/kit.json', '{}');
    put('assemblies/helper.js', 'export const h = 1\n');
    put('assemblies/sub/x.json', '{}');
    put('assemblies/node_modules/h/index.js', 'export const h = 1\n');
    put('objects/assemblies/p.json', '{}');
    const whole = projectDigest(dir),
      left = projectDigest(dir, own);
    assert.ok(whole && left && whole !== left, 'left out only when asked');
    put('assemblies/kit.json', '{"x":1}');
    assert.equal(projectDigest(dir, own), left, 'an assembly changed does not change it');
    assert.notEqual(projectDigest(dir), whole);
    put('assemblies/kit-base-1.json', '{}');
    const plated = projectDigest(dir, own);
    assert.notEqual(plated, left, 'a plate written that was not there does: its name is kept');
    put('assemblies/kit-base-1.json', '{"x":1}');
    assert.equal(projectDigest(dir, own), plated, 'the same plate written again does not');
    remove(at('assemblies/kit-base-1.json'));
    assert.equal(projectDigest(dir, own), left, 'and taken away, it is as before');
    for (const [f, text] of [
      ['assemblies/helper.js', 'export const h = 2\n'],
      ['assemblies/sub/x.json', '{"x":1}'],
      ['assemblies/node_modules/h/index.js', 'export const h = 2\n'],
      ['objects/assemblies/p.json', '{"x":1}'],
      ['assemblies/notes.txt', 'new'],
      // (a folder named as such a file is walked: what is in it is read, as anywhere else)
      ['assemblies/d.json/h.js', 'export const h = 1\n'],
      ['assemblies/d.json/h.js', 'export const h = 2\n'],
    ]) {
      const before = projectDigest(dir, own);
      put(f, text);
      assert.notEqual(projectDigest(dir, own), before, `${f} is still read`);
    }
    put('objects/b.js', 'export const a = 2\n');
    try {
      fs.symlinkSync('../objects/a.js', at('assemblies/link.js'));
    } catch {
      return t.skip('no links to files here');
    }
    const linked = projectDigest(dir, own);
    fs.unlinkSync(at('assemblies/link.js'));
    fs.symlinkSync('../objects/b.js', at('assemblies/link.js'));
    assert.notEqual(projectDigest(dir, own), linked, 'a link there re-pointed changes it');
    // (a link named as such a file is no name alone: it is read by what it leads to)
    fs.symlinkSync('../objects/a.js', at('assemblies/l.json'));
    const named = projectDigest(dir, own);
    fs.unlinkSync(at('assemblies/l.json'));
    fs.symlinkSync('../objects/b.js', at('assemblies/l.json'));
    assert.notEqual(projectDigest(dir, own), named, 'a link named l.json re-pointed changes it');
    fs.unlinkSync(at('assemblies/l.json'));
    fs.symlinkSync('../objects', at('assemblies/l.json'));
    const toFolder = projectDigest(dir, own);
    put('objects/c.js', 'export const c = 1\n');
    assert.notEqual(projectDigest(dir, own), toFolder, 'a file added where a link named l.json leads changes it');
  } finally {
    remove(dir);
  }
});
