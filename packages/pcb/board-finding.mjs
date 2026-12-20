// A board finding in the kit's one shape, and the lengths it gives in words (mm) and in its values (measured).
import { r4 } from './geometry.mjs';

export const mm = (x) => String(Number(x.toFixed(3))); // 0.30000000000000004 reads as 0.3
// A board finding in the kit's one shape (finding-type.mjs): its level, its words, its code (pcb.<what was checked>, the
// same whatever the words say; the README lists them beside each check) and the numbers behind it (values: lengths in
// mm, to the micron)
export const finding = (level, code, text, values = {}) => ({ level, text, code, values });
// A length for values: to the micron, or null where there is none to give (no pad to measure to, a board with no size),
// as JSON can't hold Infinity or NaN
export const measured = (x) => (Number.isFinite(x) ? r4(x) : null);
