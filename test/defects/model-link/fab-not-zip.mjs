// A board's "fab zip" that is a program's first bytes, not a zip: it was offered under "Download for JLCPCB"
import { tet } from './_model.mjs';
export default {
  model: { ...tet('board'), fab: [{ name: 'board-fab.zip', zip: Buffer.from('MZ not a zip').toString('base64') }] },
};
