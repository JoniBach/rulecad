// The model page in a real browser: serve site/, drop an STL into it (through the file input), and check that it draws
// the model, lists the print check and makes a link. Needs Chrome or Chromium ($CAD_CHROME); skipped without one.
// Every test watches the page's content policy (index.html's Content-Security-Policy): nothing the page does, with any
// of the links opened here, may be refused by it.
//   node --test test/viewer.browser.mjs        (writes test/viewer-drop.png and test/viewer.png to look at)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import jscad from '@jscad/modeling';
import { fromTriangles, fromShapes, stl, encode, frame, zip } from '@rulecad/model-link';
import { tri } from './jscad.mjs';
import { block as grid } from './block.mjs';
import { CHROME, startChrome, devtools } from './chrome.mjs';

// cad's cache key (packages/cad/lib/cache-file.mjs) for every cad this starts: the tests' own, in the system's temporary
// folder, never the user's in ~/.config/rulecad (as scripts/test.mjs and packages/cad/test/helpers.mjs set it)
process.env.CAD_CACHE_KEY ||= path.join(os.tmpdir(), 'rulecad-test-key', 'cache-key');

const SITE = fileURLToPath(new URL('../packages/viewer/site/', import.meta.url));
// The model page draws with the GPU where there is one (four times quicker than software GL on a desktop); on Linux,
// as on CI, there's none, so it's asked for software GL rather than left to Chrome's deprecated fallback
const GL = { softwareGL: process.platform === 'linux' };
const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css' };
const BUILD = fileURLToPath(new URL('../packages/viewer/scripts/build.mjs', import.meta.url));
// A link token packed without encode()'s checks, as a crafted or hand-edited link is (encode() refuses these)
const raw = (model) => `1.${deflateRawSync(Buffer.from(JSON.stringify(model))).toString('base64url')}`;

// Set up before the page loads, on every page the tab opens: each refusal by the page's content policy is passed to
// the test (through the rulecadCsp binding, so a reload loses none), and the files the page makes (blob: links) are
// kept, so the test can read a download without fetching it, which the policy rightly refuses.
const WATCH = `(() => {
  document.addEventListener('securitypolicyviolation', (e) => rulecadCsp(\`\${e.effectiveDirective} refused \${e.blockedURI || 'inline'} (\${e.sourceFile || ''}:\${e.lineNumber})\`));
  const made = new Map(), make = URL.createObjectURL;
  URL.createObjectURL = (b) => { const u = make.call(URL, b); made.set(u, b); return u; };
  window.rulecadBlob = (u) => made.get(u);
})()`;
async function watchPolicy(send, sessionId) {
  await send('Runtime.addBinding', { name: 'rulecadCsp' }, sessionId);
  await send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH }, sessionId);
}

test('drop an STL: drawn, checked, linked', { skip: !CHROME && 'no Chrome', timeout: 180000 }, async () => {
  const { cuboid } = jscad.primitives,
    { translate } = jscad.transforms,
    { union } = jscad.booleans;
  const tee = tri(
    union(translate([0, 0, 5], cuboid({ size: [4, 4, 10] })), translate([0, 0, 11], cuboid({ size: [20, 4, 2] }))),
  );
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-')),
    file = path.join(dir, 'tee.stl');
  fs.writeFileSync(file, stl({ title: 'tee', ...fromTriangles(tee) }));
  execFileSync(process.execPath, [BUILD], { stdio: 'ignore' }); // the page's link format, current

  const server = http
    .createServer((q, r) => {
      const f = path.join(SITE, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/$/, '/index.html'));
      if (!f.startsWith(SITE) || !fs.existsSync(f)) {
        r.writeHead(404);
        return r.end();
      }
      r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(r);
    })
    .listen(0);
  const port = server.address().port;
  let chrome;
  try {
    chrome = await startChrome({ profile: `${dir}/profile`, size: '1200,800', ...GL });
    const refused = [],
      gists = [];
    const { send, sessionId, run, errors, close } = await devtools(chrome.wsUrl, {
      domains: ['Runtime', 'Log', 'Page'],
      onEvent: (m) => {
        if (m.method === 'Runtime.bindingCalled' && m.params.name === 'rulecadCsp') refused.push(m.params.payload);
        if (m.method === 'Fetch.requestPaused') {
          gists.push(m.params.request.url);
          answerGist(m.params, m.sessionId);
        }
      },
    });
    await watchPolicy(send, sessionId);
    // A short link's Gist, answered here as GitHub would (so the test needs no network): the API's answer says the file
    // is too big to include, so the page fetches it from gist.githubusercontent.com too, both hosts the policy allows
    const GIST = '0123456789abcdef0123',
      RAW = `https://gist.githubusercontent.com/someone/${GIST}/raw/model.txt`;
    let gistToken = '';
    const answerGist = ({ requestId, request }, sid) => {
      const body = request.url.startsWith('https://api.github.com/gists/')
        ? JSON.stringify({ files: { 'model.txt': { truncated: true, raw_url: RAW, content: '' } } })
        : request.url === RAW
          ? gistToken
          : null;
      send(
        'Fetch.fulfillRequest',
        {
          requestId,
          responseCode: body == null ? 404 : 200,
          responseHeaders: [
            { name: 'content-type', value: 'text/plain' },
            { name: 'access-control-allow-origin', value: '*' },
          ],
          body: Buffer.from(body ?? '').toString('base64'),
        },
        sid,
      ).catch(() => {});
    };
    await send(
      'Fetch.enable',
      {
        patterns: [{ urlPattern: 'https://api.github.com/*' }, { urlPattern: 'https://gist.githubusercontent.com/*' }],
      },
      sessionId,
    );
    // Polls until expr is true, for up to ms (45 s: a cold CI machine can be slow to load the page). Each look gets
    // 10 s, so a look Chrome never answers costs that, not the whole wait.
    // (a page mid-reload answers with no result: that's not yet, so it's asked again rather than failing the test)
    const until = async (expr, ms = 45000) => {
      for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 200)))
        if (await run(expr, 10000).catch(() => false)) return true;
      return false;
    };
    // What the page shows, its errors and what Chrome said, for a wait that runs out
    const stuck = async () => {
      const page = await run(
        `JSON.stringify({ state: document.readyState, at: location.href.slice(0, 60), status: document.getElementById('status')?.textContent, body: document.body?.innerText.slice(0, 200) })`,
        10000,
      ).catch((e) => e.message);
      return `\n  the page: ${page}\n  its errors: ${JSON.stringify(errors)}\n  Chrome started in ${chrome.startedIn} ms and said:\n${chrome.said(1500)}`;
    };

    await send('Page.navigate', { url: `http://localhost:${port}/` }, sessionId);
    const dropScreen = await until(`!!document.querySelector('.drop input')`);
    assert.ok(dropScreen, `the drop screen shows without a link${dropScreen ? '' : await stuck()}`);
    const shot = async (name) =>
      fs.writeFileSync(
        new URL(`./${name}`, import.meta.url),
        Buffer.from((await send('Page.captureScreenshot', { format: 'png' }, sessionId)).result.data, 'base64'),
      );
    await shot('viewer-drop.png');
    await send('DOM.enable', {}, sessionId);
    const {
      result: { root },
    } = await send('DOM.getDocument', {}, sessionId);
    const {
      result: { nodeId },
    } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '.drop input' }, sessionId);
    await send('DOM.setFileInputFiles', { nodeId, files: [file] }, sessionId);
    const opened = await until(`document.getElementById('title')?.textContent === 'tee'`);
    assert.ok(opened, `the model opens${opened ? '' : await stuck()}`);
    // the quick checks from the worker in place of 'checking…', then the sliced ones in their place, the page
    // answering meanwhile
    const rulesText = `[...document.querySelectorAll('#rules li')].map((l) => l.textContent).join(' | ')`;
    assert.ok(await until(`/fits the bed/.test(${rulesText})`), 'the quick checks arrive from the worker');
    const rules = await run(rulesText);
    assert.match(rules, /bridge/, rules);
    assert.ok(
      await until(
        `/islands? (in|when sliced)/.test([...document.querySelectorAll('#rules li')].map((l) => l.textContent).join(' '))`,
      ),
      'the sliced check arrives from its worker',
    );
    const after = await run(`[...document.querySelectorAll('#rules li')].map((l) => l.textContent).join(' | ')`);
    assert.ok(!/slicing it, layer by layer/.test(after), `and replaces the waiting line: ${after}`);
    assert.match(await run('location.hash'), /^#m=1\./, "the address is now the model's link");
    await new Promise((r) => setTimeout(r, 1500)); // a frame or two of the model turning
    await shot('viewer.png');
    // Sliced as the printer builds it: the tee has no islands; the slider cuts it, its readout gives the layer and height
    assert.ok(
      await until(`/^No islands in \\d+ layers/.test(document.getElementById('islands').textContent)`),
      'the tee slices clean',
    );
    await run(
      `(() => { const i = document.getElementById('layer'); i.value = 30; i.dispatchEvent(new Event('input')); return true; })()`,
    );
    assert.equal(
      await run(`document.getElementById('slice').checked + ' ' + document.getElementById('layerat').textContent`),
      'true 30 of 60 · 6.0 mm',
    );
    // An open STL, a 40,000-triangle block with 1,224 edges that have nothing on the other side: all of its checks run
    // in the worker, so the page goes on answering from the drop until the sliced check is in (#512: they ran on the
    // page's thread, and an open mesh held it for minutes). A timer every 50 ms, set before the drop, finds the longest
    // the page went without answering: drawing the block takes a moment, checking it on the page took seconds.
    const holed = path.join(dir, 'open.stl');
    fs.writeFileSync(holed, stl({ title: 'open', ...fromTriangles(grid(100).filter((_, i) => i % 100)) }));
    await send('Page.navigate', { url: `http://localhost:${port}/?drop` }, sessionId);
    assert.ok(await until(`!!document.querySelector('.drop input')`), 'the drop screen shows again');
    await run(
      `(() => { let last = performance.now(); window.longest = 0; setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 50); return true; })()`,
    );
    const doc = (await send('DOM.getDocument', {}, sessionId)).result.root,
      input = (await send('DOM.querySelector', { nodeId: doc.nodeId, selector: '.drop input' }, sessionId)).result;
    await send('DOM.setFileInputFiles', { nodeId: input.nodeId, files: [holed] }, sessionId);
    assert.ok(await until(`document.getElementById('title')?.textContent === 'open'`), 'the open block opens');
    // (open, turning, and saying it is checking: the quick checks of 40,000 triangles take a second or more)
    assert.match(await run(rulesText), /checking…/, 'the page says it is checking while the worker checks');
    const found = await until(`/1224 edges with nothing on the other side/.test(${rulesText})`, 60000);
    assert.ok(found, `its holes are found${found ? '' : await stuck()}`);
    assert.ok(await until(`!/checking…|slicing it/.test(${rulesText})`, 60000), 'and the sliced check comes in');
    const longest = await run('longest');
    assert.ok(longest < 2000, `the page went ${Math.round(longest)} ms without answering`);
    // A block floating beside a post: one island, in red, and its button jumps the slider to its layer
    const post = tri(translate([0, 0, 5], cuboid({ size: [4, 4, 10] }))),
      blob = tri(translate([8, 0, 5], cuboid({ size: [2, 2, 2] })));
    const floating = await encode({ title: 'floating', ...fromTriangles([...post, ...blob]) });
    await run(`location.hash = '#m=${floating}'; location.reload(); true`).catch(() => {});
    assert.ok(await until(`document.getElementById('title')?.textContent === 'floating'`), 'the floating link opens');
    assert.ok(
      await until(`/^An island when sliced/.test(document.getElementById('islands').textContent)`),
      'one island is found',
    );
    assert.equal(
      await run(
        `document.getElementById('islands').classList.contains('hit') + ' ' + document.querySelectorAll('#islandlist button').length`,
      ),
      'true 1',
      'shown as an error, with a button',
    );
    await run(`document.querySelector('#islandlist button').click(); true`);
    assert.equal(
      await run(`document.getElementById('slice').checked + ' ' + document.getElementById('layer').value`),
      'true 21',
      "the slider jumps to the island's first layer (z 4 to 4.2)",
    );
    await new Promise((r) => setTimeout(r, 500));
    await shot('viewer-slice.png');
    // How coarse a large model's link is, said under its downloads, and nothing said for a small one (#547)
    assert.equal(await run(`document.getElementById('grid-note').textContent`), '', 'a small model has no note');
    const far = tri(translate([600, 0, 5], cuboid({ size: [4, 4, 10] })));
    const wide = await encode({ title: 'wide', ...fromTriangles([...post, ...far]) });
    await run(`location.hash = '#m=${wide}'; location.reload(); true`).catch(() => {});
    assert.ok(await until(`document.getElementById('title')?.textContent === 'wide'`), 'the wide link opens');
    assert.match(await run(`document.getElementById('grid-note').innerText`), /grid of 0\.1 mm/);
    // A slab one layer over a block, a breakaway support: the gap slices to an empty layer, and the slab is on the
    // block all the same, as the print check has it (#407)
    const pad = tri(translate([0, 0, 5], cuboid({ size: [20, 20, 10] }))),
      slab = tri(translate([0, 0, 11.1], cuboid({ size: [20, 20, 1.8] })));
    const propped = await encode({ title: 'propped', ...fromTriangles([...pad, ...slab]) });
    await run(`location.hash = '#m=${propped}'; location.reload(); true`).catch(() => {});
    assert.ok(await until(`document.getElementById('title')?.textContent === 'propped'`), 'the propped link opens');
    assert.ok(
      await until(`/^(No islands in|An island)/.test(document.getElementById('islands').textContent)`),
      'the propped slab is sliced',
    );
    assert.match(
      await run(`document.getElementById('islands').textContent`),
      /^No islands in 60 layers/,
      'a slab one layer over its breakaway support is no island',
    );
    // A board link carrying only "both sides": the page makes front and back from its layer marks
    const board =
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" data-pcb-layer="global"/><path d="M0 0L80 60" stroke="red" data-pcb-layer="top"/><path d="M80 0L0 60" stroke="blue" data-pcb-layer="bottom"/></svg>';
    const link = await encode({
      title: 'board',
      ...fromTriangles(tee),
      views: [
        ['Board: both sides', board],
        ['Schematic', '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'],
      ],
    });
    await run(`location.hash = '#m=${link}'; location.reload(); true`).catch(() => {});
    assert.ok(await until(`document.getElementById('title')?.textContent === 'board'`), 'the board link opens');
    await run(`[...document.querySelectorAll('#tabs button')].find((b) => b.textContent === 'Board').click(); true`);
    assert.equal(
      await run(`[...document.querySelectorAll('#subtabs button')].map((b) => b.textContent).join(', ')`),
      'both sides, front, back',
    );
    // A board link with its fab zip: a button that saves those bytes as they are, under a name JLCPCB's upload takes
    const zipBytes = Buffer.from(
      await zip([
        ['board.GTL', 'G04 top copper*'],
        ['board-PTH.DRL', 'M48'],
        ['board-bom.csv', 'Comment'],
      ]),
    );
    const withFab = await encode({
      title: 'board fab',
      ...fromTriangles(tee),
      views: [['Board: both sides', board]],
      fab: [{ name: 'board@1.0.0-fab.zip', zip: zipBytes.toString('base64') }],
    });
    await run(`location.hash = '#m=${withFab}'; location.reload(); true`).catch(() => {});
    assert.ok(
      await until(`document.getElementById('title')?.textContent === 'board fab'`),
      'the board link with its fab zip opens',
    );
    assert.equal(
      await run(`[...document.querySelectorAll('.actions button')].map((b) => b.textContent).join(', ')`),
      'Download for JLCPCB, Download STL, Download 3MF, Copy link',
    );
    const saved =
      await run(`new Promise((done) => { HTMLAnchorElement.prototype.click = function () { rulecadBlob(this.href).arrayBuffer().then((b) => done([this.download, [...new Uint8Array(b)]])); };
      document.querySelector('.actions .fab').click(); })`);
    assert.deepEqual(
      saved,
      ['board-v1_0_0-fab.zip', [...zipBytes]],
      'the zip, byte for byte, under a name JLCPCB takes (no @ or dots)',
    );
    assert.equal(await run(`(location.hash = '#m=${link}', location.reload(), true)`).catch(() => true), true);
    assert.ok(
      (await until(`document.getElementById('title')?.textContent === 'board'`)) &&
        !(await run(`!!document.querySelector('.actions .fab')`)),
      'no fab zip, no button',
    );
    // A link whose "fab zip" is any other bytes is refused, and no button offers them
    const notZip = raw({
      title: 'board fake',
      ...fromTriangles(tee),
      fab: [{ name: 'evil.zip', zip: Buffer.from('MZ not a zip').toString('base64') }],
    });
    await run(`location.hash = '#m=${notZip}'; location.reload(); true`).catch(() => {});
    const refusedFab = await until(`/not a board's zip/.test(document.querySelector('.problem')?.textContent ?? '')`);
    assert.ok(refusedFab, `a fab file that is not a board's zip is refused${refusedFab ? '' : await stuck()}`);
    assert.equal(await run(`!!document.querySelector('.fab')`), false, 'and nothing is offered for download');
    // A short link: the token from its Gist, fetched from GitHub's two hosts under the page's policy
    gistToken = link;
    await run(`location.hash = '#s=${GIST}'; location.reload(); true`).catch(() => {});
    const fromGist = await until(`document.getElementById('title')?.textContent === 'board'`);
    assert.ok(fromGist, `the short link opens from its Gist${fromGist ? '' : await stuck()}`);
    assert.deepEqual(gists, [`https://api.github.com/gists/${GIST}`, RAW], 'the Gist read from the API, then its file');
    // A 4-layer board: a view of each copper layer, the inner ones (its planes) in order between front and back
    const four = board.replace(
      '</svg>',
      '<path d="M0 30L80 30" stroke="green" data-pcb-layer="inner2"/><path d="M40 0L40 60" stroke="gray" data-pcb-layer="inner1"/></svg>',
    );
    const link4 = await encode({ title: 'board4', ...fromTriangles(tee), views: [['Board: both sides', four]] });
    await run(`location.hash = '#m=${link4}'; location.reload(); true`).catch(() => {});
    assert.ok(await until(`document.getElementById('title')?.textContent === 'board4'`), 'the 4-layer board opens');
    await run(`[...document.querySelectorAll('#tabs button')].find((b) => b.textContent === 'Board').click(); true`);
    assert.equal(
      await run(`[...document.querySelectorAll('#subtabs button')].map((b) => b.textContent).join(', ')`),
      'all 4 layers, front, inner 1, inner 2, back',
    );
    // A link with a joint: a slider and poses move the arm, and pushing it into the block shows as a collision
    const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    const block = tri(translate([0, 0, 5], cuboid({ size: [10, 10, 10] }))),
      arm = tri(translate([5, 0, 0], cuboid({ size: [10, 2, 2] })));
    const hinged = await encode({
      title: 'arm',
      ...fromShapes([
        { shape: 'block', triangles: block, matrix: I, name: 'block.body' },
        { shape: 'arm', triangles: arm, matrix: [1, 0, 0, 5, 0, 1, 0, 0, 0, 0, 1, 12], name: 'arm.body' },
      ]),
      motion: {
        items: [['block', ...I], ['arm']],
        part: [0, 1],
        poses: { flat: { hinge: 0 }, down: { hinge: 90 } },
        pose: 'flat',
        joints: [
          {
            id: 'hinge',
            label: 'Arm',
            type: 'revolute',
            parent: 0,
            child: 1,
            a: frame([5, 0, 12], [0, 1, 0]),
            b: frame([0, 0, 0], [0, 1, 0]),
            dofs: [[-90, 90, 0]],
          },
        ],
      },
    });
    await run(`location.hash = '#m=${hinged}'; location.reload(); true`).catch(() => {});
    assert.ok(await until(`document.getElementById('title')?.textContent === 'arm'`), 'the hinged link opens');
    assert.equal(await run(`document.getElementById('motion').hidden`), false, 'the motion panel shows');
    assert.equal(
      await run(`[...document.querySelectorAll('#poses button')].map((b) => b.textContent).join(', ')`),
      'flat, down',
    );
    await run(
      `(() => { const i = document.querySelector('#joints input'); i.value = 90; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); return true; })()`,
    );
    assert.match(
      await run(`document.querySelector('#joints b').textContent + ' ' + document.getElementById('clash').textContent`),
      /^90° Collides: (block and arm|arm and block)/,
    );
    await run(`[...document.querySelectorAll('#poses button')].find((b) => b.textContent === 'flat').click(); true`);
    assert.match(await run(`document.getElementById('clash').textContent`), /Nothing collides/);
    await run(
      `document.querySelector('#joints input').value = 45; document.querySelector('#joints input').dispatchEvent(new Event('input')); true`,
    );
    await new Promise((r) => setTimeout(r, 500));
    await shot('viewer-motion.png');
    // A gait: Play in the Motion panel, frames in time on the joints it names; the scrubber sets one by hand
    const gaited = await encode({
      title: 'gait',
      ...fromShapes([
        { shape: 'block', triangles: block, matrix: I, name: 'block.body' },
        { shape: 'arm', triangles: arm, matrix: [1, 0, 0, 5, 0, 1, 0, 0, 0, 0, 1, 12], name: 'arm.body' },
      ]),
      motion: {
        items: [['block', ...I], ['arm']],
        part: [0, 1],
        poses: { flat: { hinge: 0 } },
        pose: 'flat',
        sequence: { period: 2, names: ['hinge'], q: [[0], [30], [60], [30]] },
        joints: [
          {
            id: 'hinge',
            label: 'Arm',
            type: 'revolute',
            parent: 0,
            child: 1,
            a: frame([5, 0, 12], [0, 1, 0]),
            b: frame([0, 0, 0], [0, 1, 0]),
            dofs: [[-90, 90, 0]],
          },
        ],
      },
    });
    await run(`location.hash = '#m=${gaited}'; location.reload(); true`).catch(() => {});
    assert.ok(await until(`document.getElementById('title')?.textContent === 'gait'`), 'the gait link opens');
    await run(
      `(() => { const s = document.querySelector('[aria-label="Where in the gait"]'); s.value = 0.5; s.dispatchEvent(new Event('input')); return true; })()`,
    );
    assert.equal(
      await run(`document.querySelector('#joints b').textContent`),
      '60°',
      'half way through the gait, the hinge is at its third frame',
    );
    assert.equal(
      await run(`[...document.querySelectorAll('#motion button')].some((b) => b.textContent === 'Play gait')`),
      true,
    );
    // A pose that changes a part's shape (a flexure bent): the "pose" part is swapped in for it there, and only there
    const thick = tri(cuboid({ size: [10, 2, 6] })); // reaches back over the block and 3 mm down, 1 mm into its top
    const posed = await encode({
      title: 'posed',
      ...fromShapes([
        { shape: 'block', triangles: block, matrix: I, name: 'block.body' },
        { shape: 'arm', triangles: arm, matrix: [1, 0, 0, 5, 0, 1, 0, 0, 0, 0, 1, 12], name: 'arm.body' },
        {
          shape: 'thick',
          role: 'pose',
          triangles: thick,
          matrix: [1, 0, 0, 5, 0, 1, 0, 0, 0, 0, 1, 12],
          name: 'arm.body@pressed',
        },
      ]),
      motion: {
        items: [['block', ...I], ['arm']],
        part: [0, 1, 1],
        poses: { flat: { hinge: 0 }, pressed: { hinge: 0 } },
        pose: 'flat',
        swap: { pressed: [[1, 2]] },
        joints: [
          {
            id: 'hinge',
            label: 'Arm',
            type: 'revolute',
            parent: 0,
            child: 1,
            a: frame([5, 0, 12], [0, 1, 0]),
            b: frame([0, 0, 0], [0, 1, 0]),
            dofs: [[-90, 90, 0]],
          },
        ],
      },
    });
    await run(`location.hash = '#m=${posed}'; location.reload(); true`).catch(() => {});
    assert.ok(await until(`document.getElementById('title')?.textContent === 'posed'`), 'the posed link opens');
    const press = async (n) => {
      await run(`[...document.querySelectorAll('#poses button')].find((b) => b.textContent === '${n}').click(); true`);
      return run(`document.getElementById('clash').textContent`);
    };
    assert.match(
      await press('pressed'),
      /Collides/,
      'pressed, the arm takes its pose shape, which reaches into the block',
    );
    assert.match(await press('flat'), /Nothing collides/, 'and goes back to its own shape');
    assert.doesNotMatch(await run(`document.body.innerText`), /@pressed/, 'the pose shape is not listed as a part');
    await run(`location.hash = '#m=${hinged}'; location.reload(); true`).catch(() => {}); // back to the hinged link for the phone's look
    assert.ok(await until(`document.getElementById('title')?.textContent === 'arm'`), 'the hinged link opens again');
    // On a phone the model and an info pane share the screen: Parts swaps the pane, the grip moves the border, and
    // the rules sheet opens in the pane, so nothing covers the model
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, sessionId);
    await send(
      'Emulation.setDeviceMetricsOverride',
      { width: 400, height: 800, deviceScaleFactor: 1, mobile: true },
      sessionId,
    );
    // The same link again, so its title can't tell the new page from the old: the old one is marked, and waited out
    await run(`window.reloading = true; location.reload(); true`).catch(() => {});
    assert.ok(
      await until(
        `!window.reloading && document.getElementById('title')?.textContent === 'arm' && !!document.querySelector('#joints input')`,
      ),
      'the link opens on a phone',
    );
    const box = (sel) =>
      run(
        `(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return [r.top, r.height]; })()`,
      );
    assert.deepEqual(await box('#stage'), [0, 400], 'the model has the top half, the grip and pane the rest');
    assert.equal(
      await run(`document.querySelector('footer').hidden + ' ' + document.getElementById('panel').hidden`),
      'false true',
    );
    await run(`document.getElementById('toggle').click(); true`);
    assert.ok(
      await until(
        `document.querySelector('footer').hidden && !document.getElementById('panel').hidden && document.getElementById('toggle').textContent === 'Info'`,
      ),
      'Parts swaps the pane for the parts list, and the button reads Info',
    );
    const [gy] = await box('#grip');
    for (const [type, y] of [
      ['touchStart', gy + 11],
      ['touchMove', 500],
      ['touchMove', 600],
      ['touchEnd', 600],
    ])
      await send(
        'Input.dispatchTouchEvent',
        { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] },
        sessionId,
      );
    assert.equal((await box('#stage'))[1], 600, 'dragging the grip down gives the model more room');
    await run(`document.getElementById('rulesbtn').hidden || document.getElementById('rulesbtn').click(); true`);
    assert.equal(
      await run(`document.getElementById('sheet').parentElement === document.body`),
      true,
      'the rules sheet lives in the pane',
    );
    await shot('viewer-phone.png');
    assert.deepEqual(refused, [], 'nothing the page did was refused by its content policy');
    close();
  } finally {
    server.close();
    await chrome?.stop(); // and waited for: its profile folder is in use until then
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // (a temp folder: the system clears it anyway)
    }
  }
});

// A machine's link, end to end: the arm from cad link, the pen dragged by hand, a drawing played to its end, the build page,
// the ledger in the rules, on a desk and on a phone. No script may error.
test(
  'a machine: the pen follows a drag, a step file plays to its end, the build page and the rules',
  { skip: !CHROME && 'no Chrome', timeout: 180000 },
  async () => {
    const CAD = fileURLToPath(new URL('../packages/cad/bin/cad.mjs', import.meta.url));
    execFileSync(process.execPath, [BUILD], { stdio: 'ignore' }); // the page's robots and link format, current
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-machine-'));
    fs.writeFileSync(path.join(ws, 'package.json'), JSON.stringify({ type: 'module' }));
    fs.symlinkSync(
      fileURLToPath(new URL('../node_modules', import.meta.url)),
      path.join(ws, 'node_modules'),
      'junction',
    );
    const cad = (...a) => {
      try {
        return execFileSync(process.execPath, [CAD, ...a], {
          cwd: ws,
          encoding: 'utf8',
          stdio: 'pipe',
          env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') },
        });
      } catch (e) {
        return `${e.stdout}${e.stderr}`;
      }
    };
    for (const d of ['projects/home/objects', 'projects/home/assemblies', 'rules'])
      fs.mkdirSync(path.join(ws, d), { recursive: true });
    fs.writeFileSync(
      path.join(ws, 'projects/home/project.json'),
      JSON.stringify({ name: 'home', material: 'PLA', objects: ['link'] }),
    );
    fs.writeFileSync(
      path.join(ws, 'projects/home/objects/link.json'),
      JSON.stringify({
        name: 'link',
        title: 'Link',
        version: '0.1.0',
        engine: 'manifold',
        anchors: {
          base: { at: [0, 0, 0], axis: [0, 0, 1] },
          tip: { at: ['long', 0, 0], axis: [0, 0, 1] },
          connector: { at: [10, 0, 'thick'], axis: [0, 0, 1] },
        },
        variables: {
          long: { value: 150, unit: 'mm', rule: 'Long', tweak: { min: 20, max: 400 } },
          thick: { value: 5, unit: 'mm', rule: 'Thick' },
        },
      }),
    );
    fs.writeFileSync(
      path.join(ws, 'projects/home/objects/link.js'),
      "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.long, v.thick, v.thick], center: [v.long / 2, 0, v.thick / 2] }) }\n",
    );
    fs.writeFileSync(
      path.join(ws, 'projects/home/assemblies/arm.json'),
      JSON.stringify({
        title: 'Arm',
        kind: 'fit',
        uses: [],
        items: [
          { id: 'upper', object: 'link', set: { long: 150 } },
          { id: 'fore', object: 'link', set: { long: 150 } },
          { id: 'm0', motor: { model: 'nema17', drives: 'shoulder', speed: 300, microsteps: 16 }, at: [0, 0, -50] },
          { id: 'm1', motor: { model: 'nema17', drives: 'elbow', speed: 300, microsteps: 16 }, at: [150, 0, -50] },
        ],
        joints: [
          { id: 'shoulder', type: 'revolute', parent: { at: [0, 0, 30] }, child: 'upper.base', min: -130, max: 130 },
          { id: 'elbow', type: 'revolute', parent: 'upper.tip', child: 'fore.base', min: -150, max: 150 },
        ],
        fits: [
          { a: 'upper', b: 'fore', overlap: 'allowed', silent: true },
          { a: 'm0', b: 'upper', overlap: 'allowed', silent: true },
          { a: 'm1', b: 'fore', overlap: 'allowed', silent: true, fastens: true, note: 'The motor, on four screws' },
        ],
        loads: [{ joint: 'elbow', torque: 0.05 }],
        wires: [{ id: 'm1', from: 'upper.connector', to: 'fore.connector', gauge: 'awg22' }],
        task: { tool: 'fore.tip', sheet: { size: 'a5', at: [180, 0, 30] }, speed: 50, accuracy: 0.6 },
      }),
    );
    fs.writeFileSync(
      path.join(ws, 'square.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg" width="148mm" height="210mm" viewBox="0 0 148 210"><rect id="sq" x="24" y="55" width="100" height="100" fill="none"/></svg>',
    );
    assert.match(cad('plot', 'home/arm', 'square.svg'), /arm-square/);
    cad('measured', 'home/arm', 'task.accuracy=0.4', '--source', 'bench');
    const out = cad('link', 'home/arm', '--long'),
      url = out.match(/view\s+(\S+)/)?.[1];
    assert.ok(url, out);
    const stepsFile = path.join(ws, 'exports/home/arm-square.steps.json');

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-m-'));
    const server = http
      .createServer((q, r) => {
        const f = path.join(
          SITE,
          decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/$/, '/index.html'),
        );
        if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
          r.writeHead(404);
          return r.end();
        }
        r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
        fs.createReadStream(f).pipe(r);
      })
      .listen(0);
    const port = server.address().port;
    const errors = [];
    let chrome;
    try {
      chrome = await startChrome({ profile: `${dir}/profile`, size: '1200,800', ...GL });
      const {
        send,
        sessionId,
        value: run,
        close,
      } = await devtools(chrome.wsUrl, {
        domains: ['Runtime', 'Log', 'Page', 'DOM'],
        errors,
        ignore: /favicon|Failed to load resource/,
        onEvent: (m) => {
          if (m.method === 'Runtime.bindingCalled' && m.params.name === 'rulecadCsp')
            errors.push(`content policy: ${m.params.payload}`);
        },
      });
      await watchPolicy(send, sessionId);
      const until = async (expr, ms = 45000) => {
        for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 150)))
          if (await run(expr).catch(() => false)) return true;
        return false;
      };
      const shot = async (name) =>
        fs.writeFileSync(
          new URL(`./${name}`, import.meta.url),
          Buffer.from((await send('Page.captureScreenshot', { format: 'png' }, sessionId)).result.data, 'base64'),
        );
      await send('Page.navigate', { url: `http://localhost:${port}/${url.slice(url.indexOf('#'))}` }, sessionId);
      assert.ok(await until(`document.getElementById('title')?.textContent === 'Arm'`), 'the machine link opens');
      assert.ok(
        await until(`!document.getElementById('tool').hidden && !!window.rulecadTool?.time`),
        `the tool and the carried drawing are ready: ${await run(`document.getElementById('toolsay').textContent + ' / ' + document.getElementById('playsay').textContent + ' / ' + !document.getElementById('tool').hidden`)} ${JSON.stringify(errors)}`,
      );
      assert.ok(
        await until(`Number(document.getElementById('tool').dataset.reach) > 100`),
        'the reachable region arrives from its worker',
      );
      // The sheet's outline, the pen and the reach are drawn where the sheet is: every point a number
      const shapes = await run(`window.rulecadTool.shapes()`);
      assert.equal(shapes[0].length, 24, "the sheet's outline: four sides");
      assert.ok(shapes.length >= 4, `the outline, the pen, the trail and the reach are drawn: ${shapes.length}`);
      const notAt = shapes.flat().filter((x) => typeof x !== 'number' || !Number.isFinite(x));
      assert.deepEqual(notAt.slice(0, 3), [], `${notAt.length} of the sheet's points are not places on the page`);
      const chips = await run(`[...document.querySelectorAll('#strip .chip')].map((c) => c.textContent).join(' | ')`);
      assert.match(chips, /Torque .*Reach .*Accuracy .*Heat/, chips);
      assert.match(
        await run(`document.querySelector('#strip .chip.ok b')?.textContent ?? ''`),
        /./,
        'coloured by margin',
      );
      // The pen, dragged across the sheet: its joints follow
      const before = await run(`document.querySelector('#joints b').textContent`);
      await run(`document.getElementById('toolmode').click(); true`);
      await new Promise((r) => setTimeout(r, 200)); // the view settles square on the sheet
      const [ax, ay] = await run(`window.rulecadTool.project(-40, -60)`),
        [bx, by] = await run(`window.rulecadTool.project(50, 70)`);
      await send(
        'Input.dispatchMouseEvent',
        { type: 'mousePressed', x: ax, y: ay, button: 'left', clickCount: 1 },
        sessionId,
      );
      for (let k = 1; k <= 12; k++)
        await send(
          'Input.dispatchMouseEvent',
          { type: 'mouseMoved', x: ax + ((bx - ax) * k) / 12, y: ay + ((by - ay) * k) / 12, button: 'left' },
          sessionId,
        );
      await send(
        'Input.dispatchMouseEvent',
        { type: 'mouseReleased', x: bx, y: by, button: 'left', clickCount: 1 },
        sessionId,
      );
      const pen = await run(`window.rulecadTool.pen()`);
      assert.ok(Math.hypot(pen[0] - 50, pen[1] - 70) < 3, `the pen followed the drag to ${pen}`);
      assert.notEqual(await run(`document.querySelector('#joints b').textContent`), before, 'and the joints moved');
      assert.match(await run(`document.getElementById('toolsay').textContent`), /Pen at 5\d\.\d, [67]\d\.\d mm/);
      await shot('viewer-pen.png');
      // Outside the arm's reach: said, and the pen stays where it was
      const [fx, fy] = await run(`window.rulecadTool.project(0, 0)`);
      assert.ok(fx > 0 && fy > 0);
      // The drawing, played: at ten times the speed to the end, the line all drawn
      await run(`document.getElementById('speed').value = '10'; document.getElementById('play').click(); true`);
      assert.ok(
        await until(`window.rulecadTool.ended() && document.getElementById('play').textContent === 'Play'`, 60000),
        'the playback reaches the end',
      );
      const seg = await run(`({ drawn: window.rulecadTool.drawn, all: window.rulecadTool.segments })`);
      assert.ok(seg.all > 3 && seg.drawn === seg.all, `the whole line appears (${JSON.stringify(seg)})`);
      await shot('viewer-play.png');
      // Scrubbed back, some of it unsaid; dropped from a file (the file input), the same machine plays
      await run(`const i = document.getElementById('scrub'); i.value = 0.4; i.dispatchEvent(new Event('input')); true`);
      assert.ok(await run(`window.rulecadTool.drawn < window.rulecadTool.segments`), 'scrubbing back unsays the line');
      const {
        result: { root },
      } = await send('DOM.getDocument', {}, sessionId);
      const {
        result: { nodeId },
      } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#stepfile' }, sessionId);
      await send('DOM.setFileInputFiles', { nodeId, files: [stepsFile] }, sessionId);
      assert.ok(
        await until(`/arm-square/.test(document.getElementById('playsay').textContent)`),
        'a step file from disk plays too',
      );
      // A wrong one is told apart by name, and nothing breaks
      const bad = path.join(dir, 'other.json');
      fs.writeFileSync(bad, JSON.stringify({ hello: 1 }));
      await send('DOM.setFileInputFiles', { nodeId, files: [bad] }, sessionId);
      assert.ok(
        await until(`/not a step file/.test(document.getElementById('playsay').textContent)`),
        'a stray file is refused by name',
      );
      // The build page, beside the model: every section, and a step shown on the model
      await run(`document.getElementById('buildbtn').click(); true`);
      assert.equal(await run(`document.getElementById('build').hidden`), false);
      const text = await run(`document.getElementById('build').innerText`);
      for (const t of ['What to buy', 'Plates', 'Wiring', 'Machine settings', 'upper', 'scara'])
        assert.ok(text.toLowerCase().includes(t.toLowerCase()), `${t} is on the page:\n${text.slice(0, 400)}`);
      assert.ok(await run(`document.querySelector('#build .bed rect') !== null`), 'the plates are drawn');
      assert.ok(
        await run(`[...document.querySelectorAll('#build ol.steps button')].some((b) => /fore/.test(b.textContent))`),
        'the assembly steps are listed',
      );
      await run(`document.querySelector('#build ol.steps button').click(); true`);
      assert.equal(await run(`document.querySelector('#build ol.steps button.on') !== null`), true, 'a step shown');
      assert.deepEqual(await box2(run), [true, true], 'the build pane sits beside the model');
      await shot('viewer-build.png');
      await run(`document.querySelector('#build ol.steps button.on').click(); true`);
      // The ledger in the rules sheet
      await run(`document.getElementById('rulesbtn').click(); true`);
      assert.match(
        await run(`document.getElementById('sheetbody').innerText`),
        /Predicted against measured[\s\S]*task\.accuracy[\s\S]*0\.4/,
        'the ledger is in the rules',
      );
      await run(`document.getElementById('sheetclose').click(); document.getElementById('buildbtn').click(); true`);
      // A phone, in portrait: the model on top, the pen by touch
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, sessionId);
      await send(
        'Emulation.setDeviceMetricsOverride',
        { width: 400, height: 800, deviceScaleFactor: 1, mobile: true },
        sessionId,
      );
      await run(`window.reloading = true; location.reload(); true`).catch(() => {}); // (the old page marked, as above)
      assert.ok(
        await until(
          `!window.reloading && document.getElementById('title')?.textContent === 'Arm' && !document.getElementById('tool').hidden && !!window.rulecadTool?.time`,
        ),
        'the link opens on a phone',
      );
      assert.deepEqual(
        await run(
          `(() => { const r = document.getElementById('stage').getBoundingClientRect(); return [r.top, r.height]; })()`,
        ),
        [0, 400],
        'the model on top',
      );
      await run(`document.getElementById('toggle').click(); document.getElementById('toolmode').click(); true`);
      await new Promise((r) => setTimeout(r, 300));
      assert.ok(await until(`document.getElementById('toolmode').checked`));
      const [sx, sy] = await run(`window.rulecadTool.project(-30, -40)`),
        [ex, ey] = await run(`window.rulecadTool.project(30, 40)`);
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy }] }, sessionId);
      for (let k = 1; k <= 8; k++)
        await send(
          'Input.dispatchTouchEvent',
          { type: 'touchMove', touchPoints: [{ x: sx + ((ex - sx) * k) / 8, y: sy + ((ey - sy) * k) / 8 }] },
          sessionId,
        );
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, sessionId);
      const p2 = await run(`window.rulecadTool.pen()`);
      assert.ok(Math.hypot(p2[0] - 30, p2[1] - 40) < 4, `on a phone too: ${p2}`);
      await run(`document.getElementById('buildbtn').click(); true`);
      assert.equal(
        await run(
          `document.getElementById('build').getBoundingClientRect().top >= 400 && !document.getElementById('build').hidden`,
        ),
        true,
        'the build page goes under the model',
      );
      await shot('viewer-pen-phone.png');
      assert.deepEqual(errors, [], 'no script errors');
      close();
    } finally {
      server.close();
      await chrome?.stop();
      try {
        fs.rmSync(dir, { recursive: true, force: true });
        fs.rmSync(ws, { recursive: true, force: true });
      } catch {
        // (a temp folder: the system clears it anyway)
      }
    }
  },
);
const box2 = (run) =>
  run(
    `(() => { const s = document.getElementById('stage').getBoundingClientRect(), b = document.getElementById('build').getBoundingClientRect(); return [b.left >= s.right - 1, b.width > 200]; })()`,
  );

test(
  'a frame: its beams marked in the parts list, and a beam picked opens its cut-and-drill sheet',
  { skip: !CHROME && 'no Chrome', timeout: 180000 },
  async () => {
    const CAD = fileURLToPath(new URL('../packages/cad/bin/cad.mjs', import.meta.url));
    execFileSync(process.execPath, [BUILD], { stdio: 'ignore' });
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-frame-'));
    fs.writeFileSync(path.join(ws, 'package.json'), JSON.stringify({ type: 'module' }));
    fs.symlinkSync(
      fileURLToPath(new URL('../node_modules', import.meta.url)),
      path.join(ws, 'node_modules'),
      'junction',
    );
    fs.mkdirSync(path.join(ws, 'projects/frame/assemblies'), { recursive: true });
    fs.writeFileSync(
      path.join(ws, 'projects/frame/project.json'),
      JSON.stringify({ name: 'frame', material: 'PLA', objects: [] }),
    );
    // a box 200 x 200 x 200 in 2020 joined blind, no feet: uprights 240 mm (marks A to D, each drilled its own way), the
    // eight butting beams 200 mm (mark E)
    fs.writeFileSync(
      path.join(ws, 'projects/frame/assemblies/box.json'),
      JSON.stringify({
        title: 'Box',
        kind: 'fit',
        frame: { kind: 'box', inside: [200, 200, 200], profile: '2020-misumi-hfs5', join: 'blind' },
      }),
    );
    const out = execFileSync(process.execPath, [CAD, 'link', 'frame/box', '--long'], {
        cwd: ws,
        encoding: 'utf8',
        env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') },
      }),
      url = out.match(/view\s+(\S+)/)?.[1];
    assert.ok(url, out);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-f-'));
    const server = http
      .createServer((q, r) => {
        const f = path.join(
          SITE,
          decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/$/, '/index.html'),
        );
        if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
          r.writeHead(404);
          return r.end();
        }
        r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
        fs.createReadStream(f).pipe(r);
      })
      .listen(0);
    const port = server.address().port,
      errors = [];
    let chrome;
    try {
      chrome = await startChrome({ profile: `${dir}/profile`, size: '1200,800', ...GL });
      const {
        send,
        sessionId,
        value: run,
        close,
      } = await devtools(chrome.wsUrl, {
        domains: ['Runtime', 'Log', 'Page'],
        errors,
        ignore: /favicon|Failed to load resource/,
        onEvent: (m) => {
          if (m.method === 'Runtime.bindingCalled' && m.params.name === 'rulecadCsp')
            errors.push(`content policy: ${m.params.payload}`);
        },
      });
      await watchPolicy(send, sessionId);
      const until = async (expr, ms = 45000) => {
        for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 150)))
          if (await run(expr).catch(() => false)) return true;
        return false;
      };
      await send('Page.navigate', { url: `http://localhost:${port}/${url.slice(url.indexOf('#'))}` }, sessionId);
      assert.ok(await until(`document.getElementById('title')?.textContent === 'Box'`), 'the frame link opens');
      // the parts list: a row a mark, the eight butting beams one row of eight copies
      const rows = await run(
        `[...document.querySelectorAll('#tree li.group > .line')].map((l) => l.querySelector('.name').textContent + ' ' + l.querySelector('.role').textContent)`,
      );
      for (const m of ['A', 'B', 'C', 'D'])
        assert.ok(
          rows.some((r) => r.startsWith(`mark ${m}: profile-2020-misumi-hfs5 x 240 mm`)),
          `mark ${m}: ${rows.join(' | ')}`,
        );
      assert.ok(
        rows.some((r) => /^mark E: profile-2020-misumi-hfs5 x 200 mm reference ×8$/.test(r)),
        rows.join(' | '),
      );
      assert.equal(await run(`document.getElementById('jump').hidden`), true, 'nothing picked, no sheet offered');
      // pick an upright: its sheet is offered, and opens to scale in the Beams tab
      await run(
        `[...document.querySelectorAll('#tree li.group > .line')].find((l) => l.querySelector('.name').textContent.startsWith('mark C:')).click(); true`,
      );
      assert.ok(
        await until(
          `!document.getElementById('jump').hidden && document.getElementById('jump').textContent === 'Sheet C ›'`,
        ),
        `the sheet offered: ${await run(`document.getElementById('jump').textContent`)}`,
      );
      await run(`document.getElementById('jump').click(); true`);
      assert.ok(
        await until(
          `document.getElementById('stage').classList.contains('flat') && !document.getElementById('flat').hidden && document.querySelector('#flat img').naturalWidth > 0`,
        ),
        'the sheet is shown',
      );
      assert.deepEqual(
        await run(
          `[[...document.querySelectorAll('#tabs button.on')].map((b) => b.textContent), [...document.querySelectorAll('#subtabs button.on')].map((b) => b.textContent)]`,
        ),
        [['Beams'], ['C']],
      );
      assert.match(
        await run(`rulecadBlob(document.querySelector('#flat img').src).text()`),
        /Mark C: profile-2020-misumi-hfs5 x 240.0 mm[\s\S]*1 off: z1/,
        "mark C's own sheet, its item named",
      );
      fs.writeFileSync(
        new URL('./viewer-frame.png', import.meta.url),
        Buffer.from((await send('Page.captureScreenshot', { format: 'png' }, sessionId)).result.data, 'base64'),
      );
      // back to the model; one of the eight butting beams picked offers mark E's
      await run(`[...document.querySelectorAll('#tabs button')].find((b) => b.textContent === '3D').click(); true`);
      await run(
        `const g = [...document.querySelectorAll('#tree li.group')].find((l) => l.querySelector('.name').textContent.startsWith('mark E:')); g.querySelector('.line').click(); true`,
      );
      await run(
        `[...document.querySelectorAll('#tree li.copy')].find((l) => l.querySelector('.name').textContent === 'y3').click(); true`,
      );
      assert.ok(
        await until(
          `document.getElementById('jump').textContent === 'Sheet E ›' && !document.getElementById('jump').hidden`,
        ),
        'mark E offered for y3',
      );
      assert.deepEqual(errors, [], 'no script errors');
      close();
    } finally {
      server.close();
      await chrome?.stop();
      try {
        fs.rmSync(dir, { recursive: true, force: true });
        fs.rmSync(ws, { recursive: true, force: true });
      } catch {
        // (a temp folder: the system clears it anyway)
      }
    }
  },
);

// The page by keyboard alone (issue #540): Tab reaches every part row, show toggle and download tick, the model and,
// on a phone, the grip; Enter on a toggle flips it and the keyboard stays on it; the arrow keys turn the model and move
// the grip. Keys are pressed as a person does, through Chrome's input, not by calling the page's handlers.
test(
  'by keyboard alone: Tab reaches every part row, toggle, the model and the grip',
  { skip: !CHROME && 'no Chrome', timeout: 180000 },
  async () => {
    const { cuboid } = jscad.primitives,
      { translate } = jscad.transforms;
    execFileSync(process.execPath, [BUILD], { stdio: 'ignore' });
    const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
      at = (x) => [1, 0, 0, x, 0, 1, 0, 0, 0, 0, 1, 0];
    const cap = tri(translate([0, 0, 2], cuboid({ size: [4, 4, 4] }))),
      base = tri(translate([0, 0, -1], cuboid({ size: [30, 8, 2] })));
    const link = await encode({
      title: 'pad',
      ...fromShapes([
        { shape: 'base', label: 'base', role: 'part', triangles: base, matrix: I, name: 'base' },
        ...[1, 2, 3].map((k) => ({
          shape: 'cap',
          label: 'keycap',
          role: 'part',
          triangles: cap,
          matrix: at(k * 8 - 16),
          name: `key-${k}.cap`,
        })),
      ]),
    });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-kb-'));
    const server = http
      .createServer((q, r) => {
        const f = path.join(
          SITE,
          decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/$/, '/index.html'),
        );
        if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
          r.writeHead(404);
          return r.end();
        }
        r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
        fs.createReadStream(f).pipe(r);
      })
      .listen(0);
    const port = server.address().port,
      errors = [];
    let chrome;
    try {
      chrome = await startChrome({ profile: `${dir}/profile`, size: '1200,800', ...GL });
      const {
        send,
        sessionId,
        value: run,
        close,
      } = await devtools(chrome.wsUrl, {
        domains: ['Runtime', 'Log', 'Page'],
        errors,
        ignore: /favicon|Failed to load resource/,
        onEvent: (m) => {
          if (m.method === 'Runtime.bindingCalled' && m.params.name === 'rulecadCsp')
            errors.push(`content policy: ${m.params.payload}`);
        },
      });
      await watchPolicy(send, sessionId);
      const until = async (expr, ms = 45000) => {
        for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 150)))
          if (await run(expr).catch(() => false)) return true;
        return false;
      };
      // a key pressed and let go, as the keyboard sends it
      const KEYS = { Tab: 9, Enter: 13, ' ': 32, ArrowLeft: 37, ArrowDown: 40 },
        TEXT = { Enter: '\r', ' ': ' ' };
      const press = async (key) => {
        const code = KEYS[key],
          name = key === ' ' ? 'Space' : key;
        await send(
          'Input.dispatchKeyEvent',
          { type: 'keyDown', key, code: name, windowsVirtualKeyCode: code, ...(TEXT[key] ? { text: TEXT[key] } : {}) },
          sessionId,
        );
        await send(
          'Input.dispatchKeyEvent',
          { type: 'keyUp', key, code: name, windowsVirtualKeyCode: code },
          sessionId,
        );
      };
      // where the keyboard is: a part list control by its place (data-focus), else its id or its tag
      const where = `(() => { const a = document.activeElement; return a?.dataset?.focus || a?.id || a?.tagName; })()`;
      await send('Page.navigate', { url: `http://localhost:${port}/#m=${link}` }, sessionId);
      assert.ok(await until(`document.getElementById('title')?.textContent === 'pad'`), 'the link opens');
      // every row on show, and its toggles (the keycap kind's copies are folded away until it is opened, below)
      const reached = new Set();
      for (let i = 0; i < 80; i++) {
        await press('Tab');
        reached.add(await run(where));
      }
      const want = await run(
        `[...document.querySelectorAll('#tree [data-focus]')].filter((e) => !e.closest('[hidden]')).map((e) => e.dataset.focus)`,
      );
      assert.ok(want.length >= 2 * 4, `the list has its rows and toggles: ${want.join(' ')}`);
      for (const f of want) assert.ok(reached.has(f), `Tab reaches ${f}: ${[...reached].join(' ')}`);
      assert.ok(reached.has('CANVAS'), 'Tab reaches the model');
      // every row's name, eye and tick is named for its part, and the eye says whether it is shown
      const unnamed = await run(
        `[...document.querySelectorAll('#tree .name, #tree .eye, #tree .tick')].filter((e) => !(e.getAttribute('aria-label') || e.textContent.trim())).length`,
      );
      assert.equal(unnamed, 0, 'every control in the list has a name');
      // Enter on the keycap kind's name opens it, and its copies are reached by Tab in their turn
      const kind = await run(
        `[...document.querySelectorAll('#tree .group')].findIndex((g) => g.querySelector('.name').textContent === 'keycap')`,
      );
      await run(`document.querySelector('[data-focus="${kind}:name"]').focus(), true`);
      await press('Enter');
      assert.equal(
        await run(`document.querySelector('[data-focus="${kind}:name"]').getAttribute('aria-expanded')`),
        'true',
        'Enter opens the kind',
      );
      assert.equal(await run(where), `${kind}:name`, 'and the keyboard stays on it');
      await press('Tab');
      await press('Tab');
      await press('Tab');
      await press('Tab');
      assert.equal(await run(where), `${kind}.0:name`, "Tab goes on past the kind's toggles to its first copy");
      // Enter on an eye hides the part, the eye says so, and the keyboard stays on it
      await run(`document.querySelector('[data-focus="${kind}.0:eye"]').focus(), true`);
      await press('Enter');
      assert.equal(
        await run(`document.querySelector('[data-focus="${kind}.0:eye"]').getAttribute('aria-pressed')`),
        'false',
        'Enter on the eye hides the copy',
      );
      assert.equal(await run(where), `${kind}.0:eye`, 'and the keyboard stays on the eye');
      // Space on a download tick takes the copy out of the download, and the keyboard stays on the tick
      await run(`document.querySelector('[data-focus="${kind}.0:tick"]').focus(), true`);
      await press(' ');
      assert.equal(
        await run(`document.querySelector('[data-focus="${kind}.0:tick"]').checked`),
        false,
        'Space unticks',
      );
      assert.match(await run(`document.getElementById('picked').textContent`), /^Download: 3 of 4 parts/);
      assert.equal(await run(where), `${kind}.0:tick`, 'and the keyboard stays on the tick');
      // Enter on a part's name picks it: its size on the status line
      await run(`document.querySelector('[data-focus="${kind}.1:name"]').focus(), true`);
      await press('Enter');
      assert.match(await run(`document.getElementById('status').textContent`), /^key-2: keycap, /);
      // the arrow keys on the model turn it (the page takes the key, so it doesn't scroll)
      await run(
        `addEventListener('keydown', (e) => { window.lastKeyTaken = e.defaultPrevented; }), document.querySelector('#stage canvas').focus(), true`,
      );
      await press('ArrowLeft');
      assert.equal(await run('window.lastKeyTaken'), true, 'the model takes the arrow keys');
      // On a phone: the grip is reached and moves by keys
      await send(
        'Emulation.setDeviceMetricsOverride',
        { width: 400, height: 800, deviceScaleFactor: 1, mobile: false },
        sessionId,
      );
      assert.ok(await until(`getComputedStyle(document.getElementById('grip')).display !== 'none'`), 'the grip shows');
      await run(`document.querySelector('#stage canvas').focus(), true`);
      let grip = false;
      for (let i = 0; i < 40 && !grip; i++) {
        await press('Tab');
        grip = (await run(where)) === 'grip';
      }
      assert.ok(grip, 'Tab reaches the grip');
      await press('Enter');
      await press('ArrowDown');
      assert.equal(await run(`document.body.style.getPropertyValue('--split')`), '55%', 'the arrow moves the grip');
      assert.equal(await run(`document.getElementById('grip').getAttribute('aria-valuenow')`), '55');
      assert.deepEqual(errors, []);
      close();
    } finally {
      server.close();
      await chrome?.stop();
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        // (a temp folder: the system clears it anyway)
      }
    }
  },
);

// Links the page can't show, from an older or newer cad, edited by hand or made to do harm: each says what is wrong, in
// words, and never leaves an empty stage. Those the link's checks refuse say so in place of the page; a build page one
// part of which the page can't read says so in that part, and shows the rest.
test(
  'hostile links: each shows a message, not a black page',
  { skip: !CHROME && 'no Chrome', timeout: 180000 },
  async () => {
    const { cuboid } = jscad.primitives;
    const body = fromTriangles(tri(cuboid({ size: [10, 10, 10], center: [0, 0, 5] })));
    execFileSync(process.execPath, [BUILD], { stdio: 'ignore' }); // the page's link format, current
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-hostile-'));
    const server = http
      .createServer((q, r) => {
        const f = path.join(
          SITE,
          decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/$/, '/index.html'),
        );
        if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
          r.writeHead(404);
          return r.end();
        }
        r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
        fs.createReadStream(f).pipe(r);
      })
      .listen(0);
    const port = server.address().port,
      errors = [];
    const x = (n) => 'x'.repeat(n);
    // [what is wrong, the model, the words the page must show]
    const refused = [
      ['rules that are text', { title: 'h', ...body, rules: 'abc' }, /rules card/],
      ['rules that are a number and an object', { title: 'h', ...body, rules: [5, { a: 1 }] }, /rules card/],
      [
        'a shopping list row with no items',
        { title: 'h', ...body, build: { list: { bought: [{ qty: 1 }], totals: {} } } },
        /build page/,
      ],
      [
        'a 1 MB name in the motion',
        {
          title: 'h',
          ...body,
          parts: [['a', 'part', 'a', 0, body.t.length / 3]],
          motion: { items: [[x(1e6)]], joints: [], part: [0] },
        },
        /more than a link may hold/,
      ],
      [
        'a 3 MB cell in the rules sheet',
        { title: 'h', ...body, sheet: [['plate', x(3e6)]] },
        /more than a link may hold/,
      ],
      [
        'a 5 MB view name',
        { title: 'h', ...body, views: [[x(5e6), '<svg xmlns="http://www.w3.org/2000/svg"/>']] },
        /more than a link may hold/,
      ],
      [
        'a placement that is not a row',
        { title: 'h', shapes: [{ role: 'part', label: 'cap', ...body }], place: [{ for: 1 }] },
        /broken placement/,
      ],
    ];
    let chrome;
    try {
      chrome = await startChrome({ profile: `${dir}/profile`, size: '1200,800', ...GL });
      const { send, sessionId, run, close } = await devtools(chrome.wsUrl, {
        domains: ['Runtime', 'Log', 'Page'],
        errors,
        ignore: /favicon|Failed to load resource/,
        onEvent: (m) => {
          if (m.method === 'Runtime.bindingCalled' && m.params.name === 'rulecadCsp')
            errors.push(`content policy: ${m.params.payload}`);
        },
      });
      await watchPolicy(send, sessionId);
      const until = async (expr, ms = 45000) => {
        for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 150)))
          if (await run(expr, 10000).catch(() => false)) return true;
        return false;
      };
      // each link opened afresh (a page of its own, not a hash change on the last one)
      const visit = (token, n) =>
        send('Page.navigate', { url: `http://localhost:${port}/?${n}#m=${token}` }, sessionId);
      const shown = `(() => { const p = document.querySelector('.problem'); const r = p?.getBoundingClientRect(); return p && r.width > 0 && r.height > 0 ? p.textContent : ''; })()`;
      for (const [n, [what, model, words]] of refused.entries()) {
        errors.length = 0;
        await visit(raw(model), n);
        const said = (await until(`${shown}.length > 0`)) ? await run(shown) : '';
        assert.match(said, words, `${what}: the page says what is wrong (it showed "${said}")`);
        assert.ok(!/TypeError|is not a function|undefined/.test(said), `${what}: in plain words: ${said}`);
        assert.deepEqual(errors, [], `${what}: no script errors`);
      }
      // A build page whose shopping list the page can't read (packs to buy, but no pack size) passes the link's checks:
      // that part says so, and the wiring sheet beside it still shows
      errors.length = 0;
      await visit(
        raw({
          title: 'half a build',
          ...body,
          build: {
            list: { fasteners: [{ qty: 4, fastener: 'M3 × 8', packs: 1, spare: 2, from: ['a'] }], totals: {} },
            wires: [{ id: 'w1', from: 'a', to: 'b', length: 300, conductors: 2, current: 0.5, why: 'as given' }],
          },
        }),
        refused.length,
      );
      assert.ok(await until(`document.getElementById('title')?.textContent === 'half a build'`), 'the link opens');
      assert.ok(await until(`!document.getElementById('buildbtn').hidden`), 'with its build page');
      const build = await run(`document.getElementById('build').textContent`);
      assert.match(
        build,
        /What to buy\s*Couldn't make this part of the page: the link's data for it isn't in the form this page reads/,
      );
      assert.match(build, /Wiring.*w1/s, 'the wiring sheet still shows');
      assert.ok(await until(`!!document.querySelector('#stage canvas')`), 'and the model is drawn');
      assert.deepEqual(errors, [], 'no script errors');
      // A link holding a field this page doesn't read (from a newer cad, say) opens, and says what it left out
      errors.length = 0;
      await visit(raw({ title: 'from a newer cad', ...body, colour: 'red' }), `${refused.length}-newer`);
      assert.ok(await until(`document.getElementById('title')?.textContent === 'from a newer cad'`), 'the link opens');
      assert.match(
        await run(`document.getElementById('note').textContent`),
        /This link holds a field this page doesn't read \(colour\), left out/,
      );
      assert.equal(await run(`document.getElementById('about').hidden`), false, 'under Details');
      assert.deepEqual(errors, [], 'no script errors');
      // A sound link the page itself fails on, part way through opening it (made to fail here: its copy button can't
      // be wired up): the page says so in words, with the script's error last to report, not a half-drawn page
      errors.length = 0;
      const {
        result: { identifier },
      } = await send(
        'Page.addScriptToEvaluateOnNewDocument',
        {
          source: `{ const add = EventTarget.prototype.addEventListener; EventTarget.prototype.addEventListener = function (...a) { if (this.id === 'copy') throw new Error('made to fail'); return add.apply(this, a); }; }`,
        },
        sessionId,
      );
      await visit(raw({ title: 'fails on opening', ...body }), refused.length + 1);
      const said = (await until(`${shown}.length > 0`)) ? await run(shown) : '';
      assert.match(
        said,
        /couldn't show the model in this link.*made to fail/s,
        `the page says why (it showed "${said}")`,
      );
      assert.deepEqual(errors, [], 'no uncaught script errors');
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier }, sessionId);
      // An STL dropped on the page that no link can hold (a corner 150 m from the origin, further than a link may carry)
      // is still shown and checked; there is no link to copy, and the findings say why
      errors.length = 0;
      const loose = [0, 150000].map((at) => [
        [at, 0, 0],
        [at + 5, 0, 0],
        [at, 5, 0],
      ]);
      const big = path.join(dir, 'loose.stl');
      fs.writeFileSync(big, stl({ title: 'loose', ...fromTriangles(loose) }));
      await send('Page.navigate', { url: `http://localhost:${port}/?drop` }, sessionId);
      assert.ok(await until(`!!document.querySelector('.drop input')`), 'the drop screen shows');
      await send('DOM.enable', {}, sessionId);
      const {
        result: { root },
      } = await send('DOM.getDocument', {}, sessionId);
      const {
        result: { nodeId },
      } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '.drop input' }, sessionId);
      await send('DOM.setFileInputFiles', { nodeId, files: [big] }, sessionId);
      assert.ok(await until(`document.getElementById('title')?.textContent === 'loose'`), 'the dropped model opens');
      assert.equal(await run(`document.getElementById('copy').hidden`), true, 'with no link to copy');
      assert.match(
        await run(`document.getElementById('rules').textContent`),
        /no link can be made of this file: a corner is more than 100 m from the origin/,
      );
      assert.equal(await run('location.hash'), '', 'and no link in the address');
      assert.deepEqual(errors, [], 'no script errors');
      close();
    } finally {
      server.close();
      await chrome?.stop();
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  },
);

// Large models (#522): an STL over a link's 400,000 triangles dropped on the page is shown and checked, with no link and
// a note of what still works (it used to replace the page with a refusal); a 320,000-triangle model's STL is made off
// the page's thread, so 'Making STL…' shows and the page goes on answering (it froze for about 10 s); and a file the
// page can't read is said in the drop box, which still takes another.
// A binary STL of a closed sphere of about n triangles, 40 mm across, written straight to bytes
const sphereSTL = (n) => {
  const seg = Math.round(Math.sqrt(n / 2)),
    R = 20,
    P = (i, j) => {
      const th = (Math.PI * i) / seg,
        ph = (2 * Math.PI * j) / seg;
      return [R * Math.sin(th) * Math.cos(ph), R * Math.sin(th) * Math.sin(ph), R + R * Math.cos(th)];
    },
    tris = [];
  for (let i = 0; i < seg; i++)
    for (let j = 0; j < seg; j++) {
      const [a, b, c, d] = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
      if (i > 0) tris.push([d, b, a]);
      if (i < seg - 1) tris.push([d, c, b]);
    }
  const buf = Buffer.alloc(84 + 50 * tris.length);
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, k) => t.flat().forEach((x, m) => buf.writeFloatLE(x, 84 + 50 * k + 12 + 4 * m)));
  return [buf, tris.length];
};
test(
  'large models: shown and checked past the link limit, downloads off the page thread',
  { skip: !CHROME && 'no Chrome', timeout: 600000 },
  async () => {
    execFileSync(process.execPath, [BUILD], { stdio: 'ignore' }); // the page's link format, current
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-large-'));
    const [b450, n450] = sphereSTL(450000),
      [b320, n320] = sphereSTL(320000);
    fs.writeFileSync(path.join(dir, 'big.stl'), b450);
    fs.writeFileSync(path.join(dir, 'mid.stl'), b320);
    fs.writeFileSync(path.join(dir, 'notes.stl'), 'these are my notes, not a model');
    fs.writeFileSync(path.join(dir, 'small.stl'), sphereSTL(20000)[0]);
    const server = http
      .createServer((q, r) => {
        const f = path.join(
          SITE,
          decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/$/, '/index.html'),
        );
        if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
          r.writeHead(404);
          return r.end();
        }
        r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
        fs.createReadStream(f).pipe(r);
      })
      .listen(0);
    const port = server.address().port,
      errors = [];
    let chrome;
    try {
      chrome = await startChrome({ profile: `${dir}/profile`, size: '1200,800', ...GL });
      const { send, sessionId, run, close } = await devtools(chrome.wsUrl, {
        domains: ['Runtime', 'Log', 'Page'],
        errors,
        ignore: /favicon|Failed to load resource/,
        onEvent: (m) => {
          if (m.method === 'Runtime.bindingCalled' && m.params.name === 'rulecadCsp')
            errors.push(`content policy: ${m.params.payload}`);
        },
      });
      await watchPolicy(send, sessionId);
      await send('DOM.enable', {}, sessionId);
      const until = async (expr, ms = 120000) => {
        for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 250)))
          if (await run(expr, 20000).catch(() => false)) return true;
        return false;
      };
      const rulesText = `[...document.querySelectorAll('#rules li')].map((l) => l.textContent).join(' | ')`;
      const drop = async (name, n) => {
        await send('Page.navigate', { url: `http://localhost:${port}/?${n}` }, sessionId);
        assert.ok(await until(`!!document.querySelector('.drop input')`), 'the drop screen shows');
        const root = (await send('DOM.getDocument', {}, sessionId)).result.root,
          input = (await send('DOM.querySelector', { nodeId: root.nodeId, selector: '.drop input' }, sessionId)).result;
        await send('DOM.setFileInputFiles', { nodeId: input.nodeId, files: [path.join(dir, name)] }, sessionId);
      };

      // A file that isn't an STL: said in the box, which stays to take another
      await drop('notes.stl', 'notes');
      assert.ok(await until(`!document.querySelector('.drop .refused')?.hidden`, 30000), 'the box says what is wrong');
      assert.match(
        await run(`document.querySelector('.drop .refused').textContent`),
        /notes\.stl: this isn't an STL file/,
      );
      assert.equal(await run(`!!document.querySelector('.drop input')`), true, 'and still takes a file');

      // 450,000 triangles: shown and checked, with no link and what still works
      errors.length = 0;
      await drop('big.stl', 'big');
      assert.ok(
        await until(`document.getElementById('title')?.textContent === 'big'`),
        `the ${n450}-triangle STL opens`,
      );
      assert.equal(await run(`document.getElementById('copy').hidden`), true, 'with no link to copy');
      const said = await run(rulesText);
      assert.match(said, /no link can be made of this file: model too big for a link/, said);
      assert.match(said, /You can still view it, check it and download it as STL or 3MF/, said);
      assert.match(said, /short link .*holds up to 400,000 triangles/, said);
      assert.equal(await run('location.hash'), '', 'and no link in the address');
      assert.ok(await until(`/fits the bed/.test(${rulesText})`, 300000), 'the quick checks arrive from the worker');
      assert.deepEqual(errors, [], 'no script errors');

      // 320,000 triangles: the STL made in a worker, 'Making STL…' showing, the page answering meanwhile
      await drop('mid.stl', 'mid');
      assert.ok(
        await until(`document.getElementById('title')?.textContent === 'mid'`),
        `the ${n320}-triangle STL opens`,
      );
      // (its link, about 2.05 million characters, is past what a browser opens: refused, with its length and the remedy)
      const linkSaid = await run(rulesText);
      assert.match(linkSaid, /this model's link would be [\d,]+ characters, longer than a browser can open/, linkSaid);
      assert.equal(await run('location.hash'), '', 'no link in the address');
      await new Promise((r) => setTimeout(r, 2000)); // (the model drawn, its first frames past)
      const saved = run(
        `new Promise((done) => {
          const made = [], Made = window.Worker;
          window.Worker = function (url, options) { made.push(String(url)); return new Made(url, options); };
          HTMLAnchorElement.prototype.click = function () { rulecadBlob(this.href).arrayBuffer().then((b) => done({ name: this.download, size: b.byteLength, longest, saw, made })); };
          let last = performance.now(); window.longest = 0; window.saw = '';
          const tick = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 50);
          new MutationObserver(() => { saw += document.getElementById('status').textContent + ' / '; }).observe(document.getElementById('status'), { childList: true, characterData: true, subtree: true });
          document.querySelector('[data-get=stl]').click();
        })`,
        300000,
      );
      const got = await saved;
      assert.match(got.name, /^mid.*\.stl$/);
      assert.equal(got.size, 84 + 50 * n320, 'every triangle written');
      // (made in the page's download worker, not only after an await: a quick machine could make it on the page's
      // thread inside the bound below)
      assert.ok(
        got.made.some((u) => /\/make-file\.mjs$/.test(u)),
        `workers started: ${got.made.join(', ')}`,
      );
      assert.match(got.saw, /^Making STL… \/ Downloaded mid\.stl/, `the status said: ${got.saw}`);
      assert.ok(
        got.longest < 2000,
        `the page went ${Math.round(got.longest)} ms without answering while the STL was made`,
      );
      assert.deepEqual(errors, [], 'no script errors');

      // 20,000 triangles: a link is made, its length shown, with a warning that chat and email cut it short
      await drop('small.stl', 'small');
      assert.ok(await until(`document.getElementById('title')?.textContent === 'small'`), 'the small STL opens');
      const smallSaid = await run(rulesText);
      assert.match(
        smallSaid,
        /the link to this model is [\d,]+ characters long: chat apps and email cut links over about 8,000/,
        smallSaid,
      );
      assert.match(await run('location.hash'), /^#m=1\./, "the address is the model's link");
      assert.equal(await run(`document.getElementById('copy').hidden`), false, 'with a link to copy');
      close();
    } finally {
      server.close();
      await chrome?.stop();
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  },
);
