// @ts-check
// @rulecad/frames/panels: what closes a frame in, by topic (issue #491). Panels cut to a bay and the printed parts that
// hold them (clips, corners, slot covers, edges, gasket strips), and a door's hinges, handle, latch and magnetic catch.
// The same functions @rulecad/frames gives: this is a shorter list to find them in.
export {
  SHEETS,
  PANEL_DEFAULTS,
  panelModel,
  panel,
  panelClipModel,
  panelClip,
  panelCornerModel,
  panelCorner,
  slotCoverModel,
  slotCover,
  panelEdgeModel,
  panelEdge,
  gasketStripModel,
  gasketStrip,
} from './panel.mjs';
export {
  DOOR_DEFAULTS,
  hingeModel,
  hinge,
  handleModel,
  handle,
  latchModel,
  latch,
  magnetCatchModel,
  magnetCatch,
} from './door.mjs';
