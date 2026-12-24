// cad's tests of a workspace's copy of a kit rule set kept in step with the kit (issue #422): cad rules check names a
// kit figure newer than the copy's (rules.changed) and a copy that is the kit's word for word (rules.same), and cad rules
// update takes the kit's newer figures and new rules while keeping what is the workspace's own. The shared helpers are
// in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace } from './helpers.mjs';

const KIT = (name) => fileURLToPath(new URL(`../../rules/${name}.json`, import.meta.url));
const kitSet = (name) => JSON.parse(fs.readFileSync(KIT(name), 'utf8'));

// A copy of the kit's mx as an old workspace holds it: the cutout an older estimate (13.8, checked long ago), the
// plate a measurement of the maker's own, the housing a figure the maker checked after the kit did, a rule of the
// workspace's own, and the kit's newest rule not yet in it
function oldCopy() {
  const set = kitSet('mx');
  set.rules.cutout = { ...set.rules.cutout, value: 13.8, kind: 'estimate', checked: '2020-01-01' };
  set.rules.plate = { ...set.rules.plate, value: 1.45, kind: 'measured', checked: '2020-01-01', source: 'calipers' };
  set.rules.housing = { ...set.rules.housing, value: 15.8, checked: '2026-12-01', source: 'my own switch' };
  set.rules.my_gap = {
    value: 0.3,
    unit: 'mm',
    rule: 'Our own gap',
    kind: 'measured',
    source: 'test print',
    checked: '2026-11-01',
  };
  delete set.rules.pcb_body;
  return set;
}

test('cad rules check names a kit figure newer than the copy, and a copy that is the kit word for word', () => {
  const { ws, cad, done } = workspace();
  try {
    fs.mkdirSync(path.join(ws, 'rules'), { recursive: true });
    fs.writeFileSync(path.join(ws, 'rules/mx.json'), JSON.stringify(oldCopy(), null, 2));
    const [mx] = JSON.parse(cad('rules', 'check', 'mx', '--json')),
      changed = mx.notes.find((n) => n.code === 'rules.changed');
    assert.ok(changed, `a rules.changed note: ${JSON.stringify(mx.notes)}`);
    assert.deepEqual(
      changed.refs.rules,
      ['cutout'],
      'only the older estimate: not the measured plate nor the newer housing',
    );
    assert.equal(changed.level, 'info');
    const said = cad.run('rules', 'check', 'mx');
    assert.equal(said.status, 0, 'a note never fails a set');
    assert.match(said.stdout, /mx: NOTE {2}the kit's mx has a newer figure than your copy for cutout/);
    assert.match(said.stdout, /for cutout \(13\.8 here, 14 in the kit's, checked 2026-10-11\)/);
    assert.match(said.stdout, /cad rules update mx/);
    assert.match(said.stdout, /\(rules\.changed\)/);
    assert.doesNotMatch(said.stdout, /rules\.same/);

    // a copy the kit's word for word: said, with what deleting it does
    fs.copyFileSync(KIT('m3'), path.join(ws, 'rules/m3.json'));
    const [m3] = JSON.parse(cad('rules', 'check', 'm3', '--json'));
    assert.deepEqual(
      m3.notes.filter((n) => n.code.startsWith('rules.') && n.code !== 'rules.alias').map((n) => n.code),
      ['rules.same'],
    );
    assert.match(cad('rules', 'check', 'm3'), /m3: NOTE {2}rules\/m3\.json is the kit's m3 as it is: .*delete it/);
    // a copy whose shared figures all agree with the kit's says neither
    const ahead = kitSet('m3');
    ahead.rules.clearance = { ...ahead.rules.clearance, value: 3.3, kind: 'measured' };
    fs.writeFileSync(path.join(ws, 'rules/m3.json'), JSON.stringify(ahead, null, 2));
    const [m3own] = JSON.parse(cad('rules', 'check', 'm3', '--json'));
    assert.deepEqual(
      (m3own.notes || []).filter((n) => ['rules.same', 'rules.changed', 'rules.new'].includes(n.code)),
      [],
    );
  } finally {
    done();
  }
});

test("cad rules update takes the kit's newer figures and new rules, and keeps the measured, the newer and the copy's own", () => {
  const { ws, cad, done } = workspace();
  try {
    const file = path.join(ws, 'rules/mx.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const old = oldCopy();
    delete old.rules.stem.source; // (the same figure, the kit's saying more of it)
    fs.writeFileSync(file, JSON.stringify(old, null, 2));
    const before = fs.readFileSync(file, 'utf8');
    // --dry-run says what it would do and writes nothing
    const dry = cad('rules', 'update', 'mx', '--dry-run');
    assert.match(dry, /would update rules\/mx\.json/);
    assert.equal(fs.readFileSync(file, 'utf8'), before);

    const out = cad('rules', 'update', 'mx');
    assert.match(out, /cutout: 13\.8 → 14/);
    assert.match(out, /added from the kit's: pcb_body/);
    assert.match(out, /kept as measured: plate/);
    assert.match(out, /kept as yours[^\n]*housing/);
    assert.match(out, /kept, the kit has none: my_gap/);
    assert.match(out, /the same figure, with what the kit's adds[^\n]*: stem/);
    const now = JSON.parse(fs.readFileSync(file, 'utf8')).rules,
      kit = kitSet('mx').rules;
    assert.deepEqual(now.cutout, kit.cutout, "the kit's cutout, with its kind, source and date");
    assert.deepEqual(now.pcb_body, kit.pcb_body);
    assert.deepEqual(now.stem, kit.stem, 'the same figure, with the source the kit gives it');
    assert.equal(now.plate.value, 1.45, 'the measured plate kept');
    assert.equal(now.plate.kind, 'measured');
    assert.equal(now.housing.value, 15.8, 'a figure checked after the kit did kept');
    assert.equal(now.my_gap.value, 0.3, 'a rule the kit lacks kept');
    assert.deepEqual(
      Object.keys(now).slice(0, Object.keys(kit).length - 1),
      Object.keys(kit).slice(0, -1),
      "in the kit's order",
    );

    // and a check after it says no more of it, a second update has nothing to do
    const [mx] = JSON.parse(cad('rules', 'check', 'mx', '--json'));
    assert.deepEqual(
      (mx.notes || []).filter((n) => ['rules.changed', 'rules.new'].includes(n.code)),
      [],
    );
    assert.match(cad('rules', 'update', 'mx'), /rules\/mx\.json is up to date with the kit's mx/);

    // refused plainly: a set the kit has no copy of here, a set the kit has none of, no name
    assert.match(cad('rules', 'update', 'm3'), /no rules\/m3\.json in this workspace/);
    fs.writeFileSync(path.join(ws, 'rules/mine.json'), JSON.stringify({ name: 'mine', rules: {} }));
    const mine = cad.run('rules', 'update', 'mine');
    assert.equal(mine.status, 1);
    assert.match(mine.stdout + mine.stderr, /the kit has no rule set "mine"/);
    const none = cad.run('rules', 'update');
    assert.equal(none.status, 1);
    assert.match(none.stdout + none.stderr, /usage: cad rules update <set>/);
  } finally {
    done();
  }
});
