// Frame sizing solves every profile it tries on that profile's own join springs (issue #361; the review's finding
// cad-frames-2). A join's stiffness follows the beam whose end it holds, as its width over 20 mm cubed (frames'
// joinStiffness): a 4040's blind join is eight times a 2020's. Sizing kept the drawn joins' springs for every profile,
// so a cantilever drawn in 4040 sized down to 2020 on the 4040's stiff join, promised 1.48 times inside its sag limit,
// and failed cad check once written in; and one drawn in 2020 was refused every heavier profile, each solved on the
// 2020's soft join.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';

// A post 400 mm tall fixed at its foot, an arm out from it, a mass at the arm's tip, both beams one group. The 4040 is
// item's 8 series, whose M8 end bore passes its 8 mm slot opening (MISUMI's HFS8 4040 takes an M12, which does not:
// a blind join of it does not go together, and sizing rightly refuses it)
const post = (profile) => ({ id: 'z1', beam: { profile }, from: [0, 0, 0], to: [0, 0, 400] });
const cantilever = (profile, { arm, join, mass, profiles }) => ({
  title: 'cantilever',
  kind: 'fit',
  items: [post(profile), { id: 'y1', beam: { profile }, ...arm }],
  joins: [{ kind: 'blind', ...join }],
  loads: [{ mass, at: 'y1.b' }],
  frame: { supports: { 'z1.a': 'fixed' }, size: { profiles, groups: { all: ['z1', 'y1'] } } },
});

function cantilevers() {
  const { ws, cad, done } = workspace();
  const at = (f) => path.join(ws, 'projects/frame', f),
    file = (n) => at(`assemblies/${n}.json`);
  fs.mkdirSync(at('assemblies'), { recursive: true });
  fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'frame', material: 'PLA', objects: [] }));
  const write = (n, x) => fs.writeFileSync(file(n), JSON.stringify(x));
  const sized = (n) => {
    const out = cad('frame', `frame/${n}`, '--size', '--json');
    try {
      return JSON.parse(out);
    } catch {
      return assert.fail(out);
    }
  };
  // the sag at the tip, as cad check gives it, and its limit; nothing in the check may fail
  const checked = (n) => {
    const f = cad.findings('check', `frame/${n}`, '--json');
    assert.deepEqual(
      f.filter((x) => x.level === 'fail').map((x) => `${x.code}: ${x.text}`),
      [],
    );
    const d = f.find((x) => x.code === 'frame.deflection' && x.refs.where === 'y1.b');
    return { ...d.values, margin: d.values.limit / d.values.sag };
  };
  return { cad, write, sized, checked, read: (n) => JSON.parse(fs.readFileSync(file(n), 'utf8')), done };
}

test('frame sizing: a cantilever drawn in 4040 sizes down only as far as its joins allow, and written in, checks with the margin sizing printed', () => {
  const { cad, write, sized, checked, read, done } = cantilevers();
  try {
    // The review's c40sz: the arm 300 mm out from the post's face (20 mm off its axis) at 380 mm up, 0.5 kg (4.9 N)
    // at its tip, against the arm's span over 360, 0.833 mm. Hand, in 2020 (I 7420 mm⁴, E 69 972 MPa, 0.5 kg/m, so
    // the arm weighs 1.47 N): the tip's drop is the post's lean, the join's turn and the arm's own bending. The post
    // carries 4.9 x 320 + 1.47 x 170 = 1818 N mm at 380 mm up and turns 1818 x 380 / (E I) = 1.33e-3 rad there,
    // 0.426 mm at the tip; the arm bends 4.9 x 300³ / (3 E I) + w L⁴ / (8 E I) = 0.095 mm (Roark's, table 8.1, cases
    // 1a and 2a). The join holds 4.9 x 300 + 1.47 x 150 = 1691 N mm: on 2020's own blind join, 1.5e6 N mm/rad (frames'
    // joins set, an estimate, at 20 mm), it turns 1.13e-3 rad, 0.338 mm at the tip; 0.86 mm in all, over the limit.
    // On a 4040's, (40 / 20)³ = 8 times as stiff, 0.042 mm: 0.563 mm in all, 1.48 times inside, which sizing printed
    const c40 = (profiles) =>
      cantilever('4040-item-8', {
        arm: { from: [0, 20, 380], to: [0, 320, 380] },
        join: { a: 'y1.a', b: 'z1.top@380' },
        mass: 0.5,
        profiles,
      });
    // Asked of the drawn profile alone, sizing's figure is the check's: the same spring, the same sag
    write('drawn', c40(['4040-item-8']));
    const drawn = sized('drawn').groups[0],
      as = checked('drawn');
    assert.equal(drawn.choice, '4040-item-8');
    assert.ok(Math.abs(drawn.margin / as.margin - 1) < 0.005, `sized ${drawn.margin}x, checked ${as.margin}x`);
    // Sized down over 2020, 3030 and 4040: 2020 breaks the sag on its own join, so 3030 is chosen, set by it
    write('c40', c40(['2020-misumi-hfs5', '3030-item-6', '4040-item-8']));
    const r = sized('c40'),
      g = r.groups[0];
    assert.ok(r.ok, JSON.stringify(r));
    assert.deepEqual(
      [g.choice, g.governs.limit, g.governs.lighter],
      ['3030-item-6', 'deflection', '2020-misumi-hfs5'],
      JSON.stringify(g),
    );
    assert.ok(g.governs.broken > 1 && g.governs.broken < 1.2, `2020 breaks it ${g.governs.broken} times over`);
    // written in, the check passes, and its margin is the one sizing printed, within 1 % (the arm is 5 mm longer as
    // written, its end moved to the narrower post's face, and the figures are of the frame as written: issue #647)
    cad('frame', 'frame/c40', '--size', '--write');
    assert.deepEqual(
      read('c40').items.map((x) => x.beam.profile),
      ['3030-item-6', '3030-item-6'],
    );
    const w = checked('c40');
    assert.ok(Math.abs(w.margin / g.margin - 1) < 0.01, `sized ${g.margin}x, checked ${w.margin}x (${w.sag} mm)`);
    // 2020 written by hand is the frame sizing passed over: the check fails it
    write('c20', {
      ...c40(['2020-misumi-hfs5']),
      items: [
        post('2020-misumi-hfs5'),
        { id: 'y1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 10, 380], to: [0, 320, 380] },
      ],
    });
    const f = cad.findings('check', 'frame/c20', '--json').find((x) => x.code === 'frame.deflection');
    assert.equal(f.level, 'fail', f.text);
  } finally {
    done();
  }
});

test('frame sizing: a cantilever drawn in 2020 that its own joins let sag too far is offered a 4040, which written in checks with the margin sizing printed', () => {
  const { cad, write, sized, checked, read, done } = cantilevers();
  try {
    // The review's csz: drawn in 2020, the arm 300 mm out from the post's face at 390 mm up, 2 kg at its tip, sized
    // over 2020 and 4040. 2020 sags 3.0 mm against 0.833. Solved on 2020's join, every 4040 broke the limit too (the
    // join's turn alone, 19.6 N x 300² / 1.5e6 = 1.18 mm), and sizing said no profile in the list met it
    const csz = cantilever('2020-misumi-hfs5', {
      arm: { from: [0, 10, 390], to: [0, 310, 390] },
      join: { a: 'y1.a', b: 'z1.top@390' },
      mass: 2,
      profiles: ['2020-misumi-hfs5', '4040-item-8'],
    });
    write('csz', csz);
    const r = sized('csz'),
      g = r.groups[0];
    assert.ok(r.ok, JSON.stringify(r));
    assert.deepEqual([g.choice, g.governs.limit, g.governs.lighter], ['4040-item-8', 'deflection', '2020-misumi-hfs5']);
    // written in, the check passes, with the margin printed: here the arm's end moves 10 mm out to the deeper post's
    // face, so the arm is 290 mm, and its join's turn tells 3 % less at the tip than on the 300 mm arm as drawn; the
    // figures printed are of the frame as written
    cad('frame', 'frame/csz', '--size', '--write');
    assert.deepEqual(
      read('csz').items.map((x) => x.beam.profile),
      ['4040-item-8', '4040-item-8'],
    );
    const w = checked('csz');
    assert.ok(Math.abs(w.margin / g.margin - 1) < 0.01, `sized ${g.margin}x, checked ${w.margin}x`);
    // The same post, arm and load with the post's top end joined under the arm, which runs over it: nothing moves as
    // written but the post's top (10 mm lower under a 4040 arm), and the margin is the printed one within 1 %
    write(
      'top',
      cantilever('2020-misumi-hfs5', {
        arm: { from: [0, -30, 410], to: [0, 300, 410] },
        join: { a: 'z1.b', b: 'y1.bottom@30' },
        mass: 2,
        profiles: ['2020-misumi-hfs5', '4040-item-8'],
      }),
    );
    const t = sized('top').groups[0];
    assert.equal(t.choice, '4040-item-8');
    cad('frame', 'frame/top', '--size', '--write');
    const wt = checked('top');
    assert.ok(Math.abs(wt.margin / t.margin - 1) < 0.01, `sized ${t.margin}x, checked ${wt.margin}x (${wt.sag} mm)`);
  } finally {
    done();
  }
});

test("frame sizing: a printed bracket's spring is its fitting drawn again for each profile tried, by finite elements, as the check draws it", () => {
  const { cad, write, sized, checked, read, done } = cantilevers();
  try {
    // A cantilever drawn in 2020 joined by a printed corner bracket, 0.1 kg at its tip. Its spring is the bracket's
    // own stiffness by finite elements, drawn for the profiles it joins: a 3030's bracket is a larger part, and
    // stiffer. Sized over 2020 and MISUMI's 3030, 2020 on its own bracket breaks the sag limit and 3030 meets it
    const cb = (profile, profiles, arm) =>
      cantilever(profile, { arm, join: { a: 'y1.a', b: 'z1.top@300' }, mass: 0.1, profiles });
    const at2020 = { from: [0, 10, 300], to: [0, 310, 300] };
    for (const [n, x] of [
      ['cb', cb('2020-misumi-hfs5', ['2020-misumi-hfs5', '3030-misumi-hfs6'], at2020)],
      ['b30', cb('3030-misumi-hfs6', ['3030-misumi-hfs6'], { from: [0, 15, 300], to: [0, 315, 300] })],
    ])
      write(n, { ...x, joins: [{ ...x.joins[0], kind: 'bracket', fitting: 'printed' }] });
    // drawn in 3030 and sized as drawn, the figure is the check's: the bracket drawn for 3030 has the same stiffness
    const own = sized('b30').groups[0],
      as = checked('b30');
    assert.ok(Math.abs(own.margin / as.margin - 1) < 0.005, `sized ${own.margin}x, checked ${as.margin}x`);
    const g = sized('cb').groups[0];
    assert.deepEqual(
      [g.choice, g.governs.limit, g.governs.lighter],
      ['3030-misumi-hfs6', 'deflection', '2020-misumi-hfs5'],
    );
    // written in, it checks with the margin printed, within 1 % (the arm 5 mm shorter as written, its end on the
    // deeper post's face)
    cad('frame', 'frame/cb', '--size', '--write');
    assert.deepEqual(
      read('cb')
        .items.filter((x) => x.beam)
        .map((x) => x.beam.profile),
      ['3030-misumi-hfs6', '3030-misumi-hfs6'],
    );
    const w = checked('cb');
    assert.ok(Math.abs(w.margin / g.margin - 1) < 0.01, `sized ${g.margin}x, checked ${w.margin}x`);
  } finally {
    done();
  }
});
