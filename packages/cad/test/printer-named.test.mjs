// printer.<rule> is shown with the printer it stands for (issue #869): cad why, cad rules, the model page's rules sheet
// and cad measured --table name the printer the design's project prints on, and a release of such a design is rebuilt
// for, and names, the printer its project named then. Before, the first three said only "printer".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { decode } from '@rulecad/model-link';
import { sheet } from '../lib/links.mjs';
import { workspace, object, write, testDesign, CAD } from './helpers.mjs';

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
