// A part whose 3D model is not there, or may not be read (cad hands it as null), is drawn without it: the board still
// builds (issue #1002, where a check of the meshes stopped the whole board)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partModels, solids } from '@rulecad/pcb';

const board = { type: 'pcb_board', center: { x: 0, y: 0 }, width: 20, height: 10 };
const part = (mesh) => ({
  type: 'cad_component',
  position: { x: 0, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0 },
  layer: 'top',
  rulecad_model: { mesh, x: 0, y: 0, rotation: 0, layer: 'top' },
});
const TRIANGLE = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 1, 0],
];

test('a mesh that could not be read leaves its part out, and the others are drawn', () => {
  const json = [board, part('models/there.json'), part('models/gone.json')];
  const meshes = { 'models/there.json': [TRIANGLE], 'models/gone.json': null };
  assert.equal(partModels(json, { thickness: 1.6, meshes }).length, 1);
  assert.ok(solids(json, { thickness: 1.6, models: meshes }).components);
  const none = solids([board, part('models/gone.json')], { thickness: 1.6, models: { 'models/gone.json': null } });
  assert.ok(none.board.polygons.length > 0);
  assert.equal(none.components, undefined);
});

test('a mesh that is no list of triangles is still refused by its file', () => {
  assert.throws(() => solids([board], { thickness: 1.6, models: { 'models/a.json': 'x' } }), {
    code: 'pcb.input',
    field: 'o.models.models/a.json',
    got: 'x',
  });
});
