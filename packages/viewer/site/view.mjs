// The model page: decode the link, draw the model (dark faces, ink creases, turning slowly; drag to turn it yourself),
// with a parts panel to show, hide and restyle each part, tick the parts a download holds, make print files (STL,
// or a 3MF in Bambu Studio's layout) in the browser, and slice it layer by layer with its islands in red. Nothing is uploaded:
// the model lives in the link (or, for a short link, in the Gist it names).
// This module opens the page; each part of it is a module of its own: project.mjs (the model, its parts panel and its
// controls, with scene.mjs and parts-list.mjs), slicing.mjs, motion.mjs, wires.mjs, drawing.mjs (a machine's pen, with
// strip.mjs and playback.mjs, loaded only for a link that has one), build-page.mjs, split.mjs, rules-sheet.mjs and
// flat-views.mjs, sharing common.mjs.
import {
  parseHash,
  decode,
  encode,
  fromGist,
  fromTriangles,
  fromSTL,
  filename,
  LIMITS,
  fabName,
} from './model-link/model-link.mjs';
import { $, status, saveBlob, gridNote } from './common.mjs';
import { show } from './project.mjs';
import { split } from './split.mjs';
import { flatViews } from './flat-views.mjs';
import { printcheckWorker } from './printcheck/worker.mjs';

// A board's fab zip, as the link carries it: the bytes saved as they are, under a name JLCPCB's upload takes (older
// links carry names with @ and dots, which it refuses)
function saveFab(f) {
  const bytes = Uint8Array.from(atob(f.zip), (c) => c.charCodeAt(0));
  saveBlob(bytes, 'application/zip', fabName(f.name));
  status(`Downloaded ${fabName(f.name)}: upload it to JLCPCB as it is`);
}

// The file is made in a worker (make-file.mjs): mending a large model's parts takes seconds, and on the page's own
// thread the page froze and 'Making STL…' never showed. A failure carries size: true where the worker says it is one
// of size (more things than one bed takes, or more than the browser could hold)
const makeFile = (model, kind, keep) =>
  new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./make-file.mjs', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) reject(Object.assign(new Error(data.error), { size: !!data.size }));
      else resolve(data.bytes);
    };
    worker.onerror = (e) => {
      e.preventDefault?.();
      worker.terminate();
      reject(new Error(`the page couldn't make it (${e.message || 'its worker failed to start'})`));
    };
    worker.postMessage({ model, kind, keep });
  });

// A print file of the parts ticked (pick: { keep, name }), or of every printed part
async function download(model, kind, pick = {}) {
  if (pick.keep && !pick.keep.size) return status('Tick the parts to download in the parts panel');
  status(`Making ${kind.toUpperCase()}…`);
  let bytes;
  try {
    bytes = await makeFile(model, kind, pick.keep);
  } catch (e) {
    // (fewer parts cure only a failure of size; any other, a worker that did not start among them, is said as it is:
    // until issue #870 every failure ended "Tick fewer parts", whatever its cause)
    const fewer = e.size ? ' Tick fewer parts in the parts panel' : '';
    return status(`No ${kind.toUpperCase()}: ${e.message}.${fewer}`);
  }
  const name = filename(model, kind, pick.name);
  saveBlob(bytes, kind === '3mf' ? 'model/3mf' : 'model/stl', name);
  status(`Downloaded ${name}`);
}

async function main() {
  const { token: long, gist, get } = parseHash(location.hash);
  let model,
    token = long;
  const warnings = [];
  try {
    if (!token && gist) token = await fromGist(gist); // a short link: the data is in a Gist
    if (!token) return welcome();
    model = await decode(token, { warnings }); // (fields this page doesn't read are left out, and named here)
  } catch (e) {
    return problem(e.message);
  }
  // (and the page made from it: a link the checks let through that the page still can't show says so, rather than
  // stopping half drawn over an empty stage)
  try {
    open(model, gist ? `#s=${gist}` : `#m=${token}`);
    if (warnings.length) {
      // (past the first few, one warning stands for the rest: values.more, how many)
      const count = warnings.reduce((n, w) => n + (w.values.more ?? 1), 0),
        named = warnings.map((w) => (w.values.more ? `${w.values.path} and ${w.values.more - 1} more` : w.values.path));
      const said = `This link holds ${count === 1 ? 'a field' : `${count} fields`} this page doesn't read (${named.join(', ')}), left out: it may have been made by a newer version of cad.`;
      $('note').textContent = [$('note').textContent, said].filter(Boolean).join(' ');
      $('about').hidden = false;
    }
    if (get === 'stl' || get === '3mf') download(model, get); // older links: every printed part
  } catch (e) {
    problem(unshown(e));
  }
}

// What to say when the page itself fails on a link: the page's own fault, or a link made by a newer or older cad.
// The script's words (a TypeError) mean nothing to the person opening the link, so they come last, to report.
const unshown = (e) =>
  `This page couldn't show the model in this link: its data isn't in the form this page reads. The link may have been made by a newer or older version of cad, or edited by hand. If it came straight from cad, please report it at github.com/JoniBach/rulecad/issues, quoting: ${e?.message ?? e}`;

function problem(message) {
  document.body.innerHTML = `<div class="problem"></div>`;
  document.querySelector('.problem').textContent = message;
}

// A dropped file's print check, in the rules panel
function showFindings(findings) {
  $('rules').replaceChildren(
    ...findings.map((f) => {
      const li = document.createElement('li'),
        b = document.createElement('b');
      b.textContent = { pass: '✓', warn: '!', fail: '✗', info: '·' }[f.level];
      li.append(b, ` ${f.text}`);
      return li;
    }),
  );
}

function open(model, hash, findings) {
  split();
  const project = show(model);
  flatViews(model);
  if (findings) showFindings(findings);
  for (const b of document.querySelectorAll('[data-get]'))
    b.addEventListener('click', () => download(model, b.dataset.get, project.picked()));
  // A board's files for the fab: a button each, before the 3D downloads
  const actions = document.querySelector('.actions'),
    fabs = Array.isArray(model.fab) ? model.fab : [];
  fabs.forEach((f) => {
    const b = Object.assign(document.createElement('button'), {
      className: 'fab',
      textContent: fabs.length > 1 ? `Download for JLCPCB: ${f.name.replace(/-fab\.zip$/, '')}` : 'Download for JLCPCB',
      title: `${f.name}: Gerbers, drill files, parts list and placement, ready to upload`,
    });
    b.addEventListener('click', () => saveFab(f));
    actions.insertBefore(b, actions.firstChild);
  });
  $('grid-note').textContent = gridNote(model.q); // (under the downloads: how finely the link holds its corners)
  $('copy').addEventListener('click', async () => {
    const link = `${location.origin}${location.pathname}${hash}`;
    await navigator.clipboard.writeText(link);
    status(link.length > TOO_LONG ? `Link copied: it is ${tooLong(link.length)}` : 'Link copied'); // short stays short
  });
}

// Past about 8,000 characters chat apps and email cut a link short or refuse it (cad link warns at the same length)
const TOO_LONG = 8000;
const thousands = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
const tooLong = (n) =>
  `${thousands(n)} characters long: chat apps and email cut links over about ${thousands(TOO_LONG)} characters short, so send the STL file itself, or a short link (cad link --short keeps the model in a GitHub Gist).`;

// No link: drop an STL (or choose one) to see it, check it for printing and make a link. Nothing leaves the browser.
// A file of any size up to DROP is read, shown and checked; a link is made of it only within a link's limits (the
// triangles a link holds, LIMITS.triangles, and the length a browser opens, LIMITS.address). Past DROP the page itself
// would run out of memory (each triangle is drawn and checked as well as kept).
const DROP = 2e6;
const PRINTER = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 }; // a common FDM printer
// Above the drop zone, what rulecad is, a few models to open and the way to the docs and the source (issue #432: a
// visitor sent here by the README found only the drop zone). Its words are fixed: nothing from a link is written as HTML.
function welcome() {
  const intro = document.createElement('header'),
    box = document.createElement('label');
  intro.className = 'welcome';
  intro.innerHTML =
    '<h1>rulecad</h1>' +
    '<p>Design things to 3D print as code, where every measurement says which rule it comes from. Check that they print ' +
    'and fit, and share them as links that open on this page.</p>' +
    '<nav aria-label="Examples" hidden><h2>Open an example</h2><ul></ul></nav>' +
    '<p class="links"><a href="https://jonibach.github.io/rulecad/docs/">Read the docs</a>' +
    '<a href="https://github.com/JoniBach/rulecad">rulecad on GitHub</a></p>';
  box.className = 'problem drop';
  box.innerHTML =
    '<span>Drop an STL file here, or choose one, to see it, check it for printing and make a link to share.<br>' +
    '<small>Nothing is uploaded: the model stays in your browser, and in the link.</small></span>' +
    '<span class="refused" role="alert" hidden></span><input type="file" accept=".stl" hidden>';
  const welcomePage = document.createElement('main');
  welcomePage.className = 'welcome-page';
  welcomePage.append(intro, box);
  document.body.replaceChildren(welcomePage);
  document.title = 'rulecad: open a model';
  examples(intro.querySelector('nav'));
  // A file the page can't read (not an STL, damaged, too big) is said in the box, which still takes another file
  // (or, once a model is shown, on the status line)
  const refuse = (message) =>
    box.isConnected
      ? Object.assign(box.querySelector('.refused'), { textContent: message, hidden: false })
      : status(message);
  let checking = null; // (the print check of the model last dropped, in its worker)
  const take = async (file) => {
    if (!file) return;
    // (a binary STL of DROP triangles is 100 MB; a text one of that size holds far fewer)
    if (file.size > 84 + 50 * DROP)
      return refuse(
        `${file.name} is ${Math.round(file.size / 1e6)} MB: more than this page can read (${Math.round((84 + 50 * DROP) / 1e6)} MB, a binary STL of ${thousands(DROP)} triangles). Make it lighter first (decimate or simplify it in your modelling program or slicer), or save it as a binary STL.`,
      );
    let tris;
    try {
      tris = fromSTL(await file.arrayBuffer(), { limit: DROP });
    } catch (e) {
      return refuse(
        /triangles: more than/.test(e.message)
          ? `${file.name} holds ${e.message.split(' ')[0]} triangles: more than this page can show (${thousands(DROP)}). Make it lighter first (decimate or simplify it in your modelling program or slicer).`
          : `${file.name}: ${e.message}.`,
      );
    }
    try {
      const name = file.name.replace(/\.stl$/i, '');
      const model = { title: name, src: file.name, ...fromTriangles(tris) };
      // the link, without reloading, only within a link's limits; a model past them is still shown and checked here,
      // and downloaded, with no link to copy
      let hash = '',
        linkNote;
      try {
        hash = `#m=${await encode(model)}`;
        history.replaceState(null, '', hash);
        const length = location.href.length;
        linkNote =
          length > TOO_LONG
            ? { level: 'warn', text: `the link to this model is ${tooLong(length)}` }
            : { level: 'info', text: `the link to this model is ${thousands(length)} characters long` };
      } catch (e) {
        linkNote = {
          level: 'warn',
          text: `no link can be made of this file: ${e.message}. You can still view it, check it and download it as STL or 3MF here${/Gist/.test(e.message) ? '' : `; a short link (made with cad link --short, its data in a GitHub Gist) holds up to ${thousands(LIMITS.triangles)} triangles`}.`,
        };
      }
      document.body.replaceChildren(...page.cloneNode(true).childNodes);
      if (!hash) $('copy').hidden = true;
      // The page up and turning at once; the checks off the page's thread (on a large or open mesh even the quick ones
      // take seconds, #512): the quick checks (no slicing) in place of 'checking…' when they come, then the whole
      // check, sliced, in place of those
      const said = {
          level: 'pass',
          text: `checked for a ${PRINTER.bed} mm bed, ${PRINTER.overhang}° overhangs, ${PRINTER.bridge} mm bridges, Z up`,
        },
        tail = [said, linkNote];
      open(model, hash, [{ level: 'info', text: 'checking…' }, ...tail]);
      // (through @rulecad/printcheck's own worker entry, copied into printcheck/ by scripts/build.mjs: the quick checks
      // are asked first, and the worker answers in turn; a model dropped meanwhile stops this one's checks)
      checking?.close();
      const checks = printcheckWorker(),
        flat = Float32Array.from(tris.flat(2));
      checking = checks;
      let done = false;
      checks.check(flat, PRINTER, { slice: false }).then(
        (quick) => {
          if (done || checking !== checks) return;
          showFindings([
            ...quick.filter((f) => f.code !== 'print.unsliced'),
            { level: 'info', text: 'slicing it, layer by layer…' },
            ...tail,
          ]);
        },
        () => {}, // (said by the whole check, below)
      );
      checks.check(flat, PRINTER).then(
        (findings) => {
          done = true;
          if (checking !== checks) return;
          checks.close();
          showFindings([...findings, ...tail]);
        },
        (e) => {
          done = true;
          if (checking !== checks || e.code === 'worker.cancelled') return;
          checks.close();
          showFindings([{ level: 'warn', text: `the check stopped: ${e.message}` }, ...tail]);
        },
      );
    } catch (e) {
      problem(e.message);
    }
  };
  box.querySelector('input').addEventListener('change', (e) => take(e.target.files[0]));
  addEventListener('dragover', (e) => {
    e.preventDefault();
    box.classList.add('over');
  });
  addEventListener('dragleave', () => box.classList.remove('over'));
  addEventListener('drop', (e) => {
    e.preventDefault();
    take(e.dataTransfer.files[0]);
  });
}
// The example models: examples.json beside the page, a list of { title, hash }, which the docs build writes from the
// kit's own designs (the viewer's own copy is empty, so a page hosted elsewhere offers none). Each hash must be a long
// link's fragment and nothing else, and its title is written as text, so a list edited by hand can't make the page
// open anything else.
async function examples(nav) {
  let list;
  try {
    const r = await fetch('examples.json');
    list = r.ok ? await r.json() : [];
  } catch {
    return; // (no list: the welcome goes without examples)
  }
  const items = (Array.isArray(list) ? list : [])
    .filter((e) => typeof e?.title === 'string' && typeof e.hash === 'string' && /^#m=\d+\.[\w-]+$/.test(e.hash))
    .slice(0, 3)
    .map((e) => {
      const li = document.createElement('li');
      li.append(Object.assign(document.createElement('a'), { href: e.hash, textContent: e.title.slice(0, 60) }));
      return li;
    });
  if (!items.length) return;
  nav.querySelector('ul').replaceChildren(...items);
  nav.hidden = false;
}
const page = document.body.cloneNode(true); // the page as it loads, to restore after the drop screen

window.addEventListener('hashchange', () => location.reload());
// The page says when it has finished starting (data-ready on its root element): main() has run to its end and the
// frame after it, the model's first, has been drawn. Until then boot.js puts any error the script reports on the
// status line, whatever is drawn by then; after it, a fault is said by the part of the page it happens in.
main().then(() => requestAnimationFrame(() => document.documentElement.setAttribute('data-ready', '')));
