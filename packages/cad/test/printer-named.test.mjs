// printer.<rule> is shown with the printer it stands for (issue #869): cad why, cad rules, the model page's rules sheet
// and cad measured --table name the printer the design's project prints on, and a release of such a design is rebuilt
// for, and names, the printer its project named then. Before, the first three said only "printer".
// And the checks that hold a drawn gap against what the printer does to a hole (a motor's shaft in a hub, a bearing in
// its seat, a joint that turns on a pin) read the printer the project names, as the screw checks do, whether or not the
// assembly lists it in its "uses" (issue #1095). Before, they read the kit's X1C, or the workspace's x1c where listed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { decode } from '@rulecad/model-link';
import { sheet } from '../lib/links.mjs';
import { workspace, object, write, testDesign, CAD } from './helpers.mjs';
import { firstByCode, byCode, absClose } from '../../../test/assert.mjs';

const mm = (value, rule) => ({ value, unit: 'mm', rule }),
  LINE = 0.42; // x1c.line, mm (packages/rules/x1c.json)

// A post four of the printer's lines wide, in a project that prints on the X1C (cad's default)
function post() {
  const w = workspace();
  object(
    w.ws,
    'home/post',
    { uses: ['printer'], variables: { w: mm('printer.line * 4', 'Four lines'), h: mm(20, 'High') } },
    testDesign('envelope-post'),
  );
  return w;
}

test('cad why and cad rules name the printer that printer.<rule> stands for, and follow a project that names another', () => {
  const { ws, cad, done } = post();
  try {
    assert.match(cad('why', 'home/post.w'), /^ +printer\.line \(x1c\) = 0\.42 mm/m);
    const why = JSON.parse(cad('why', 'home/post.w', '--json'));
    assert.equal(why.printer, undefined, "the design's own variable is no printer's");
    assert.deepEqual([why.reads[0].name, why.reads[0].printer], ['printer.line', 'x1c']);
    const rules = cad('rules', 'home/post');
    assert.match(rules, /^printer\.line \(x1c\) +0\.42 mm/m);
    assert.match(rules, /more rules of printer \(x1c\) that post doesn't read/);
    const line = JSON.parse(cad('rules', 'home/post', '--json')).variables.find((x) => x.name === 'printer.line');
    assert.equal(line.printer, 'x1c');

    const file = path.join(ws, 'projects/home/project.json');
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), printer: 'mk4' }));
    assert.match(cad('why', 'home/post.w'), /printer\.line \(mk4\)/);
    assert.match(cad('rules', 'home/post'), /^printer\.line \(mk4\)/m);
  } finally {
    done();
  }
});

test("the model page's rules sheet and cad measured --table name the printer", async () => {
  const { ws, cad, done } = post();
  try {
    const url = /https?:\S+#m=(\S+)/.exec(cad('link', 'home/post', '--long')),
      { sheet: rows } = await decode(url[1]);
    assert.ok(
      rows.some(([set, name]) => set === 'printer (x1c)' && name === 'line'),
      JSON.stringify(rows),
    );
    // (the gap that prints apart is an estimate of the X1C's: listed by the printer's own set, never as printer)
    write(ws, 'projects/home/assemblies/pair.json', {
      title: 'pair',
      uses: ['printer'],
      items: [
        { id: 'a', object: 'post' },
        { id: 'b', object: 'post', at: ['10 + printer.print_gap', 0, 0] },
      ],
    });
    const table = cad('measured', 'home/pair', '--table');
    assert.match(table, /`x1c\.print_gap`/);
    assert.doesNotMatch(table, /`printer\./);
  } finally {
    done();
  }
});

test('a release of a design that uses printer is rebuilt for the printer its project named then, and says which', () => {
  const { ws, cad, done } = post();
  try {
    fs.appendFileSync(
      path.join(ws, '.gitignore'),
      'node_modules\n.trusted.json\n.cache\n.preview\n.versions\nexports\n',
    );
    const git = (...a) => execFileSync('git', a, { cwd: ws, stdio: 'pipe' });
    cad('check', 'home/post'); // (copies the printer's set into rules/)
    git('init', '-q', '-b', 'main');
    for (const [k, v] of Object.entries({
      'user.email': 'test@example.com',
      'user.name': 'Test',
      'commit.gpgsign': 'false',
      'tag.gpgsign': 'false',
    }))
      git('config', k, v);
    git('add', '-A');
    git('commit', '-q', '-m', 'A post');
    cad('release', 'home/post', '-m', 'First post');
    // the project now prints on a printer whose lines are half as wide again
    const x1c = JSON.parse(fs.readFileSync(new URL('../rules/x1c.json', CAD), 'utf8'));
    write(ws, 'rules/wide.json', {
      ...x1c,
      name: 'wide',
      rules: { ...x1c.rules, line: { ...x1c.rules.line, value: LINE * 1.5 } },
    });
    const file = path.join(ws, 'projects/home/project.json');
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), printer: 'wide' }));
    const width = (ref) => JSON.parse(cad('values', ref, '--json')).values.find((x) => x.name === 'w').value,
      named = (ref) => /printer\.line \((\w+)\)/.exec(cad('rules', ref))?.[1];
    assert.deepEqual([+width('home/post').toFixed(4), named('home/post')], [+(LINE * 6).toFixed(4), 'wide']);
    assert.deepEqual([+width('home/post@0.1.0').toFixed(4), named('home/post@0.1.0')], [LINE * 4, 'x1c']);
    cad('check', 'home/post@0.1.0');
  } finally {
    done();
  }
});

test('a rules sheet of designs made for two printers lists the rule once for each', () => {
  const line = (printer, value) => ({ name: 'printer.line', used: true, value, printer }),
    { sheet: rows } = sheet([
      ['new', [line('x1c', LINE)]],
      ['old', [line('wide', LINE * 1.5)]],
      ['other', [line('x1c', LINE)]],
    ]);
  assert.deepEqual(
    rows.map(([set, name]) => [set, name]),
    [
      ['printer (x1c)', 'line'],
      ['printer (wide)', 'line'],
    ],
  );
});

// ---------- the checks of a printed gap (issue #1095) ----------
// A project with one of each: a hub pressed on an SG90's round shaft (4.72 mm drawn, on 4.7), one slid on, a 608 bearing
// pressed in a pocket 22.05 mm across (the X1C's: 22 + hole_comp 0.1 - press 0.05), a ring turning on a 5 mm pin with
// 0.25 mm a side, and a 3 mm dowel's hole, which @rulecad/fixings holds to the project's printer
const RIG = {
  title: 'Three printed gaps and a dowel',
  kind: 'fit',
  items: [
    { id: 'm1', motor: { model: 'sg90' }, at: [0, 0, 0] },
    { id: 'press', object: 'ring', at: [0, 0, 13], set: { bore: 4.72, outer: 5.8, tall: 4 } },
    { id: 'm2', motor: { model: 'sg90' }, at: [60, 0, 0] },
    { id: 'slide', object: 'ring', at: [60, 0, 13], set: { bore: 5, outer: 16, tall: 4 } },
    { id: 'housing', object: 'ring', at: [120, 0, 0], set: { bore: 18, outer: 34, tall: 12, wide: 22.05, deep: 7 } },
    { id: 'b1', bought: 'bearing-608', at: [120, 0, 5] },
    { id: 'pin', object: 'pin', at: [180, 0, 0] },
    { id: 'wheel', object: 'ring', set: { bore: 5.5, outer: 20, tall: 6 } },
    { id: 'low', object: 'ring', at: [240, 0, 0], set: { bore: 3.05, outer: 20, tall: 6 } },
    { id: 'high', object: 'ring', at: [240, 0, 6], set: { bore: 3.05, outer: 20, tall: 6 } },
  ],
  joints: [
    {
      id: 'turns',
      type: 'revolute',
      parent: { item: 'pin', at: [0, 0, 2], axis: [0, 0, 1] },
      child: { item: 'wheel', at: [0, 0, 0], axis: [0, 0, 1] },
    },
  ],
  fits: [
    { a: 'press', b: 'm1', shaft: 'press', overlap: 'allowed' },
    { a: 'slide', b: 'm2', shaft: 'slide' },
    { a: 'b1', b: 'housing', seat: 'press', fastens: true },
    { a: 'high', b: 'low', fastener: { pin: 'dowel 3x12', count: 1, fit: 'press' } },
  ],
};
const KIT = JSON.parse(fs.readFileSync(new URL('../rules/x1c.json', CAD), 'utf8'));
// A printer's rule set: the X1C's figures but those given (value: null leaves one out)
const printerSet = (name, figures) => ({
  ...KIT,
  name,
  rules: Object.fromEntries(
    Object.entries({ ...KIT.rules })
      .map(([k, r]) => [k, k in figures ? { ...r, value: figures[k] } : r])
      .filter(([, r]) => r.value !== null),
  ),
});
function rig(named = {}) {
  const w = workspace();
  const free = (value) => ({ ...mm(value, 'A figure of this test'), tweak: { min: 0, max: 100 } });
  object(
    w.ws,
    'demo/ring',
    { variables: { bore: free(5), outer: free(20), tall: free(6), wide: free(0), deep: free(0) } },
    testDesign('stepped-ring'),
  );
  object(w.ws, 'demo/pin', { variables: { r: mm(2.5, 'Round'), h: mm(12, 'High') } }, testDesign('cylinder-on-bed'));
  const name = ({ project, config }) => {
    const said = (printer) => (printer ? { printer } : {});
    write(w.ws, 'cad.config.json', said(config));
    write(w.ws, 'projects/demo/project.json', {
      name: 'demo',
      material: 'PLA',
      objects: ['ring', 'pin'],
      ...said(project),
    });
  };
  name(named);
  const check = (more = {}) => {
    write(w.ws, 'projects/demo/assemblies/rig.json', { ...RIG, ...more });
    return w.cad.findings('check', 'demo/rig', '--json');
  };
  return { ...w, check, name };
}
const GAPS = ['shaft.hoop', 'shaft.slide', 'fit.seat', 'joint.running'];
const gapsOf = (found) => GAPS.map((c) => firstByCode(found, c) ?? assert.fail(`no ${c}: ${JSON.stringify(found)}`));

test("a shaft's, a seat's and a running gap's check read the workspace's own figures with and without the printer in uses", () => {
  const { ws, check, done } = rig();
  try {
    const kit = gapsOf(check());
    write(ws, 'rules/x1c.json', printerSet('x1c', { hole_comp: 0.4, fit: 0.3 }));
    const unsaid = gapsOf(check()),
      said = gapsOf(check({ uses: ['x1c'] }));
    assert.deepEqual(unsaid, said);
    // the figures by hand: 5.5 mm round a 5 mm pin is 0.25 mm a side, less half of hole_comp
    absClose(kit[3].values.printed, 0.2, 0.02, kit[3].text);
    absClose(unsaid[3].values.printed, 0.05, 0.02, unsaid[3].text);
    assert.deepEqual([kit[3].level, unsaid[3].level], ['pass', 'warn']);
    // the pocket is drawn 22.05 mm: 22 + 0.4 - 0.05 is wanted of a printer whose holes come out 0.4 mm small
    absClose(unsaid[2].values.wanted, 22.35, 1e-6, unsaid[2].text);
    assert.deepEqual([kit[2].level, unsaid[2].level], ['pass', 'fail']);
    // a hub 0.4 mm smaller across is stretched further than one 0.1 mm smaller
    assert.ok(unsaid[0].values.stress > 3 * kit[0].values.stress, `${kit[0].text} | ${unsaid[0].text}`);
    absClose(unsaid[1].values.holeComp, 0.4, 1e-9, unsaid[1].text);
    assert.deepEqual([kit[1].level, unsaid[1].level], ['pass', 'fail']);
  } finally {
    done();
  }
});

test("the three gap checks and a dowel's all read the one printer the project names, else cad.config.json's, and name it", () => {
  const { ws, check, name, done } = rig();
  try {
    // (an x1c of the workspace's own, listed in uses, is not the printer this project prints on)
    write(ws, 'rules/x1c.json', printerSet('x1c', { hole_comp: 0 }));
    write(ws, 'rules/mine.json', printerSet('mine', { hole_comp: 'line / 2', line: 0.6, fit: 0.3 }));
    for (const named of [{ config: 'mine' }, { project: 'mine', config: 'mk4' }]) {
      name(named);
      const found = check({ uses: ['x1c'] }),
        gaps = gapsOf(found);
      for (const x of gaps) {
        assert.equal(x.refs.printer, 'mine', x.text);
        assert.match(x.text, /mine\.hole_comp/);
      }
      absClose(gaps[1].values.holeComp, 0.3, 1e-9);
      assert.match(gaps[3].text, /mine\.fit/);
      assert.match(gaps[2].text, /mine\.press/);
      const dowel = byCode(found, 'fit.pin');
      assert.ok(
        dowel.some((x) => /mine\.hole_comp/.test(x.text)),
        JSON.stringify(dowel),
      );
    }
  } finally {
    done();
  }
});

test("a figure the project's printer leaves out is the X1C's and cited so; one that is no number, or a set that is broken, is never passed", () => {
  const { ws, cad, check, done } = rig({ project: 'mine' });
  try {
    // (no rule set of that name: the kit's X1C stands in, and the finding says so)
    for (const x of gapsOf(check())) {
      assert.equal(x.refs.printer, 'x1c', x.text);
      assert.match(x.text, /x1c\.hole_comp.*no rule set "mine"/);
    }
    write(ws, 'rules/mine.json', printerSet('mine', { hole_comp: null, fit: 0.3 }));
    const running = firstByCode(check(), 'joint.running');
    assert.match(running.text, /x1c\.hole_comp/);
    assert.match(running.text, /mine\.fit/);
    write(ws, 'rules/mine.json', printerSet('mine', { hole_comp: 'lines / 4' }));
    // (the dowel's own check refuses such a set, as v.fixings does: left out here)
    for (const x of gapsOf(check({ fits: RIG.fits.slice(0, 3) }))) {
      assert.equal(x.level, 'warn', x.text);
      assert.match(x.text, /mine\.hole_comp/);
    }
    write(ws, 'rules/mine.json', '{ "name": "mine", ');
    write(ws, 'projects/demo/assemblies/rig.json', { ...RIG, fits: RIG.fits.slice(0, 3) });
    cad.refused(/the printer's rule set "mine" can't be read/, 'check', 'demo/rig');
  } finally {
    done();
  }
});

test('a printed beam is held to the bed of the printer the project names', () => {
  const { ws, cad, done } = workspace();
  try {
    // 230 mm: on the X1C's 256 mm bed, off the MK4's 210 mm
    write(ws, 'projects/demo/assemblies/beam.json', {
      title: 'A printed beam',
      kind: 'fit',
      items: [
        { id: 'x1', beam: { profile: '2020-printed', material: 'pla', length: 230, printed: true }, at: [0, 0, 0] },
      ],
    });
    const printable = (printer) => {
      write(ws, 'projects/demo/project.json', { name: 'demo', material: 'PLA', objects: [], printer });
      return byCode(cad.findings('check', 'demo/beam', '--json'), 'beam.printable');
    };
    assert.deepEqual(
      printable('x1c').map((x) => x.level),
      ['pass'],
    );
    const short = printable('mk4');
    assert.deepEqual(
      short.map((x) => x.level),
      ['fail'],
    );
    assert.match(short[0].text, /mk4's bed is 210 mm/);
  } finally {
    done();
  }
});

test("a printed beam's nut, its plate and its join's stiffness are worked out for the line width of the printer the project names", () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/demo/project.json', { name: 'demo', material: 'PLA', objects: [], printer: 'mine' });
    const line = (value) => write(ws, 'rules/mine.json', printerSet('mine', { line: value }));
    // a 2020 beam stood up with a captive nut in its bore's place: an M4 nut's corners and a line of 0.42 mm are in the
    // plastic round it; with a line of 0.62 mm only an M3 nut's are, and that is the nut drawn (a printed size)
    write(ws, 'projects/demo/assemblies/post.json', {
      title: 'A printed post',
      kind: 'fit',
      items: [
        {
          id: 'p1',
          beam: {
            profile: '2020-generic',
            material: 'pla',
            length: 100,
            printed: { pose: 'standing', end: 'nut' },
            ops: [{ op: 'tap', at: 'b' }],
          },
          at: [0, 0, 0],
        },
      ],
    });
    // a 4040 beam printed thin, 230 mm of it held at one end: its join is no stiffer than the beam's own end, 4EI/L
    write(ws, 'projects/demo/assemblies/tee.json', {
      title: 'A printed tee',
      kind: 'fit',
      items: [
        { id: 'x1', beam: { profile: '4040-generic', length: 200 }, from: [0, 0, 0], to: [200, 0, 0] },
        {
          id: 'y1',
          beam: { profile: '4040-generic', material: 'pla', printed: { pose: 'standing', infill: 0.1, walls: 2 } },
          from: [100, 20, 0],
          to: [100, 250, 0],
        },
      ],
      joins: [{ kind: 'end-tap', a: 'y1.a', b: 'x1.back@100' }],
    });
    const read = (value) => {
      line(value);
      cad('plates', 'demo/post');
      const plate = JSON.parse(fs.readFileSync(path.join(ws, 'projects/demo/assemblies/post-base-1.json'), 'utf8'));
      return {
        thread: /takes (M\d+) in a captive nut/.exec(
          firstByCode(cad.findings('check', 'demo/post', '--json'), 'beam.end').text,
        )?.[1],
        packed: plate.packed.parts.p1,
        stiffness: firstByCode(cad.findings('check', 'demo/tee', '--json'), 'join.stiffness').values.bending,
      };
    };
    const kit = read(LINE),
      wide = read(0.62);
    assert.deepEqual(
      {
        threads: [kit.thread, wide.thread],
        plateSaysChanged: wide.packed !== kit.packed,
        stiffer: wide.stiffness > 1.1 * kit.stiffness,
      },
      { threads: ['M4', 'M3'], plateSaysChanged: true, stiffer: true },
      JSON.stringify({ kit, wide }),
    );
    // a set that cannot be read stops what is printed from it, and no assembly of bought beams with nothing screwed
    write(ws, 'rules/mine.json', '{ "name": "mine", ');
    cad.refused(/the printer's rule set "mine" can't be read/, 'check', 'demo/tee');
    write(ws, 'projects/demo/assemblies/bars.json', {
      title: 'Two bars',
      kind: 'fit',
      items: [
        { id: 'x1', beam: { profile: '4040-generic', length: 200 }, from: [0, 0, 0], to: [200, 0, 0] },
        { id: 'y1', beam: { profile: '4040-generic' }, from: [100, 20, 0], to: [100, 250, 0] },
      ],
    });
    assert.equal(firstByCode(cad.findings('check', 'demo/bars', '--json'), 'overlap').level, 'pass');
  } finally {
    done();
  }
});

test('a printer\'s set is named by its file, as the project names it, also where its "name" is still the set it was copied from', () => {
  const { ws, check, done } = rig({ project: 'mine' });
  try {
    write(ws, 'rules/mine.json', { ...printerSet('mine', { hole_comp: 'line / 2', line: 0.6 }), name: 'x1c' });
    const found = check();
    for (const x of gapsOf(found)) {
      assert.equal(x.refs.printer, 'mine', x.text);
      assert.match(x.text, /mine\.hole_comp/);
    }
    absClose(firstByCode(found, 'shaft.slide').values.holeComp, 0.3, 1e-9);
    assert.ok(
      byCode(found, 'fit.pin').some((x) => /mine\.hole_comp/.test(x.text)),
      JSON.stringify(byCode(found, 'fit.pin')),
    );
  } finally {
    done();
  }
});

test("an assembly's parts all come from its own project, so it has one printer: an object or an assembly of another is refused", () => {
  const { ws, cad, done } = rig({ project: 'mk4' });
  try {
    write(ws, 'projects/other/project.json', { name: 'other', material: 'PLA', objects: [], printer: 'mine' });
    // (an assembly's name is looked for in its own project only: "demo/rig" is no assembly there)
    for (const [item, why] of [
      [{ object: 'demo/ring' }, /is not a plain name/],
      [{ assembly: 'demo/rig' }, /other.assemblies.demo\.json/],
      [{ assembly: '../demo/rig' }, /is not a plain name/],
    ]) {
      write(ws, 'projects/other/assemblies/mixed.json', { title: 'Mixed', kind: 'fit', items: [{ id: 'a', ...item }] });
      const r = cad.run('check', 'other/mixed', '--json');
      assert.equal(r.json.findings, undefined, r.out);
      assert.match(r.json.error.message, why);
    }
  } finally {
    done();
  }
});
