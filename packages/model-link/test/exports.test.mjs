// @rulecad/model-link's names, as the package gives them: model-link.mjs gathers the package's modules (the link's
// format, the checks, motion, the file writers, Bambu Studio's 3MF, the zip), and these are what it gave when it was
// one file. A name lost or added in moving code between the modules fails here. mul, inv and turn are on
// @rulecad/model-link/matrix since #491 and stay here for one release, the same functions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as link from '@rulecad/model-link';

const NAMES = [
  'DOFS',
  'FIELDS',
  'JOINTS',
  'LIMITS',
  'VERSION',
  'bambu3mf',
  'check',
  'compactSteps',
  'decode',
  'encode',
  'expand',
  'fabName',
  'fastenerText',
  'filename',
  'frame',
  'frameMatrix',
  'fromGist',
  'fromParts',
  'fromSTL',
  'fromShapes',
  'fromTriangles',
  'inv',
  'jointMatrix',
  'jointType',
  'jointValues',
  'mendMesh',
  'mesh',
  'mul',
  'parseHash',
  'partsOf',
  'pathLength',
  'placeItems',
  'posesOf',
  'stl',
  'stlFile',
  'thingOf',
  'threemf',
  'triangles',
  'turn',
  'zip',
];

test("the package's names are the ones it has always given", () => {
  assert.deepEqual(Object.keys(link).sort(), NAMES);
});

test('each name is what it was: functions are functions, tables are tables', () => {
  const values = ['DOFS', 'FIELDS', 'JOINTS', 'LIMITS', 'VERSION'];
  for (const name of NAMES)
    assert.equal(
      typeof link[name],
      values.includes(name) ? (name === 'VERSION' ? 'number' : 'object') : 'function',
      name,
    );
});
