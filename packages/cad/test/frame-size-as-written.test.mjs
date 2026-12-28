// Frame sizing's answer holds once it is written (issue #647). Sizing tries profiles on the lines as drawn, but written
// in, a beam between thinner posts is longer: a box drawn in 3030 and written in 2020 sagged about 7 % past the
// figures sizing gave. It also chose a blind join whose head is too tall for the slot (which --write then refused), never
// named the profiles it turned down for their joins, and offered --write where there was nothing to write.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { profileModel, beamModel } from '@rulecad/frames';
import { byCode, relClose } from '../../../test/assert.mjs';
import { workspace, write } from './helpers.mjs';
import { joinFit } from '../lib/framesize.mjs';

// A box 300 x 300 x 350 mm inside, joined blind, bolted down at its feet, 5 kg on the middle of its top front beam
const box = (profile, size) => ({
  title: 'Box',
  kind: 'fit',
  loads: [{ mass: 5, at: 'x3.top@50%' }],
  frame: {
    kind: 'box',
    inside: [300, 300, 350],
    profile,
    join: 'blind',
    supports: Object.fromEntries(['z1', 'z2', 'z3', 'z4'].map((z) => [`${z}.a`, 'pinned'])),
    size,
  },
});

function frames(designs) {
  const { ws, cad, done } = workspace();
  write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
  for (const [n, x] of Object.entries(designs)) write(ws, `projects/frame/assemblies/${n}.json`, x);
  return { cad, done };
}

test('frame sizing: a box drawn in 3030 and sized to 2020 is given the sag and margin cad check gives once it is written', () => {
  const { cad, done } = frames({
    box: box('3030-misumi-hfs6', { profiles: ['2020-misumi-hfs5', '3030-misumi-hfs6'] }),
  });
  try {
    const r = cad.json('frame', 'frame/box', '--size', '--json'),
      beams = r.groups.find((g) => g.beams.includes('x3')),
      sized = r.sags.find((x) => x.where === 'x3.top@50%');
    assert.equal(beams.choice, '2020-misumi-hfs5');
    // it says where the figures differ from those of the trial, on the 3030's lines
    const tried = r.asWritten.tried.find((x) => x.group === beams.group);
    assert.ok(tried.margin > beams.margin * 1.01, `tried ${tried.margin}x, as written ${beams.margin}x`);
    // written in, cad check gives those figures
    const out = cad('frame', 'frame/box', '--size', '--write');
    assert.match(out, /sags as written: 0\.05\d+ mm at x3\.top@50% against 0\.\d+ mm/);
    assert.match(out, /tried on the lines as drawn, the margin was /);
    const sag = byCode(cad.findings('check', 'frame/box', '--json'), 'frame.deflection').find(
      (x) => x.refs.where === 'x3.top@50%',
    );
    relClose(sized.sag, sag.values.sag, 0.01, 'the sag sizing gives');
    relClose(sized.limit, sag.values.limit, 0.01, 'the limit sizing gives');
    // sized again, there is nothing to write, and no hint that there is
    const again = cad('frame', 'frame/box', '--size');
    assert.doesNotMatch(again, /--write/);
    assert.match(again, /every beam already has the profile chosen for it/);
  } finally {
    done();
  }
});

test("frame sizing: a profile whose slot has no room for a blind join's head is passed over, not chosen and refused at the write", () => {
  // A post and an arm in item's 3030, each its own group. The arm's M6 button head is 3.3 mm high, and MISUMI's 2020
  // has 2.95 mm under its lips at its full width
  const { cad, done } = frames({
    arm: {
      title: 'An arm on a post',
      kind: 'fit',
      items: [
        { id: 'z1', beam: { profile: '3030-item-6' }, from: [0, 0, 0], to: [0, 0, 400] },
        { id: 'y1', beam: { profile: '3030-item-6' }, from: [0, 15, 385], to: [0, 315, 385] },
      ],
      joins: [{ kind: 'blind', a: 'y1.a', b: 'z1.top@385' }],
      loads: [{ mass: 0.5, at: 'y1.b' }],
      frame: {
        supports: { 'z1.a': 'fixed' },
        size: { profiles: ['2020-misumi-hfs5', '3030-item-6'], groups: { post: ['z1'], arm: ['y1'] } },
      },
    },
  });
  try {
    const r = cad.json('frame', 'frame/arm', '--size', '--write', '--dry-run', '--json'),
      choice = Object.fromEntries(r.groups.map((g) => [g.group, g.choice]));
    assert.notDeepEqual(choice, { post: '2020-misumi-hfs5', arm: '3030-item-6' });
    // written in, a beam would change, so the sizing says how
    assert.match(cad('frame', 'frame/arm', '--size'), /--size --write writes these profiles into the assembly/);
    // the join itself, asked as sizing asks it: refused in fasten.seat's words
    const [arm, post] = ['3030-item-6', '2020-misumi-hfs5'].map((n) => profileModel(n)),
      x = {
        j: { kind: 'blind', model: { b: { place: 'top.1' } } },
        B: { m: beamModel(post, { length: 400 }), L: 400, u: [0, 0, 1], W: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] },
      };
    assert.match(
      joinFit(x, { model: arm, roll: 0 }, { model: post, roll: 0 }, {}),
      /M6 button head, 3\.3 mm high, does not fit under the lips of 2020-misumi-hfs5's slot, which has 2\.95 mm/,
    );
  } finally {
    done();
  }
});

test('frame sizing: a profile turned down for its joins is named with why, in the sizing and in cad check', () => {
  // MISUMI's 4040 taps M12 in its ends, which does not pass its own 10 mm slot opening, and a 2020's M5 button head
  // pulls through that opening: no blind join takes it
  const list = ['2020-misumi-hfs5', '4040-misumi-hfs8'];
  const { cad, done } = frames({
    box: box('2020-misumi-hfs5', { profiles: list }),
    never: box('2020-misumi-hfs5', { profiles: list, limits: { deflection: 0.0001 } }),
  });
  try {
    const said = /[Tt]urned down for a join: 4040-misumi-hfs8 \(blind join of /;
    // no profile meets every limit: the one turned down is named with its reason all the same
    const r = cad.json('frame', 'frame/never', '--size', '--json');
    assert.equal(r.ok, false);
    assert.deepEqual(
      r.turnedDown.map((x) => x.profile),
      ['4040-misumi-hfs8'],
    );
    assert.match(r.turnedDown[0].why, /M12 screw .* does not pass 4040-misumi-hfs8's 10 mm slot opening/);
    // nothing would be written in either, so neither offers it
    for (const n of ['never', 'box']) {
      const out = cad('frame', `frame/${n}`, '--size');
      assert.match(out, said);
      assert.doesNotMatch(out, /--write/);
    }
    const f = byCode(cad.findings('check', 'frame/box', '--json'), 'frame.size')[0];
    assert.equal(f.refs.turnedDown[0].profile, '4040-misumi-hfs8');
    assert.match(f.text, said);
    assert.doesNotMatch(f.text, /--write/);
  } finally {
    done();
  }
});
