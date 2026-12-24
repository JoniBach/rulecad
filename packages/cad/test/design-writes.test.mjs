// The design files cad makes or rewrites among a workspace's own (issue #707) are never written through a link: a new
// object or project (cad new), a new assembly, a keyboard layout (cad import-kle), an assembly's plates (cad plates), a
// cloned board's rule set and its models (cad clone), a measured rule set (cad measure, and --profile with its
// outline), a figure written into a rule set (cad measured), the coupons project (cad coupons), and a rule set's
// drawing in the workspace (cad rules draw). A workspace from
// someone else can hold a folder that is a link to a folder outside, or a file that is a link to a file outside (there
// already, or not yet): cad then wrote outside the workspace, or over a file of the user's. Each is now refused, code
// design.link, naming the link, with nothing written outside. Reading these files was already refused through a link
// (#580). And the one guard for rule sets and AGENTS.md (rules.mjs insideWorkspace) now stands on notOwn, so it refuses
// a hard-linked file too (a file with a second name elsewhere), which it did not.
//
// On Windows a folder's link is made as a junction, which needs no extra rights; a test that needs a file's link is
// skipped where the system won't make one. A hard link needs no rights anywhere (both names on one disc: the temporary
// folder holds both the workspace and the place outside).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, object, write, remove, CAD } from './helpers.mjs';

const WINDOWS = process.platform === 'win32';
// A link to a folder: a junction on Windows (no extra rights needed), a symbolic link elsewhere
const folderLink = (to, at) => {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.symlinkSync(to, at, WINDOWS ? 'junction' : 'dir');
};
// A link to a file, or false where the system won't make one (Windows without the rights)
const fileLink = (to, at) => {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  try {
    fs.symlinkSync(to, at, 'file');
    return true;
  } catch (e) {
    if (WINDOWS && e.code === 'EPERM') return false;
    throw e;
  }
};
const NO_FILE_LINKS = 'this system makes no links to files without extra rights';

// A workspace and a folder outside it, with what is in that folder (each file with its text)
function setUp() {
  const w = workspace();
  const elsewhere = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-elsewhere-')));
  const out = (...p) => path.join(elsewhere, ...p);
  return {
    ...w,
    out,
    at: (...p) => path.join(w.ws, ...p),
    outside: () =>
      Object.fromEntries(
        fs
          .readdirSync(elsewhere, { recursive: true })
          .map(String)
          .filter((f) => fs.lstatSync(out(f)).isFile())
          .map((f) => [f.split(path.sep).join('/'), fs.readFileSync(out(f), 'utf8')])
          .sort(),
      ),
    done: () => {
      w.done();
      remove(elsewhere);
    },
  };
}
// The refusal: code design.link, naming the link (as a path in the workspace)
const refusal = (name) =>
  new RegExp(`${name.split('/').join('[\\\\/]').replaceAll('.', '\\.')} is a link \\(or not a plain folder or file`);
// A link to an existing file outside, holding PRECIOUS, made at `at`; false where the system won't
const precious = (s, at) => {
  fs.writeFileSync(s.out('precious.txt'), 'PRECIOUS');
  return fileLink(s.out('precious.txt'), at);
};

test('cad new: an object, its project and an assembly are never written through a link', (t) => {
  const s = setUp();
  try {
    // projects/home/objects a link to a folder outside: nothing made there
    fs.mkdirSync(s.at('projects', 'home'), { recursive: true });
    folderLink(s.out(), s.at('projects', 'home', 'objects'));
    s.cad.refused(refusal('projects/home/objects'), 'new', 'home/thing');
    assert.deepEqual(s.outside(), {}, 'nothing written outside the workspace');
    assert.equal(fs.existsSync(s.at('projects', 'home', 'project.json')), false, 'nor its project');
    fs.unlinkSync(s.at('projects', 'home', 'objects'));
    // projects/ itself a link to a folder outside
    remove(s.at('projects'));
    folderLink(s.out(), s.at('projects'));
    s.cad.refused(refusal('projects'), 'new', 'home/thing');
    s.cad.refused(refusal('projects'), 'new', 'home/kit', '--assembly');
    assert.deepEqual(s.outside(), {}, 'nothing written outside the workspace');
    fs.unlinkSync(s.at('projects'));
    if (!fileLink(s.out('made.json'), s.at('projects', 'garden', 'project.json'))) return t.skip(NO_FILE_LINKS);
    // a project.json that is a link to a file not there yet: not made outside, by cad new or a new assembly
    s.cad.refused(refusal('projects/garden/project.json'), 'new', 'garden/pot');
    s.cad.refused(refusal('projects/garden/project.json'), 'new', 'garden/kit', '--assembly');
    s.cad.refused(refusal('projects/garden/project.json'), 'new', 'garden');
    assert.deepEqual(s.outside(), {}, 'nothing made outside');
    // an object's file that is a link to a file not there yet
    fs.unlinkSync(s.at('projects', 'garden', 'project.json'));
    fileLink(s.out('pot.js'), s.at('projects', 'garden', 'objects', 'pot.js'));
    s.cad.refused(refusal('projects/garden/objects/pot.js'), 'new', 'garden/pot');
    assert.deepEqual(s.outside(), {}, 'nothing made outside');
    assert.equal(fs.existsSync(s.at('projects', 'garden', 'project.json')), false, 'nor its project, inside');
    // a new assembly's file that is a link to a file not there yet
    fileLink(s.out('kit.json'), s.at('projects', 'garden', 'assemblies', 'kit.json'));
    s.cad.refused(refusal('projects/garden/assemblies/kit.json'), 'new', 'garden/kit', '--assembly');
    assert.deepEqual(s.outside(), {}, 'nothing made outside');
    // with nothing linked, made as before
    remove(s.at('projects'));
    s.cad('new', 'garden/pot');
    s.cad('new', 'garden/kit', '--assembly');
    assert.deepEqual(JSON.parse(fs.readFileSync(s.at('projects', 'garden', 'project.json'), 'utf8')).objects, ['pot']);
    assert.ok(fs.lstatSync(s.at('projects', 'garden', 'assemblies', 'kit.json')).isFile());
    assert.deepEqual(
      fs.readdirSync(s.at('projects', 'garden', 'objects')).sort(),
      ['pot.js', 'pot.json'],
      'no half-written file beside them',
    );
  } finally {
    s.done();
  }
});

test('cad import-kle: a layout is never written through a link, not even with --force', (t) => {
  const s = setUp();
  try {
    fs.writeFileSync(s.at('kle.json'), JSON.stringify([['Esc', 'F1']]));
    // the project's layouts/ a link to a folder outside
    fs.mkdirSync(s.at('projects', 'kb'), { recursive: true });
    folderLink(s.out(), s.at('projects', 'kb', 'layouts'));
    s.cad.refused(refusal('projects/kb/layouts'), 'import-kle', 'kle.json', 'kb/main');
    assert.deepEqual(s.outside(), {}, 'nothing written outside the workspace');
    fs.unlinkSync(s.at('projects', 'kb', 'layouts'));
    // the layout's file a link to a file not there yet
    if (!fileLink(s.out('main.json'), s.at('projects', 'kb', 'layouts', 'main.json'))) return t.skip(NO_FILE_LINKS);
    s.cad.refused(refusal('projects/kb/layouts/main.json'), 'import-kle', 'kle.json', 'kb/main');
    assert.deepEqual(s.outside(), {}, 'nothing made outside');
    fs.unlinkSync(s.at('projects', 'kb', 'layouts', 'main.json'));
    // a link to a file of the user's, replaced with --force: refused, the file as it was
    precious(s, s.at('projects', 'kb', 'layouts', 'main.json'));
    s.cad.refused(refusal('projects/kb/layouts/main.json'), 'import-kle', 'kle.json', 'kb/main', '--force');
    assert.deepEqual(s.outside(), { 'precious.txt': 'PRECIOUS' }, 'the file the link leads to is unchanged');
    // a hard link (the same file under a second name) to it: refused too
    fs.unlinkSync(s.at('projects', 'kb', 'layouts', 'main.json'));
    fs.linkSync(s.out('precious.txt'), s.at('projects', 'kb', 'layouts', 'main.json'));
    s.cad.refused(refusal('projects/kb/layouts/main.json'), 'import-kle', 'kle.json', 'kb/main', '--force');
    assert.deepEqual(s.outside(), { 'precious.txt': 'PRECIOUS' }, 'the file of the hard link is unchanged');
    fs.unlinkSync(s.at('projects', 'kb', 'layouts', 'main.json'));
    // with nothing linked, made as before, and replaced with --force
    s.cad('import-kle', 'kle.json', 'kb/main');
    assert.match(
      s.cad('import-kle', 'kle.json', 'kb/main', '--force'),
      /made projects[\\/]kb[\\/]layouts[\\/]main\.json/,
    );
    assert.deepEqual(fs.readdirSync(s.at('projects', 'kb', 'layouts')), ['main.json']);
  } finally {
    s.done();
  }
});

test('cad plates: a plate file that is a link is refused aloud, not passed over and its name used again, and what it leads to is left as it was', (t) => {
  const s = setUp();
  try {
    object(
      s.ws,
      'home/block',
      { variables: { side: { value: 10, unit: 'mm', rule: 'A side' } } },
      "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.side, v.side, v.side], center: [v.side / 2, v.side / 2, v.side / 2] }) }\n",
    );
    write(s.ws, 'projects/home/assemblies/kit.json', {
      title: 'Kit',
      kind: 'fit',
      items: [{ id: 'a', object: 'block' }],
    });
    const first = JSON.parse(s.cad('plates', 'home/kit', '--json'));
    assert.deepEqual(
      first.plates.map((x) => x.name),
      ['kit-base-1'],
    );
    const plate = s.at('projects', 'home', 'assemblies', 'kit-base-1.json');
    // the plate's file replaced by a link to a file of the user's that cad may not read
    fs.unlinkSync(plate);
    if (!precious(s, plate)) return t.skip(NO_FILE_LINKS);
    // (refused by cad plates, or before that by the sandbox, which runs no design while a link in its project leads
    // out of the workspace: a link there is no plate of cad's, so the parts' kept builds no longer hold and the design
    // is run again. Either way it is refused aloud, naming the link, and nothing is written through it)
    s.cad.refused(
      new RegExp(
        `${refusal('projects/home/assemblies/kit-base-1.json').source}|projects[\\\\/]home[\\\\/]assemblies[\\\\/]kit-base-1\\.json is a link to .* outside this workspace`,
      ),
      'plates',
      'home/kit',
    );
    assert.deepEqual(s.outside(), { 'precious.txt': 'PRECIOUS' }, 'the file the link leads to is unchanged');
    assert.ok(fs.lstatSync(plate).isSymbolicLink(), 'the link is left as it is');
    // a link to a file not there yet
    fs.unlinkSync(plate);
    fileLink(s.out('plate.json'), plate);
    s.cad.refused(refusal('projects/home/assemblies/kit-base-1.json'), 'plates', 'home/kit');
    assert.deepEqual(s.outside(), { 'precious.txt': 'PRECIOUS' }, 'nothing made outside');
    // a hard link to the user's file (refused by cad plates, or before that by the sandbox, which runs no design while
    // a file of its project has a second name)
    fs.unlinkSync(plate);
    fs.linkSync(s.out('precious.txt'), plate);
    s.cad.refused(
      new RegExp(
        `${refusal('projects/home/assemblies/kit-base-1.json').source}|projects[\\\\/]home[\\\\/]assemblies[\\\\/]kit-base-1\\.json has \\d+ names`,
      ),
      'plates',
      'home/kit',
    );
    assert.deepEqual(s.outside(), { 'precious.txt': 'PRECIOUS' }, 'the file of the hard link is unchanged');
    // with the link gone, written again as before
    fs.unlinkSync(plate);
    assert.deepEqual(
      JSON.parse(s.cad('plates', 'home/kit', '--json')).plates.map((x) => x.name),
      ['kit-base-1'],
    );
    assert.equal(JSON.parse(fs.readFileSync(plate, 'utf8')).kind, 'plate');
  } finally {
    s.done();
  }
});

// A small KiCad board whose one part has a mesh model beside it (lib/r.wrl): cad clone writes rules/<name>.json and
// models/source/r.json (as clone.test.mjs makes one)
function board(ws) {
  fs.mkdirSync(path.join(ws, 'lib'));
  fs.writeFileSync(
    path.join(ws, 'lib/r.wrl'),
    'Shape { geometry IndexedFaceSet { coordIndex [0,1,2,-1] coord Coordinate { point [0 0 0,0.2 0 0,0 0.2 0.1] } } }',
  );
  const pad = (n, x) => `(pad "${n}" smd rect (at ${x} 0) (size 0.6 0.5) (layers "F.Cu") (net ${n} "N${n}"))`;
  fs.writeFileSync(
    path.join(ws, 'b.kicad_pcb'),
    `(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
      (footprint "R" (layer "F.Cu") (at 3 5) (property "Reference" "R1") ${pad(1, -0.5)} ${pad(2, 0.5)} (model "\${KIPRJMOD}/lib/r.wrl" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))))
      (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")))`,
  );
}

test("cad clone: a cloned board's rule set and its models are never written through a link", (t) => {
  const s = setUp();
  try {
    board(s.ws);
    // rules/ a link to a folder outside
    folderLink(s.out(), s.at('rules'));
    s.cad.refused(refusal('rules'), 'clone', 'b.kicad_pcb', 'b', '--licence', 'MIT');
    assert.deepEqual(s.outside(), {}, 'nothing written outside the workspace');
    fs.unlinkSync(s.at('rules'));
    // models/ a link to a folder outside: not even the models are written there
    folderLink(s.out(), s.at('models'));
    s.cad.refused(refusal('models'), 'clone', 'b.kicad_pcb', 'b', '--licence', 'MIT');
    assert.deepEqual(s.outside(), {}, 'nothing written outside the workspace');
    assert.equal(fs.existsSync(s.at('rules', 'b.json')), false, 'nor the rule set, inside');
    fs.unlinkSync(s.at('models'));
    // the rule set's file a link to a file not there yet
    if (!fileLink(s.out('b.json'), s.at('rules', 'b.json'))) return t.skip(NO_FILE_LINKS);
    s.cad.refused(refusal('rules/b.json'), 'clone', 'b.kicad_pcb', 'b', '--licence', 'MIT');
    assert.deepEqual(s.outside(), {}, 'nothing made outside');
    fs.unlinkSync(s.at('rules', 'b.json'));
    // a model's file a link to a file of the user's
    precious(s, s.at('models', 'source', 'r.json'));
    s.cad.refused(refusal('models/source/r.json'), 'clone', 'b.kicad_pcb', 'b', '--licence', 'MIT');
    assert.deepEqual(s.outside(), { 'precious.txt': 'PRECIOUS' }, 'the file the link leads to is unchanged');
    fs.unlinkSync(s.at('models', 'source', 'r.json'));
    // with nothing linked, made as before
    assert.match(s.cad('clone', 'b.kicad_pcb', 'b', '--licence', 'MIT'), /3D models: 1 as meshes/);
    assert.ok(fs.lstatSync(s.at('rules', 'b.json')).isFile());
    assert.ok(fs.lstatSync(s.at('models', 'source', 'r.json')).isFile());
  } finally {
    s.done();
  }
});

// A binary STL of a 20 mm cube, for cad measure
function cube(file) {
  const v = (x, y, z) => [x * 20, y * 20, z * 20];
  const quads = [
    [v(0, 0, 0), v(0, 1, 0), v(1, 1, 0), v(1, 0, 0)],
    [v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)],
    [v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)],
    [v(0, 1, 0), v(0, 1, 1), v(1, 1, 1), v(1, 1, 0)],
    [v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0)],
    [v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)],
  ];
  const tris = quads.flatMap(([a, b, c, d]) => [
    [a, b, c],
    [a, c, d],
  ]);
  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) =>
    t.forEach((p, k) => p.forEach((c, a) => buf.writeFloatLE(c, 84 + i * 50 + 12 + k * 12 + a * 4))),
  );
  fs.writeFileSync(file, buf);
}
// A DXF of a 20 mm square section, in mm, for cad measure --profile
function square(file) {
  const corners = [
    [-10, -10],
    [10, -10],
    [10, 10],
    [-10, 10],
  ];
  const lines = corners.flatMap(([x, y], i) => {
    const [x2, y2] = corners[(i + 1) % 4];
    return ['0', 'LINE', '8', '0', '10', x, '20', y, '11', x2, '21', y2].map(String);
  });
  const text = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC'];
  text.push('0', 'SECTION', '2', 'ENTITIES', ...lines, '0', 'ENDSEC', '0', 'EOF');
  fs.writeFileSync(file, text.join('\r\n') + '\r\n');
}

test('cad measure: a measured rule set, and a profile with its outline, are never written through a link', (t) => {
  const s = setUp();
  try {
    cube(s.at('cube.stl'));
    square(s.at('section.dxf'));
    const measure = ['measure', 'cube.stl', '--no-pictures', '--rules', 'tray', '--source', 'a page'],
      profile = ['measure', 'section.dxf', '--profile', 'profile-sq', '--no-pictures'];
    // rules/ a link to a folder outside
    folderLink(s.out(), s.at('rules'));
    s.cad.refused(refusal('rules'), ...measure);
    s.cad.refused(refusal('rules'), ...profile);
    assert.deepEqual(s.outside(), {}, 'nothing written outside the workspace');
    fs.unlinkSync(s.at('rules'));
    // rules/outlines a link to a folder outside: neither the outline nor the profile's set written
    folderLink(s.out(), s.at('rules', 'outlines'));
    s.cad.refused(refusal('rules/outlines'), ...profile);
    assert.deepEqual(s.outside(), {}, 'nothing written outside the workspace');
    assert.equal(fs.existsSync(s.at('rules', 'profile-sq.json')), false, 'nor the profile, inside');
    fs.unlinkSync(s.at('rules', 'outlines'));
    // the rule set's file a link to a file not there yet
    if (!fileLink(s.out('tray.json'), s.at('rules', 'tray.json'))) return t.skip(NO_FILE_LINKS);
    s.cad.refused(refusal('rules/tray.json'), ...measure);
    fileLink(s.out('profile.json'), s.at('rules', 'profile-sq.json'));
    s.cad.refused(refusal('rules/profile-sq.json'), ...profile);
    assert.deepEqual(s.outside(), {}, 'nothing made outside');
    assert.equal(fs.existsSync(s.at('rules', 'outlines', 'profile-sq.json')), false, 'nor the outline, inside');
    // with --force over a link to a file of the user's
    fs.unlinkSync(s.at('rules', 'tray.json'));
    precious(s, s.at('rules', 'tray.json'));
    s.cad.refused(refusal('rules/tray.json'), ...measure, '--force');
    assert.equal(fs.readFileSync(s.out('precious.txt'), 'utf8'), 'PRECIOUS', 'the file the link leads to is unchanged');
    remove(s.at('rules'));
    // with nothing linked, made as before
    s.cad(...measure);
    s.cad(...profile);
    assert.equal(JSON.parse(fs.readFileSync(s.at('rules', 'tray.json'), 'utf8')).rules.size_x.value, 20);
    assert.ok(fs.lstatSync(s.at('rules', 'outlines', 'profile-sq.json')).isFile());
  } finally {
    s.done();
  }
});

test('cad measured: a figure is never written into a rule set through a link (lib/measured.mjs ruleFile and its writes)', (t) => {
  const s = setUp();
  try {
    // rules/ a link to a folder outside: the kit's set is not copied there
    folderLink(s.out(), s.at('rules'));
    s.cad.refused(refusal('rules'), 'measured', 'x1c.press=0.08');
    assert.deepEqual(s.outside(), {}, 'nothing written outside the workspace');
    fs.unlinkSync(s.at('rules'));
    // rules/x1c.json a link to a file not there yet (fs.existsSync said no, and the kit's set was copied through it)
    if (!fileLink(s.out('x1c.json'), s.at('rules', 'x1c.json'))) return t.skip(NO_FILE_LINKS);
    s.cad.refused(refusal('rules/x1c.json'), 'measured', 'x1c.press=0.08');
    assert.deepEqual(s.outside(), {}, 'nothing made outside');
    assert.equal(fs.existsSync(s.at('rules', 'measured.jsonl')), false, 'and nothing in the ledger');
    fs.unlinkSync(s.at('rules', 'x1c.json'));
    // with nothing linked, written as before
    s.cad('measured', 'x1c.press=0.08');
    const rule = JSON.parse(fs.readFileSync(s.at('rules', 'x1c.json'), 'utf8')).rules.press;
    assert.equal(rule.value, 0.08);
    assert.equal(rule.kind, 'measured');
    // a hard link to it from outside: the next figure is refused, the file left as it was
    const was = fs.readFileSync(s.at('rules', 'x1c.json'), 'utf8');
    fs.linkSync(s.at('rules', 'x1c.json'), s.out('x1c.json'));
    s.cad.refused(refusal('rules/x1c.json'), 'measured', 'x1c.press=0.09');
    assert.equal(fs.readFileSync(s.out('x1c.json'), 'utf8'), was);
  } finally {
    s.done();
  }
});

test('cad coupons: the coupons project is never copied through a link', () => {
  const s = setUp();
  try {
    // projects/ a link to a folder outside
    folderLink(s.out(), s.at('projects'));
    s.cad.refused(refusal('projects'), 'coupons');
    assert.deepEqual(s.outside(), {}, 'nothing written outside the workspace');
    fs.unlinkSync(s.at('projects'));
    // projects/coupons a link to a folder outside that is not there yet
    folderLink(s.out('coupons'), s.at('projects', 'coupons'));
    s.cad.refused(refusal('projects/coupons'), 'coupons');
    assert.deepEqual(s.outside(), {}, 'nothing written outside the workspace');
    assert.equal(fs.existsSync(s.out('coupons')), false, 'nor a folder made there');
    fs.unlinkSync(s.at('projects', 'coupons'));
    // with nothing linked, copied as before
    s.cad('coupons');
    assert.ok(fs.lstatSync(s.at('projects', 'coupons', 'objects', 'fixings-coupon.js')).isFile());
    assert.ok(fs.lstatSync(s.at('projects', 'coupons', 'MEASURE.md')).isFile());
  } finally {
    s.done();
  }
});

test('cad rules draw: a drawing in the workspace is never written through a link', (t) => {
  const s = setUp();
  try {
    fs.mkdirSync(s.at('.preview', 'rules'), { recursive: true }); // (where it draws, issue #528)
    if (!fileLink(s.out('nema17.svg'), s.at('.preview', 'rules', 'nema17.svg'))) return t.skip(NO_FILE_LINKS);
    s.cad.refused(/nema17\.svg is a link/, 'rules', 'draw', 'nema17');
    assert.deepEqual(s.outside(), {}, 'nothing made outside');
    fs.unlinkSync(s.at('.preview', 'rules', 'nema17.svg'));
    s.cad('rules', 'draw', 'nema17');
    assert.match(fs.readFileSync(s.at('.preview', 'rules', 'nema17.svg'), 'utf8'), /^<svg/);
  } finally {
    s.done();
  }
});

test('cad agents refuses a hard-linked AGENTS.md (insideWorkspace now stands on notOwn), and names it', () => {
  const s = setUp();
  try {
    fs.writeFileSync(s.out('notes.md'), 'my own notes\n');
    fs.linkSync(s.out('notes.md'), s.at('AGENTS.md'));
    s.cad.refused(/AGENTS\.md is a link to somewhere else/, 'agents', '--force');
    assert.equal(
      fs.readFileSync(s.out('notes.md'), 'utf8'),
      'my own notes\n',
      'the file of the hard link is unchanged',
    );
    assert.equal(fs.existsSync(s.at('CLAUDE.md')), false, 'nor CLAUDE.md');
  } finally {
    s.done();
  }
});

test('own-files.mjs: design files are written whole, never through a link, and a refused link names itself', async () => {
  const ws = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-ownfiles-')));
  const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-outside-')));
  const was = process.cwd();
  try {
    process.chdir(ws); // (the workspace is the folder cad runs in)
    const own = await import(new URL('./lib/own-files.mjs', CAD).href);
    const { insideWorkspace } = await import(new URL('./lib/rules.mjs', CAD).href);
    const at = (...p) => path.join(ws, 'projects', ...p);
    own.writeDesign(at('p', 'objects', 'a.json'), '{}');
    assert.equal(fs.readFileSync(at('p', 'objects', 'a.json'), 'utf8'), '{}');
    own.copyDesignFolder(path.join(ws, 'projects', 'p'), at('q'));
    assert.equal(fs.readFileSync(at('q', 'objects', 'a.json'), 'utf8'), '{}');
    own.removeDesign(at('q', 'objects', 'a.json'));
    assert.deepEqual(fs.readdirSync(at('q', 'objects')), []);
    assert.equal(insideWorkspace(at('p', 'objects', 'a.json')), at('p', 'objects', 'a.json'));
    // a link on the way: refused, code design.link, naming it; nothing written, copied or removed
    folderLink(outside, at('r'));
    fs.writeFileSync(path.join(outside, 'keep.json'), 'KEEP');
    for (const go of [
      () => own.writeDesign(at('r', 'x.json'), 'x'),
      () => own.checkDesign(at('r', 'x.json')),
      () => own.copyDesignFolder(path.join(ws, 'projects', 'p'), at('r', 'p')),
      () => own.removeDesign(at('r', 'keep.json')),
    ])
      assert.throws(
        go,
        (e) => e.code === 'design.link' && e.file === at('r') && /projects.r is a link/.test(e.message),
      );
    assert.throws(() => insideWorkspace(at('r', 'x.json')), /projects.r is a link to somewhere else/);
    // a hard link: refused by both
    fs.linkSync(path.join(outside, 'keep.json'), at('p', 'hard.json'));
    assert.throws(
      () => own.writeDesign(at('p', 'hard.json'), 'x'),
      (e) => e.code === 'design.link',
    );
    assert.throws(() => insideWorkspace(at('p', 'hard.json')), /projects.p.hard\.json is a link to somewhere else/);
    assert.deepEqual(fs.readdirSync(outside), ['keep.json']);
    assert.equal(fs.readFileSync(path.join(outside, 'keep.json'), 'utf8'), 'KEEP');
    // a design file is never outside the workspace
    assert.throws(
      () => own.writeDesign(path.join(outside, 'y.json'), 'y'),
      (e) => e.code === 'design.link',
    );
    assert.deepEqual(fs.readdirSync(outside), ['keep.json']);
  } finally {
    process.chdir(was);
    remove(ws);
    remove(outside);
  }
});

// The attack round on #707: a design file rewritten in place (cad set, cad add and the other edits, cad fasten, cad frame
// --expand and --write, cad release) was read through readOwnText, which refuses a link out of the workspace but not a
// file with a second name elsewhere (a hard link), and then written with a plain write, which wrote through that second
// name: a file of the user's outside the workspace was overwritten. Each is now written by writeDesign, so refused.
test('a design file edited in place is never written through a second name elsewhere (a hard link)', () => {
  const s = setUp();
  try {
    s.cad('new', 'home/thing');
    s.cad('new', 'home/pair', '--assembly');
    const linkOut = (rel) => {
      const f = s.at(...rel.split('/'));
      fs.copyFileSync(f, s.out(path.basename(f)));
      fs.rmSync(f);
      fs.linkSync(s.out(path.basename(f)), f);
      return () => {
        fs.rmSync(f);
        fs.copyFileSync(s.out(path.basename(f)), f);
      };
    };
    // cad set on an object
    let put = linkOut('projects/home/objects/thing.json');
    let before = s.outside();
    s.cad.refused(refusal('projects/home/objects/thing.json'), 'set', 'home/thing', 'width=55');
    assert.deepEqual(s.outside(), before, 'the file outside as it was');
    put();
    assert.match(s.cad('set', 'home/thing', 'width=55'), /set width/, 'a plain file is set as before');
    // an edit of an assembly (cad add)
    put = linkOut('projects/home/assemblies/pair.json');
    before = s.outside();
    s.cad.refused(
      refusal('projects/home/assemblies/pair.json'),
      'add',
      'item',
      'home/pair',
      '--id',
      'a',
      '--object',
      'thing',
    );
    assert.deepEqual(s.outside(), before, 'the file outside as it was');
    put();
    // an edit of a project (cad set on its project.json, through a new object: the project's list of objects)
    put = linkOut('projects/home/project.json');
    before = s.outside();
    s.cad.refused(refusal('projects/home/project.json'), 'new', 'home/other');
    assert.deepEqual(s.outside(), before, 'the file outside as it was');
    put();
  } finally {
    s.done();
  }
});

// The sweep, kept: every plain write, append, copy, rename or removal in lib/ and bin/ outside own-files.mjs and
// cache-file.mjs (the guarded writers) is one of these (matched by the start of its call, with the line after it), each with why it is not routed through the guard. A new one
// fails here: write it with own-files.mjs (writeDesign, writeOutput) or add it below with its reason.
const PLAIN_WRITES = {
  'lib/host-node.mjs': [
    [
      'fs.mkdirSync(path.dirname(f)',
      "host.writeText: the node host's plain write, used only for a workspace in memory",
    ],
    ['fs.writeFileSync(f, text)', 'the same'],
    ['remove: (f) => fs.rmSync(f', "host.remove: the cache's own files, held to ownCacheFile by its callers"],
    ['fs.mkdirSync(path.dirname(to)', 'a design run in a temporary folder of its own, outside the workspace'],
    ['fs.writeFileSync(to, text)', 'the same'],
    ["fs.writeFileSync(path.join(tmp, 'package.json')", 'the same'],
    ["fs.unlinkSync(path.join(tmp, 'node_modules'))", 'the same'],
    ['fs.rmSync(tmp,', 'the same'],
  ],
  'lib/design.mjs': [
    [
      `fs.${'rmdirSync'}(dir)`, // (joined, so the check that no test removes a folder does not take this for one)
      "a design's own folder of kept stages, once the cache's files in it are removed (it only removes an empty folder, never through a link)",
    ],
  ],
  'lib/workspace.mjs': [
    ['fs.mkdirSync(path.dirname(TRUSTED())', "the user's own list of trusted workspaces, outside any workspace"],
    ['fs.writeFileSync(TRUSTED()', 'the same'],
  ],
  'lib/preview.mjs': [['fs.rmSync(profile,', "Chrome's temporary profile, outside the workspace"]],
  'lib/rules.mjs': [['else host.writeText(own,', 'a workspace in memory, which has no links']],
  'lib/measured.mjs': [
    ['fs.appendFileSync( insideWorkspace(ledgerFile(project))', 'the measurement ledger, held to insideWorkspace'],
    [
      'fs.writeFileSync( insideWorkspace(ledgerFile(project))',
      'the ledger with a slip struck, held to insideWorkspace',
    ],
  ],
  // (the command's body, moved out of the command's own script in bin/ so that cad --version and cad help load none of it: issue #515)
  'lib/cad-command.mjs': [
    ['fs.appendFileSync(insideWorkspace(printsFile(d))', 'the prints log, appended after insideWorkspace'],
  ],
};

test('every plain write in lib/ and bin/ is a guarded one or listed, with its reason (the sweep of #707)', () => {
  const cadDir = fileURLToPath(CAD),
    WRITE =
      /\b(?:fs|fsp|host)\.(?:writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream|writeText|rmSync|rm|unlinkSync|unlink|rmdirSync|mkdirSync|mkdir|renameSync|rename|copyFileSync|copyFile|cpSync|cp)\(/;
  const found = [];
  for (const d of ['lib', 'bin'])
    for (const f of fs.readdirSync(path.join(cadDir, d), { recursive: true }).map(String)) {
      const name = `${d}/${f.split(path.sep).join('/')}`;
      if (!name.endsWith('.mjs') || name === 'lib/own-files.mjs' || name === 'lib/cache-file.mjs') continue;
      const lines = fs.readFileSync(path.join(cadDir, d, f), 'utf8').split('\n');
      lines.forEach((line, i) => {
        const own = line.trim(),
          code = `${own} ${(lines[i + 1] || '').trim()}`; // (with the next line: a call laid over two)
        if (own.startsWith('//') || own.startsWith('*') || !WRITE.test(own)) return;
        if (!(PLAIN_WRITES[name] || []).some(([start]) => code.includes(start)))
          found.push(`${name}:${i + 1}: ${code}`);
      });
    }
  assert.deepEqual(found, [], 'a plain write not routed through own-files.mjs nor listed in PLAIN_WRITES');
});
