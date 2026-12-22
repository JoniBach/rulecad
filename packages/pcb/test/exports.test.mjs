// pcb's code is in modules by concern (issue #488): parts, the keyboard, KiCad footprints and boards, clones,
// placement, 3D models, board shapes, the checks and the files, and circuit.mjs's builder over the routing, repair,
// planes and schematic modules. The split moved code and changed no name: what a design or a test imports from
// @rulecad/pcb (and from circuit.mjs and kicad.mjs, which tests import by path) is the same set as before it.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const MAIN = [
  'BOARD_CHECKS',
  'addPins',
  'arrange',
  'boardContext',
  'bounds',
  'checks',
  'clearLabels',
  'clone',
  'do35',
  'fabFiles',
  'footprint',
  'fromKicad',
  'fromKicadPcb',
  'fromLayout',
  'grid',
  'header',
  'holes',
  'hybridSwitch',
  'inside',
  'jstph',
  'keyGrid',
  'keyboard',
  'kicadFiles',
  'laneOrder',
  'learnPlacement',
  'light',
  'mount',
  'mountHole',
  'moveGroup',
  'mx',
  'outlineBox',
  'outputs',
  'padsOnBoard',
  'part',
  'partModels',
  'parts',
  'pico',
  'picoGpio',
  'picoPin',
  'pinHeaders',
  'placementChecks',
  'planesReady',
  'png',
  'qwiic',
  'render',
  'routeStore',
  'sameCircuit',
  'schematicPng',
  'shape',
  'solids',
  'sourceEdgeGap',
  'stepBounds',
  'stripModel',
  'viaHoleGaps',
  'views',
  'withFootprint',
  'wrlMesh',
  'xiao',
];
const CIRCUIT = [
  'ROUTER',
  'arrowPath',
  'bounds',
  'circuitJson',
  'finishTracks',
  'gapRepair',
  'holeSize',
  'layerChanges',
  'leastDrill',
  'loadRouter',
  'neckDown',
  'outlineBox',
  'planesReady',
  'repairLimits',
  'routeInput',
  'routeStore',
  'slideClear',
  'smoothRouted',
  'smtBounds',
  'stubChains',
  'viaHoleGaps',
  'viaHoleRepair',
];
const KICAD = [
  'drillMismatches',
  'kicadCli',
  'kicadDrc',
  'kicadFab',
  'kicadNets',
  'kicadProject',
  'mirrorBackText',
  'needsKicadFab',
  'patchKicadPcb',
  'unmirroredBackText',
];
const names = async (spec) => Object.keys(await import(spec)).sort();

test("@rulecad/pcb's main entry exports the same names as before the split into modules", async () => {
  assert.deepEqual(await names('@rulecad/pcb'), MAIN);
});

test('circuit.mjs and kicad.mjs, imported by path in the tests, export the same names as before', async () => {
  assert.deepEqual(await names('../circuit.mjs'), CIRCUIT);
  assert.deepEqual(await names('../kicad.mjs'), KICAD);
});

test('a name exported from both the main entry and circuit.mjs is one function, not a copy', async () => {
  const main = await import('@rulecad/pcb'),
    circuit = await import('../circuit.mjs');
  for (const n of MAIN.filter((x) => CIRCUIT.includes(x))) assert.equal(main[n], circuit[n], n);
});
