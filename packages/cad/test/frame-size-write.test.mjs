// Writing a frame's sizing back (issue #362; the review's finding cad-frames-4). The frames guide's section 6 ends with
// cad frame --size --write. Followed in a fresh workspace it chose OpenBeam's 1515 everywhere and wrote it in, and
// cad check then failed seven checks: the feet kept the 2020's M5 cap screws and M5 taps in a 1515's M3 bore, and a 2
// mm hex key could not reach a blind join's head in an OpenBeam's slot, whose floor slants down to a narrow groove.
// Sizing now refuses a join whose key cannot reach its head, a written foot takes the new profile's screw and tap, and
// --write checks the design it would write and writes nothing that fails.
//
// Section 4's box stands on its feet with all 5 kg on its top front beam, so a 20 N push at the top tips it forward
// (frame.tip, issue #363): the guide fixes it to the bench, saying so in "frame": { "supports" }, and these tests follow
// the guide, so that the guide, the tests and cad check agree (issue #609).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';

const fails = (findings) => findings.filter((x) => x.level === 'fail').map((x) => `${x.code}: ${x.text}`);

function frames() {
  const { ws, cad, done } = workspace(),
    file = (n) => path.join(ws, 'projects/frame/assemblies', `${n}.json`);
  cad('new', 'frame', '--title', 'A box frame');
  // section 4's box (in the kit's own 2020, as the guide says to where section 3 is skipped), its load, and its feet
  // bolted to the bench as section 4 does, so that frame.tip does not judge it standing free
  const box = (n, profile) => {
    cad(
      'new',
      `frame/${n}`,
      '--assembly',
      '--title',
      'Box frame',
      '--frame',
      'box',
      '--inside',
      '300,300,350',
      '--profile',
      profile,
      '--join',
      'blind',
      '--feet',
      'levelling',
    );
    cad(
      'add',
      'load',
      `frame/${n}`,
      '--mass',
      '5',
      '--at',
      'x3.top@50%',
      '--note',
      '5 kg on the middle of the top front beam',
    );
    cad('set', `frame/${n}`, ...['z1', 'z2', 'z3', 'z4'].map((z) => `frame.supports["${z}.a"]=pinned`));
  };
  const read = (n) => fs.readFileSync(file(n), 'utf8');
  return { ws, cad, done, box, read, file };
}

test("frame sizing: the frames guide's section 6, run end to end, sizes the box, writes nothing it need not, and cad check passes", () => {
  const { cad, done, box, read } = frames();
  try {
    box('box', '2020-misumi-hfs5');
    cad('set', 'frame/box', 'frame.size.profiles=[1515-openbeam, 2020-misumi-hfs5, 3030-misumi-hfs6]');
    // OpenBeam's 1515 is lighter and stiff enough, but its joins do not go together: a 2020's M5 does not pass its 3.2
    // mm slot, an M3 button head pulls through a 2020's 6 mm one, and in 1515 to 1515 the 2 mm key cannot reach the
    // head past the slot's slanted floor. So every group stays 2020, each set by a join
    const r = cad.json('frame', 'frame/box', '--size', '--json');
    assert.equal(r.ok, true);
    assert.deepEqual(
      r.groups.map((g) => [g.group, g.choice, g.governs?.limit]),
      [
        ['z1, z2, z3, z4', '2020-misumi-hfs5', 'fit'],
        ['x1, x2, x3, x4', '2020-misumi-hfs5', 'fit'],
        ['y1, y2, y3, y4', '2020-misumi-hfs5', 'fit'],
      ],
    );
    const before = read('box'),
      w = cad.json('frame', 'frame/box', '--size', '--write', '--json');
    assert.equal(w.written, false);
    assert.equal(w.unchanged, true);
    assert.equal(read('box'), before, 'nothing changes, so the generated frame stays as it was asked for');
    // the check passes, and its sag is the one sizing promised: x3's margin against its limit
    const f = cad.findings('check', 'frame/box', '--json');
    assert.deepEqual(fails(f), []);
    // bolted down, as section 6's table says: frame.tip is not checked
    assert.match(
      f.find((x) => x.code === 'frame.tip')?.text ?? '',
      /held where "frame": \{ "supports" \} says \(z1\.a, z2\.a, z3\.a and z4\.a\), both ways/,
    );
    const d = f.find((x) => x.code === 'frame.deflection' && x.refs?.where === 'x3.top@50%'),
      x = r.groups.find((g) => g.beams.includes('x3'));
    assert.ok(d, 'frame.deflection gives the sag at the load');
    const margin = d.values.limit / d.values.sag;
    assert.ok(Math.abs(x.margin / margin - 1) < 0.005, `sized ${x.margin}x, checked ${margin}x`);
  } finally {
    done();
  }
});

test('frame sizing: a box drawn in 3030 and written in 2020 takes the 2020 feet screws and taps, and cad check passes', () => {
  const { cad, done, box, read } = frames();
  try {
    box('box', '3030-misumi-hfs6');
    cad('set', 'frame/box', 'frame.size.profiles=[2020-misumi-hfs5, 3030-misumi-hfs6]');
    const r = cad.json('frame', 'frame/box', '--size', '--write', '--json');
    assert.deepEqual(
      r.groups.map((g) => g.choice),
      ['2020-misumi-hfs5', '2020-misumi-hfs5', '2020-misumi-hfs5'],
    );
    const a = JSON.parse(read('box'));
    // each foot's screw and its upright's tapped end are the 2020's (an M5 cap, the bore tapped M5), not the 3030's M8
    assert.deepEqual(
      a.fasten.map((x) => [x.screw, x.into, x.note]),
      ['z1', 'z2', 'z3', 'z4'].map((z) => ['M5 cap', z, `foot-${z} screwed into ${z}'s end a`]),
    );
    for (const z of ['z1', 'z2', 'z3', 'z4'])
      assert.deepEqual(
        a.items.find((it) => it.id === z).beam.ops,
        [{ op: 'tap', at: 'a', thread: 'M5', depth: 18.5 }],
        `${z}'s tapped end`,
      );
    assert.deepEqual(fails(cad.findings('check', 'frame/box', '--json')), []);
  } finally {
    done();
  }
});

test('frame sizing: a write whose design would fail cad check is refused, naming the checks, and nothing is written', () => {
  const { cad, done, read, file } = frames();
  try {
    // A post and an arm drawn in item's 3030, one group, sized to a sag of 50 mm at the arm's tip, a limit of the
    // sizing's own. MISUMI's 2020 meets that, but cad check holds the tip to frame.limit, 3 mm: it fails
    // frame.deflection, so the write is refused
    fs.mkdirSync(path.dirname(file('arm')), { recursive: true });
    fs.writeFileSync(
      file('arm'),
      JSON.stringify({
        title: 'An arm on a post',
        kind: 'fit',
        items: [
          { id: 'z1', beam: { profile: '3030-item-6' }, from: [0, 0, 0], to: [0, 0, 400] },
          { id: 'y1', beam: { profile: '3030-item-6' }, from: [0, 15, 385], to: [0, 315, 385] },
        ],
        joins: [{ kind: 'blind', a: 'y1.a', b: 'z1.top@385' }],
        loads: [{ mass: 2, at: 'y1.b' }],
        frame: {
          supports: { 'z1.a': 'fixed' },
          limit: 3,
          size: {
            profiles: ['2020-misumi-hfs5', '3030-item-6'],
            groups: { all: ['z1', 'y1'] },
            limits: { deflection: 50 },
          },
        },
      }),
    );
    assert.deepEqual(fails(cad.findings('check', 'frame/arm', '--json')), [], 'as drawn, it passes');
    const before = read('arm');
    for (const more of [[], ['--dry-run']]) {
      const out = cad.refused('frame.deflection', 'frame', 'frame/arm', '--size', '--write', ...more);
      assert.match(out, /cad check would fail \d checks? \(frame\.deflection[^)]*\), so nothing is written/);
      assert.match(out, /y1 at y1\.b sags [\d.]+ mm/);
    }
    assert.equal(read('arm'), before);
  } finally {
    done();
  }
});
