// @ts-check
// @rulecad/frames/guides: what moves along a frame, by topic (issue #491). A miniature rail on a slotted face and the
// jig that centres it; a carriage on V-wheels in a V-slot, and a printed slider; two smooth rods in printed holders
// with a carriage, a lead screw's motor plate and an endstop's mount, and how far a rod sags and a screw may spin; a
// belt drive's plates, clamps, idlers and layout. The same functions @rulecad/frames gives: this is a shorter list to
// find them in.
export {
  GUIDE_KINDS,
  GUIDE_DEFAULTS,
  rails,
  railModel,
  rail,
  carriage,
  carriageMargin,
  guideFit,
  railTerms,
  railJigModel,
  railJig,
} from './guide.mjs';
export {
  WHEEL_DEFAULTS,
  wheels,
  trackFit,
  wheelsModel,
  wheelPlate,
  vWheel,
  wheelMargin,
  sliderModel,
  slider,
} from './wheels.mjs';
export {
  ROD_DEFAULTS,
  rodsLayout,
  rodHolderModel,
  rodHolder,
  motorPlateModel,
  motorPlate,
  rodCarriageModel,
  rodCarriage,
  endstopMountModel,
  endstopMount,
  rodMargin,
} from './rods.mjs';
export { SPAN_DEFAULTS, rodSag, screwBuckling, screwWhip } from './rod-spans.mjs';
export {
  BELT_DEFAULTS,
  beltPlateModel,
  beltPlate,
  beltClampModel,
  beltClamp,
  beltIdlerModel,
  beltIdler,
  beltLayout,
  path as beltPath,
  beltRub,
  beltSpans,
} from './belts.mjs';
