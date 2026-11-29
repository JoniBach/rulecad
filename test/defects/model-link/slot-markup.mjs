// A part whose filament slot is markup: written as it was, it put a metadata element of its own into the 3MF's settings
import { tet } from './_model.mjs';
export default {
  model: { ...tet('cap'), parts: [['key.cap', 'part', 'cap', 0, 4, '2"/><metadata key="evil" value="1']] },
};
