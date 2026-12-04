// KiCad text from elsewhere that is within the 64 MB limit but made to cost far more than its size: a model whose one
// face is fanned into millions of triangles, a board of millions of empty lists, and text the readers' patterns read
// again from every place in it (so a file of the size that is read took days). Each is refused with its limit said, or
// read in one pass, and sound text reads as it did.
// (Hardening 10.23: cad clone reads boards and their models from other people's repositories.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromKicad, fromKicadPcb, wrlMesh, stepBounds } from '@rulecad/pcb';

const BS = String.fromCharCode(92); // a backslash
const shape = (index, points = '0 0 0,1 0 0,0 1 0') =>
  `Shape { geometry IndexedFaceSet { coordIndex [${index}] coord Coordinate { point [${points}] } } }`;
// a face of this many corners, which is fanned into two fewer triangles: two characters of text a triangle
const face = (corners) => `${'0,1,'.repeat(corners / 2)}-1`;
// what f answers, if it does within ms (the readers before took minutes on these)
const within = (ms, what, f) => {
  const t0 = performance.now();
  let answer;
  try {
    answer = { read: f() };
  } catch (e) {
    answer = { refused: e.message };
  }
  const took = performance.now() - t0;
  assert.ok(took < ms, `${what}: read in one pass (it took ${Math.round(took)} ms)`);
  return answer;
};

test('a VRML model that unfolds into more triangles or points than are read is refused, the limit said', () => {
  assert.equal(wrlMesh(shape(face(1000))).length, 998, 'a face of a thousand corners is fanned as before');
  // 4 MB of text, which was 2 million triangles and most of a gigabyte once read (12 MB filled the memory)
  assert.throws(
    () => wrlMesh(shape(face(2_000_004))),
    /^Error: the VRML model has more than 2,000,000 triangles in one face, the most @rulecad\/pcb reads$/,
  );
  // the same with a limit of the caller's, so that the test stays small: at the limit it reads, one more is refused
  const few = { triangles: 1000 };
  assert.equal(wrlMesh(shape(face(1002)), 2.54, few).length, 1000);
  assert.throws(
    () => wrlMesh(shape(face(1004)), 2.54, few),
    /the VRML model has more than 1,000 triangles in one face/,
  );
  const faces = (n) => Array.from({ length: n }, () => face(102)).join(','); // a hundred triangles each
  assert.equal(wrlMesh(shape(faces(10)), 2.54, few).length, 1000);
  assert.throws(
    () => wrlMesh(shape(`${faces(10)},0,1,2,-1`), 2.54, few),
    /the VRML model has more than 1,000 triangles, the most @rulecad\/pcb reads/,
  );
  // (counted over the whole model, not shape by shape)
  assert.throws(
    () => wrlMesh(shape(faces(6)) + shape(faces(5)), 2.54, few),
    /the VRML model has more than 1,000 triangles, the most/,
  );
  // three points a triangle are the most a shape is read to hold
  const points = (n) => '0 0 0,'.repeat(n - 3) + '0 0 0,1 0 0,0 1 0';
  assert.equal(wrlMesh(shape('0,1,2,-1', points(3000)), 2.54, few).length, 1);
  assert.throws(
    () => wrlMesh(shape('0,1,2,-1', points(3001)), 2.54, few),
    /the VRML model has more than 3,000 points in one shape, the most @rulecad\/pcb reads/,
  );
});

test('a KiCad board of more bracketed lists than are read is refused, the limit said', () => {
  // 4 MB of text: every list is some 200 bytes once read, so 20 MB of "(a)" filled the memory
  assert.throws(
    () => fromKicadPcb(`(kicad_pcb${'('.repeat(4_000_000)}`),
    /^Error: the KiCad file has more than 4,000,000 bracketed lists, the most @rulecad\/pcb reads$/,
  );
});

test('text made to be read again from every place in it is read once', () => {
  // (each of these took the readers before 20 s to 45 s, and four times as long for every doubling)
  assert.deepEqual(
    within(5000, 'a model of "coordIndex[" never closed', () => wrlMesh('coordIndex['.repeat(50_000))),
    { read: [] },
  );
  assert.deepEqual(
    within(5000, 'a model of faces with no points', () => wrlMesh('coordIndex[]'.repeat(100_000))),
    { read: [] },
  );
  assert.match(
    within(5000, 'a board of quotes never closed', () => fromKicadPcb(`(kicad_pcb ${(BS + '"').repeat(80_000)})`))
      .refused,
    /no footprints in this board/,
  );
  const foot = (body) => `(footprint "x" (layer "F.Cu")\n${body})`;
  assert.deepEqual(
    within(5000, 'a footprint of pads with no layers', () =>
      fromKicad(foot('(pad "1" smd rect (at 0 0) (size 1 1))\n'.repeat(30_000))),
    ),
    { refused: 'fromKicad: the footprint has no pads' },
  );
  const pad = '(pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu"))';
  assert.deepEqual(
    within(5000, 'a footprint of blank lines', () => fromKicad(foot(pad + '\n'.repeat(80_000)))),
    { read: { pads: [{ pin: '1', smd: true, x: 0, y: 0, w: 1, h: 1 }], courtyard: null } },
  );
  assert.deepEqual(
    within(5000, 'a STEP model of points never closed', () => stepBounds("CARTESIAN_POINT('',(".repeat(200_000))),
    { read: null },
  );
});

test('a footprint whose courtyard has hundreds of thousands of corners is measured, not a stack overflow', () => {
  const corners = '(xy -3 -2) (xy 3 -2) (xy 3 2) (xy -3 2) '.repeat(100_000);
  const got = fromKicad(
    `(footprint "x" (layer "F.Cu")\n  (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu"))\n` +
      `  (fp_poly (pts ${corners}) (layer "F.CrtYd"))\n)`,
  );
  assert.deepEqual(got.courtyard, { w: 6, h: 4 });
});

test('sound and odd KiCad text reads as it did before the readers were rewritten', () => {
  // a model: the first list of corners goes with the first list of points after it, and what is between is passed over
  const two = `coordIndex [0,1,2,-1] coordIndex [0,2,1,-1] point [0 0 0,1 0 0,0 1 0] coordIndex [0,1,2,-1,`;
  assert.deepEqual(wrlMesh(two, 1), [
    [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ],
  ]);
  // (a corner that names no point, or is no whole number, is left out of its face; a face never closed is dropped)
  assert.deepEqual(wrlMesh(shape('0,1,7,x,1.5,2,-1,0,1,2'), 1).length, 1);
  // (a point is three numbers between two commas: two, four, none or three words that are no numbers are passed over)
  assert.deepEqual(wrlMesh(shape('0,1,2,-1', '0 0 0 0,0 0 0,1 0,\n 1\t0  0 ,,x y z,0 1 0'), 1), [
    [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ],
  ]);
  // a footprint: an element starts on a line of its own, so a courtyard line written after a pad on the pad's line is
  // part of the pad's element and is not measured, as before
  const pad = '(pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu"))';
  const line = (x) => `(fp_line (start -${x} -1) (end ${x} 1) (layer "F.CrtYd") (width 0.05))`;
  assert.deepEqual(fromKicad(`(footprint "x"\n${pad}\n \t\n  ${line(2)}\n${line(3)} ${line(9)})`).courtyard, {
    w: 18,
    h: 2,
  });
  assert.equal(fromKicad(`(footprint "x"\n${pad} ${line(2)})`).courtyard, null);
  // a board: a quoted name keeps its brackets, its line ends and its escaped quotes; a quote never closed is passed over
  const part = (ref, x, net) =>
    `(footprint "R" (layer "F.Cu") (at ${x} 5) (property "Reference" "${ref}") ` +
    `(pad "1" smd rect (at -0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 1 "${net}")) ` +
    `(pad "2" smd rect (at 0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 2 "B")))`;
  const board = (net, tail = '') =>
    `(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))\n` +
    `${part('R1', 1, net)}\n${part('R2', 4, net)}\n(gr_rect (start 0 0) (end 40 10) (layer "Edge.Cuts"))${tail})`;
  const odd = `a (b) ${BS}"c${BS}"\nd${BS}${BS}`;
  assert.deepEqual(Object.keys(fromKicadPcb(board(odd)).nets).sort(), ['B', 'a (b) "c"\nd' + BS]);
  assert.deepEqual(fromKicadPcb(board('A', ' "never closed')).nets, fromKicadPcb(board('A', ' never closed')).nets);
});
