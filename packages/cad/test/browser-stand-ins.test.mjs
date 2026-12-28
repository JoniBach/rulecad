// The stand-ins a browser's bundle takes for Node's own modules (lib/web/, package.json "imports", issue #501) give
// Node's answers where they do the work themselves: paths as node:path/posix gives them, and hashes as node:crypto's.
// The rest refuse, in plain words, rather than do the work badly; and the sandbox's stand-in never says a design is
// not sandboxed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { posix } from 'node:path';
import crypto from 'node:crypto';
import * as web from '../lib/web/path.mjs';
import * as hashes from '../lib/web/crypto.mjs';
import * as url from '../lib/web/url.mjs';
import * as sandbox from '../lib/web/no-sandbox.mjs';
import * as zlib from '../lib/web/zlib.mjs';
import fs from '../lib/web/fs.mjs';
import { AsyncLocalStorage } from '../lib/web/async-hooks.mjs';

const PATHS = [
  '',
  '.',
  '..',
  '/',
  '//',
  'a',
  'a/',
  '/a',
  '/a/',
  'a/b',
  '/a/b/',
  'a//b',
  '/a/./b/../c',
  '../a',
  'a/../..',
  '/..',
  '.js',
  'x.js',
  '/p/x.tar.gz',
  'a.',
  '.bashrc',
  '/a/b/.',
  'aaa',
  '/rulecad-memory/projects/p/objects/o.js',
];

test("the browser's paths are Node's POSIX paths", () => {
  for (const a of PATHS) {
    for (const f of ['normalize', 'dirname', 'basename', 'extname', 'isAbsolute'])
      assert.deepEqual(web[f](a), posix[f](a), `${f}(${JSON.stringify(a)})`);
    const { root, dir, base } = posix.parse(a);
    assert.deepEqual(
      { ...web.parse(a), ext: undefined, name: undefined },
      { root, dir, base, ext: undefined, name: undefined },
      `parse(${JSON.stringify(a)})`,
    );
    for (const s of ['.js', 'a', '.gz', a])
      assert.equal(web.basename(a, s), posix.basename(a, s), `basename(${a}, ${s})`);
    for (const b of PATHS) {
      assert.equal(web.join(a, b), posix.join(a, b), `join(${a}, ${b})`);
      assert.equal(web.resolve(a, b), posix.resolve('/', a, b), `resolve(${a}, ${b})`);
      assert.equal(web.relative(`/${a}`, `/${b}`), posix.relative(`/${a}`, `/${b}`), `relative(${a}, ${b})`);
    }
  }
  assert.throws(() => web.join('a', 3), { code: 'ERR_INVALID_ARG_TYPE' });
});

test("the browser's hashes are Node's", () => {
  for (const len of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000, 100000]) {
    const text = 'é'.repeat(len % 7) + 'x'.repeat(len);
    for (const name of ['sha256', 'sha1'])
      assert.equal(
        hashes.createHash(name).update(text.slice(0, 3)).update(text.slice(3)).digest('hex'),
        crypto.createHash(name).update(text).digest('hex'),
        `${name} of ${len}`,
      );
    for (const key of ['k', 'x'.repeat(100)])
      assert.equal(
        hashes.createHmac('sha256', key).update(text).digest('hex'),
        crypto.createHmac('sha256', key).update(text).digest('hex'),
      );
  }
  const key = crypto.randomBytes(32);
  assert.equal(
    hashes.createHmac('sha256', new Uint8Array(key)).update('a').digest().toString('hex'),
    crypto.createHmac('sha256', key).update('a').digest('hex'),
  );
  assert.equal(hashes.randomBytes(6).toString('hex').length, 12);
  assert.ok(hashes.timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2])));
});

test("the browser's file URLs read as Node's", () => {
  for (const p of ['/a/b c/d#e.js', '/rulecad-memory/projects/p/objects/o.js'])
    assert.equal(url.fileURLToPath(url.pathToFileURL(p)), p);
  assert.throws(() => url.fileURLToPath('http://x/a'), { code: 'ERR_INVALID_URL_SCHEME' });
});

test('a browser has no disc: a look finds nothing, a write is refused', () => {
  assert.equal(fs.existsSync('/x'), false);
  assert.throws(() => fs.readFileSync('/x'), { code: 'ENOENT' });
  assert.throws(() => fs.writeFileSync('/x', 'y'), { code: 'EROFS' });
  assert.throws(() => zlib.deflateRawSync(new Uint8Array(1)), { code: 'browser.needs-node' });
});

test("the browser's sandbox stand-in can't sandbox, and never says a design runs outside the sandbox", () => {
  assert.equal(sandbox.canSandbox(), false);
  for (const f of ['sandboxed', 'designLimits', 'linkedDesign', 'projectLinkOut'])
    assert.throws(() => sandbox[f]('x'), { code: 'browser.needs-node' }, f);
});

test("the browser's workspace in scope is held through a call and what it gives back", async () => {
  const s = new AsyncLocalStorage();
  assert.equal(await s.run('a', async () => (await null, s.getStore())), 'a');
  assert.equal(s.getStore(), undefined);
  assert.throws(() =>
    s.run('b', () => {
      throw new Error('x');
    }),
  );
  assert.equal(s.getStore(), undefined);
});
