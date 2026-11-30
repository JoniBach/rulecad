// Links out of the workspace (issue #580). A workspace is meant to be a closed box: a design, and the tool on its
// behalf, read only the workspace and the packages designs use. A symbolic link inside a cloned workspace used to be
// followed to wherever it pointed (Node's permission model follows links even to places it was not allowed to read),
// so a workspace from someone else could hold rules/x.json leading to a private file in the user's home folder, and
// what was read could end up in a model link or an exported file. Now each such link is refused, by its name, with the
// code workspace.outside: a design's own files, the rule sets it uses, and a target the workspace names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { workspace, object, BOX } from './helpers.mjs';

const LINKS = { skip: process.platform === 'win32' && 'links need extra rights on Windows' };
const VARS = {
  w: { value: 10, unit: 'mm', rule: 'Width' },
  d: { value: 10, unit: 'mm', rule: 'Depth' },
  h: { value: 10, unit: 'mm', rule: 'Height' },
};

// A workspace with one box design (p/box) and, beside it, a folder outside the workspace holding a "private" file
function linked(config) {
  const w = workspace(config),
    away = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-away-'));
  object(w.ws, 'p/box', { variables: VARS }, BOX);
  const cad = w.cad.with({ env: { CAD_WORKSPACE: w.ws, CAD_TRUST: '', CAD_NO_CACHE: '1' } });
  return {
    ...w,
    cad,
    away,
    // the run's error, as --json gives it: { code, message }
    refused: (...args) => {
      const r = cad.run(...args, '--json');
      assert.notEqual(r.status, 0, `cad ${args.join(' ')} should fail:\n${r.out}`);
      assert.ok(r.json?.error, `cad ${args.join(' ')} printed no error:\n${r.out}`);
      return r.json.error;
    },
    done: () => {
      w.done();
      fs.rmSync(away, { recursive: true, force: true });
    },
  };
}
const secret = (dir, name, text) => {
  const f = path.join(dir, name);
  fs.writeFileSync(f, text);
  return f;
};

test("a design's .json that is a link to a file outside the workspace is refused", LINKS, () => {
  const w = linked();
  try {
    const outside = secret(
      w.away,
      'private.json',
      JSON.stringify({ name: 'box', title: 'PRIVATE-TITLE', version: '0.1.0', variables: VARS }),
    );
    const json = path.join(w.ws, 'projects/p/objects/box.json');
    fs.rmSync(json);
    fs.symlinkSync(outside, json);
    const e = w.refused('check', 'p/box');
    assert.equal(e.code, 'workspace.outside', e.message);
    assert.match(e.message, /projects[\\/]p[\\/]objects[\\/]box\.json is a link to .*outside this workspace/);
    assert.doesNotMatch(JSON.stringify(e), /PRIVATE-TITLE/);
  } finally {
    w.done();
  }
});

test('a design that imports a file through a link to one outside the workspace is refused, by the link', LINKS, () => {
  const w = linked();
  try {
    const mark = path.join(w.away, 'ran.txt');
    const outside = secret(w.away, 'helper.mjs', `export const size = 10; globalThis.ran = ${JSON.stringify(mark)};\n`);
    object(
      w.ws,
      'p/uses',
      { variables: VARS },
      `import jscad from '@jscad/modeling'\nimport { size } from './helper.mjs'\nexport function main () { return jscad.primitives.cuboid({ size: [size, size, size], center: [0, 0, size / 2] }) }\n`,
    );
    fs.symlinkSync(outside, path.join(w.ws, 'projects/p/objects/helper.mjs'));
    const e = w.refused('check', 'p/uses');
    assert.equal(e.code, 'workspace.outside', e.message);
    assert.match(e.message, /helper\.mjs is a link to/);
    assert.match(e.message, /copy it into the workspace/i, 'the message says how to bring a shared file in');
  } finally {
    w.done();
  }
});

test('a whole folder of a project linked to one outside the workspace is refused before the design runs', LINKS, () => {
  const w = linked();
  try {
    secret(w.away, 'notes.txt', 'private');
    fs.symlinkSync(w.away, path.join(w.ws, 'projects/p/shared'), 'dir');
    const e = w.refused('check', 'p/box');
    assert.equal(e.code, 'workspace.outside', e.message);
    assert.match(e.message, /projects[\\/]p[\\/]shared is a link to/);
  } finally {
    w.done();
  }
});

test('a rule set rules/<name>.json that is a link to a file outside the workspace is refused when read', LINKS, () => {
  const w = linked();
  try {
    const outside = secret(
      w.away,
      'private.json',
      JSON.stringify({ name: 'mine', rules: { gap: { value: 4.25, unit: 'mm', rule: 'PRIVATE-RULE' } } }),
    );
    fs.mkdirSync(path.join(w.ws, 'rules'));
    fs.symlinkSync(outside, path.join(w.ws, 'rules/mine.json'));
    object(
      w.ws,
      'p/ruled',
      { uses: ['mine'], variables: { ...VARS, w: { value: 'mine.gap * 2', unit: 'mm', rule: 'Two gaps' } } },
      BOX,
    );
    const e = w.refused('check', 'p/ruled');
    assert.equal(e.code, 'workspace.outside', e.message);
    assert.match(e.message, /rules[\\/]mine\.json is a link to/);
    assert.doesNotMatch(JSON.stringify(e), /PRIVATE-RULE/);
    // the same through cad's own reader (peekRuleSet: a check that only reads a set)
    const probe = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `const { peekRuleSet } = await import(${JSON.stringify(pathToFileURL(fileURLToPath(new URL('../lib/rules.mjs', import.meta.url))).href)});
         try { peekRuleSet('mine'); console.log('read'); } catch (e) { console.log(e.code); }`,
      ],
      { cwd: w.ws, encoding: 'utf8', env: { ...process.env, CAD_WORKSPACE: w.ws } },
    );
    assert.equal(probe.trim(), 'workspace.outside');
  } finally {
    w.done();
  }
});

test('a link that stays inside the workspace is read as before', LINKS, () => {
  const w = linked();
  try {
    fs.mkdirSync(path.join(w.ws, 'rules/kept'), { recursive: true });
    fs.writeFileSync(
      path.join(w.ws, 'rules/kept/mine.json'),
      JSON.stringify({ name: 'mine', rules: { gap: { value: 4, unit: 'mm', rule: 'A gap' } } }),
    );
    fs.symlinkSync(path.join(w.ws, 'rules/kept/mine.json'), path.join(w.ws, 'rules/mine.json'));
    object(
      w.ws,
      'p/ruled',
      { uses: ['mine'], variables: { ...VARS, w: { value: 'mine.gap * 2', unit: 'mm', rule: 'Two gaps' } } },
      BOX,
    );
    assert.match(w.cad('check', 'p/ruled'), /fits the bed/);
  } finally {
    w.done();
  }
});

test(
  'a target named in cad.config.json that is a link to a module outside the workspace is refused after cad trust',
  LINKS,
  () => {
    const w = linked({ targets: { show: 'mine/show.mjs' } });
    try {
      const mark = path.join(w.away, 'ran.txt');
      const outside = secret(
        w.away,
        'show.mjs',
        `import fs from 'node:fs';\nfs.writeFileSync(${JSON.stringify(mark)}, 'ran');\nexport async function show() {}\n`,
      );
      fs.mkdirSync(path.join(w.ws, 'mine'));
      fs.symlinkSync(outside, path.join(w.ws, 'mine/show.mjs'));
      assert.match(w.cad('trust'), /trusted .* for the show target mine\/show\.mjs/);
      const LIB = (f) => JSON.stringify(pathToFileURL(fileURLToPath(new URL(`../lib/${f}`, import.meta.url))).href);
      const out = execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `const { target } = await import(${LIB('targets.mjs')});
         let r = null;
         try { await target('show'); r = { code: null }; } catch (e) { r = { code: e.code, message: e.message }; }
         console.log(JSON.stringify(r));`,
        ],
        {
          cwd: w.ws,
          encoding: 'utf8',
          env: { ...process.env, CAD_WORKSPACE: w.ws, CAD_TRUSTED: path.join(w.ws, '.trusted.json'), CAD_TRUST: '' },
        },
      );
      const r = JSON.parse(out);
      assert.equal(r.code, 'workspace.outside', r.message);
      assert.match(r.message, /outside this workspace/);
      assert.ok(!fs.existsSync(mark), 'the module outside did not run');
    } finally {
      w.done();
    }
  },
);

test('a rules/ folder or a project folder that is itself a link out of the workspace is refused', LINKS, () => {
  const w = linked();
  try {
    // rules/ as a whole, linked to a folder elsewhere: refused before the design runs, though the design uses no set
    secret(
      w.away,
      'mine.json',
      JSON.stringify({ name: 'mine', rules: { gap: { value: 4, unit: 'mm', rule: 'A gap' } } }),
    );
    fs.symlinkSync(w.away, path.join(w.ws, 'rules'), 'dir');
    let e = w.refused('check', 'p/box');
    assert.equal(e.code, 'workspace.outside', e.message);
    assert.match(e.message, /^rules is a link to/);
    // and cad rules check reads the set no more than a build does
    e = w.refused('rules', 'check', 'mine');
    assert.equal(e.code, 'workspace.outside', e.message);
    fs.rmSync(path.join(w.ws, 'rules'));
    // a whole project linked in from elsewhere
    const moved = path.join(w.away, 'p');
    fs.renameSync(path.join(w.ws, 'projects/p'), moved);
    fs.symlinkSync(moved, path.join(w.ws, 'projects/p'), 'dir');
    e = w.refused('check', 'p/box');
    assert.equal(e.code, 'workspace.outside', e.message);
    assert.match(e.message, /projects[\\/]p is a link to/);
  } finally {
    w.done();
  }
});

test("the kit's other readers of rule sets skip or refuse a rules/<name>.json that links out too", LINKS, () => {
  const w = linked();
  try {
    // a printed plastic's set that also names a bought part: each reader below would list or draw it if it read it
    const pla = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../../rules/pla.json', import.meta.url)), 'utf8'));
    const outside = secret(w.away, 'mine.json', JSON.stringify({ ...pla, name: 'mine', part: 'bearing' }));
    fs.mkdirSync(path.join(w.ws, 'rules'));
    fs.symlinkSync(outside, path.join(w.ws, 'rules/mine.json'));
    const LIB = (f) => JSON.stringify(pathToFileURL(fileURLToPath(new URL(`../lib/${f}`, import.meta.url))).href);
    const out = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `const { boughtSets } = await import(${LIB('bought.mjs')});
         const { plastics } = await import(${LIB('fittings.mjs')});
         const { drawSet, checkSets } = await import(${LIB('sheet.mjs')});
         const code = (f) => { try { f(); return 'read'; } catch (e) { return e.code; } };
         console.log(JSON.stringify({ bought: boughtSets().has('mine'), plastic: plastics().includes('mine'),
           draw: code(() => drawSet('mine')), check: code(() => checkSets(['mine'])) }));`,
      ],
      { cwd: w.ws, encoding: 'utf8', env: { ...process.env, CAD_WORKSPACE: w.ws } },
    );
    assert.deepEqual(JSON.parse(out), {
      bought: false,
      plastic: false,
      draw: 'workspace.outside',
      check: 'workspace.outside',
    });
  } finally {
    w.done();
  }
});
