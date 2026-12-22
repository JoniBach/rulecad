// Compliant mechanisms for printed parts: flexures that move by bending. Each is a JSCAD shape and a model: its
// stiffness, the strain its material sees at a travel (so a rule can say whether it lasts), and the travel a strain
// allows. The models are beam theory and the pseudo-rigid-body model (Howell, Compliant Mechanisms, 2001; Smith,
// Flexures, 2000; Paros and Weisbord 1965 for the notch hinge), good while deflections are a few times the thickness.
//
// Every flexure is drawn flat: its length along x, it bends along y, and its width is its height off the bed (z). A
// flexure printed this way bends within its layers, where the filament's own strength is; one bending across the
// layers pulls them apart. Units: mm, N, MPa.
//
// The package's main module: it only gathers the others, by name. The flexures themselves are in core.mjs, which also
// holds the helpers they are built from; those stay inside the package (STRAIN_CAP, beamProfile, materialOf,
// spiralPath, strainVerdict, waveSpringPath). test/exports.test.mjs holds this list: a name added or taken away here
// is a deliberate change to what designs may use.
export {
  // checks for a model or a print check of your own (the README shows each)
  need,
  said,
  printerOf,
  // the flexures, each a shape and its model
  leaf,
  leafModel,
  fixedGuided,
  fixedGuidedModel,
  shapedBeamModel,
  beamModel, // shapedBeamModel's old name, kept for one release (#490)
  pivotPair,
  pivotPairModel,
  parallelGuide,
  parallelGuideModel,
  serpentine,
  serpentineModel,
  waveSpring,
  waveSpringModel,
  notchHinge,
  notchHingeModel,
  bistable,
  bistableModel,
  livingHinge,
  livingHingeModel,
  elastica,
  leafFlexed,
  compoundGuide,
  compoundGuideModel,
  letJoint,
  letJointModel,
  constantForce,
  constantForceCrank,
  constantForceModel,
  ellipticalHinge,
  ellipticalHingeModel,
  cartwheel,
  cartwheelModel,
  filletHinge,
  filletHingeModel,
  hyperbolicHinge,
  hyperbolicHingeModel,
  spiralSpring,
  spiralSpringModel,
  pinnedLeaf,
  pinnedLeafModel,
  splitTube,
  splitTubeModel,
  xyStage,
  xyStageModel,
  snapHook,
  snapHookModel,
  ratchetWheel,
  ratchetPawl,
  ratchetModel,
  foldedGuide,
  foldedGuideModel,
  pinJoint,
  pinJointCheck,
  snapPin,
  snapSocket,
  snapPinModel,
  travelStop,
  angleStop,
  curvedLeaf,
  curvedLeafModel,
  contactLeaf,
  contactLeafModel,
  parallelogram,
  parallelogramModel,
  tweezers,
  tweezersModel,
  printable,
} from './core.mjs';
export { ports, size, report, models } from './compose.mjs';
export { lamina, flexureMaterial } from './lamina.mjs';
export { laminaCache } from './cache.mjs';
export { beamSystem, equilibrium, energyOf, shapeOf, fixedLoads } from './beams.mjs';
export { place, combine } from './modules.mjs';
export { curve, curvePath, curveLines, curveModel, curveSolver, curveClearance } from './curves.mjs';
export { shapeCurve, meander } from './synth.mjs';
export { gripperJaws, gripperJawsModel } from './gripper.mjs';
export { letArray, letArrayModel, foldSheet, foldSheetModel, foldCheck } from './folding.mjs';
export { miura, miuraModel } from './origami.mjs';
export { fourBar, fourBarModel, sliderCrank, sliderCrankModel } from './linkages.mjs';
export {
  bridgeAmplifier,
  bridgeAmplifierModel,
  rhombusAmplifier,
  rhombusAmplifierModel,
  leverAmplifier,
  leverAmplifierModel,
} from './amplifiers.mjs';
export {
  tiltedBistable,
  tiltedBistableModel,
  buckledSwitch,
  buckledSwitchModel,
  snapCurve,
  tiltedTristable,
  tiltedTristableModel,
} from './bistables.mjs';
export { forceGauge, forceGaugeModel, slipClutch, slipClutchModel } from './elements.mjs';
export { latticeCell, latticeBlock, latticeBlockModel, latticeFindings } from './lattices.mjs';
export { youngBistable, youngBistableModel, tensuralBistable, tensuralBistableModel } from './clicks.mjs';
export { splitToothGear, splitToothGearModel } from './gearteeth.mjs';
export { neckFE, neckHingeModel, rotatingSquares, rotatingSquaresModel, kirigamiFindings } from './kirigami.mjs';
export { curvedCellModel, balancedCellModel } from './cells.mjs';
export { tubeFourBar, tubeFourBarModel, tubeFourBarFindings } from './developable.mjs';
export { kreslingModel } from './origami.mjs';
export { waterbomb, waterbombModel, kreslingTube, kreslingTubeModel } from './origami.mjs';
export { coneFourBar, coneFourBarModel, coneFourBarFindings } from './developable.mjs';
export { balancedStrip, balancedStripModel } from './bistables.mjs';
export {
  butterflyPivot,
  butterflyPivotModel,
  butterflyBeams,
  xyThetaStage,
  xyThetaStageModel,
  rollingJoint,
  rollingJointModel,
} from './stages.mjs';

/**
 * A finding, in the kit's one shape (finding-type.mjs): its level and words, and for programs a code, the numbers
 * behind it and where it is.
 * @typedef {import('./finding-type.mjs').Finding} Finding
 */
/**
 * A finding's level: pass, info (a note, neither a pass nor a fault), warn or fail.
 * @typedef {import('./finding-type.mjs').Level} Level
 */
