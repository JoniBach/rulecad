import { $, el } from './common.mjs';
// (one fastening of a step in words, the fit, its screws, the key and how tight: the function cad order writes with,
// so the page and cad say the same of a printed bolt)
import { fastenerText } from './model-link/model-link.mjs';

// ---------- the build page ----------
// A link as the whole project, beside the model: what to buy, the plates, the wiring sheet, the assembly steps (each
// showing the model at that step, the new part held off along its way on) and the machine's settings. All of it the
// link's data, written as text.
// What this takes apart of the link's build (each list it goes through, each object it reads a field of, each number
// it does sums on) is what @rulecad/model-link checks a link for before the page is given it: BUILD_SECTIONS in its
// fields-machine.mjs. packages/viewer/test/build-sections.test.mjs keeps the two in step (issue #657): it runs this
// function over a full build page and fails on anything taken apart here that the table does not hold, and on anything
// held there that is never read here. Change the two together.
export function buildPage(model, { apply, view, foot, narrow, panel, spin }) {
  const box = $('build'),
    b = model.build,
    btn = $('buildbtn');
  const section = (title, ...kids) => {
    const s = el('section');
    s.append(el('h2', null, title), ...kids);
    return s;
  };
  const table = (heads, rows) => {
    const w = el('div', 'wrap'),
      t = el('table'),
      head = el('tr');
    head.append(...heads.map((h) => el('th', null, h)));
    t.append(head);
    for (const r of rows) {
      const tr = el('tr');
      tr.append(
        ...r.map((c) => {
          const td = el('td', typeof c === 'number' ? 'num' : null, c == null ? '' : String(c));
          return td;
        }),
      );
      t.append(tr);
    }
    w.append(t);
    return w;
  };
  const trouble = (x) => el('p', 'problem-line', `Couldn't make this part of the page: ${x.error}`);
  const head = el('div', 'buildhead'),
    close = el('button', null, 'Close');
  head.append(el('h2', null, 'Build'), close);
  const parts = [head];
  // Each part of the page made on its own: one the page can't read (a link from a newer or older cad) says so in its
  // place, and the rest still shows
  const attempt = (title, make) => {
    const before = parts.length;
    try {
      make();
    } catch (e) {
      parts.length = before;
      parts.push(
        section(
          title,
          trouble({ error: `the link's data for it isn't in the form this page reads (${e?.message ?? e})` }),
        ),
      );
    }
  };
  // What to buy
  const L = b.list;
  attempt('What to buy', () => {
    if (L?.error) parts.push(section('What to buy', trouble(L)));
    else if (L) {
      const kids = [];
      if (L.bought?.length)
        kids.push(
          el('h3', null, 'Bought'),
          table(
            ['Qty', 'Part', 'What', 'Items'],
            L.bought.map((x) => [
              x.qty,
              `${x.set}${x.variant ? ` (${x.variant})` : ''}${x.have ? ', in hand' : ''}`,
              x.part,
              x.items.join(', '),
            ]),
          ),
        );
      if (L.fasteners?.length)
        kids.push(
          el('h3', null, 'Fasteners'),
          table(
            ['Qty', 'Fastener', 'Grams', 'Buy', 'Where'],
            L.fasteners.map((x) => [
              x.qty,
              x.fastener,
              x.mass ?? '',
              x.packs ? `${x.packs} × ${L.totals.pack.size}, ${x.spare} spare` : '',
              x.from.join('; '),
            ]),
          ),
        );
      if (L.wires?.length)
        kids.push(
          el('h3', null, 'Wire'),
          table(
            ['mm', 'Gauge', 'Runs'],
            L.wires.map((x) => [x.length, x.gauge ?? 'not given', x.runs.join(', ')]),
          ),
        );
      // (each plastic under its own heading; a part that names none, or a list from before parts did, in the project's)
      const plasticOf = (x) => x.material ?? L.totals.material;
      for (const plastic of new Set((L.printed ?? []).map(plasticOf)))
        kids.push(
          el('h3', null, `Printed (${plastic})`),
          table(
            ['Grams', 'Minutes', 'Part'],
            L.printed.filter((x) => plasticOf(x) === plastic).map((x) => [x.grams, x.minutes, x.id]),
          ),
        );
      if (L.unprinted?.length)
        kids.push(
          el('h3', null, 'Not printed'),
          table(
            ['Grams', 'Material', 'Part'],
            L.unprinted.map((x) => [x.grams, x.material, x.id]),
          ),
        );
      kids.push(
        el(
          'p',
          null,
          `${L.totals.printedGrams} g printed, about ${L.totals.minutes} min of printing, ${L.totals.unprintedGrams ? `${L.totals.unprintedGrams} g not printed, ` : ''}${L.totals.fixingsGrams ? `${L.totals.fixingsGrams} g of fixings, ` : ''}${L.totals.machineGrams} g as a machine${L.totals.noMassFor ? ` (no mass for ${L.totals.noMassFor.join(', ')})` : ''}.`,
        ),
      );
      parts.push(section('What to buy', ...kids));
    }
  });
  // The cut list: each mark of beam, the bars to buy with the cuts on each, and each mark's cut-and-drill sheet
  const C = L && !L.error ? L.cut : null,
    BS = b.beams;
  attempt('Cut list', () => {
    if (C) {
      const mmf = (x) => String(+Number(x).toFixed(2)),
        kids = [
          table(
            ['Mark', 'Qty', 'Profile', 'mm', 'g each', 'Work', 'Items'],
            C.marks.map((m) => [
              m.mark,
              m.count,
              m.profile,
              m.length,
              m.grams ?? '',
              m.ops.length ? m.ops.join('; ') : 'cut square',
              m.items.join(', '),
            ]),
          ),
        ];
      for (const st of C.stock) {
        kids.push(
          el(
            'h3',
            null,
            `${st.label ?? st.profile}: buy ${st.buy.map((x) => `${x.count} × ${mmf(x.length)} mm`).join(', ')}`,
          ),
        );
        kids.push(
          table(
            ['Bar', 'mm', 'Cuts, in order', 'Offcut'],
            st.bars.map((x, i) => [
              i + 1,
              x.length,
              x.cuts.map((c) => `${c.mark} ${mmf(c.length)} (${c.item})`).join(', '),
              mmf(x.offcut),
            ]),
          ),
        );
      }
      kids.push(
        el(
          'p',
          null,
          `Kerf ${C.rules.kerf.value} mm at every cut, ${C.rules.trim.value} mm trimmed off each bar's first end.`,
        ),
      );
      if (BS?.error) kids.push(trouble(BS));
      else if (BS?.sheets?.length)
        kids.push(
          el('h3', null, 'Cut-and-drill sheets'),
          table(
            ['Mark', 'Items', 'Sheet'],
            BS.sheets.map((x) => [
              x.mark,
              x.items.join(', '),
              x.written ? x.file : `${x.file} (not written yet: cad beams)`,
            ]),
          ),
        );
      parts.push(section('Cut list', ...kids));
    }
  });
  // Plates
  const PL = b.plates;
  attempt('Plates', () => {
    if (PL?.error) parts.push(section('Plates', trouble(PL)));
    else if (PL)
      parts.push(
        section(
          'Plates',
          ...PL.plates.flatMap((p) => {
            const NS = 'http://www.w3.org/2000/svg',
              svg = document.createElementNS(NS, 'svg'),
              tag = (n, a) => {
                const e = document.createElementNS(NS, n);
                for (const [k, v] of Object.entries(a)) e.setAttribute(k, v);
                return e;
              };
            svg.setAttribute('viewBox', `0 0 ${PL.bed} ${PL.bed}`);
            svg.setAttribute('class', 'bed');
            for (const q of p.parts) {
              const r = tag('rect', {
                  x: q.x,
                  y: PL.bed - q.y - q.d,
                  width: q.w,
                  height: q.d,
                  fill: 'rgba(255,255,255,0.12)',
                  stroke: '#b4b4b4',
                  'stroke-width': 0.6,
                }),
                t = tag('title', {});
              t.textContent = `${q.id}: ${q.w} × ${q.d} mm`;
              r.append(t);
              const lab = tag('text', {
                x: q.x + q.w / 2,
                y: PL.bed - q.y - q.d / 2,
                'font-size': Math.min(8, q.d * 0.5),
                'text-anchor': 'middle',
                'dominant-baseline': 'middle',
              });
              lab.textContent = q.id;
              svg.append(r, lab);
            }
            return [
              el('h3', null, `${p.name} (${p.filament})`),
              el(
                'p',
                null,
                `${p.parts.length} part${p.parts.length === 1 ? '' : 's'}, ${p.grams} g, about ${p.minutes} min`,
              ),
              svg,
            ];
          }),
          el('p', null, `Parts ${PL.gap} mm apart. Print each with cad export <project>/<plate>.`),
        ),
      );
  });
  // Wiring
  attempt('Wiring', () => {
    if (b.wires?.error) parts.push(section('Wiring', trouble(b.wires)));
    else if (b.wires?.length)
      parts.push(
        section(
          'Wiring',
          table(
            ['Wire', 'From', 'To', 'mm', 'Gauge', 'Cores', 'Colour', 'Connectors', 'Board pins', 'Carries'],
            b.wires.map((w) => [
              w.id,
              w.from,
              w.to,
              w.length,
              w.gauge ?? '',
              w.conductors,
              w.colour ?? '',
              Array.isArray(w.connectors) ? w.connectors.join(' to ') : (w.connectors ?? ''),
              w.pins ?? '',
              `${Number(w.current.toFixed(2))} A, ${w.why}`,
            ]),
          ),
        ),
      );
  });
  // Steps
  const O = b.order;
  attempt('Assembly', () => {
    if (O) {
      if (O.error) parts.push(section('Assembly', trouble(O)));
      else if (O.stuck) parts.push(section('Assembly', el('p', 'problem-line', O.stuck.text)));
      else {
        const ol = el('ol', 'steps');
        O.steps.forEach((st, i) => {
          const li = el('li'),
            but = el('button');
          but.append(
            `${st.n}. ${st.items.join(', ')}${st.object && !st.items.includes(st.object) ? ` (${st.object})` : ''}`,
          );
          if (st.load?.length) but.append(el('span', 'fix', `First, ${st.load.join('; ')}`));
          if (st.fasteners.length) but.append(el('span', 'fix', st.fasteners.map(fastenerText).join('; ')));
          const shown = new Set(O.steps.slice(0, i + 1).flatMap((x) => x.items));
          but.onclick = () => {
            const on = view.step?.n === st.n;
            view.step = on ? null : { n: st.n, shown, now: new Set(st.items), dir: st.dir };
            if (!on) spin(false);
            box.querySelectorAll('ol.steps button').forEach((x) => x.classList.toggle('on', !on && x === but));
            apply();
          };
          li.append(but);
          ol.append(li);
        });
        parts.push(section('Assembly', ol));
      }
    }
  });
  // A frame, from bars to square: numbered steps (cut, drill, sides built flat, nuts to load, joins, diagonals, the rest),
  // the tightening of each kind of join, and each bay's diagonals
  const FR = b.frame;
  attempt('Building the frame', () => {
    if (FR?.error) parts.push(section('Building the frame', trouble(FR)));
    else if (FR?.stuck) parts.push(section('Building the frame', el('p', 'problem-line', FR.stuck.text)));
    else if (FR) {
      // each step a button, as the assembly's are: it shows what is in view then (the side on the bench, or the frame so
      // far), with what goes on in it held off along its way
      const ol = el('ol', 'steps frame-steps');
      for (const st of FR.steps) {
        const li = el('li', st.kind),
          but = el('button');
        but.append(`${st.n}. ${st.text}`);
        for (const l of st.lines ?? []) but.append(el('span', 'fix', l));
        if (st.shown?.length)
          but.onclick = () => {
            const on = view.step?.n === st.n;
            view.step = on ? null : { n: st.n, shown: new Set(st.shown), now: new Set(st.now), dir: st.dir };
            if (!on) spin(false);
            box.querySelectorAll('ol.steps button').forEach((x) => x.classList.toggle('on', !on && x === but));
            apply();
          };
        li.append(but);
        ol.append(li);
      }
      const kids = [ol];
      for (const x of FR.notFlat ?? [])
        kids.push(el('p', null, `The bay of ${x.name} is built on the frame, not flat: ${x.why}`));
      if (FR.torques?.length)
        kids.push(
          el('h3', null, 'Tightening, by kind of join'),
          table(
            ['Join', 'Joins', 'Screws', 'Key', 'N m', 'Why'],
            FR.torques.map((t) => [t.kind, t.joins, t.fasteners.join(', '), t.key, t.torque, t.why]),
          ),
        );
      if (FR.bays?.length)
        kids.push(
          el('h3', null, 'Diagonals'),
          table(
            ['Bay', 'Opening, mm', 'Each diagonal, mm', 'Accept up to, mm'],
            FR.bays.map((x) => [x.name, `${x.width} × ${x.height}`, x.diagonal, x.accept]),
          ),
        );
      parts.push(section('Building the frame', ...kids));
    }
  });
  // Settings
  const M = b.machine;
  attempt('Machine settings', () => {
    if (M?.error) parts.push(section('Machine settings', trouble(M)));
    else if (M)
      parts.push(
        section(
          'Machine settings',
          el(
            'p',
            null,
            `${M.kinematics} machine, tool ${M.tool}, speed ${M.task.speed ?? '?'} mm/s, accuracy ${M.task.accuracy ?? '?'} mm, acceleration ${M.task.accel} mm/s²`,
          ),
          table(
            ['Axis', 'Motor', 'Steps per', 'Range', 'Max steps/s', 'Micro', 'Ratio', 'Homing'],
            M.axes.map((a) => [
              a.name,
              a.model,
              `${a.stepsPerUnit} per ${a.unit}`,
              `${a.limits[0]} to ${a.limits[1]} ${a.unit}`,
              a.maxRate,
              `1/${a.microsteps}`,
              a.ratio,
              a.homing ? `${a.homing.endstop}, ${a.homing.direction > 0 ? '+' : '-'}` : 'none',
            ]),
          ),
        ),
      );
  });
  box.replaceChildren(...parts);
  let panelWas = false; // the parts panel makes way (on a phone, the footer too), and comes back with it
  const set = (on) => {
    if (on) panelWas = !$('panel').hidden;
    box.hidden = !on;
    if (on) panel(false);
    if (narrow.matches) foot.hidden = on;
    if (!on) {
      if (panelWas) panel(true);
      view.step = null;
      box.querySelectorAll('ol.steps button.on').forEach((x) => x.classList.remove('on'));
      apply();
    }
  };
  btn.hidden = false;
  btn.onclick = () => set(box.hidden);
  close.onclick = () => set(false);
}
