// The table of commands (lib/commands.mjs, issue #497): one row per command drives cad help, the check of each command
// line and which function runs it. Every command has a row with its usage, its help and a run function, and the
// README names it; an option a command does not take is refused by name with a code, where before every option was
// taken by every command and passed over where it meant nothing (cad status home --torque 5 printed the status).
// Most of this reads the table as data, with no process started; the last tests run the command itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CAD, workspace } from './helpers.mjs';
import { COMMANDS, OPTIONS, parse, helpText, commandHelp, dryRunsText } from '../lib/commands.mjs';

const text = (f) => fs.readFileSync(new URL(f, CAD), 'utf8');
const refusal = (args) => {
  try {
    parse(args);
  } catch (e) {
    return e;
  }
  assert.fail(`cad ${args.join(' ')} was taken`);
};

test('every command has one row, with its usage, its help, a run function and a mention in the README', () => {
  const names = COMMANDS.map((r) => r.name);
  assert.equal(new Set(names).size, names.length, 'each row once');
  const readme = text('README.md'),
    bin = text('lib/cad-command.mjs');
  // the run functions: the keys of RUN in the command's own module (loaded for a command that does work)
  const run = bin.slice(bin.indexOf('const RUN = {'), bin.indexOf('\n};', bin.indexOf('const RUN = {')));
  const keys = new Set([...run.matchAll(/^ {2}(?:'([^']+)'|([\w-]+)):/gm)].map((m) => m[1] ?? m[2]));
  for (const r of COMMANDS) {
    assert.equal(typeof r.usage, 'string', `${r.name}: its usage`);
    assert.ok(r.help.includes(`cad ${r.name}`), `${r.name}: its help names it`);
    assert.ok(keys.has(r.name), `${r.name}: a run function in the command's RUN`);
    assert.ok(readme.includes(`cad ${r.name}`), `${r.name}: the README mentions cad ${r.name}`);
    for (const k of r.options) assert.ok(OPTIONS[k], `${r.name}: its option --${k} is in OPTIONS`);
    assert.equal(
      r.options.includes('dry-run'),
      !!r.dryRun,
      `${r.name}: takes --dry-run where its row says it runs dry`,
    );
    assert.equal(new Set(r.options).size, r.options.length, `${r.name}: each option once`);
  }
  assert.deepEqual(
    [...keys].filter((k) => !names.includes(k)),
    [],
    'no run function without a row',
  );
  // every option there is is taken by some command, and every option the command reads is one
  for (const k of Object.keys(OPTIONS))
    assert.ok(
      COMMANDS.some((r) => r.options.includes(k)),
      `--${k} is taken by a command`,
    );
  for (const [, k] of bin.matchAll(/\bopt\('([\w-]+)'\)/g)) assert.ok(OPTIONS[k], `opt('${k}') reads an option`);
});

test('cad help and cad help <command> are made from the table', () => {
  const all = helpText();
  assert.match(all, /^cad: JSCAD designs you can trace/);
  for (const r of COMMANDS) assert.ok(all.includes(r.help), `${r.name}'s help is in cad help`);
  assert.match(all, /An option a command does not take is refused by name/);
  const status = commandHelp('status');
  assert.match(status, /cad status \[project\]/);
  assert.match(status, /takes: --json \(the output as data\)/);
  // a command that answers in words says it refuses --json (issue #505)
  assert.match(commandHelp('animate'), /it answers in words, and refuses --json/);
  assert.match(
    all,
    /--json {2,}the answer as data; every command but cad import-kle, clone, rules draw, animate and help/,
  );
  const rules = commandHelp('rules');
  for (const form of ['check', 'update', 'list', 'find', 'draw', 'draft'])
    assert.match(rules, new RegExp(`usage: cad rules ${form}`), `cad help rules gives rules ${form}`);
  assert.match(commandHelp('optimize'), /usage: cad optimise/, 'an alias finds its row');
  assert.match(commandHelp('frame'), /--dry-run only as frame --expand and frame --size --write/);
  assert.throws(
    () => commandHelp('chekc'),
    (e) => e.code === 'command.unknown' && /did you mean "check"/.test(e.message),
  );
  assert.equal(
    dryRunsText(),
    'the commands that take one are cad new, rules update, set, add, move, remove, release, frame --expand and frame --size --write',
  );
});

test('an option the command does not take is refused by name, with a code; one no command takes, with a guess', () => {
  let e = refusal(['status', 'home', '--torque', '5']);
  assert.equal(e.code, 'option.not-taken');
  assert.match(e.message, /^cad status takes no --torque \(cad add takes it\): it takes --json/);
  e = refusal(['status', 'home', '--torque', '5', '--bump', 'major', '--json']);
  assert.equal(e.code, 'option.not-taken', 'the first stray option named, --json or not');
  e = refusal(['check', 'demo/block', '--jsno']);
  assert.equal(e.code, 'option.unknown');
  assert.match(e.message, /^no option --jsno \(did you mean --json\?\)/);
  e = refusal(['values', 'demo/block', '--sweep']);
  assert.equal(e.code, 'option.not-taken');
  assert.match(e.message, /cad values takes no --sweep \(cad check takes it\): it takes --json, --set/);
  e = refusal(['chekc', 'demo/block']);
  assert.equal(e.code, 'command.unknown');
  assert.match(e.message, /^no command "chekc" \(did you mean "check"\?\)/);
  assert.equal(refusal(['--json']).code, 'command.unknown', 'options with no command');
  // one dash: only -m is written so, and any other is no option, not a word of the command passed over
  e = refusal(['check', 'demo/block', '-x']);
  assert.equal(e.code, 'option.unknown');
  assert.match(e.message, /^no option -x: cad help check lists/);
  assert.match(refusal(['check', 'demo/block', '-json']).message, /^no option -json \(did you mean --json\?\)/);
  assert.equal(refusal(['status', '-m', 'hi']).code, 'option.not-taken', '-m is an option, of release');
  assert.deepEqual(
    parse(['add', 'fit', 'a/b', 'min=-5', '--note', '-x']).pos,
    ['add', 'fit', 'a/b', 'min=-5'],
    'a value may start with a dash',
  );
  e = refusal(['check', 'demo/block', '--set']);
  assert.equal(e.code, 'option.value');
  assert.match(e.message, /--set needs a value after it/);
  // --set on a command that builds an assembly as its file says: the way to try a value, as before
  e = refusal(['kit', 'home/pair', '--set', 'a.width=80']);
  assert.equal(e.code, 'option.not-taken');
  assert.match(
    e.message,
    /cad kit builds home\/pair as its file says and takes no --set: try the value with cad check/,
  );
  // --json is taken where the command answers with data, and refused by name where it answers in words (issue #505;
  // test/json-everywhere.test.mjs runs each)
  for (const r of COMMANDS)
    if (r.options.includes('json'))
      assert.equal(parse([...r.name.split(' '), '--json']).o.json, true, `cad ${r.name} --json`);
    else {
      e = refusal([...r.name.split(' '), '--json']);
      assert.equal(e.code, 'option.not-taken', `cad ${r.name} --json`);
      assert.match(e.message, new RegExp(`cad ${r.name} takes no --json: it answers in words`));
    }
});

test('the command line as before: options before or after the words, -m, and optional values that leave field=value', () => {
  let p = parse(['check', '--json', 'demo/block']);
  assert.equal(p.row.name, 'check');
  assert.deepEqual(p.pos, ['check', 'demo/block']);
  assert.equal(p.o.json, true);
  // -m, and --m, take the message after it, which is no word of the command
  p = parse(['release', 'demo/block', '-m', 'Wider slot', '--dry-run']);
  assert.equal(p.o.m, 'Wider slot');
  assert.equal(p.o['dry-run'], true);
  assert.deepEqual(p.pos, ['release', 'demo/block']);
  // an optional value: given, left out, or followed by a field=value that is a field to set, not its value
  p = parse(['new', 'frame/box', '--assembly', 'title=Box']);
  assert.equal(p.o.assembly, true);
  assert.deepEqual(p.pos, ['new', 'frame/box', 'title=Box']);
  // (nor is a name with a / in it its value: that is what the command is about, issue #541)
  p = parse(['new', '--assembly', 'frame/box']);
  assert.equal(p.o.assembly, true);
  assert.deepEqual(p.pos, ['new', 'frame/box']);
  assert.equal(parse(['check', 'a/b', '--sweep', '--json']).o.sweep, true);
  assert.equal(parse(['check', 'a/b', '--sweep', 'hinge']).o.sweep, 'hinge');
  p = parse(['add', 'fasten', 'a/b', '--nut', '--washer', '--screw', 'M3 cap']);
  assert.equal(p.o.nut, true);
  assert.equal(p.o.washer, true);
  assert.equal(p.o.screw, 'M3 cap');
  assert.equal(parse(['add', 'fasten', 'a/b', '--nut', 'hex']).o.nut, 'hex');
  // a flag takes no value: what follows it is the next word
  p = parse(['set', 'demo/block', '--new', 'lip=3', '--unit', 'mm']);
  assert.deepEqual(p.pos, ['set', 'demo/block', 'lip=3']);
  assert.equal(p.o.new, true);
  assert.equal(p.o.unit, 'mm');
  // the first of an option given twice; --allow-host as often as wanted
  assert.equal(parse(['check', 'a/b', '--pose', 'open', '--pose', 'shut']).o.pose, 'open');
  assert.deepEqual(parse(['optimise', 'a/b', '--watch', '--allow-host', 'x', '--allow-host', 'y']).o['allow-host'], [
    'x',
    'y',
  ]);
  // a form of two words has its own options: rules update takes --dry-run, rules check does not
  assert.equal(parse(['rules', 'update', 'm3', '--dry-run']).row.name, 'rules update');
  assert.equal(refusal(['rules', 'check', '--dry-run']).code, 'option.not-taken');
  assert.equal(parse(['rules', 'demo/block', '--all']).row.name, 'rules');
  assert.equal(parse(['optimize', 'beam/arm']).row.name, 'optimise', 'an alias');
});

test('cad frame takes --dry-run only with --expand, or --size --write', () => {
  assert.equal(parse(['frame', 'a/b', '--expand', '--dry-run']).o['dry-run'], true);
  assert.equal(parse(['frame', 'a/b', '--size', '--write', '--dry-run']).o['dry-run'], true);
  let e = refusal(['frame', 'a/b', '--dry-run']);
  assert.equal(e.code, 'option.not-taken');
  assert.match(e.message, /^cad frame takes no --dry-run, so nothing is run: the commands that take one are/);
  e = refusal(['frame', 'a/b', '--size', '--dry-run']);
  assert.match(e.message, /^cad frame --size takes no --dry-run/);
  assert.match(refusal(['check', 'a/b', '--dry-run']).message, /^cad check takes no --dry-run/);
});

test('the command refuses a stray option, a missing word, a value left out and a misspelt command, each by its code', () => {
  const { cad, done } = workspace();
  try {
    cad('new', 'home/block');
    const out = cad.refused('option.not-taken', 'status', 'home', '--torque', '5', '--json');
    assert.equal(JSON.parse(out).error.code, 'option.not-taken', 'as data with --json');
    cad.refused(/^cad status takes no --torque \(cad add takes it\)/, 'status', 'home', '--torque', '5');
    cad.refused('option.unknown', 'check', 'home/block', '--jsno', '--json');
    cad.refused('option.value', 'check', 'home/block', '--pose', '--json');
    cad.refused('command.unknown', 'chekc', 'home/block', '--json');
    cad.refused('command.usage', 'check', '--json');
    assert.match(cad.refused(/usage: cad check <project>\/<object>/, 'check'), /usage/);
    // help: the whole, one command's (also as --help after it), and the version
    assert.match(cad('help'), /^cad: JSCAD designs/);
    assert.match(cad('help', 'status'), /usage: cad status \[project\]/);
    assert.match(cad('status', '--help'), /usage: cad status \[project\]/);
    assert.match(cad('status', 'home'), /^home\n\s+block\s+unreleased/, 'and the command itself, given what it takes');
  } finally {
    done();
  }
});
