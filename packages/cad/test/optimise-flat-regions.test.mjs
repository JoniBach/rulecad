// cad optimise with a flat (2D) problem's load given as a polygon (issue #649): topopt once stopped with "Cannot read
// properties of undefined (reading '0')", as it looked for the load's centre point; a cylinder lying across the plate is
// refused by name rather than reported as off the material. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';

test('a flat problem with a polygon load: cad optimise finishes, and a cylinder lying along x is refused by name', () => {
  const { ws, cad, done } = workspace();
  try {
    const project = path.join(ws, 'projects', 'plate');
    fs.mkdirSync(path.join(project, 'problems'), { recursive: true });
    fs.writeFileSync(path.join(project, 'project.json'), JSON.stringify({ name: 'plate', objects: [] }));
    const bracket = {
      title: 'A bracket pushed on a pad',
      uses: ['x1c'],
      material: 'pla',
      thickness: 4,
      cell: 1,
      volume: 0.4,
      filter: 1.5,
      steps: 20,
      variables: { pad: { value: 3, unit: 'mm', rule: "the pad's width" } },
      space: { at: [15, 5], size: [30, 10] },
      supports: [{ at: [0.5, 5], size: [1, 10] }],
      loads: [
        {
          points: [
            [27, 3],
            ['27 + pad', 3],
            ['27 + pad', 7],
            [27, 7],
          ],
          force: [0, -10],
        },
      ],
    };
    fs.writeFileSync(path.join(project, 'problems', 'pad.json'), JSON.stringify(bracket));
    const out = cad('optimise', 'plate/pad');
    assert.match(out, /30 × 10 cells of 1 mm/);
    assert.match(out, /% of the space filled/);
    fs.writeFileSync(
      path.join(project, 'problems', 'across.json'),
      JSON.stringify({ ...bracket, supports: [{ at: [0, 5, 2], r: 1, length: 10, axis: 'x' }] }),
    );
    cad.refused(
      /a support at 0, 5, 2 is a cylinder along x, which a flat \(2D\) problem cannot meet/,
      'optimise',
      'plate/across',
    );
  } finally {
    done();
  }
});
