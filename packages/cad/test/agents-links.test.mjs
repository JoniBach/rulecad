// cad agents writes AGENTS.md and CLAUDE.md into the workspace, never through a link (issue #696's sweep). A workspace
// from someone else may hold an AGENTS.md or CLAUDE.md that is a link to a file of the user's elsewhere (one not there
// yet, or a CLAUDE.md that does not name AGENTS.md): cad agents wrote, or added a line to, that file. It now refuses,
// naming the link, and writes neither.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { workspace, remove } from './helpers.mjs';

// A link to a file, or false where the system won't make one (Windows without the rights)
const fileLink = (to, at) => {
  try {
    fs.symlinkSync(to, at, 'file');
    return true;
  } catch (e) {
    if (process.platform === 'win32' && e.code === 'EPERM') return false;
    throw e;
  }
};

test('cad agents writes no AGENTS.md or CLAUDE.md through a link', (t) => {
  const { ws, cad, done } = workspace();
  const elsewhere = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-elsewhere-')));
  try {
    // AGENTS.md a link to a file not there yet
    if (!fileLink(path.join(elsewhere, 'planted.md'), path.join(ws, 'AGENTS.md')))
      return t.skip('this system makes no link to a file without extra rights');
    cad.refused(/AGENTS\.md is a link/, 'agents');
    assert.deepEqual(fs.readdirSync(elsewhere), [], 'nothing written outside the workspace');
    assert.equal(fs.existsSync(path.join(ws, 'CLAUDE.md')), false, 'nor CLAUDE.md');
    fs.unlinkSync(path.join(ws, 'AGENTS.md'));
    // CLAUDE.md a link to a file of the user's: nothing added to it
    fs.writeFileSync(path.join(elsewhere, 'notes.md'), 'my own notes\n');
    fileLink(path.join(elsewhere, 'notes.md'), path.join(ws, 'CLAUDE.md'));
    cad.refused(/CLAUDE\.md is a link/, 'agents');
    assert.equal(fs.readFileSync(path.join(elsewhere, 'notes.md'), 'utf8'), 'my own notes\n');
    assert.equal(fs.existsSync(path.join(ws, 'AGENTS.md')), false, 'nor AGENTS.md');
    // with no link, both are written
    fs.unlinkSync(path.join(ws, 'CLAUDE.md'));
    cad('agents');
    assert.ok(fs.lstatSync(path.join(ws, 'AGENTS.md')).isFile());
    assert.equal(fs.readFileSync(path.join(ws, 'CLAUDE.md'), 'utf8'), '@AGENTS.md\n');
  } finally {
    done();
    remove(elsewhere);
  }
});
