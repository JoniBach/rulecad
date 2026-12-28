// cad's test of what an unknown bought part is told (issue #884): the name it most likely meant and a few close to it,
// as an unknown rule set is, where it used to be every bought part of the kit, over 250 names in one line. The shared
// helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, write } from './helpers.mjs';
import { boughtModel, boughtSets } from '../lib/bought.mjs';

// The names a refusal offers: its guess, then the others close to it
const offered = (said) => [
  ...(/did you mean "([^"]+)"\?/.exec(said)?.slice(1) ?? []),
  ...(/others close to it: ([^.]*)\. /.exec(said)?.[1].split(', ') ?? []),
];

test('a misspelt bought part in an assembly is refused naming the one meant and a few close to it, in a short line', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/home/project.json', { name: 'home', material: 'PLA', objects: [] });
    write(ws, 'projects/home/assemblies/seat.json', {
      title: 'Seat',
      kind: 'fit',
      items: [{ id: 'b1', bought: 'bering-608' }],
    });
    const r = cad.run('check', 'home/seat', '--json');
    assert.equal(r.status, 1, r.out);
    const said = r.json.error.message;
    assert.match(said, /^no bought part "bering-608" \(did you mean "bearing-608"\?\)/);
    assert.match(said, /cad rules find <word> finds a rule set/, 'and where to look for the rest');
    const names = offered(said);
    assert.equal(names[0], 'bearing-608', 'the one meant comes first');
    assert.ok(names.length <= 5, `a few names, not the kit's every bought part: ${names.join(', ')}`);
    assert.ok(said.length < 300, `a short line (${said.length} characters): ${said}`);
  } finally {
    done();
  }
});

test('the refusal offers five names at most, each a bought part, and none where nothing is close', () => {
  const kit = [...boughtSets().keys()];
  assert.ok(kit.length > 100, `the kit has many bought parts (${kit.length}): too many to say in a refusal`);
  const refusal = (name) => {
    try {
      boughtModel(name);
    } catch (e) {
      return e.message;
    }
    return assert.fail(`${name} is no bought part, and was not refused`);
  };
  // two letters swapped: the one meant is the guess
  assert.equal(offered(refusal('nema71'))[0], 'nema17');
  // part of a name: the one that holds it is the guess, not a short name that is only as few letters (608 was m8)
  assert.equal(offered(refusal('608'))[0], 'bearing-608');
  // a name many are close to (every bearing shares its first word): five at most, where there are more
  const bearings = kit.filter((n) => n.startsWith('bearing-'));
  assert.ok(bearings.length > 5, `more than five bearings in the kit (${bearings.length})`);
  const many = offered(refusal('bearing-999'));
  assert.equal(many.length, 5);
  for (const n of many) assert.ok(bearings.includes(n), `${n} is a bearing of the kit`);
  // nothing close: no names at all, and where to look
  const none = refusal('widget');
  assert.deepEqual(offered(none), []);
  assert.match(none, /^no bought part "widget"\. cad rules find <word> finds a rule set/);
  for (const said of [refusal('nema71'), refusal('bearing-999'), none])
    assert.ok(said.length < 300, `a short line (${said.length} characters): ${said}`);
});
