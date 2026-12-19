// An assembly and an object of one project under one name (projects/home/assemblies/box.json beside
// projects/home/objects/box.json) are refused by name, naming both files, wherever cad meets them: a check or any
// other command given the name, cad new making either, and cad add, set, move and remove editing the assembly. Before,
// the assembly hid the object (cad values home/box: "doesn't work on an assembly"), and EXAMPLES chapter 3 made one such
// pair in the workspace npm create rulecad makes (issue #428). The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object, write, BOX } from './helpers.mjs';

const BOTH =
  /projects\/home\/assemblies\/box\.json[\s\S]*projects\/home\/objects\/box\.json|projects\/home\/objects\/box\.json[\s\S]*projects\/home\/assemblies\/box\.json/;
const box = (ws) =>
  object(
    ws,
    'home/box',
    {
      variables: {
        w: { value: 20, unit: 'mm', rule: 'Its width' },
        d: { value: 20, unit: 'mm', rule: 'Its depth' },
        h: { value: 10, unit: 'mm', rule: 'Its height' },
      },
    },
    BOX,
  );

test('an assembly named like an object of its project is refused by every command that names it, naming both files', () => {
  const { ws, cad, done } = workspace();
  try {
    box(ws);
    cad('check', 'home/box'); // the object alone checks
    write(ws, 'projects/home/assemblies/box.json', { title: 'Box', kind: 'fit', items: [{ id: 'b', object: 'box' }] });
    for (const args of [
      ['check', 'home/box'],
      ['values', 'home/box'],
      ['rules', 'home/box'],
      ['export', 'home/box'],
    ]) {
      const out = cad.refused('name.clash', ...args, '--json');
      assert.match(out, BOTH, `cad ${args.join(' ')}: ${out}`);
    }
    // ...and every edit of the assembly
    const json = (r) => {
      assert.notEqual(r.status, 0, r.out);
      return r.json?.error;
    };
    let e = json(cad.run('add', 'item', 'home/box', '--id', 'c', '--object', 'box', '--json'));
    assert.equal(e?.code, 'name.clash', JSON.stringify(e));
    assert.match(e.message, BOTH);
    e = json(cad.run('set', 'home/box', 'title=A box', '--json'));
    assert.equal(e?.code, 'name.clash', JSON.stringify(e));
    // taken away, the object is itself again
    fs.rmSync(path.join(ws, 'projects/home/assemblies/box.json'));
    assert.match(cad('values', 'home/box'), /w\s+20 mm/);
  } finally {
    done();
  }
});

test('cad new refuses an assembly named like an object of its project, and an object named like an assembly', () => {
  const { ws, cad, done } = workspace();
  try {
    box(ws);
    let out = cad.refused('name.clash', 'new', 'home/box', '--assembly', '--json');
    assert.match(out, BOTH, out);
    assert.ok(!fs.existsSync(path.join(ws, 'projects/home/assemblies/box.json')), 'nothing written');
    cad('new', 'home/pair', '--assembly');
    out = cad.refused('name.clash', 'new', 'home/pair', '--json');
    assert.match(out, /projects\/home\/assemblies\/pair\.json/);
    assert.ok(!fs.existsSync(path.join(ws, 'projects/home/objects/pair.js')), 'nothing written');
    // the same names in another project are no clash
    cad('new', 'shed/box', '--assembly');
  } finally {
    done();
  }
});
