// Acute-corner fill copper keeps the board's clearance from other nets (issue #412): it used to be laid with no
// clearance check at all, so a fill could touch a pad of another net and still be reported as filled.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishCircuit, distance } from '@rulecad/smooth';

const wire = (x, y, w = 0.15) => ({ route_type: 'wire', x, y, width: w, layer: 'top' });

// One track of net A with a 60° bend at (8, 5), and a small pad of net B outside both arms, near where the fill goes
const board = (px, py) => [
  { type: 'pcb_board', center: { x: 0, y: 0 }, width: 40, height: 40, min_trace_to_pad_edge_clearance: 0.05 },
  {
    type: 'pcb_smtpad',
    pcb_smtpad_id: 'pa',
    pcb_port_id: 'portA',
    shape: 'rect',
    x: 5,
    y: 5,
    width: 0.5,
    height: 0.5,
    layer: 'top',
  },
  { type: 'pcb_port', pcb_port_id: 'portA', source_port_id: 'spA' },
  {
    type: 'pcb_smtpad',
    pcb_smtpad_id: 'pb',
    pcb_port_id: 'portB',
    shape: 'circle',
    x: px,
    y: py,
    radius: 0.02,
    layer: 'top',
  },
  { type: 'pcb_port', pcb_port_id: 'portB', source_port_id: 'spB' },
  { type: 'source_trace', source_trace_id: 'stA', connected_source_port_ids: ['spA'] },
  { type: 'source_trace', source_trace_id: 'stB', connected_source_port_ids: ['spB'] },
  {
    type: 'pcb_trace',
    pcb_trace_id: 't0',
    source_trace_id: 'stA',
    route: [wire(5, 5), wire(8, 5), wire(8 - 3 * 0.5, 5 + 3 * 0.866)],
  },
];

test("a fill beside another net's pad keeps the clearance, or is left undone and said", () => {
  // The arms' copper is 0.062 mm from pad B (clearance 0.05); a fill across the corner would come within 0.007 mm
  const pad = { circle: { x: 7.72, y: 5.17, r: 0.02 } };
  const { json, fills, left } = finishCircuit(board(7.72, 5.17));
  for (const f of json.filter((e) => e.rulecad_fill)) {
    const gap = distance(f.route[0], f.route[1], pad) - f.route[0].width / 2;
    assert.ok(gap >= 0.05 - 1e-9, `fill copper ${gap.toFixed(3)} mm from pad B, under the 0.05 mm clearance`);
  }
  assert.equal(fills.length, 0);
  assert.equal(left.filter((l) => l.kind === 'acute').length, 1, 'the corner it could not fill is listed');
});

test('a fill beside arms already under clearance is not laid closer still', () => {
  // The arms' copper is 0.018 mm from pad B: the fill used to overlap it (-0.075 mm)
  const { fills, left } = finishCircuit(board(7.8, 5.12));
  assert.equal(fills.length, 0);
  assert.equal(left.filter((l) => l.kind === 'acute').length, 1);
});

test('with the other pad out of the way, the corner is still filled', () => {
  const { fills, left } = finishCircuit(board(12, 12));
  assert.equal(fills.length, 1);
  assert.equal(left.filter((l) => l.kind === 'acute').length, 0);
});
