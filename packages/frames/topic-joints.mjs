// @ts-check
// @rulecad/frames/joints: what holds beams together, by topic (issue #491). Joins between beams by kind (the
// operations on both, the screws, a stiffness for the solver), the printed fittings for them (a corner bracket, gusset
// and splice plates, sized by finite elements), the bought fittings a join can choose in their place, and the slot nuts
// and carriers the screws go into. The same functions @rulecad/frames gives: this is a shorter list to find them in.
export {
  JOINS,
  JOIN_STIFFNESS,
  JOIN_PLAY,
  JOIN_SCALE,
  JOIN_TAP,
  joinTapDepth,
  JOIN_SET,
  joinRuleSet,
  joinStiffness,
  joinModel,
  boughtStiffness,
} from './join.mjs';
export {
  FITTINGS,
  FITTING_DEFAULTS,
  bracketModel,
  bracket,
  plateModel,
  plate,
  fittingFE,
  fittingCode,
} from './fitting.mjs';
export { BOUGHT_KINDS, boughtFittings, boughtFittingModel, boughtFitting, printedCost } from './bought.mjs';
export {
  slotNutModel,
  nutFit,
  slotNut,
  nutFor,
  carrierModel,
  carrier,
  CARRIER_DEFAULTS,
  NUT_KINDS,
} from './slotnut.mjs';
