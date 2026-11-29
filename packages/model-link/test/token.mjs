// A link token packed as encode() packs one, but without its checks: what a crafted or hand-edited link holds. The
// tests use it to hold decode() to refusing what encode() would never write.
import { deflateRawSync } from 'node:zlib';

/** @param {any} model @returns {string} */
export const token = (model) => `1.${deflateRawSync(Buffer.from(JSON.stringify(model))).toString('base64url')}`;
