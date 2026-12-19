// Text that hardly compresses (letters and digits picked by a seeded generator, the same each time), in a rules sheet:
// rows of two cells of 1,000 characters, so a link of it is about as long as the characters in it
import { tet } from './_model.mjs';
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const noisy = (rows) => {
  let seed = 7;
  const cell = () => {
    let s = '';
    for (let i = 0; i < 1000; i++) s += LETTERS[(seed = (seed * 16807) % 2147483647) % 64];
    return s;
  };
  return { model: { ...tet('noise'), sheet: Array.from({ length: rows }, () => [cell(), cell()]) } };
};
