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
  stl,
  threemf,
  filename,
  fabName,
} from './model-link/model-link.mjs';
import { $, status, saveBlob } from './common.mjs';
import { show } from './project.mjs';
import { split } from './split.mjs';
import { flatViews } from './flat-views.mjs';

// A print file of the parts ticked (pick: { keep, name }), or of every printed part
// A board's fab zip, as the link carries it: the bytes saved as they are, under a name JLCPCB's upload takes (older
// links carry names with @ and dots, which it refuses)
function saveFab(f) {
  const bytes = Uint8Array.from(atob(f.zip), (c) => c.charCodeAt(0));
  saveBlob(bytes, 'application/zip', fabName(f.name));
  status(`Downloaded ${fabName(f.name)}: upload it to JLCPCB as it is`);
}

async function download(model, kind, pick = {}) {
  if (pick.keep && !pick.keep.size) return status('Tick the parts to download in the parts panel');
  status(`Making ${kind.toUpperCase()}…`);
  let bytes;
  try {
    // (a 3MF lays the parts picked out on the bed, and refuses, in words, a set that can't fit one)
    bytes = kind === '3mf' ? await threemf(model, pick.keep) : stl(model, pick.keep);
  } catch (e) {
    return status(`No ${kind.toUpperCase()}: ${e.message}. Tick fewer parts in the parts panel`);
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
  $('copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(`${location.origin}${location.pathname}${hash}`);
    status('Link copied'); // short stays short
  });
}

// No link: drop an STL (or choose one) to see it, check it for printing and make a link. Nothing leaves the browser.
const PRINTER = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 }; // a common FDM printer
function welcome() {
  const box = document.createElement('label');
  box.className = 'problem drop';
  box.innerHTML =
    '<span>Drop an STL file here, or choose one, to see it, check it for printing and make a link to share.<br>' +
    '<small>Nothing is uploaded: the model stays in your browser, and in the link.</small></span><input type="file" accept=".stl" hidden>';
  document.body.replaceChildren(box);
  const take = async (file) => {
    if (!file) return;
    try {
      const tris = fromSTL(await file.arrayBuffer()),
        name = file.name.replace(/\.stl$/i, '');
      const model = { title: name, src: file.name, ...fromTriangles(tris) };
      // the link, without reloading; a model no link can hold (encode() refuses what the page couldn't open) is still
      // shown and checked here, with no link to copy
      let hash = '',
        noLink = null;
      try {
        hash = `#m=${await encode(model)}`;
        history.replaceState(null, '', hash);
      } catch (e) {
        noLink = { level: 'warn', text: `no link can be made of this file: ${e.message}` };
      }
      document.body.replaceChildren(...page.cloneNode(true).childNodes);
      if (noLink) $('copy').hidden = true;
      // The page up and turning at once; the checks off the page's thread (on a large or open mesh even the quick ones
      // take seconds, #512): the quick checks (no slicing) in place of 'checking…' when they come, then the whole
      // check, sliced, in place of those
      const said = {
          level: 'pass',
          text: `checked for a ${PRINTER.bed} mm bed, ${PRINTER.overhang}° overhangs, ${PRINTER.bridge} mm bridges, Z up`,
        },
        tail = [said, ...(noLink ? [noLink] : [])];
      open(model, hash, [{ level: 'info', text: 'checking…' }, ...tail]);
      const worker = new Worker(new URL('./check.mjs', import.meta.url), { type: 'module' }),
        flat = Float32Array.from(tris.flat(2));
      worker.onmessage = ({ data }) => {
        if (data.quick) {
          showFindings([
            ...data.quick.filter((f) => f.code !== 'print.unsliced'),
            { level: 'info', text: 'slicing it, layer by layer…' },
            ...tail,
          ]);
          return;
        }
        worker.terminate();
        showFindings(
          data.findings
            ? [...data.findings, ...tail]
            : [{ level: 'warn', text: `the check stopped: ${data.error}` }, ...tail],
        );
      };
      worker.postMessage({ tris: flat, printer: PRINTER }, [flat.buffer]);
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
const page = document.body.cloneNode(true); // the page as it loads, to restore after the drop screen

window.addEventListener('hashchange', () => location.reload());
main();
