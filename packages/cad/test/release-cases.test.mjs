// The release paths the November review found no test of (issue #389): a minor and a major bump suggested and made
// through cad release, --bump lower than the changes need refused and --force overriding it, a higher --bump taken, a
// project release whose bump is the biggest of its objects', status after each, and cad printed against a release.
//
// The other release paths the review listed have their cases in the files of the issues that fixed them:
//   a project release, and --all                         release-faults.test.mjs (#418)
//   status after a release, a nested workspace           release-faults.test.mjs (#418)
//   a failed commit, or a tag git refuses                release-faults.test.mjs (#418)
//   an imported helper, another object's release         release-reads.test.mjs (#416)
//   a cache hit after a helper changes                   cache-imports.test.mjs (#415)
//   a rule-set or target name with a separator           names.test.mjs (#342), target-trust.test.mjs (#337)
// Each starts as versions.test.mjs's release test does. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { workspace } from './helpers.mjs';

// A git repository in the workspace, with a name and address to commit under, the generated folders ignored, and
// home/tray made and committed with its width an interface variable (other parts depend on it), released as 0.1.0
function released(ws, cad) {
  const git = (...a) => execFileSync('git', a, { cwd: ws, encoding: 'utf8', stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'tag.gpgsign', 'false');
  fs.writeFileSync(path.join(ws, '.gitignore'), 'node_modules\n.cache\nexports\n.preview\n.versions\n.trusted.json\n');
  cad('new', 'home/tray');
  edit(ws, (o) => (o.variables.width.interface = true));
  git('add', '-A');
  git('commit', '-q', '-m', 'A tray');
  assert.match(cad('release', 'home/tray', '-m', 'First tray'), /tagged home\/tray@0\.1\.0/);
  return git;
}

// An edit to the tray's .json, as a person makes it
function edit(ws, change) {
  const f = path.join(ws, 'projects/home/objects/tray.json'),
    o = JSON.parse(fs.readFileSync(f, 'utf8'));
  change(o);
  fs.writeFileSync(f, JSON.stringify(o, null, 2) + '\n');
}
const lip = (o) => (o.variables.lip = { value: 2, unit: 'mm', rule: 'Lip round the top', interface: true });
const wider = (o) => (o.variables.width.value = 50);

test('a new interface variable is suggested and released as a minor bump, a changed one as a major', () => {
  const { ws, cad, done } = workspace();
  try {
    released(ws, cad);
    edit(ws, lip);
    assert.match(cad('status'), /tray +0\.1\.0 +changed since: needs a minor release/);
    let said = cad('release', 'home/tray', '-m', 'A lip', '--dry-run');
    assert.match(said, /home\/tray@0\.2\.0 \(minor, from 0\.1\.0\)/);
    assert.match(said, /minor interface lip added \(2\)/);
    assert.match(cad('release', 'home/tray', '-m', 'A lip'), /tagged home\/tray@0\.2\.0/);
    assert.match(cad('status'), /tray +0\.2\.0 +up to date/);
    edit(ws, wider);
    assert.match(cad('status'), /tray +0\.2\.0 +changed since: needs a major release/);
    said = cad('release', 'home/tray', '-m', 'Wider', '--dry-run');
    assert.match(said, /home\/tray@1\.0\.0 \(major, from 0\.2\.0\)/);
    assert.match(said, /major interface width 40 → 50/);
    assert.match(cad('release', 'home/tray', '-m', 'Wider'), /tagged home\/tray@1\.0\.0/);
    assert.match(cad('history', 'home/tray'), /1\.0\.0 .* major +Wider[\s\S]*0\.2\.0 .* minor +A lip/);
  } finally {
    done();
  }
});

test('a --bump lower than the changes need is refused, naming the change, and --force makes it; a higher --bump is taken', () => {
  const { ws, cad, done } = workspace();
  try {
    const git = released(ws, cad);
    edit(ws, lip);
    cad.refused(
      /the changes need at least a minor release \(interface lip added \(2\)\); --force to override/,
      'release',
      'home/tray',
      '-m',
      'A lip',
      '--bump',
      'patch',
    );
    assert.doesNotMatch(git('tag', '-l'), /0\.1\.1/, 'nothing tagged');
    cad.refused(/--bump is major, minor or patch/, 'release', 'home/tray', '-m', 'A lip', '--bump', 'huge');
    assert.match(
      cad('release', 'home/tray', '-m', 'A lip', '--bump', 'patch', '--force'),
      /home\/tray@0\.1\.1 \(patch, from 0\.1\.0\)[\s\S]*tagged home\/tray@0\.1\.1/,
    );
    // a patch's worth of change (the tray's depth, not an interface) released as a minor, as asked
    edit(ws, (o) => (o.variables.depth.value = 35));
    assert.match(
      cad('release', 'home/tray', '-m', 'Deeper', '--bump', 'minor'),
      /home\/tray@0\.2\.0 \(minor, from 0\.1\.1\)[\s\S]*tagged home\/tray@0\.2\.0/,
    );
    assert.match(cad('status'), /tray +0\.2\.0 +up to date/);
  } finally {
    done();
  }
});

test("a project release's bump is the biggest of its objects' since the last, and status says it is up to date after", () => {
  const { ws, cad, done } = workspace();
  try {
    released(ws, cad);
    assert.match(
      cad('release', 'home', '-m', 'The set'),
      /home@0\.1\.0 \(first\): tray@0\.1\.0[\s\S]*tagged home@0\.1\.0/,
    );
    cad.refused(/nothing has changed since home@0\.1\.0/, 'release', 'home', '-m', 'Again');
    // a minor, then a major release of the tray: the project's next release is a major
    edit(ws, lip);
    cad('release', 'home/tray', '-m', 'A lip');
    edit(ws, wider);
    cad('release', 'home/tray', '-m', 'Wider');
    assert.match(
      cad('release', 'home', '-m', 'Wider set'),
      /home@1\.0\.0 \(major\): tray@1\.0\.0[\s\S]*tagged home@1\.0\.0/,
    );
    const p = JSON.parse(fs.readFileSync(path.join(ws, 'projects/home/project.json'), 'utf8'));
    assert.deepEqual([p.version, p.release], ['1.0.0', { tray: '1.0.0' }]);
    assert.match(cad('status'), /^home@1\.0\.0\n +tray +1\.0\.0 +up to date/m);
    // an object changed and not released yet stops the project's release, saying which
    edit(ws, (o) => (o.variables.depth.value = 35));
    cad.refused(/tray has changes since 1\.0\.0: release it first/, 'release', 'home', '-m', 'Deeper set');
  } finally {
    done();
  }
});

test('cad printed after a release logs the print against the released version, and history shows it under that release', () => {
  const { ws, cad, done } = workspace();
  try {
    released(ws, cad);
    assert.match(
      cad('printed', 'home/tray', '--result', 'failed', '--note', 'slot too tight', '--material', 'PETG'),
      /logged in projects[\\/]home[\\/]prints\.jsonl: tray@0\.1\.0 failed/,
    );
    const log = fs.readFileSync(path.join(ws, 'projects/home/prints.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(
      log.map((x) => [x.object, x.version, x.result, x.material]),
      [['tray', '0.1.0', 'failed', 'PETG']],
    );
    assert.match(
      cad('history', 'home/tray'),
      /0\.1\.0 .*First tray\n +printed \d{4}-\d\d-\d\d in PETG: failed, slot too tight/,
    );
  } finally {
    done();
  }
});
