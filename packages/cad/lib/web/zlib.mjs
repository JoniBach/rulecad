// Packing and unpacking in a browser, where '#zlib' leads (package.json "imports"; Node's own node:zlib everywhere
// else). The core packs an optimised part's densities and reads a model packed in a zip file, at once, in the middle of
// other work; a browser packs only later (CompressionStream), so here each is refused (lib/web/needs-node.mjs).
import { needsNode } from './needs-node.mjs';
export const deflateRawSync = () => {
  throw needsNode('packing an optimised shape');
};
export const inflateRawSync = () => {
  throw needsNode('unpacking a packed file');
};
export default { deflateRawSync, inflateRawSync };
