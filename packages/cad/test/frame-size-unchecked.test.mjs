// Frame sizing says which members its stress limit could not check (issue #586). A frame's joins are solved as rigid
// links from one beam's axis to the other's end, and a panel as a web across its bay: neither has a strength or a
// section modulus, so the sizing's stress limit passed over them without a word, and frame.size read as if every
// member's stress had been held to it. Now the members it passed over are one finding, frame.size.unchecked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';
import { uncheckedText } from '../lib/framesize.mjs';

test('frame sizing: a post and an arm joined blind name the join link the stress limit cannot check, in the sizing and in cad check', () => {
  const { ws, cad, done } = workspace();
  try {
    const at = (f) => path.join(ws, 'projects/frame', f);
    fs.mkdirSync(at('assemblies'), { recursive: true });
    fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'frame', material: 'PLA', objects: [] }));
    // a post 400 mm tall fixed at its foot, an arm 200 mm out from its face at 380 mm up, joined blind (the arm's end
    // stands half the post's width off the post's axis: one rigid link), 0.2 kg at the arm's tip; one profile to choose
    fs.writeFileSync(
      at('assemblies/arm.json'),
      JSON.stringify({
        title: 'arm',
        kind: 'fit',
        items: [
          { id: 'z1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [0, 0, 400] },
          { id: 'y1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 10, 380], to: [0, 210, 380] },
        ],
        joins: [{ kind: 'blind', a: 'y1.a', b: 'z1.front@380' }],
        loads: [{ mass: 0.2, at: 'y1.b' }],
        frame: { supports: { 'z1.a': 'fixed' }, size: { profiles: ['2020-misumi-hfs5'] } },
      }),
    );
    const r = JSON.parse(cad('frame', 'frame/arm', '--size', '--json'));
    assert.deepEqual(r.unchecked, [{ member: 'join 1', why: 'no strength and no section modulus' }]);
    // the table says the same, under its limits
    assert.match(
      cad('frame', 'frame/arm', '--size'),
      /\nlimits: [^\n]*\nnot checked: the stress limit does not reach 1 join link \(no strength and no section modulus\)/,
    );
    const f = cad.findings('check', 'frame/arm', '--json'),
      u = f.filter((x) => x.code === 'frame.size.unchecked');
    assert.equal(u.length, 1, f.map((x) => `${x.code}: ${x.text}`).join('\n'));
    assert.equal(u[0].level, 'info');
    assert.match(u[0].text, /the stress limit does not reach 1 join link \(no strength and no section modulus\)/);
    assert.match(u[0].text, /their stress is not checked by the sizing/);
  } finally {
    done();
  }
});

test('frame sizing: what the stress limit passed over is said as counts of join links and panels, and beams by name', () => {
  assert.equal(uncheckedText([]), null);
  assert.equal(
    uncheckedText([
      { member: 'join 1', why: 'no strength and no section modulus' },
      { member: 'join 2', why: 'no strength and no section modulus' },
      { member: 'join 3', why: 'no strength and no section modulus' },
      { member: 'panel front', why: 'no strength and no section modulus' },
      { member: 'z1', why: 'no strength' },
    ]),
    'the stress limit does not reach 3 join links (no strength and no section modulus), 1 panel (no strength and no ' +
      'section modulus) and beam z1 (no strength): their stress is not checked by the sizing',
  );
});
