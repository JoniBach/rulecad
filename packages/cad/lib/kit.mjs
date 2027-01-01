// A kit: one folder that holds everything a person needs to build an assembly, to hand to someone who never opens the
// model. exports/<project>/<assembly>-kit/:
//   README.md            the build page: what the checks say, what to buy, what to print, the cut list, the drilling
//                        and tapping, and the build in numbered steps with the torques and the diagonals to measure
//   buy.csv              the shopping list as a table: bars, bought parts, screws, nuts and inserts in packs
//   print/<plate>.3mf    each plate of printed parts, by material (cad plates), and the beams' jigs on their own plates
//   sheets/beam-<m>.svg  each mark of beam's cut-and-drill sheet, to scale (print at 100%)
//   pictures/            with --pictures: the whole, and each step of the build that shows something
// Written only for an assembly that cad check passes with nothing failing: a kit of a failing design is refused by name.
import path from 'node:path';
import { paths, wsRoot } from './workspace.mjs';
import { CadError } from './errors.mjs';
import { buildAssembly } from './assembly.mjs';
import { shoppingList, flowText } from './list.mjs';
import { platesOf, checkPlate, nameSaid } from './plates.mjs';
import { cutListOf, writeBeamSheets, marksInside } from './beams.mjs';
import { writeJigs } from './jigs.mjs';
import {
  frameBuild,
  frameStepPictures,
  buildsInside,
  insideSaid,
  withInside,
  toldInside,
  directlyInside,
} from './framebuild.mjs';
import { orderOf, isBuilt } from './order.mjs';
import { withPreload } from './slotnuts.mjs';
import { threemf, slotOf } from './threemf.mjs';
import { companions } from './fittings.mjs';
import { writeOutput, copyOutput, removeOutputFolder } from './own-files.mjs';
import { mm2 as mm } from './helpers.mjs';

// What there is to print, each plastic's grams: "120 g of PLA and 14 g of PETG"
const printedSays = ({ totals }) => {
  const each = Object.entries(totals.materials);
  return each.length
    ? each.map(([name, g]) => `${mm(g)} g of ${name.toUpperCase()}`).join(' and ')
    : `${mm(totals.printedGrams)} g of ${totals.material.toUpperCase()}`;
};
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const cell = (x) =>
  String(x ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\n/g, ' ');
// The upright beams (placed by their ends, running up z) and the corner each stands at, seen from above: left and right
// by x, front and back by y (the front the side of least y), where the uprights stand in two rows that way
function uprightPlan(s, marks) {
  const isVec = (v) =>
    Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x));
  const ups = (s.items ?? []).filter(
    (it) =>
      it.beam &&
      isVec(it.from) &&
      isVec(it.to) &&
      Math.abs(it.from[0] - it.to[0]) < 1e-6 &&
      Math.abs(it.from[1] - it.to[1]) < 1e-6 &&
      Math.abs(it.to[2] - it.from[2]) > 1e-6,
  );
  if (ups.length < 2) return null;
  const xs = [...new Set(ups.map((u) => +u.from[0].toFixed(3)))].sort((a, b) => a - b),
    ys = [...new Set(ups.map((u) => +u.from[1].toFixed(3)))].sort((a, b) => a - b);
  const side = (v, list, lo, hi) => (list.length === 2 ? (Math.abs(v - list[0]) < 1e-3 ? lo : hi) : null);
  const rows = ups.map((u) => {
    const fb = side(u.from[1], ys, 'front', 'back'),
      lr = side(u.from[0], xs, 'left', 'right');
    return [
      u.id,
      [fb, lr].filter(Boolean).join(' ') || 'see x, y',
      `${mm(u.from[0])}, ${mm(u.from[1])}`,
      marks.find((m) => m.items.includes(u.id))?.mark ?? '',
    ];
  });
  const down = ups.every((u) => u.from[2] < u.to[2]) ? ' Each upright stands with its end a down.' : '';
  return {
    rows,
    said: `Seen from above, x to the right and y away from you: the front is the side nearest you (least y), the left the side of least x.${down}`,
  };
}
const table = (heads, rows) => [
  `| ${heads.join(' | ')} |`,
  `|${heads.map(() => '---').join('|')}|`,
  ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`),
];
const csv = (rows) =>
  rows
    .map((r) =>
      r
        .map((x) => {
          const t = String(x ?? '');
          return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
        })
        .join(','),
    )
    .join('\n');

// Where each upright stands: a plan of the frame's corners, so the build is followed without the pictures
function uprightLines(s, marks, level) {
  const plan = uprightPlan(s, marks);
  return plan
    ? [
        `${level} Where the uprights stand`,
        '',
        plan.said,
        '',
        ...table(['Upright', 'Corner', 'x, y (mm, its centre line)', 'Mark'], plan.rows),
        '',
      ]
    : [];
}

// A frame's build (frameBuild's): its steps, the tightening of each kind of join, and the diagonals of each bay
function frameLines(frame, { pads, local, pics }) {
  const out = [];
  for (const st of frame.steps) {
    out.push(`${st.n}. ${local(st.text)}`);
    for (const l of st.lines ?? []) out.push(`   - ${local(l)}`);
    // (a pad of an assembly inside this one goes on with that assembly's item)
    for (const c of pads.filter((x) => st.items?.some((i) => x.of === i || x.of.startsWith(`${i}.`))))
      out.push(`   - Then screw ${c.id} (printed beside it) into ${c.of} by hand, as far as levels the frame`);
    if (pics.has(st.n)) out.push('', `   ![Step ${st.n}](${pics.get(st.n)})`, '');
  }
  out.push('');
  for (const x of frame.notFlat ?? []) out.push(`The bay of ${x.name} is built on the frame, not flat: ${x.why}.`, '');
  if (frame.torques.length)
    out.push(
      '### Tightening, by kind of join',
      '',
      ...table(
        ['Join', 'Joins', 'Screws', 'Key', 'N m', 'Why'],
        frame.torques.map((t) => [t.kind, t.joins, t.fasteners.join(', '), t.key, mm(t.torque), t.why]),
      ),
      '',
    );
  if (frame.bays.length)
    out.push(
      '### Diagonals',
      '',
      'Measure both diagonals of each bay, inside corner to inside corner. Where they differ by more than the last column, push the corners of the long diagonal together, tighten and measure again.',
      '',
      ...table(
        ['Bay', 'Opening, mm', 'Each diagonal, mm', 'Accept a difference up to, mm'],
        frame.bays.map((b) => [b.name, `${mm(b.width)} x ${mm(b.height)}`, mm(b.square.diagonal), mm(b.square.accept)]),
      ),
      '',
    );
  return out;
}

// The heading a frame inside this assembly is built under (one for all that are built the same)
const insideHeading = (g) => `Build ${insideSaid(g)}`;

// The build of a frame inside this assembly, all that its own kit has: its uprights, its steps, the tightening and the
// diagonals, by its own beams' names, with the marks of this kit's one cut list
function insideSection(g, { ref, holder, marks, local, pics, pads }) {
  const [first] = g.items,
    own = marksInside(marks, first),
    beam = own[0]?.items[0] ?? g.s.joins[0].items[0], // (its beams are on no cut list where they are printed)
    each = g.items.map((id) => `\`${id}.${beam}\``).join(' or ');
  return [
    `## ${insideHeading(g)}`,
    '',
    `${g.items.length > 1 ? `Build ${g.items.length} of these, each by itself and each the same way: they go` : 'Build this frame by itself: it goes'} on whole in the build of ${holder}, further down. Its parts have their own names here: \`${beam}\` is ${each} in the lists above. Snug joins are tightened to their torque once their bay is square.`,
    '',
    ...uprightLines(g.s, own, '###'),
    '### Steps',
    '',
    ...frameLines(g.build, {
      pads,
      local: (t) => local(t).replace(`(cad list ${ref})`, '(under "Cut", above)'), // (the kit is read without cad)
      pics,
    }),
  ];
}

/** The kit's folder for an assembly: exports/<project>/<assembly>-kit. @param {object} s a built assembly */
export const kitDir = (s) => paths.exports(s.project, `${s.name}-kit`);

// A plate assembly's printed parts as a 3MF: one object per printed thing, a part per part, each in its filament, the
// plate centred on the bed and its material named (as cad export writes a plate)
async function plate3mf(ref, file) {
  const { filaments, printMaterial, printBed } = await import('./links.mjs');
  const s = await buildAssembly(ref),
    fil = filaments(s.project),
    things = new Map();
  for (const p of s.parts.filter((q) => q.role !== 'reference')) {
    if (!things.has(p.leaf)) things.set(p.leaf, []);
    things.get(p.leaf).push({ name: p.label, triangles: p.triangles, slot: slotOf(fil, p.filament) });
  }
  writeOutput(
    file,
    await threemf(
      [...things].map(([name, parts]) => ({ name, parts })),
      {
        material: printMaterial(s.project, s.a.packed?.material),
        bed: printBed(s.project),
        title: s.a.title || s.name,
      },
    ),
  );
}

/**
 * Write an assembly's kit. Refused by name (kit.check) where cad check fails, and (kit.empty) where there is nothing to
 * build from: no beams, nothing printed and nothing bought.
 * @param {object} s a built assembly @param {object[]} findings checkAssembly's
 * @param {{ pictures?: boolean, preview?: Function }} [o] pictures: draw the whole and each step (needs Chrome; preview is lib/preview.mjs's)
 * @returns {Promise<{ dir: string, files: string[], plates: object[], kept: object[], renamed: object[], off: object[], left: object[], jigs: object | null, sheets: object[], steps: number, frames: object[], findings: object[] }>}
 *   frames: each frame inside the assembly: the items built that way, its assembly and how many steps it takes
 */
export async function writeKit(s, findings, { pictures = false, preview = null } = {}) {
  const ref = `${s.project}/${s.name}`,
    fails = findings.filter((f) => f.level === 'fail');
  if (fails.length)
    throw new CadError(
      'kit.check',
      `${ref}: cad check fails ${plural(fails.length, 'check')} (${fails
        .slice(0, 3)
        .map((f) => f.text)
        .join(
          '; ',
        )}${fails.length > 3 ? '; ..' : ''}), and a kit is written only for a design that checks with nothing failing: cad check ${ref}`,
    );
  const dir = kitDir(s),
    files = [],
    rel = (f) => path.relative(dir, f).split(path.sep).join('/'),
    put = (f, text) => {
      writeOutput(f, text);
      files.push(rel(f));
    };
  // (the kit is written whole each time: nothing stale is left in it. Never through a link: own-files.mjs)
  removeOutputFolder(dir);

  // What to print: the plates (cad plates' own, each written as its 3MF) and the beams' jigs
  let pl = null,
    left = [];
  try {
    pl = await platesOf(s, { write: true });
    left = pl.left;
  } catch (e) {
    if (e.code !== 'plates.empty') throw e;
    left = e.left ?? [];
  }
  const plates = [];
  for (const p of pl?.plates ?? []) {
    const file = path.join(dir, 'print', `${p.name}.3mf`);
    await plate3mf(`${s.project}/${p.name}`, file);
    files.push(rel(file));
    const bad = (await checkPlate(`${s.project}/${p.name}`)).filter(
      (f) => (f.level === 'fail' || f.level === 'warn') && f.code !== 'rules.estimate',
    );
    plates.push({ ...p, file: rel(file), issues: bad.map((f) => `${f.level}: ${f.text}`) });
  }
  const cut = cutListOf(s),
    jigs = cut ? await writeJigs(s) : null;
  if (jigs)
    for (const p of jigs.plates) {
      const file = path.join(dir, 'print', path.basename(p.file));
      copyOutput(p.file, file);
      files.push(rel(file));
      p.kit = rel(file);
    }
  // The sheets: each mark's, as cad beams writes them
  const sheets = cut
    ? writeBeamSheets(s).map((x) => {
        const file = path.join(dir, 'sheets', `beam-${x.mark}.svg`);
        copyOutput(x.file, file);
        files.push(rel(file));
        return { ...x, kit: rel(file), was: x.file };
      })
    : [];
  // What to buy, and how it goes together
  const list = shoppingList(s),
    under = (g) => `under "${insideHeading(g)}"`,
    inside = toldInside(buildsInside(s), under).map((g) => ({ ...g, pics: new Map() })),
    told = (r) => withInside(r, inside, under),
    frame = s.joins?.length ? told(frameBuild(s)) : null,
    order = !frame && isBuilt(s) ? told(withPreload(s, orderOf(s))) : null;
  if (
    !cut &&
    !plates.length &&
    !left.length &&
    !list.bought.length &&
    !list.fasteners.length &&
    !list.unprinted?.length
  )
    throw new CadError(
      'kit.empty',
      `${ref} has nothing to build a kit from: no beams, nothing printed and nothing bought`,
    );
  if (frame?.stuck || order?.stuck) throw new CadError('kit.order', `${ref}: ${(frame ?? order).stuck.text}`);
  const shut = inside.find((g) => g.build.stuck);
  if (shut) throw new CadError('kit.order', `${ref}: ${insideSaid(shut)}: ${shut.build.stuck.text}`);
  // a sheet named in a step by its file in exports/ is named by its file in the kit
  const local = (t) =>
    sheets.reduce(
      (x, sh) =>
        x
          .split(path.relative(wsRoot(), sh.was))
          .join(sh.kit)
          .split(path.relative(wsRoot(), sh.was).split(path.sep).join('/'))
          .join(sh.kit),
      t,
    );

  // Pictures: the whole, and each step that shows something
  const pics = new Map();
  if (pictures) {
    if (!preview)
      throw new CadError('kit.pictures', 'cad kit --pictures draws with lib/preview.mjs, and was given none');
    const whole = path.join(dir, 'pictures', `${s.name}.png`);
    await preview(
      s.parts.map((p) => ({ name: p.name, label: p.label, role: p.role, item: p.item, triangles: p.triangles })),
      { title: s.a.title || s.name, meta: 'as built', out: whole },
    );
    files.push(rel(whole));
    const steps = async (of, build, title, prefix, into) => {
      for (const { n, parts } of frameStepPictures(of, build)) {
        const out = path.join(dir, 'pictures', `${prefix}step-${String(n).padStart(2, '0')}.png`);
        await preview(parts, {
          title: `${title}: step ${n} of ${build.steps.length}`,
          meta: build.steps[n - 1].text,
          out,
        });
        files.push(rel(out));
        into.set(n, rel(out));
      }
    };
    for (const g of inside) await steps(g.s, g.build, g.items.join(', '), `${g.items[0]}-`, g.pics);
    if (frame) await steps(s, frame, s.a.title || s.name, '', pics);
  }

  // buy.csv: one row a line to buy
  const rows = [['kind', 'quantity', 'what', 'buy', 'for']];
  for (const st of list.cut?.stock ?? [])
    for (const b of st.buy)
      rows.push([
        'bar',
        b.count,
        `${st.label ?? st.profile} x ${mm(b.length)} mm`,
        `${b.count} x ${mm(b.length)} mm`,
        `the cut list's marks ${[...new Set(st.bars.flatMap((x) => x.cuts.map((c) => c.mark)))].join(', ')}`,
      ]);
  for (const b of list.bought.filter((x) => x.part !== 'beam'))
    rows.push([
      b.have ? 'in hand' : 'bought',
      b.qty,
      `${b.set}${b.variant ? ` (${b.variant})` : ''}${b.size ? ` cut ${b.size[0]} x ${b.size[1]} mm` : ''}`,
      b.have ? 'none: in hand' : b.cost != null ? `${b.cost} ${b.currency} each` : '',
      b.items.join(' '),
    ]);
  for (const f of list.fasteners)
    rows.push([
      f.kind ?? 'fixing',
      f.qty,
      f.fastener,
      f.packs ? `${f.packs} pack${f.packs > 1 ? 's' : ''} of ${list.totals.pack.size}` : '',
      f.from.join('; '),
    ]);
  put(path.join(dir, 'buy.csv'), `${csv(rows)}\n`);

  // README.md: the build page
  const title = s.a.title || s.name,
    out = [
      `# ${title}: the kit`,
      '',
      `Everything needed to build ${title}, made from the assembly \`${ref}\` by \`cad kit\`. The design checks with nothing failing; this folder is enough to buy, print, cut, drill and put it together without opening the model.`,
      '',
    ];
  out.push(
    '## In this folder',
    '',
    ...table(
      ['File', 'What it is'],
      [
        [
          'README.md',
          'This page: what the checks say, what to buy, what to print, the cut list, the drilling and tapping, and the build step by step',
        ],
        [
          'buy.csv',
          'The shopping list as a table: bars, bought parts, screws, nuts and inserts, each with how many to buy',
        ],
        ...plates.map((p) => [
          p.file,
          `A plate to print in ${p.material.toUpperCase()}: ${plural(p.parts.length, 'part')}, ${mm(p.grams)} g, about ${p.minutes} min. Open it in the slicer as it is`,
        ]),
        ...(jigs?.plates ?? []).map((p) => [
          p.kit,
          `Jigs for cutting, drilling, tapping and squaring the beams, in ${String(p.material).toUpperCase()}: ${plural(p.parts.length, 'part')}`,
        ]),
        ...sheets.map((x) => [
          x.kit,
          `Mark ${x.mark}'s cut-and-drill sheet (${x.items.join(', ')}), to scale: print it at 100%`,
        ]),
        ...(pictures
          ? [
              [`pictures/${s.name}.png`, 'The whole, as built, from six sides'],
              ...inside.flatMap((g) =>
                [...g.pics].map(([n, f]) => [f, `${g.items.join(', ')}: step ${n}, what is on the bench then`]),
              ),
              ...[...pics].map(([n, f]) => [f, `Step ${n}, what is on the bench then`]),
            ]
          : []),
      ],
    ),
    '',
  );

  // what the checks say: the warnings, and what the frame's own checks found, each with what it rests on
  const warns = findings.filter((f) => f.level === 'warn'),
    passes = findings.filter((f) => f.level === 'pass').length;
  const said = findings.filter(
    (f) => /^frame\.(deflection|stress|buckling|rack|frequency|square)$/.test(f.code ?? '') || f.code === 'mass.parts',
  );
  out.push(
    '## What the checks say',
    '',
    `\`cad check ${ref}\`: ${plural(passes, 'check')} pass, none fail${warns.length ? `, ${plural(warns.length, 'warning')}` : ', none warn'}.`,
    '',
  );
  for (const f of warns) out.push(`- Warning: ${f.text}`);
  for (const f of said) out.push(`- ${f.text}`);
  // (cad check of this assembly does not check a frame inside it as a frame: said, with the command that does)
  for (const g of inside)
    out.push(
      `- ${insideSaid(g)} ${g.items.length > 1 ? 'are frames' : 'is a frame'} built by ${g.items.length > 1 ? 'themselves' : 'itself'}, and a frame's own checks (how far it bends, its joins, its squareness) are not among these: \`cad check ${g.assembly}\` gives them${g.set ? `, with the values that file has: \`${ref}\` sets others` : ''}.`,
    );
  out.push('');

  // what to buy
  out.push('## What to buy', '');
  if (list.cut) {
    out.push(
      '### Bars',
      '',
      `Cut to the cut list below. Each cut takes the saw's ${mm(list.cut.rules.kerf.value)} mm kerf, and ${mm(list.cut.rules.trim.value)} mm is trimmed off each bar's first end.`,
      '',
    );
    out.push(
      ...table(
        ['Profile', 'Buy', 'Left over, mm'],
        list.cut.stock.map((st) => [
          st.label ?? st.profile,
          st.buy.map((b) => `${b.count} x ${mm(b.length)} mm`).join(', '),
          mm(st.offcut ?? 0),
        ]),
      ),
      '',
    );
  }
  const bought = list.bought.filter((b) => b.part !== 'beam' && !b.have),
    inHand = list.bought.filter((b) => b.part !== 'beam' && b.have);
  if (bought.length)
    out.push(
      '### Bought parts',
      '',
      ...table(
        ['Qty', 'Part', 'What', 'Price each', 'Where it goes'],
        bought.map((b) => [
          b.qty,
          `${b.set}${b.variant ? ` (${b.variant})` : ''}${b.size ? `, cut ${b.size[0]} x ${b.size[1]} mm` : ''}`,
          b.part,
          b.cost != null ? `${b.cost} ${b.currency}` : 'not given',
          b.items.join(', '),
        ]),
      ),
      '',
    );
  if (inHand.length)
    out.push(
      '### In hand',
      '',
      'Marked `"have"` in the assembly: nothing to buy for these.',
      '',
      ...table(
        ['Qty', 'Part', 'What', 'Where it goes'],
        inHand.map((b) => [b.qty, `${b.set}${b.variant ? ` (${b.variant})` : ''}`, b.part, b.items.join(', ')]),
      ),
      '',
    );
  if (list.fasteners.length)
    out.push(
      '### Screws, nuts and inserts',
      '',
      ...table(
        ['Qty', 'Fixing', 'Buy', 'Where it goes'],
        list.fasteners.map((f) => [
          f.qty,
          f.fastener,
          f.packs ? `${plural(f.packs, 'pack')} of ${list.totals.pack.size}, ${f.spare} spare` : '',
          f.from.join('; '),
        ]),
      ),
      '',
    );
  if (list.totals.pack)
    out.push(
      `Packs of ${list.totals.pack.size} are ${list.totals.pack.kind === 'estimate' ? 'an estimate' : `${list.totals.pack.kind}`} (${list.totals.pack.rule}).`,
      '',
    );

  // what to print
  if (plates.length || left.length || jigs?.jigs.length) {
    out.push('## What to print', '');
    if (plates.length)
      out.push(
        ...table(
          ['Plate', 'Material', 'Parts', 'Grams', 'Minutes', 'Prints'],
          plates.map((p) => [
            p.file,
            p.material.toUpperCase(),
            p.parts.map(nameSaid).join(', '),
            mm(p.grams),
            p.minutes,
            p.issues.length ? p.issues.join('; ') : 'clean',
          ]),
        ),
        '',
      );
    if (plates.length || left.length) {
      // (a part on no plate is in no file of the kit: said, or it is missed as the thing is built)
      for (const x of pl?.off ?? [])
        out.push(
          `${nameSaid({ ...x, id: x.part })} is on none of these plates: it was taken off ${x.plate} by hand. Print it on its own.`,
          '',
        );
      for (const x of left)
        out.push(`${x.part}${x.count > 1 ? ` (${x.count} of them)` : ''} is on no plate of this kit: ${x.why}.`, '');
      const companions = list.printed.filter((x) => x.with);
      if (companions.length)
        out.push(
          `${companions.map((x) => x.id).join(', ')} ${companions.length === 1 ? 'is' : 'are'} printed beside the part ${companions.length === 1 ? 'it goes' : 'they go'} with (${[...new Set(companions.map((x) => x.with))].join(', ')}) and screwed in by hand once that is on.`,
          '',
        );
      out.push(
        `About ${printedSays(list)} and ${list.totals.minutes} min of printing (an estimate from each part's volume and ${flowText(list.totals)}).`,
        '',
      );
    }
    if (jigs?.jigs.length) {
      out.push(
        '### Jigs',
        '',
        'Printed tools for making the beams, each marked with the marks it is for. Print them first.',
        '',
      );
      out.push(
        ...table(
          ['Jig', 'Mark', 'For', 'Grams', 'Margin at its load'],
          jigs.jigs.map((x) => [
            x.name,
            x.mark,
            x.kind === 'length-stop'
              ? `cutting ${x.for.map((w) => `mark ${w.mark}`).join(', ')} to length against one stop`
              : x.kind === 'square-corner'
                ? x.for.map((w) => w.text).join('; ')
                : x.for.map((w) => `${w.label ?? w.mark} (${w.items.join(', ')}): ${w.line}`).join('; '),
            mm(x.grams),
            `${mm(x.margin)} x`,
          ]),
        ),
        '',
      );
      for (const f of jigs.findings) out.push(`- ${f.level === 'warn' ? 'Warning: ' : ''}${f.text}`);
      if (jigs.findings.length) out.push('');
    }
  }
  // (a part of a metal: on no plate, so said, or it would be missing from the kit without a word)
  if (list.unprinted?.length) {
    out.push('## Made another way', '', 'Parts of the design that are not prints, by the material each names.', '');
    out.push(
      ...table(
        ['Part', 'Material', 'Grams'],
        list.unprinted.map((x) => [x.id, x.material, mm(x.grams)]),
      ),
      '',
    );
    const assumed = [...new Set(list.unprinted.map((x) => x.assumed).filter(Boolean))];
    if (assumed.length) out.push(`${assumed.join('; ')} for the grams.`, '');
  }

  // the cut list and the drilling
  if (list.cut) {
    out.push('## Cut', '', 'Beams that are the same share a mark. Write the item on each beam as it is cut.', '');
    out.push(
      ...table(
        ['Mark', 'Qty', 'Profile', 'Length, mm', 'Items'],
        list.cut.marks.map((m) => [m.mark, m.count, m.profile, mm(m.length), m.items.join(', ')]),
      ),
      '',
    );
    for (const st of list.cut.stock) {
      out.push(`${st.label ?? st.profile}, the cuts on each bar in order:`, '');
      st.bars.forEach((b, i) =>
        out.push(
          `${i + 1}. A ${mm(b.length)} mm bar: ${b.cuts.map((c) => `${c.mark} ${mm(c.length)} (${c.item})`).join(', ')}; ${mm(b.offcut)} mm left`,
        ),
      );
      out.push('');
    }
    out.push('## Drill and tap', '', "Each mark's work, every hole dimensioned from end a on its sheet.", '');
    out.push(
      ...table(
        ['Mark', 'Work', 'Sheet'],
        list.cut.marks.map((m) => [
          m.mark,
          m.ops.length ? m.ops.join('; ') : 'cut square, nothing else',
          sheets.find((x) => x.mark === m.mark)?.kit ?? '',
        ]),
      ),
      '',
    );
  }

  // the build: each frame inside this assembly by itself first, then the assembly's own
  // (a pad of a frame inside another is screwed in as that frame is built, and is not said again as it goes on)
  const padsOf = (of, at) => {
    const apart = directlyInside(inside, at).flatMap((x) => x.items.map((id) => `${id}.`));
    return companions(of).filter((x) => !apart.some((id) => x.of.startsWith(id)));
  };
  // (whose build it goes on in: that of the frame it is directly inside, else the assembly's own)
  const holderOf = (g) => {
    const by = inside.filter((x) => directlyInside(inside, `${x.items[0]}.`).some((q) => q.g === g)).map(insideSaid),
      own = directlyInside(inside).some((q) => q.g === g) ? [`\`${ref}\``] : [];
    return [...by, ...own].join(' and of ');
  };
  for (const g of inside)
    out.push(
      ...insideSection(g, {
        ref,
        holder: holderOf(g),
        marks: cut?.marks ?? [],
        local,
        pics: g.pics,
        pads: padsOf(g.s, `${g.items[0]}.`),
      }),
    );
  if (frame) {
    out.push(
      ...uprightLines(s, cut?.marks ?? [], '##'),
      '## Build',
      '',
      'From bars to a square frame, then the rest mounted on it. Snug joins are tightened to their torque once their bay is square.',
      '',
      ...frameLines(frame, { pads: padsOf(s, ''), local, pics }),
    );
  } else if (order) {
    out.push('## Build', '');
    for (const st of order.steps) {
      out.push(`${st.n}. ${st.text}`);
      for (const l of st.load ?? []) out.push(`   - First, ${l}`);
    }
    out.push('');
  }
  put(
    path.join(dir, 'README.md'),
    `${out
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trimEnd()}\n`,
  );
  return {
    dir,
    files: files.sort(),
    plates,
    // (what became of the plates edited by hand: plates.mjs platesOf)
    kept: pl?.kept ?? [],
    renamed: pl?.renamed ?? [],
    off: pl?.off ?? [],
    left,
    jigs: jigs
      ? {
          count: jigs.jigs.length,
          plates: jigs.plates.map((p) => ({ file: p.kit, material: p.material, parts: p.parts.length })),
          findings: jigs.findings,
        }
      : null,
    sheets: sheets.map((x) => ({ mark: x.mark, file: x.kit, items: x.items })),
    steps: frame?.steps.length ?? order?.steps.length ?? 0,
    frames: inside.map((g) => ({ items: g.items, assembly: g.assembly, steps: g.build.steps.length })),
    findings: warns,
  };
}
