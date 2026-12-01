// A release holds every file its design reads, and is rebuilt as it was released (issue #416). The starter template's
// lid imports ./box.js, draws its holes with v.fixings (which reads the workspace's thread sets and its printer's) and
// reads the box's numbers through "uses". A release recorded only the design's .js and .json, the rule sets in its
// "uses" and its layouts: `cad check home/lid@0.1.0` failed (no box.js in the release), an edited box.js or thread set
// left the lid "up to date", and a release was rebuilt with today's rule sets, as loadRuleSet read the workspace's copy
// whatever folder it was given. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { workspace, object, write, CAD } from './helpers.mjs';

// A fresh workspace from the starter template, in a git repository with everything committed
function template() {
  const w = workspace();
  fs.cpSync(new URL('../create-rulecad/template/', CAD), w.ws, { recursive: true });
  fs.renameSync(path.join(w.ws, 'gitignore'), path.join(w.ws, '.gitignore'));
  fs.appendFileSync(path.join(w.ws, '.gitignore'), '.trusted.json\n');
  const git = (...a) => execFileSync('git', a, { cwd: w.ws, encoding: 'utf8', stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'tag.gpgsign', 'false');
  git('add', '-A');
  git('commit', '-q', '-m', 'The template');
  const file = (f) => path.join(w.ws, f);
  const edit = (f, from, to) => {
    const text = fs.readFileSync(file(f), 'utf8');
    assert.ok(text.includes(from), `${f} holds ${from}`);
    fs.writeFileSync(file(f), text.replace(from, to));
  };
  return { ...w, git, file, edit };
}
const lidIs = (cad, want) => assert.match(cad('status'), new RegExp(`lid +0\\.1\\.0 +${want}`));

test("the template's lid, released: checked and exported as released, and an edited box.js, used rule or thread set asks for a release", () => {
  const { ws, cad, git, file, edit, done } = template();
  try {
    assert.match(cad('release', 'home/box', '-m', 'First box'), /tagged home\/box@0\.1\.0/);
    assert.match(cad('release', 'home/lid', '-m', 'First lid'), /tagged home\/lid@0\.1\.0/);
    // Its tag says what it read besides its own files: box.js, which lid.js imports, and that it drew with v.fixings
    assert.match(
      git('tag', '-l', '--format=%(contents)', 'home/lid@0.1.0'),
      /^reads: .*"projects\/home\/objects\/box\.js".*"fixings":true/m,
    );
    // The release rebuilds: its imports are in its folder, at the paths they have in the workspace
    assert.match(cad('check', 'home/lid@0.1.0'), /M3 clearance hole drawn 3\.5 mm/);
    cad('export', 'home/lid@0.1.0');
    assert.ok(fs.existsSync(path.join(ws, 'exports', 'home', 'lid@0.1.0.3mf')), 'the release, exported');
    lidIs(cad, 'up to date');

    // An edited helper: the lid imports box.js, so the lid has changed, though no file of its own has
    edit('projects/home/objects/box.js', 'export function main', '// the corner posts\nexport function main');
    lidIs(cad, 'changed since: needs a patch release');
    assert.match(cad('diff', 'home/lid', '0.1.0'), /patch projects\/home\/objects\/box\.js changed/);
    assert.match(cad('release', 'home/lid', '-m', 'Same', '--dry-run'), /home\/lid@0\.1\.1 \(patch, from 0\.1\.0\)/);
    git('checkout', '-q', '--', 'projects/home/objects/box.js');
    lidIs(cad, 'up to date');

    // A used rule measured again: a patch for both, and the releases rebuilt with the rule as it was released
    edit('rules/x1c.json', '"value": 0.42', '"value": 0.45');
    assert.match(cad('status'), /box +0\.1\.0 +changed since: needs a (patch|major) release/);
    lidIs(cad, 'changed since: needs a patch release');
    assert.match(cad('diff', 'home/box', '0.1.0'), /rule x1c\.line 0\.42 → 0\.45/);
    assert.match(cad('values', 'home/box@0.1.0'), /wall +1\.68 mm/, 'the release, with its own x1c.line (0.42 × 4)');
    assert.match(cad('values', 'home/box'), /wall +1\.8 mm/, 'the design now (0.45 × 4)');
    git('checkout', '-q', '--', 'rules/x1c.json');
    lidIs(cad, 'up to date');

    // A thread set of the workspace's own, read by v.fixings: the lid's holes are drawn to it, so the lid has changed,
    // and its release still draws them as released
    const m3 = fs.readFileSync(new URL('../rules/m3.json', CAD), 'utf8');
    fs.writeFileSync(file('rules/m3.json'), m3.replace('"clearance": { "value": 3.4', '"clearance": { "value": 4.4'));
    assert.match(cad('check', 'home/lid'), /M3 clearance hole drawn 4\.5 mm/);
    lidIs(cad, 'changed since: needs a patch release');
    assert.match(cad('diff', 'home/lid', '0.1.0'), /now reads rules\/m3\.json/);
    assert.match(cad('check', 'home/lid@0.1.0'), /M3 clearance hole drawn 3\.5 mm/);
    // Released with it, then changed: the set is in the release, compared by its text
    assert.match(cad('release', 'home/lid', '-m', 'Looser holes'), /tagged home\/lid@0\.1\.1/);
    assert.match(git('show', '--stat', '--format=', 'home/lid@0.1.1'), /rules\/m3\.json/, 'the set, committed with it');
    edit('rules/m3.json', '"clearance": { "value": 4.4', '"clearance": { "value": 3.9');
    assert.match(cad('status'), /lid +0\.1\.1 +changed since: needs a patch release/);
    assert.match(cad('diff', 'home/lid', '0.1.1'), /patch rules\/m3\.json changed/);
    assert.match(cad('check', 'home/lid@0.1.1'), /M3 clearance hole drawn 4\.5 mm/);
  } finally {
    done();
  }
});

test('a release that reads another object rebuilds with that object as it was then, and asks for a release when it changes', () => {
  const { cad, git, done } = template();
  try {
    cad('release', 'home/box', '-m', 'First box');
    cad('release', 'home/lid', '-m', 'First lid');
    cad('set', 'home/box', 'width=70');
    git('commit', '-q', '-am', 'A wider box');
    assert.match(cad('release', 'home/box', '-m', 'Wider', '--bump', 'major'), /tagged home\/box@1\.0\.0/);
    // The lid reads the box's numbers through "uses": its release is rebuilt with the box it was released with, 60 mm
    // wide (from the lid's tag), not today's
    lidIs(cad, 'changed since: needs a patch release');
    assert.match(cad('diff', 'home/lid', '0.1.0'), /rule box\.width 60 → 70/);
    assert.match(cad('release', 'home/lid', '-m', 'For the wider box'), /tagged home\/lid@0\.1\.1/);
    assert.match(cad('status'), /lid +0\.1\.1 +up to date/);
    assert.match(cad('diff', 'home/lid', '0.1.0', '0.1.1'), /rule box\.width 60 → 70/);
  } finally {
    done();
  }
});

test('a release made before releases recorded what they read still rebuilds: the files its code imports are found from its tag', () => {
  const { ws, cad, git, done } = template();
  try {
    cad('release', 'home/lid', '-m', 'First lid');
    // The tag as an earlier version of the tool wrote it: no line saying what the release read
    git('tag', '-d', 'home/lid@0.1.0');
    git('tag', '-a', 'home/lid@0.1.0', '-m', 'first: First lid');
    fs.rmSync(path.join(ws, '.versions'), { recursive: true, force: true });
    assert.match(cad('check', 'home/lid@0.1.0'), /M3 clearance hole drawn 3\.5 mm/);
    lidIs(cad, 'up to date');
    fs.appendFileSync(path.join(ws, 'projects/home/objects/box.js'), '// the corner posts\n');
    lidIs(cad, 'changed since: needs a patch release');
  } finally {
    done();
  }
});

test("a design that reads the workspace's own profile set through v.frames: its release holds the set and is rebuilt with it", () => {
  const { ws, cad, git, edit, done } = template();
  try {
    const kit = JSON.parse(fs.readFileSync(new URL('../rules/profile-2020-misumi-hfs5.json', CAD), 'utf8'));
    write(ws, 'rules/profile-2020-mine.json', {
      ...kit,
      name: 'profile-2020-mine',
      rules: { ...kit.rules, width: { ...kit.rules.width, value: 21 } },
    });
    object(
      ws,
      'home/pad',
      { uses: ['x1c'], variables: { thick: { value: 'x1c.layer * 15', unit: 'mm', rule: 'Fifteen layers' } } },
      `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const w = v.frames.profileModel('2020-mine').width
  return cuboid({ size: [w, w, v.thick], center: [0, 0, v.thick / 2] })
}
`,
    );
    git('add', '-A');
    git('commit', '-q', '-m', 'A pad as wide as my profile');
    assert.match(cad('check', 'home/pad'), /21 × 21 × 3 mm/);
    assert.match(cad('release', 'home/pad', '-m', 'First pad'), /tagged home\/pad@0\.1\.0/);
    assert.match(git('tag', '-l', '--format=%(contents)', 'home/pad@0.1.0'), /^reads: .*"frames":true/m);
    edit('rules/profile-2020-mine.json', '"value":21', '"value":25');
    assert.match(cad('check', 'home/pad'), /25 × 25 × 3 mm/);
    assert.match(cad('status'), /pad +0\.1\.0 +changed since: needs a patch release/);
    assert.match(cad('diff', 'home/pad', '0.1.0'), /patch rules\/profile-2020-mine\.json changed/);
    assert.match(cad('check', 'home/pad@0.1.0'), /21 × 21 × 3 mm/, 'the release, with the profile as it was released');
  } finally {
    done();
  }
});

test('a release draws its fixings for the printer its project named then, and a project.json naming another asks for a release', () => {
  const { ws, cad, git, edit, done } = template();
  try {
    // A printer of the workspace's own, whose printed holes come out smaller than the X1C's
    const x1c = JSON.parse(fs.readFileSync(new URL('../rules/x1c.json', CAD), 'utf8'));
    write(ws, 'rules/mine.json', {
      ...x1c,
      name: 'mine',
      rules: { ...x1c.rules, hole_comp: { ...x1c.rules.hole_comp, value: 0.6 } },
    });
    git('add', '-A');
    git('commit', '-q', '-m', 'My printer');
    assert.match(cad('release', 'home/lid', '-m', 'First lid'), /tagged home\/lid@0\.1\.0/);
    assert.match(cad('check', 'home/lid@0.1.0'), /M3 clearance hole drawn 3\.5 mm/);
    lidIs(cad, 'up to date');
    // The project now prints on it: the lid's holes are drawn wider, so the lid has changed, and its release is still
    // drawn for the X1C, as released
    edit('projects/home/project.json', '"material": "PLA",', '"material": "PLA",\n  "printer": "mine",');
    assert.match(cad('check', 'home/lid'), /M3 clearance hole drawn 4 mm/);
    lidIs(cad, 'changed since: needs a patch release');
    assert.match(cad('diff', 'home/lid', '0.1.0'), /patch projects\/home\/project\.json: printer changed/);
    assert.match(cad('check', 'home/lid@0.1.0'), /M3 clearance hole drawn 3\.5 mm/);
  } finally {
    done();
  }
});

test('a release folder written from another tag of the same name is made afresh', () => {
  const { ws, cad, git, edit, done } = template();
  try {
    cad('release', 'home/box', '-m', 'First box');
    assert.match(cad('values', 'home/box@0.1.0'), /wall +1\.68 mm/);
    // The tag made again on a later commit (with x1c.line measured again): its folder in .versions/ was written from
    // the first one, and is not used
    const message = git('tag', '-l', '--format=%(contents)', 'home/box@0.1.0');
    edit('rules/x1c.json', '"value": 0.42', '"value": 0.45');
    git('commit', '-q', '-am', 'x1c.line measured again');
    git('tag', '-f', '-a', 'home/box@0.1.0', '-m', message);
    assert.match(cad('values', 'home/box@0.1.0'), /wall +1\.8 mm/);
    // An earlier version of the tool's folder (the design's files at its top): made afresh too
    fs.rmSync(path.join(ws, '.versions'), { recursive: true, force: true });
    write(ws, '.versions/home/box@0.1.0/box.json', { stale: true });
    assert.match(cad('values', 'home/box@0.1.0'), /wall +1\.8 mm/);
    assert.ok(!fs.existsSync(path.join(ws, '.versions/home/box@0.1.0/box.json')), 'the old layout, gone');
  } finally {
    done();
  }
});
