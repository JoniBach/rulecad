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

// The workspace's own .cache/ (a clone may carry one): a kept build, or a lamina's kept stage, that is a link to a file
// elsewhere used to be read as the tool's own, shown in a run's error (a file that isn't JSON is quoted) or handed to
// the design in its sandbox, whose permission model follows the link. Such a file is now a miss, made afresh.
const linkCache = (w, dir, text) => {
  const outside = secret(w.away, 'kept.txt', text),
    files = fs.readdirSync(dir);
  assert.ok(files.length, `something kept in ${dir}`);
  for (const f of files) {
    fs.rmSync(path.join(dir, f));
    fs.symlinkSync(outside, path.join(dir, f));
  }
  return outside;
};

test('a kept build in .cache/ that is a link to a file outside the workspace is not read', LINKS, () => {
  const w = linked();
  try {
    const cad = w.cad.with({ env: { CAD_NO_CACHE: undefined } });
    assert.match(cad('check', 'p/box'), /fits the bed/);
    const outside = linkCache(w, path.join(w.ws, '.cache/builds'), 'PRIVATE-KEPT not JSON');
    const r = cad.run('check', 'p/box');
    assert.doesNotMatch(r.out, /PRIVATE-KEPT/);
    assert.equal(r.status, 0, r.out);
    assert.equal(fs.readFileSync(outside, 'utf8'), 'PRIVATE-KEPT not JSON', 'nor written through');
  } finally {
    w.done();
  }
});

test(
  "a lamina's kept stage in .cache/stages/ that is a link out is not read, by the tool or in the sandbox",
  LINKS,
  () => {
    const w = linked();
    try {
      const cad = w.cad.with({ env: { CAD_NO_CACHE: undefined } });
      const n = (value) => ({ value, unit: 'mm', rule: 'A size' });
      object(
        w.ws,
        'p/flick',
        {
          uses: ['pla'],
          variables: { len: n(30), t: n(0.84), h: n(6), gap: n(0.3), post: n(0.42), bend: n(0.3), block: n(4) },
        },
        `import jscad from '@jscad/modeling'
const rect = (x0, y0, x1, y1) => jscad.primitives.polygon({ points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] })
export function main (v) {
  const f = v.flexures, b = v.block, tipTop = b / 2
  return f.lamina({
    height: v.h, gap: v.gap, material: f.flexureMaterial({ modulus: v.pla.modulus, strength: v.pla.strength }),
    ground: [rect(0 - b, 0 - b, 0, b), rect(v.len, tipTop + v.post, v.len + b, tipTop + v.post + b)],
    bodies: { tip: rect(v.len - b / 2, 0 - b / 2, v.len + b, tipTop) },
    joints: { leaf: { kind: 'leaf', params: { length: v.len, thickness: v.t }, at: [0 - 1, 0], from: 'ground', to: 'tip' } },
    states: { bent: { leaf: v.bend } }, sequence: ['rest', 'bent', 'rest'],
  })
}
`,
      );
      const first = cad.run('check', 'p/flick');
      assert.match(first.out, /rest to bent: clear all the way/);
      // a kept stage of the workspace's own is read in the sandbox as before (not made and written again), from the
      // design's own folder of .cache/stages/
      const [own] = fs.readdirSync(path.join(w.ws, '.cache/stages')),
        stages = path.join(w.ws, '.cache/stages', own),
        old = new Date(Date.now() - 3600e3);
      for (const f of fs.readdirSync(stages)) fs.utimesSync(path.join(stages, f), old, old);
      fs.rmSync(path.join(w.ws, '.cache/builds'), { recursive: true });
      assert.match(cad.run('check', 'p/flick').out, /rest to bent: clear all the way/);
      for (const f of fs.readdirSync(stages))
        assert.ok(
          Math.abs(fs.statSync(path.join(stages, f)).mtimeMs - old.getTime()) < 1000,
          `${f} read, not made again`,
        );
      fs.rmSync(path.join(w.ws, '.cache/builds'), { recursive: true });
      const outside = linkCache(w, stages, 'PRIVATE-STAGE not JSON');
      const r = cad.run('check', 'p/flick');
      assert.doesNotMatch(r.out, /PRIVATE-STAGE/);
      assert.match(r.out, /rest to bent: clear all the way/, 'made afresh');
      assert.equal(fs.readFileSync(outside, 'utf8'), 'PRIVATE-STAGE not JSON', 'nor written through');
    } finally {
      w.done();
    }
  },
);

test(
  "a project's own files read with fs (project.json, prints.jsonl) that link out are refused, and not written through",
  LINKS,
  () => {
    const w = linked();
    try {
      // the prints log: read by cad history, appended to by cad printed
      const prints = secret(w.away, 'prints.txt', 'PRIVATE-PRINTS not JSON\n');
      fs.symlinkSync(prints, path.join(w.ws, 'projects/p/prints.jsonl'));
      let r = w.cad.run('history', 'p/box');
      assert.notEqual(r.status, 0);
      assert.doesNotMatch(r.out, /PRIVATE-PRINTS/);
      assert.match(r.out, /prints\.jsonl is a link to/);
      r = w.cad.run('printed', 'p/box', '--result', 'ok', '--version', '0.1.0');
      assert.notEqual(r.status, 0, r.out);
      assert.equal(fs.readFileSync(prints, 'utf8'), 'PRIVATE-PRINTS not JSON\n', 'nothing appended through the link');
      fs.rmSync(path.join(w.ws, 'projects/p/prints.jsonl'));
      // the project's own file: read by cad status and cad set <project>
      const pj = path.join(w.ws, 'projects/p/project.json'),
        outside = secret(w.away, 'project.txt', 'PRIVATE-PROJECT not JSON');
      fs.rmSync(pj, { force: true });
      fs.symlinkSync(outside, pj);
      for (const args of [
        ['status', 'p'],
        ['set', 'p', 'title=Mine'],
      ]) {
        const e = w.refused(...args);
        assert.equal(e.code, 'workspace.outside', `${args.join(' ')}: ${e.message}`);
        assert.doesNotMatch(JSON.stringify(e), /PRIVATE-PROJECT/);
      }
      assert.equal(fs.readFileSync(outside, 'utf8'), 'PRIVATE-PROJECT not JSON');
    } finally {
      w.done();
    }
  },
);

test(
  "a project named node_modules is the workspace's own: a link out of it is refused, and not written through",
  LINKS,
  () => {
    const w = linked();
    try {
      // (only the workspace's own node_modules, where packages are linked in from elsewhere, is left to the sandbox)
      object(w.ws, 'node_modules/box', { variables: VARS }, BOX);
      const outside = secret(
        w.away,
        'private.json',
        JSON.stringify({ name: 'box', title: 'PRIVATE-TITLE', version: '0.1.0', variables: VARS }, null, 2),
      );
      const json = path.join(w.ws, 'projects/node_modules/objects/box.json');
      fs.rmSync(json);
      fs.symlinkSync(outside, json);
      const before = fs.readFileSync(outside, 'utf8');
      const e = w.refused('set', 'node_modules/box', 'w=12');
      assert.equal(e.code, 'workspace.outside', e.message);
      assert.equal(fs.readFileSync(outside, 'utf8'), before, 'nothing written through the link');
    } finally {
      w.done();
    }
  },
);

test("the optimiser's kept results in .cache/ that link out are refused before it reads them", LINKS, () => {
  const w = linked();
  try {
    const outside = secret(w.away, 'densities.json', JSON.stringify({ density: [1], note: 'PRIVATE' }));
    fs.mkdirSync(path.join(w.ws, '.cache/densities'), { recursive: true });
    fs.symlinkSync(outside, path.join(w.ws, '.cache/densities/0123abcd.json'));
    const LIB = JSON.stringify(pathToFileURL(fileURLToPath(new URL('../lib/optimise.mjs', import.meta.url))).href);
    const out = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `const { ownResults } = await import(${LIB});
         try { ownResults(); console.log('read'); } catch (e) { console.log(e.code); }`,
      ],
      { cwd: w.ws, encoding: 'utf8', env: { ...process.env, CAD_WORKSPACE: w.ws } },
    );
    assert.equal(out.trim(), 'workspace.outside');
  } finally {
    w.done();
  }
});
