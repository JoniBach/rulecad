// Issue #484: the package's entry passed on everything core.mjs exports (`export * from './core.mjs'`), so helpers the
// flexures are built from (the beam profile, a wave spring's or a spiral's centre line, the material and strain-verdict
// checks) were reachable from `@rulecad/flexures` and became names a design could rely on. The entry now lists its
// names, and this test holds them to the list below: a name added or taken away is a deliberate change to the list.
// Every name a README, another package, an example or a template uses is public; the rest of core.mjs is internal.
// need, the input check, moved to the @rulecad/flexures/inputs subpath (#491).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as entry from '@rulecad/flexures';
import * as core from '../core.mjs';

// What the entry exports, A to Z. To make a name public, add it to flexures.mjs and here; to take one away, say so
// in a change note (a design that used it stops working).
const PUBLIC = [
  'angleStop',
  'balancedCellModel',
  'balancedStrip',
  'balancedStripModel',
  'beamModel',
  'beamSystem',
  'bistable',
  'bistableModel',
  'bridgeAmplifier',
  'bridgeAmplifierModel',
  'buckledSwitch',
  'buckledSwitchModel',
  'butterflyBeams',
  'butterflyPivot',
  'butterflyPivotModel',
  'cartwheel',
  'cartwheelModel',
  'combine',
  'compoundGuide',
  'compoundGuideModel',
  'coneFourBar',
  'coneFourBarFindings',
  'coneFourBarModel',
  'constantForce',
  'constantForceCrank',
  'constantForceModel',
  'contactLeaf',
  'contactLeafModel',
  'curve',
  'curveClearance',
  'curveLines',
  'curveModel',
  'curvePath',
  'curveSolver',
  'curvedCellModel',
  'curvedLeaf',
  'curvedLeafModel',
  'elastica',
  'ellipticalHinge',
  'ellipticalHingeModel',
  'energyOf',
  'equilibrium',
  'filletHinge',
  'filletHingeModel',
  'fixedGuided',
  'fixedGuidedModel',
  'fixedLoads',
  'flexureMaterial',
  'foldCheck',
  'foldSheet',
  'foldSheetModel',
  'foldedGuide',
  'foldedGuideModel',
  'forceGauge',
  'forceGaugeModel',
  'fourBar',
  'fourBarModel',
  'gripperJaws',
  'gripperJawsModel',
  'hyperbolicHinge',
  'hyperbolicHingeModel',
  'kirigamiFindings',
  'kreslingModel',
  'kreslingTube',
  'kreslingTubeModel',
  'lamina',
  'laminaCache',
  'latticeBlock',
  'latticeBlockModel',
  'latticeCell',
  'latticeFindings',
  'leaf',
  'leafFlexed',
  'leafModel',
  'letArray',
  'letArrayModel',
  'letJoint',
  'letJointModel',
  'leverAmplifier',
  'leverAmplifierModel',
  'livingHinge',
  'livingHingeModel',
  'meander',
  'miura',
  'miuraModel',
  'models',
  'neckFE',
  'neckHingeModel',
  'notchHinge',
  'notchHingeModel',
  'parallelGuide',
  'parallelGuideModel',
  'parallelogram',
  'parallelogramModel',
  'pinJoint',
  'pinJointCheck',
  'pinnedLeaf',
  'pinnedLeafModel',
  'pivotPair',
  'pivotPairModel',
  'place',
  'ports',
  'printable',
  'printerOf',
  'ratchetModel',
  'ratchetPawl',
  'ratchetWheel',
  'report',
  'rhombusAmplifier',
  'rhombusAmplifierModel',
  'rollingJoint',
  'rollingJointModel',
  'rotatingSquares',
  'rotatingSquaresModel',
  'said',
  'serpentine',
  'serpentineModel',
  'shapeCurve',
  'shapeOf',
  'shapedBeamModel',
  'size',
  'sliderCrank',
  'sliderCrankModel',
  'slipClutch',
  'slipClutchModel',
  'snapCurve',
  'snapHook',
  'snapHookModel',
  'snapPin',
  'snapPinModel',
  'snapSocket',
  'spiralSpring',
  'spiralSpringModel',
  'splitToothGear',
  'splitToothGearModel',
  'splitTube',
  'splitTubeModel',
  'tensuralBistable',
  'tensuralBistableModel',
  'tiltedBistable',
  'tiltedBistableModel',
  'tiltedTristable',
  'tiltedTristableModel',
  'travelStop',
  'tubeFourBar',
  'tubeFourBarFindings',
  'tubeFourBarModel',
  'tweezers',
  'tweezersModel',
  'waterbomb',
  'waterbombModel',
  'waveSpring',
  'waveSpringModel',
  'xyStage',
  'xyStageModel',
  'xyThetaStage',
  'xyThetaStageModel',
  'youngBistable',
  'youngBistableModel',
];

// core.mjs's helpers the flexures are built from, which the entry keeps to itself (FRICTION_MOST and frictionWarning:
// the most friction a print has and the warning past it, shared with the slip clutch in elements.mjs, #808)
const INTERNAL = [
  'FRICTION_MOST',
  'STRAIN_CAP',
  'beamProfile',
  'frictionWarning',
  'materialOf',
  'spiralPath',
  'strainVerdict',
  'waveSpringPath',
];

// core.mjs's names given by a subpath and not by the entry: need, the input check for a model of your own, is on
// @rulecad/flexures/inputs (#491), as a helper rather than a flexure
const SUBPATH_ONLY = ['need'];

test('the entry exports exactly the stated list of names', () => {
  const names = Object.keys(entry).sort(),
    added = names.filter((n) => !PUBLIC.includes(n)),
    gone = PUBLIC.filter((n) => !names.includes(n));
  assert.deepEqual(added, [], `exported but not on the list: ${added.join(', ')}`);
  assert.deepEqual(gone, [], `on the list but not exported: ${gone.join(', ')}`);
  assert.deepEqual(PUBLIC, [...PUBLIC].sort(), 'the list is kept A to Z');
});

test("core.mjs's internal helpers are not reachable from the entry", () => {
  for (const n of [...INTERNAL, ...SUBPATH_ONLY]) {
    assert.ok(n in core, `${n} is still core.mjs's own`);
    assert.ok(!(n in entry), `${n} is reachable from @rulecad/flexures`);
  }
});

test('every name core.mjs exports is either public or listed as internal', () => {
  // a new export in core.mjs must be sorted on purpose, not left out of the entry by accident
  const unsorted = Object.keys(core).filter(
    (n) => !PUBLIC.includes(n) && !INTERNAL.includes(n) && !SUBPATH_ONLY.includes(n),
  );
  assert.deepEqual(unsorted, [], `core.mjs exports names neither public nor internal: ${unsorted.join(', ')}`);
});

test('every public name is a function, apart from the models and size maps', () => {
  for (const n of PUBLIC)
    assert.equal(
      typeof entry[n],
      ['models', 'size'].includes(n) ? 'object' : 'function',
      `${n} is a ${typeof entry[n]}`,
    );
});
