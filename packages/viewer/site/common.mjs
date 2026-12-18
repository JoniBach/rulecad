// What the model page's modules share: the page's elements by id, its status line, a new element, a file saved, and
// where a point of the model is drawn.
export const $ = (id) => document.getElementById(id);
export const DRAWER = '(max-width: 760px), (pointer: coarse) and (max-width: 1100px)'; // the same query as the drawer's CSS
export const status = (t) => {
  $('status').textContent = t;
};
// A new element: its tag, its class and its text (each if given; the text set as text, never read as markup)
export const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
// A file the page made, saved: a link to its bytes, clicked, and let go a little later
export function saveBlob(bytes, type, name) {
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([bytes], { type })),
    download: name,
  });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
// Where the page draws a point of the model: JSCAD's Z up, centred on mid, as three's Y up. toView(mid) is the function
// that takes [x, y, z] to [x - mid.x, z - mid.y, -y - mid.z]
export const toView =
  (mid) =>
  ([x, y, z]) => [x - mid.x, z - mid.y, -y - mid.z];
