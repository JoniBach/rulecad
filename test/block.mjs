// A closed block as triangles, about 4·n² of them: a bumpy top on an n by n grid over size mm square, a flat bottom and
// four walls. A large test mesh without a CAD library (box.mjs is the small one).
export function block(n, { size = 100, h = 8, amp = 3 } = {}) {
  const tris = [],
    s = size / n,
    top = (i, j) => [i * s, j * s, h + amp * Math.sin((i / n) * 6.28 * 2) * Math.cos((j / n) * 6.28 * 2)],
    bot = (i, j) => [i * s, j * s, 0];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const [a, b, c, d] = [top(i, j), top(i + 1, j), top(i + 1, j + 1), top(i, j + 1)];
      const [A, B, C, D] = [bot(i, j), bot(i + 1, j), bot(i + 1, j + 1), bot(i, j + 1)];
      tris.push([a, b, c], [a, c, d], [A, C, B], [A, D, C]);
    }
  for (let k = 0; k < n; k++)
    tris.push(
      [bot(k, 0), bot(k + 1, 0), top(k + 1, 0)],
      [bot(k, 0), top(k + 1, 0), top(k, 0)],
      [bot(k + 1, n), bot(k, n), top(k, n)],
      [bot(k + 1, n), top(k, n), top(k + 1, n)],
      [bot(0, k + 1), bot(0, k), top(0, k)],
      [bot(0, k + 1), top(0, k), top(0, k + 1)],
      [bot(n, k), bot(n, k + 1), top(n, k + 1)],
      [bot(n, k), top(n, k + 1), top(n, k)],
    );
  return tris;
}
