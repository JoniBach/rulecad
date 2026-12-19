// topopt's method of moving asymptotes (mma) once followed Krister Svanberg's GPL-licensed MATLAB code; it is now
// written from his published papers (issue #348), so the whole package is MIT. These tests keep it so: what npm packs
// carries no GPL note and no claim that part of it is under the GPL, and package.json says MIT.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('..', import.meta.url));

test('topopt ships under MIT alone: no GPL note, and nothing it packs says part of it is under the GPL', () => {
  // what npm itself would pack (package.json's files list holds more than modules, so scripts/shipped.mjs cannot say)
  const packed = JSON.parse(
    execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
      cwd: dir,
      encoding: 'utf8',
      shell: process.platform === 'win32',
    }),
  )[0].files.map((f) => f.path.replace(/\\/g, '/'));
  assert.ok(packed.includes('topopt.mjs'), 'topopt.mjs is packed');
  // and every module it gathers (it only re-exports them, since issue #494), but not the tests
  const gathered = [
    ...fs.readFileSync(new URL('../topopt.mjs', import.meta.url), 'utf8').matchAll(/from '\.\/([\w-]+\.mjs)'/g),
  ];
  assert.ok(gathered.length >= 6, 'topopt.mjs gathers its modules');
  for (const [, file] of gathered) assert.ok(packed.includes(file), `${file} is packed`);
  assert.ok(!packed.includes('test.mjs'), 'the tests are not packed');
  assert.ok(!packed.includes('THIRD-PARTY.md'), 'no THIRD-PARTY.md: nothing in the package is anyone else’s code');
  assert.equal(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).license, 'MIT');
  // (the CHANGELOG and the README's Licence section keep the history: which earlier versions carried the translation)
  // (line ends read as \n, since a Windows checkout may write \r\n)
  const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  for (const file of packed.filter((f) => !['CHANGELOG.md', 'README.md', 'package.json'].includes(f)))
    assert.doesNotMatch(read(file), /\bGPL\b|General Public License/, `${file} says part of topopt is under the GPL`);
  const readme = read('README.md');
  assert.doesNotMatch(readme, /THIRD-PARTY/, 'the README points to a note that is gone');
  assert.match(readme, /## Licence\n\nMIT \(see \[LICENSE\]\(LICENSE\)\), all of it\./);
  assert.doesNotMatch(
    readme.split('## Licence')[0],
    /\bGPL\b|General Public License/,
    'the README, before its Licence',
  );
});
