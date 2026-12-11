// The thin-picro example points at the board to order, and a re-route can be told from it (issue #443): its board
// fingerprints ignore only the ids KiCad's converter makes up on each export, its README links the published 0.7.2
// fab files and the fingerprints, and nothing in it names 0.7.1 but as history.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const example = fileURLToPath(new URL('../examples/thin-picro/', import.meta.url));
const script = path.join(example, 'scripts/board-hash.mjs');
const hash = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

// a scrap of a .kicad_pcb as the converter writes it: ids on lines of their own and beside other things
const board = (holeId, padId, x = '1.65') => `(kicad_pcb
  (version 20241229)
  (footprint "tscircuit:hole" (layer F.Cu)
    (uuid 726b4720-0cec-fea1-73ba-bb9e0b9d8a23)
    (at 108.4 100.9 0)
    (pad "" np_thru_hole circle
      (at -4.2 ${x} 0)
      (size 1 1)
      (drill 1)
      (layers *.Cu *.Mask)
      (uuid ${holeId})
    )
    (pad "1" smd rect (at 0 0) (size 1 1) (layers F.Cu) (uuid ${padId}))
  )
)
`;

test('board-hash: two exports differing only in their made-up ids match; moved copper does not', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-hash-'));
  try {
    const a = path.join(dir, 'a.kicad_pcb'),
      b = path.join(dir, 'b.kicad_pcb'),
      c = path.join(dir, 'c.kicad_pcb'),
      rec = path.join(dir, 'a.sha256');
    fs.writeFileSync(a, board('feb11f3f-6f92-4f36-87e6-469b0a3e561b', '1de34cd6-4384-af2a-5b13-54d60654a72a'));
    fs.writeFileSync(
      b,
      board('0f0eec0b-3a9a-4be0-87e0-3da8f277d0b9', '3a4386bc-7935-4c17-86d4-069defcd3d7f').replace(/\n/g, '\r\n'),
    );
    fs.writeFileSync(c, board('feb11f3f-6f92-4f36-87e6-469b0a3e561b', '1de34cd6-4384-af2a-5b13-54d60654a72a', '1.75'));
    const of = (f) => execFileSync(process.execPath, [script, f], { encoding: 'utf8' }).split(/\s+/)[0];
    assert.match(of(a), /^[0-9a-f]{64}$/);
    assert.equal(of(a), of(b), 'new ids and Windows line ends are the same board');
    assert.notEqual(of(a), of(c), 'a hole moved 0.1 mm is a different board');
    fs.writeFileSync(rec, `${of(a)}  a.kicad_pcb\n`);
    const same = hash(b, rec);
    assert.equal(same.status, 0);
    assert.match(same.stdout, /^same board as /);
    const other = hash(c, rec);
    assert.equal(other.status, 1);
    assert.match(other.stdout, /a different board from .*\n {2}this one {2}[0-9a-f]{64}\n {2}recorded {2}[0-9a-f]{64}/);
    const missing = hash(path.join(dir, 'none.kicad_pcb'));
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /none\.kicad_pcb is not there: give the path of a KiCad board/);
    assert.doesNotMatch(missing.stderr, /at .*\(node:/, 'a plain message, not a stack trace');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the recorded fingerprints are well formed, one for 0.7.2 and one for the module as it is now', () => {
  const version = JSON.parse(
    fs.readFileSync(path.join(example, 'projects/thin-picro/objects/module.json'), 'utf8'),
  ).version;
  for (const v of new Set(['0.7.2', version])) {
    const f = path.join(example, `boards/module@${v}.sha256`);
    assert.ok(fs.existsSync(f), `boards/module@${v}.sha256 is recorded`);
    assert.match(
      fs.readFileSync(f, 'utf8'),
      new RegExp(`^[0-9a-f]{64}  module@${v.replace(/\./g, '\\.')}\\.kicad_pcb\\r?\\n$`),
    );
  }
});

test('the README links the 0.7.2 fab files and the fingerprints, and says how to compare a re-route', () => {
  const readme = fs.readFileSync(path.join(example, 'README.md'), 'utf8');
  assert.match(
    readme,
    /\(https:\/\/jonibach\.github\.io\/rulecad-archive\/m\/thin-rp2040-module-review\/files\/module-v0_7_2-fab\.zip\)/,
  );
  assert.match(
    readme,
    /\(https:\/\/jonibach\.github\.io\/rulecad-archive\/m\/thin-rp2040-module-review\/files\/module-v0_7_2\.kicad_pcb\)/,
  );
  assert.match(readme, /`boards\/module@0\.7\.2\.sha256`/);
  assert.match(
    readme,
    /node scripts\/board-hash\.mjs exports\/thin-picro\/module@0\.7\.2\.kicad_pcb boards\/module@0\.7\.2\.sha256/,
  );
});

test('nothing in the example names 0.7.1 but as history', () => {
  const found = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) {
        if (!['models', '.cache', 'exports', '.versions', '.preview'].includes(e.name)) walk(f);
      } else if (/\.(md|json|mjs|js)$/.test(e.name))
        fs.readFileSync(f, 'utf8')
          .split('\n')
          .forEach((line, i) => {
            if (/0\.7\.1\b|v0_7_1/.test(line)) found.push(`${path.relative(example, f)}:${i + 1}: ${line.trim()}`);
          });
    }
  };
  walk(example);
  // the README's history of the releases may name it; nothing else may
  const history = found.filter((l) => /^README\.md:\d+: .*(review of 0\.7\.1|a 0\.7\.1 file)/.test(l));
  assert.deepEqual(
    found.filter((l) => !history.includes(l)),
    [],
  );
});
