// KiCad files from elsewhere are read whole into memory, so each reader stops at a size first: a board, a footprint, a
// VRML model or a STEP file over 64 MB of text is refused by name, the limit said, before it is parsed.
// (Hardening 10.23: cad clone downloads boards and their models from other people's repositories.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromKicad, fromKicadPcb, wrlMesh, stepBounds } from '@rulecad/pcb';

const MB = 1024 * 1024;

test('KiCad text past 64 MB is refused, naming what it is and the limit', () => {
  const huge = ' '.repeat(64 * MB + 1);
  assert.throws(
    () => fromKicadPcb('(kicad_pcb' + huge),
    /the KiCad board is more than 64 MB of text, the most @rulecad\/pcb reads/,
  );
  assert.throws(() => fromKicad('(footprint' + huge), /fromKicad: the KiCad footprint is more than 64 MB of text/);
  assert.throws(() => wrlMesh(huge), /the VRML model is more than 64 MB of text, the most @rulecad\/pcb reads/);
  assert.throws(() => stepBounds(huge), /the STEP model is more than 64 MB of text, the most @rulecad\/pcb reads/);
  // at the limit, read as before
  const at = ' '.repeat(64 * MB - 40);
  assert.deepEqual(wrlMesh(at), []);
  assert.equal(stepBounds(at), null);
});
