// A field spelt as the table spells an optional one, 'title?': not one of a link's fields, so a link made today must
// not carry it (it used to pass unread: the table's own spelling was taken for a field it has)
import { tet } from './_model.mjs';
export default { model: { ...tet('cap'), 'title?': 'x'.repeat(5000) } };
