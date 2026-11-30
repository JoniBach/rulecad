// Braces on a generated frame stiffen it against racking (#376). A brace is a printed corner bracket added beside the
// join asked for at each corner of a side, never in its place: the frame model holds that end by both joins' springs,
// side by side, so frame.rack finds a braced box at least as stiff as the plain one, and the shopping list and the
// order carry the join's screws and the bracket's screws and nuts. (The generator's side: frames' braces-stiffen test.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { workspace, CAD } from './helpers.mjs';

test("braces: the default box braced on any side racks no more than the plain box, passes frame.rack stiffer when braced all round, and lists both joins' hardware", () => {
  const { ws, done } = workspace();
  try {
    const at = (f) => path.join(ws, 'projects/frame', f);
    fs.mkdirSync(at('assemblies'), { recursive: true });
    fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'frame', material: 'PLA', objects: [] }));
    const ask = { kind: 'box', inside: [300, 300, 350], profile: '2020-misumi-hfs5', join: 'blind', feet: 'levelling' };
    const boxes = {
      plain: ask,
      front: { ...ask, braces: ['front'] },
      left: { ...ask, braces: ['left'] },
      all: { ...ask, braces: ['front', 'back', 'left', 'right'] },
    };
    for (const [n, frame] of Object.entries(boxes))
      fs.writeFileSync(at(`assemblies/${n}.json`), JSON.stringify({ title: n, kind: 'fit', frame }));
    // one process builds and checks the four boxes: each one's racking each way, what it says it is, its screws and
    // nuts by kind, the holes drilled across its uprights, and anything else that warns or fails (frame.tip aside: an
    // empty box standing free tips under the push, braced or not)
    const r = JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `
      const { buildAssembly, checkAssembly } = await import(${JSON.stringify(new URL('lib/assembly.mjs', CAD).href)});
      const { shoppingList } = await import(${JSON.stringify(new URL('lib/list.mjs', CAD).href)});
      const out = {};
      for (const n of ${JSON.stringify(Object.keys(boxes))}) {
        const s = await buildAssembly('frame/' + n), f = checkAssembly(s), l = shoppingList(s);
        out[n] = {
          rack: Object.fromEntries(f.filter((x) => x.code === 'frame.rack').map((x) => [x.refs.direction.slice(-1), [x.level, x.values.stiffness, x.values.sway]])),
          generated: f.find((x) => x.code === 'frame.generated').text,
          fasteners: Object.fromEntries(l.fasteners.map((x) => [x.fastener, x.qty])),
          drilled: s.objects.filter((o) => /^z\\d$/.test(o.id) && o.beam).flatMap((o) => (o.beam.ops ?? []).filter((q) => q.op === 'access')).length,
          bad: f.filter((x) => (x.level === 'fail' || x.level === 'warn') && x.code !== 'frame.tip').map((x) => x.code + ': ' + x.text),
        };
      }
      console.log(JSON.stringify(out));
    `,
        ],
        { cwd: ws, encoding: 'utf8', env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') } },
      ),
    );
    const { plain } = r;
    // the plain box, as the guide gives it: 0.308 mm, 65 N/mm each way, passing
    for (const d of ['x', 'y']) {
      assert.equal(plain.rack[d][0], 'pass');
      assert.equal(Math.round(plain.rack[d][1]), 65);
    }
    assert.deepEqual(plain.bad, []);
    assert.equal(plain.drilled, 16, 'an access hole across an upright for each blind join');
    for (const n of ['front', 'left', 'all']) {
      const b = r[n];
      assert.deepEqual(b.bad, [], `${n}: ${b.bad.join('\n')}`);
      for (const d of ['x', 'y']) {
        assert.equal(b.rack[d][0], 'pass', `${n} along ${d}`);
        assert.ok(
          b.rack[d][1] >= plain.rack[d][1],
          `${n} along ${d}: ${b.rack[d][1]} N/mm against ${plain.rack[d][1]}`,
        );
      }
      // every blind join kept: its screw, and its access hole drilled across the upright
      assert.equal(b.fasteners['M5x12 button'], 16, n);
      assert.equal(b.drilled, plain.drilled, n);
      // and the brackets' own: an M4 cap screw and a drop-in slot nut in each leg, two legs to a bracket
      const brackets = n === 'all' ? 16 : 4;
      assert.equal(b.fasteners['M4x10 cap'], 2 * brackets, n);
      assert.equal(b.fasteners['slot-nut-6-misumi-m4-drop-in'], 2 * brackets, n);
      assert.match(b.generated, new RegExp(`16 joins \\(blind\\), ${brackets} braced with printed brackets`), n);
    }
    // braced all round, it is stiffer than the plain box both ways (where it used to rack twelve times as far, 3.743
    // mm, 5.34 N/mm, held by the printed brackets alone)
    for (const d of ['x', 'y']) assert.ok(r.all.rack[d][1] > plain.rack[d][1], d);
    assert.equal(plain.fasteners['M4x10 cap'], undefined);
    assert.match(plain.generated, /16 joins \(blind\); /);
  } finally {
    done();
  }
});

test('braces: frame sizing holds an end by every join there, as the check does, so a braced end sizes on both springs', () => {
  // A post 400 mm tall fixed at its foot and an arm out from it at 300 mm, in 2020, 0.1 kg at the arm's tip, the arm's
  // end held by a blind join and a printed corner bracket beside it (as a brace stands beside a generated frame's
  // join). Sized as drawn (2020 the only profile), sizing's margin on the tip's sag is the check's: before, sizing kept
  // one of the two springs at that end, the last join's, and promised a figure the check did not give.
  const { ws, cad, done } = workspace();
  try {
    const at = (f) => path.join(ws, 'projects/frame', f);
    fs.mkdirSync(at('assemblies'), { recursive: true });
    fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'frame', material: 'PLA', objects: [] }));
    const profile = '2020-misumi-hfs5',
      where = { a: 'y1.a', b: 'z1.top@300' };
    fs.writeFileSync(
      at('assemblies/two.json'),
      JSON.stringify({
        title: 'two joins at one end',
        kind: 'fit',
        items: [
          { id: 'z1', beam: { profile }, from: [0, 0, 0], to: [0, 0, 400] },
          { id: 'y1', beam: { profile }, from: [0, 10, 300], to: [0, 310, 300] },
        ],
        joins: [
          { kind: 'blind', ...where },
          { kind: 'bracket', fitting: 'printed', ...where },
        ],
        loads: [{ mass: 0.1, at: 'y1.b' }],
        frame: { supports: { 'z1.a': 'fixed' }, size: { profiles: [profile], groups: { all: ['z1', 'y1'] } } },
      }),
    );
    const f = cad.findings('check', 'frame/two', '--json');
    assert.deepEqual(
      f.filter((x) => x.level === 'fail').map((x) => `${x.code}: ${x.text}`),
      [],
    );
    const d = f.find((x) => x.code === 'frame.deflection' && x.refs.where === 'y1.b').values,
      checked = d.limit / d.sag;
    const out = cad('frame', 'frame/two', '--size', '--json');
    const g = JSON.parse(out).groups[0];
    assert.equal(g.choice, profile);
    assert.ok(Math.abs(g.margin / checked - 1) < 0.005, `sized ${g.margin}x, checked ${checked}x`);
  } finally {
    done();
  }
});
