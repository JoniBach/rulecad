// The same board with a real fab zip: Gerbers, a drill file, the parts list and placement
import { zip } from '@rulecad/model-link';
import { tet } from './_model.mjs';
const files = [
  ['board.GTL', 'G04 top copper*'],
  ['board.GBL', 'G04 bottom copper*'],
  ['board.GKO', 'G04 outline*'],
  ['board-PTH.DRL', 'M48'],
  ['board-bom.csv', 'Comment'],
  ['board-cpl.csv', 'Designator'],
];
export default async () => ({
  model: { ...tet('board'), fab: [{ name: 'board-fab.zip', zip: Buffer.from(await zip(files)).toString('base64') }] },
});
