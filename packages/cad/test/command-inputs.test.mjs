// cad's tests of small slips on the command line that five commands took without a word (issue #542): cad compare
// --set, cad match --tol, cad import-kle, cad kit, plates and order given an object, and cad animate of a mechanism
// that fails its own checks. One case per command. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object, write, testDesign, BOX } from './helpers.mjs';

// A box of home, its sizes open to --set, with two variants to compare
const size = (value, rule) => ({ value, unit: 'mm', rule, tweak: { min: 1, max: 200 } });
const box = (ws) =>
  object(
    ws,
    'home/box',
    {
      variables: { w: size(20, 'Width'), d: size(20, 'Depth'), h: size(10, 'Height') },
      variants: { wide: { w: 40 }, deep: { d: 40 } },
    },
    BOX,
  );

test('cad compare --set: both sides are built with the setting, and the picture is named for it, beside the one without', () => {
  const { ws, cad, done } = workspace();
  try {
    box(ws);
    const plain = cad.json('compare', 'home/box', 'wide', 'deep', '--json');
    assert.equal(plain.set, undefined, 'nothing set, nothing said of it');
    const first = path.join(ws, plain.files[0]),
      was = fs.readFileSync(first);
    const set = cad.json('compare', 'home/box', 'wide', 'deep', '--set', 'h=30', '--json');
    assert.deepEqual(set.set, { h: '30' }, 'the answer says what both sides were built with');
    assert.match(set.files[0], /box-wide-vs-deep-h=30\.png$/, 'the setting is in the name of the picture');
    assert.notEqual(set.files[0], plain.files[0]);
    assert.ok(fs.existsSync(path.join(ws, set.files[0])), 'the picture with the setting is written');
    assert.ok(fs.readFileSync(first).equals(was), 'the picture of the two as they are filed is left as it was');
  } finally {
    done();
  }
});

test('cad match --tol: a tolerance that is not a distance above 0 is refused, naming what was given', () => {
  const { ws, cad, done } = workspace();
  try {
    box(ws);
    for (const given of ['abc', '-1', '0', 'Infinity']) {
      const out = cad.refused(
        '--tol takes a distance in mm, above 0',
        'match',
        'home/box',
        'model.stl',
        '--tol',
        given,
      );
      assert.ok(out.includes(`(got "${given}")`), `the value given is named: ${out}`);
      assert.doesNotMatch(out, /NaN/);
    }
    // (a good tolerance is read: the command goes on to the model, which is not there)
    const on = cad.refused('model.stl', 'match', 'home/box', 'model.stl', '--tol', '0.3');
    assert.doesNotMatch(on, /--tol takes/);
  } finally {
    done();
  }
});

test('cad import-kle: a project that is not there is refused, naming those there are, and so is a layout with no keys', () => {
  const { ws, cad, done } = workspace();
  try {
    box(ws);
    write(ws, 'kle.json', [['Esc', 'Q']]);
    const out = cad.refused('no project "nope"', 'import-kle', 'kle.json', 'nope/tiny');
    assert.match(out, /projects: home/, 'the projects there are, named');
    assert.ok(!fs.existsSync(path.join(ws, 'projects', 'nope')), 'no folder made for a project that is not one');
    // a layout with no rows, and one whose rows hold no key
    for (const empty of [[], [[]], [[{ x: 1 }]]]) {
      write(ws, 'empty.json', empty);
      cad.refused('has no keys in it', 'import-kle', 'empty.json', 'home/tiny');
    }
    assert.ok(
      !fs.existsSync(path.join(ws, 'projects', 'home', 'layouts')),
      'nothing written for a layout with no keys',
    );
    // and into a project that is there, a layout with keys is made as before
    assert.match(cad('import-kle', 'kle.json', 'home/tiny'), /tiny\.json: 1 rows, 2 keys/);
  } finally {
    done();
  }
});

test('cad kit, plates and order: given an object, each says it is an object and that it takes an assembly', () => {
  const { ws, cad, done } = workspace();
  try {
    box(ws);
    for (const command of ['kit', 'plates', 'order']) {
      const out = cad.refused('home/box is an object', command, 'home/box');
      assert.ok(out.includes(`cad ${command} works on an assembly`), out);
      assert.doesNotMatch(out, /there is no/);
      // so is one named with its variant, or by the path of its file
      for (const ref of ['home/box:wide', path.join('projects', 'home', 'objects', 'box.json')])
        cad.refused('home/box is an object', command, ref);
      // a name that is nothing is still said to be nothing
      cad.refused('there is no "home/lid"', command, 'home/lid');
    }
  } finally {
    done();
  }
});

test('the other commands that take an assembly say the same of an object: list, beams, frame, machine and plot', () => {
  const { ws, cad, done } = workspace();
  try {
    box(ws);
    for (const command of ['list', 'beams', 'frame', 'machine', 'plot'])
      cad.refused('home/box is an object', command, 'home/box');
  } finally {
    done();
  }
});

test('cad animate: progress on stderr with --progress, and a mechanism that fails its own checks is said to, with exit 1', () => {
  const { ws, cad, done } = workspace();
  try {
    const mm = (value, rule) => ({ value, unit: 'mm', rule });
    const variables = {
      len: mm(30, 'The leaf'),
      t: mm(0.84, 'Its thickness'),
      h: mm(6, "The print's height"),
      gap: mm(0.3, 'The gap that prints apart'),
      post: { ...mm(0.42, 'How far the stop post stands from the tip block'), tweak: { min: 0.05, max: 2 } },
      bend: mm(0.3, 'How far the state bends it'),
      block: mm(4, 'The tip block and the root'),
      round: mm(1, 'The round where the leaf meets each block'),
    };
    // (fused: the post 0.1 mm from the tip, under the 0.3 mm gap, so the two print as one: the mechanism's own failure)
    object(
      ws,
      'demo/flick',
      { uses: ['pla'], variables, variants: { fused: { post: 0.1 } } },
      testDesign('lamina-flick'),
    );
    const good = cad.run('animate', 'demo/flick', '--progress');
    assert.equal(good.status, 0, good.out);
    assert.match(good.stderr, /building flick/, 'what it is doing, on stderr');
    assert.doesNotMatch(good.stdout, /building flick|✗/, 'and only the files on stdout');
    assert.deepEqual(
      good.stdout
        .trim()
        .split('\n')
        .map((l) => path.basename(l)),
      ['flick-sequence.svg', 'flick-sequence.json', 'flick-player.html'],
    );
    assert.equal(cad.run('animate', 'demo/flick').stderr, '', 'no progress unless asked');
    const bad = cad.run('animate', 'demo/flick:fused');
    assert.equal(bad.status, 1, `a mechanism whose own checks fail ends with exit 1: ${bad.out}`);
    const count = /demo\/flick:fused: (\d+) of its own checks fail \(cad check demo\/flick:fused says them all\)/.exec(
      bad.stdout,
    );
    assert.ok(count, `how many fail, and where to read them all: ${bad.stdout}`);
    assert.match(bad.stdout, /✗ the ground and tip are 0\.1 mm apart at rest/);
    const said = bad.stdout.split('\n').filter((l) => l.startsWith('  ✗ ')).length;
    assert.equal(said, Number(count[1]), 'each failure said once');
    assert.match(bad.stdout.trim().split('\n').at(-1), /flick-fused-player\.html$/, 'the files stay the last lines');
  } finally {
    done();
  }
});
