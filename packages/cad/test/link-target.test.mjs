// cad link's two paths (issue #522): a long link is refused past what a browser can open (about 2,000,000 characters),
// while a short link's Gist, which holds the data instead, keeps the 400,000-triangle limit of a link's model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkTo } from '../lib/links.mjs';

// A model inside every limit of a link's data whose token is over 2,000,000 characters: corners and triangles picked
// at random, so it hardly compresses (a seeded generator, so the test is the same each time)
const noisy = () => {
  let seed = 12345;
  const r = (n) => (seed = (seed * 16807) % 2147483647) % n;
  const corners = 190000,
    p = Array.from({ length: 3 * corners }, () => r(90000)),
    t = [];
  for (let i = 0; i < 390000; i++) {
    const a = r(corners);
    let b = (a + 1 + r(corners - 2)) % corners;
    if (b === (a + corners - 1) % corners) b = (a + 2) % corners;
    t.push(a, b, (a + corners - 1) % corners);
  }
  return { title: 'noise', q: 0.01, p, t };
};

test('a link too long for a browser is refused for the address and made for a Gist', async () => {
  const m = noisy();
  await assert.rejects(linkTo(m), /^Error: no link: this model's link would be [\d,]+ characters.*cad link --short/s);
  await assert.rejects(linkTo(m, { target: 'address' }), /longer than a browser can open/);
  const url = await linkTo(m, { target: 'gist' });
  assert.ok(url.split('#m=')[1].length > 2e6);
  // a workspace with no shorten target is told how to set one up: cad link --short alone makes the same long link
  await assert.rejects(linkTo(m, { shortenable: false }), (e) => {
    assert.match(e.message, /longer than a browser can open/);
    assert.match(e.message, /add "shorten": "gist" to "targets" in cad\.config\.json/);
    return true;
  });
  await assert.rejects(linkTo(m), (e) => !/cad\.config\.json/.test(e.message));
});

test("a Gist's link still refuses a model over 400,000 triangles", async () => {
  const over = { q: 1, p: [0, 0, 0, 1, 0, 0, 0, 1, 0], t: Array.from({ length: 3 * 400001 }, (_, i) => i % 3) };
  await assert.rejects(
    linkTo(over, { target: 'gist' }),
    /no link: model too big for a link: more than 400000 triangles/,
  );
});
