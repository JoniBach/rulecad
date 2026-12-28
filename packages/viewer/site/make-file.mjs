// A print file made off the page's thread: each part is mended for a slicer as it is written (mesh() in model-link),
// which takes seconds on a large model (about 10 s at 320,000 triangles before the mend was made quicker), and the
// page should show 'Making STL…', turn and answer meanwhile. In: { model, kind: 'stl' or '3mf', keep (a Set of the
// parts' places, or nothing for every printed part) }. Out: { bytes } (a Uint8Array, handed over), or { error } in
// plain words, with size: true where the failure is one of size, which fewer parts would cure: the things picked are
// more than one bed takes (the 3MF's layout marks that refusal tooMany), or the file is more than the browser could
// hold (a RangeError: an array or a buffer too big). The page adds "tick fewer parts" for those and for no others.
import { stl, threemf } from './model-link/model-link.mjs';

onmessage = async ({ data: { model, kind, keep } }) => {
  try {
    // (a 3MF lays the parts picked out on the bed, and refuses, in words, a set that can't fit one)
    const bytes = kind === '3mf' ? await threemf(model, keep) : stl(model, keep);
    postMessage({ bytes }, [bytes.buffer]);
  } catch (e) {
    postMessage({ error: e?.message ?? String(e), size: !!e?.tooMany || e instanceof RangeError });
  }
};
