// A PLA plate 100 x 10 x 4 mm, held along its whole root and pushed across its tip with `force` newtons, analysed in
// cad check with no min_safety. Beam theory puts its peak at about 1.5 MPa a newton at the root, against PLA's 35 MPa
// across its layers.
export function plate(force) {
  return {
    ref: 'opt/bar',
    files: {
      'projects/opt/project.json': { name: 'opt', material: 'PLA', objects: ['bar'] },
      'projects/opt/problems/beam.json': {
        title: 'Plate',
        material: 'pla',
        thickness: 4,
        cell: 1,
        volume: 0.9,
        space: { at: [50, 0], size: [100, 10] },
        supports: [{ at: [0, 0], size: [1, 12] }],
        loads: [{ at: [100, 0], size: [2, 12], force: [0, -force], case: 'down' }],
      },
      'projects/opt/objects/bar.json': {
        name: 'bar',
        title: 'Bar',
        version: '0.1.0',
        variables: {
          long: { value: 100, unit: 'mm', rule: 'Length' },
          deep: { value: 10, unit: 'mm', rule: 'Depth' },
          thick: { value: 4, unit: 'mm', rule: 'Thickness' },
        },
        analysis: [{ problem: 'beam' }],
      },
      'projects/opt/objects/bar.js':
        "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.long, v.deep, v.thick], center: [v.long / 2, 0, v.thick / 2] }) }\n",
    },
  };
}
