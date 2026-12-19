// test/install-weight.mjs, which test/fresh-install.sh runs on a fresh install of @rulecad/pcb (issue #456), finds what
// it is there to find: tscircuit, React by another way than the one named, a git dependency, an install script, and an
// install over its limits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weigh, LIMITS } from './install-weight.mjs';

const npm = (name, version = '1.0.0', more = {}) => ({
  version,
  resolved: `https://registry.npmjs.org/${name}/-/${name.split('/').pop()}-${version}.tgz`,
  ...more,
});
// A project with pcb installed from its tarball, and pcb's dependencies as given
const project = (pcbDeps, packages) => ({
  packages: {
    '': { dependencies: { '@rulecad/pcb': 'file:rulecad-pcb.tgz' } },
    'node_modules/@rulecad/pcb': { version: '0.12.0', resolved: 'file:rulecad-pcb.tgz', dependencies: pcbDeps },
    ...packages,
  },
});

test('an install of only what pcb needs, from npm, passes', () => {
  const lock = project(
    { 'circuit-json': '0.0.534' },
    {
      'node_modules/circuit-json': npm('circuit-json', '0.0.534', { dependencies: { zod: '3' } }),
      'node_modules/zod': npm('zod', '3.25.76'),
    },
  );
  assert.deepEqual(weigh(lock), { packages: 3, problems: [] });
});

test('tscircuit, or its core, is refused wherever it is', () => {
  const lock = project(
    { 'circuit-json-to-gerber': '0.0.113' },
    {
      'node_modules/circuit-json-to-gerber': npm('circuit-json-to-gerber', '0.0.113', {
        peerDependencies: { tscircuit: '*' },
      }),
      'node_modules/tscircuit': npm('tscircuit', '0.0.3031'),
      'node_modules/tscircuit/node_modules/@tscircuit/core': npm('@tscircuit/core', '0.0.2213'),
    },
  );
  const { problems } = weigh(lock);
  assert.ok(
    problems.some((p) => p.startsWith('tscircuit is installed')),
    problems.join('\n'),
  );
  assert.ok(
    problems.some((p) => p.startsWith('@tscircuit/core is installed')),
    problems.join('\n'),
  );
});

test('React is refused, but by way of graphics-debug (which the design checks import), where it is named', () => {
  const graphics = {
    'node_modules/graphics-debug': npm('graphics-debug', '0.0.99', { dependencies: { 'react-router-dom': '^6' } }),
    'node_modules/react-router-dom': npm('react-router-dom', '6.30.6', {
      peerDependencies: { react: '>=16.8', 'react-dom': '>=16.8' },
    }),
    'node_modules/react': npm('react', '19.3.1'),
    'node_modules/react-dom': npm('react-dom', '19.3.1', { peerDependencies: { react: '^19' } }),
  };
  assert.deepEqual(weigh(project({ 'graphics-debug': '^0.0.99' }, graphics)).problems, []);
  // the same React, reached also from another package: refused, naming the way
  const other = {
    ...graphics,
    'node_modules/some-viewer': npm('some-viewer', '1.0.0', { dependencies: { react: '^19' } }),
  };
  assert.deepEqual(weigh(project({ 'graphics-debug': '^0.0.99', 'some-viewer': '1' }, other)).problems, [
    'react is installed by way of some-viewer: React, which pcb never loads',
  ]);
  // a copy nested under another package is found there, as Node finds it
  const nested = {
    'node_modules/a': npm('a', '1.0.0', { dependencies: { react: '^18' } }),
    'node_modules/a/node_modules/react': npm('react', '18.3.1'),
  };
  assert.deepEqual(weigh(project({ a: '1' }, nested)).problems, [
    'react is installed by way of a: React, which pcb never loads',
  ]);
});

test('a package from git or a web address, or one that runs a script as it installs, is refused', () => {
  const lock = project(
    { x: '1' },
    {
      'node_modules/x': npm('x'),
      'node_modules/linter': {
        version: '0.0.1',
        resolved: 'git+ssh://git@github.com/tscircuit/pcb-trace-linter.git#4c035f9',
      },
      'node_modules/@tscircuit/jscad': {
        version: '0.0.3',
        resolved: 'https://jscdn.tscircuit.com/@tscircuit/jscad/0.0.3.tgz',
      },
      'node_modules/sharp': npm('sharp', '0.32.6', { hasInstallScript: true }),
    },
  );
  const { problems } = weigh(lock);
  assert.ok(
    problems.some((p) => p.startsWith('linter comes from git+ssh')),
    problems.join('\n'),
  );
  assert.ok(
    problems.some((p) => p.startsWith('@tscircuit/jscad comes from https://jscdn')),
    problems.join('\n'),
  );
  assert.ok(problems.includes('sharp runs a script as it installs'), problems.join('\n'));
});

test('more packages or more megabytes than the limits are refused; packages not on disk are not counted', () => {
  const many = Object.fromEntries(
    Array.from({ length: LIMITS.packages }, (_, i) => [`node_modules/p${i}`, npm(`p${i}`)]),
  );
  const { packages, problems } = weigh(project({}, many), { bytes: (LIMITS.megabytes + 1) * 1e6 });
  assert.equal(packages, LIMITS.packages + 1);
  assert.deepEqual(problems, [
    `${LIMITS.packages + 1} packages are installed, more than the ${LIMITS.packages} allowed`,
    `the install is ${LIMITS.megabytes + 1} MB, more than the ${LIMITS.megabytes} MB allowed`,
  ]);
  assert.equal(weigh(project({}, many), { present: (at) => !at.endsWith('p0') }).problems.length, 0);
});

test('tscircuit, React and graphics-debug are known by their own names, not by the folder an alias puts them in', () => {
  // ("r": "npm:react@19" installs React in node_modules/r; npm's lock records its own name beside it)
  const lock = project(
    { r: 'npm:react@19', t: 'npm:tscircuit@*', 'graphics-debug': 'npm:some-viewer@1' },
    {
      'node_modules/r': { name: 'react', ...npm('react', '19.3.1') },
      'node_modules/t': { name: 'tscircuit', ...npm('tscircuit', '0.0.3031') },
      'node_modules/graphics-debug': {
        name: 'some-viewer',
        ...npm('some-viewer', '1.0.0', { dependencies: { d: '1' } }),
      },
      'node_modules/d': { name: 'react-dom', ...npm('react-dom', '19.3.1') },
    },
  );
  assert.deepEqual(weigh(lock).problems, [
    "tscircuit is installed (node_modules/t): tscircuit's framework, which pcb never loads",
    'react is installed by way of @rulecad/pcb: React, which pcb never loads',
    'react-dom is installed by way of some-viewer: React, which pcb never loads',
  ]);
});
