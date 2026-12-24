// @rulecad/topopt, live: the MBB beam optimised step by step in a worker, through the package's own Web Worker entry
// (@rulecad/topopt/worker), so the page stays responsive while it runs. The canvas shows the whole beam (the half the
// optimiser works on, and its mirror image across the line of symmetry); the chart, the compliance falling. The half
// beam is that of Andreassen et al. (2011)'s 88-line code: its left edge is the line of symmetry (held across), its
// bottom right corner rests on a roller (held up), and a unit load pushes down on its top left corner.
import { topoptWorker } from '@rulecad/topopt/worker';

const el = document.getElementById('demo'),
  canvas = el.querySelector('#beam'),
  chart = el.querySelector('#chart'),
  readout = el.querySelector('#readout');
const go = el.querySelector('#run'),
  stop = el.querySelector('#stop'),
  volumeIn = el.querySelector('#volume'),
  filterIn = el.querySelector('#filter');
const nx = 60,
  ny = 20,
  scale = 8;
canvas.width = 2 * nx * scale;
canvas.height = ny * scale;
const ctx = canvas.getContext('2d'),
  image = new ImageData(2 * nx, ny),
  small = document.createElement('canvas');
small.width = 2 * nx;
small.height = ny;
const worker = topoptWorker();
let history = [],
  running = 0;

// The problem: the grid's nodes numbered as @rulecad/fea's grid() numbers them, the longer side changing slowest
function spec(volume, filter) {
  const node = (i, j) => i * (ny + 1) + j,
    dofs = 2 * (nx + 1) * (ny + 1),
    fixed = new Uint8Array(dofs),
    force = new Float64Array(dofs);
  for (let j = 0; j <= ny; j++) fixed[2 * node(0, j)] = 1;
  fixed[2 * node(nx, 0) + 1] = 1;
  force[2 * node(0, ny) + 1] = -1;
  return {
    grid: { nx, ny, h: 1 },
    passive: new Int8Array(nx * ny),
    fixed,
    loads: [{ name: 'load', force, weight: 1, size: 1 }],
    material: { E: 1, nu: 0.3 },
    thickness: 1,
    volume,
    filter,
    penal: 3,
    projection: false,
    steps: 1000,
  };
}

// Densities as a picture: solid white, empty black; row 0 of the grid is the bottom of the beam
function draw(density) {
  for (let j = 0; j < ny; j++)
    for (let X = 0; X < 2 * nx; X++) {
      const i = X < nx ? nx - 1 - X : X - nx,
        v = Math.round(255 * density[j * nx + i]),
        p = 4 * ((ny - 1 - j) * 2 * nx + X);
      image.data[p] = image.data[p + 1] = image.data[p + 2] = v;
      image.data[p + 3] = 255;
    }
  small.getContext('2d').putImageData(image, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
}

// The compliance so far, as a line: from the first step's down to the latest
function plot() {
  const W = 600,
    H = 160,
    pad = 6,
    hi = Math.max(...history),
    lo = Math.min(...history),
    n = Math.max(history.length - 1, 1);
  const pts = history
    .map(
      (c, k) =>
        `${(pad + (k / n) * (W - 2 * pad)).toFixed(1)},${(pad + (1 - (c - lo) / (hi - lo || 1)) * (H - 2 * pad)).toFixed(1)}`,
    )
    .join(' ');
  chart.setAttribute('viewBox', `0 0 ${W} ${H}`);
  chart.innerHTML = `<polyline points="${pts}" fill="none" stroke="#fff" stroke-width="2"/><text x="${W - pad}" y="${H - pad - 4}" fill="#b4b4b4" font-size="13" text-anchor="end">compliance ${hi.toFixed(0)} to ${lo.toFixed(1)}</text>`;
}

function run() {
  worker.cancel(); // (a run still going is stopped: its promise fails, and is left unsaid, below)
  history = [];
  const volume = Number(volumeIn.value),
    filter = Number(filterIn.value),
    me = ++running;
  stop.disabled = false;
  worker
    .optimise(spec(volume, filter), {
      onStep: (s) => {
        if (me !== running) return;
        history.push(s.compliance);
        draw(s.density);
        plot();
        readout.textContent = `step ${s.step}: compliance ${s.compliance.toFixed(2)}, largest change ${s.change.toFixed(3)}`;
      },
    })
    .then(
      (r) => {
        if (me !== running) return;
        readout.textContent = `${r.converged ? 'Settled' : 'Stopped'} after ${r.steps} steps in ${r.seconds.toFixed(1)} s: compliance ${r.history.at(-1).toFixed(2)}, ${(r.volume * 100).toFixed(0)}% of the beam filled.${volume === 0.5 && filter === 1.5 ? ' The 88-line code gives 127 steps and 218.80 for this beam.' : ''}`;
        stop.disabled = true;
      },
      (e) => {
        if (me !== running || e.code === 'worker.cancelled') return;
        readout.textContent = `the run stopped: ${e.message}`;
        stop.disabled = true;
      },
    );
}
go.addEventListener('click', run);
stop.addEventListener('click', () => {
  running++;
  worker.cancel();
  stop.disabled = true;
  readout.textContent = `stopped at step ${history.length}: compliance ${history.at(-1)?.toFixed(2) ?? 'none yet'}`;
});
run();
