// Braces add to a generated frame's joins, never replace them (#376). `braces` names the sides to stiffen with printed
// corner brackets. Each braced corner keeps the join asked for (its screw, its drilling) and gains a printed bracket
// beside it, so the corner's springs only add: bracing a side can never make it softer. (cad's frame.rack solves the
// whole frame with them: packages/cad/test/braces-rack.test.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { frameModel, joinStiffness, profileModel } from '../frames.mjs';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

const ask = { inside: [300, 300, 350], profile: '2020-misumi-hfs5', join: 'blind', feet: 'levelling' };
const at = (j) => `${j.a.replace(/\.\d+$/, '')} ${j.b}`; // (a corner: a's end and the place on b, the bore left out)

test('braces: every braced corner keeps its asked join, unchanged, and gains one printed bracket beside it', () => {
  const plain = frameModel('box', ask);
  assert.equal(plain.joins.length, 16);
  assert.equal(plain.braced, 0);
  for (const sides of [['front'], ['back'], ['left'], ['right'], ['front', 'back', 'left', 'right']]) {
    const m = frameModel('box', { ...ask, braces: sides });
    // the asked joins, every one as it was without braces: the same ends, places and kind
    assert.deepEqual(
      m.joins.filter((j) => j.kind === 'blind'),
      plain.joins,
      sides.join(', '),
    );
    // and a printed bracket at each corner of the sides named, on the slot nuts that go in through the opening
    const brackets = m.joins.filter((j) => j.kind === 'bracket');
    assert.equal(brackets.length, 4 * sides.length, sides.join(', '));
    assert.equal(m.braced, brackets.length);
    for (const b of brackets) {
      assert.deepEqual([b.fitting, b.nut], ['printed', 'drop-in']);
      assert.equal(m.joins.filter((j) => j.kind === 'blind' && at(j) === at(b)).length, 1, `${at(b)} keeps its join`);
    }
    // the bottom ring still rises clear of the feet's taps, as the blind joins still drill the uprights
    assert.equal(m.lift, plain.lift);
    assert.deepEqual(m.outside, plain.outside);
  }
});

test("braces: a braced corner's springs are the asked join's and the bracket's together, so no braced corner is softer", () => {
  const beam = { profile: profileModel('2020-misumi-hfs5') };
  const m = frameModel('box', { ...ask, braces: ['left'] });
  const corners = new Map();
  for (const j of m.joins) {
    if (!corners.has(at(j))) corners.set(at(j), []);
    corners.get(at(j)).push(j);
  }
  const k = (j) => joinStiffness(j.kind, beam, j.fitting ? { fitting: j.fitting } : {});
  const blind = k({ kind: 'blind' });
  for (const [where, list] of corners) {
    const bending = list.reduce((t, j) => t + k(j).bending, 0);
    assert.ok(bending >= blind.bending, `${where}: ${bending} against ${blind.bending}`);
    assert.ok(
      list.some((j) => j.kind === 'blind'),
      where,
    );
  }
});

test("braces: on a printed bracket join, the brace is the bracket's web; a bracket not printed is refused by name", () => {
  const pb = { ...ask, join: { kind: 'bracket', fitting: 'printed' }, feet: 'foot' };
  const plain = frameModel('box', pb),
    m = frameModel('box', { ...pb, braces: ['left'] });
  assert.equal(m.joins.length, plain.joins.length, 'no second bracket where the first stands');
  assert.equal(m.braced, 4);
  assert.deepEqual(
    m.joins.filter((j) => j.brace).map((j) => j.a),
    ['y1.a', 'y1.b', 'y3.a', 'y3.b'],
  );
  assert.ok(m.joins.every((j) => j.kind === 'bracket' && j.fitting === 'printed'));
  for (const join of [
    { kind: 'bracket', estimate: true },
    { kind: 'bracket', fitting: 'fitting-motedis-bracket' },
  ])
    assert.throws(
      () => frameModel('box', { ...pb, join, braces: ['left'] }),
      /braces put a printed corner bracket beside each of a side's joins, and a bracket join's own bracket stands where it would: join with \{ kind: 'bracket', fitting: 'printed' \}/,
    );
});

test('braces: a printed gusset or an end-tap join is kept too, the gusset on its face, with a bracket beside it', () => {
  for (const join of [{ kind: 'gusset', fitting: 'printed' }, 'end-tap']) {
    const o = { ...ask, join, feet: 'foot' },
      plain = frameModel('box', o),
      m = frameModel('box', { ...o, braces: ['front'] });
    const kind = typeof join === 'string' ? join : join.kind;
    assert.deepEqual(
      m.joins.filter((j) => j.kind === kind),
      plain.joins,
    );
    assert.equal(m.joins.filter((j) => j.kind === 'bracket').length, 4);
  }
});
