// What a machine's model link adds to the model, all read from the same assembly the checks read: the task (the pen, the
// plane, the margins' figures), a step file, the wires' routes, and the build page (shopping list with the beams' cut
// list, each beam's cut-and-drill sheet, plates, wiring sheet, assembly steps, a frame's build from bars to square,
// machine settings).
import fs from '#fs';
import path from '#path';
import { sheetFrame } from '@rulecad/robots';
import { compactSteps, placeItems, jointValues } from '@rulecad/model-link';
import { paths } from './workspace.mjs';
import { host } from './host.mjs';
import { accuracyOf, sample, chainOf } from './task.mjs';
import { machineOf } from './machine.mjs';
import { shoppingList } from './list.mjs';
import { carriedMasses } from './motors.mjs';
import { beltLoads, loadsOn } from './belts.mjs';
import { cutListOf, sheetFile } from './beams.mjs';
import { wiresFor } from './assembly.mjs';
import { orderOf, isBuilt } from './order.mjs';
import { withPreload } from './slotnuts.mjs';
import { frameBuild, buildsInside, withInside } from './framebuild.mjs';
import { platesOf } from './plates.mjs';
import { wiringSheet } from './wires.mjs';
import { readLedger } from './measured.mjs';
import { fmt } from './rules.mjs';
import { writeOutput } from './own-files.mjs';

const guard = async (fn) => {
  try {
    return await fn();
  } catch (e) {
    return { error: e.message };
  }
};
const r = (x) => +Number(x).toFixed(6);

// The plane the pen moves on: the sheet, or the middle of a region or a volume
function planeOf(t) {
  if (t.sheet) {
    const f = sheetFrame(t.sheet);
    return { at: f.at, u: f.u, v: f.v, n: f.n, width: f.width, height: f.height };
  }
  const area = t.region ?? t.volume,
    xr = area.x ?? [area.lo[0], area.hi[0]],
    yr = area.y ?? [area.lo[1], area.hi[1]],
    zr =
      area.z != null
        ? Array.isArray(area.z)
          ? area.z
          : [area.z, area.z]
        : area.lo
          ? [area.lo[2] ?? 0, area.hi?.[2] ?? area.lo[2] ?? 0]
          : [0, 0];
  // The two longest sides are the plane the page draws on: a volume can be flat in any of its axes, or a single point
  const at = [(xr[0] + xr[1]) / 2, (yr[0] + yr[1]) / 2, (zr[0] + zr[1]) / 2],
    side = [xr[1] - xr[0], yr[1] - yr[0], zr[1] - zr[0]],
    thin = side.indexOf(Math.min(...side));
  const [a, b] = [0, 1, 2].filter((k) => k !== thin),
    axis = (k) => [0, 1, 2].map((m) => (m === k ? 1 : 0)),
    n = [0, 1, 2].map((m) => (m === thin ? (thin === 1 ? -1 : 1) : 0));
  return { at, u: axis(a), v: axis(b), n, width: Math.max(side[a], 1), height: Math.max(side[b], 1) };
}

/** The task as the page reads it. @param {object} s a built assembly with a task @param {object[]} findings from checkAssembly */
export function taskData(s, findings) {
  const t = s.task,
    // the drop at the tool the accuracy budget counts: the task's own, else the links' bending the check worked out
    deflection =
      s.a.task?.deflection == null
        ? (findings?.find((x) => x.code === 'link.deflection')?.values?.total ?? t.deflection)
        : t.deflection,
    // each rail guide's beam sag as the frame's solve gave it (frame.deflection under the guide), as the check counts it
    guideSag = new Map(
      (s.guides ?? []).flatMap((g) => {
        const x = findings?.find(
          (y) => y.code === 'frame.deflection' && y.refs?.where === g.id && y.refs?.beam === g.beam,
        );
        return x
          ? [
              [
                g.id,
                {
                  sag: x.values.sag,
                  rigid: x.values.rigid,
                  pose: x.refs.pose,
                  restsOn: x.refs.restsOn,
                  beam: x.refs.beam,
                },
              ],
            ]
          : [];
      }),
    ),
    { elbow } = sample(s),
    plane = planeOf(t);
  const terms =
    t.accuracy != null
      ? accuracyOf(s, { deflection, stretch: beltLoads(s).stretch, guideSag }).list.flatMap((j, i) =>
          j.terms.map((x) => [i, x.term, r(x.value), x.kind ?? '']),
        )
      : [];
  // what the motors lift, as motor.torque counts it (lib/carried.mjs): every mass on the machine (the parts as drawn,
  // the bought parts, the declared masses, the payload) as a point on its item, and the torques and forces declared on
  // joints (less a belt carriage's own weight, which its parts count already), so the page's torque chip and the check agree
  const worlds = s.motion.drives?.length
      ? placeItems(s.motion, s.jointValues ?? jointValues(s.motion, s.motion.pose ?? undefined))
      : null,
    loads = [
      ...(worlds ? carriedMasses(s, worlds) : [])
        .filter((m) => m.kg > 0)
        .map((m) => ({ item: m.item, at: m.point.map(r), mass: m.kg })),
      ...loadsOn(s)
        .filter((l) => l.mass == null && l.joint != null && !l.beltWeight)
        .map((l) => ({ joint: l.joint, value: l.value })),
    ];
  const torque = findings
    .filter((x) => x.code === 'motor.torque' && x.values?.available != null)
    .map((x) => ({ joint: x.refs.joint, available: r(x.values.available) }));
  const hot = findings
    .filter((x) => x.code === 'motor.heat' && x.values?.case != null)
    .sort((a, b) => b.values.case / b.values.softening - a.values.case / a.values.softening)[0];
  return {
    tool: t.tool,
    item: t.item,
    point: t.point.map(r),
    plane: {
      at: plane.at.map(r),
      u: plane.u.map(r),
      v: plane.v.map(r),
      n: plane.n.map(r),
      width: r(plane.width),
      height: r(plane.height),
    },
    ...(elbow ? { elbow } : {}),
    ...(t.speed != null ? { speed: t.speed } : {}),
    ...(t.accuracy != null ? { accuracy: t.accuracy } : {}),
    ...(deflection ? { deflection } : {}),
    ...(terms.length ? { terms } : {}),
    ...(loads.length ? { loads, gravity: s.motion.gravity } : {}),
    ...(torque.length ? { torque } : {}),
    ...(hot
      ? { heat: { motor: hot.refs?.item ?? '', case: r(hot.values.case), softening: hot.values.softening } }
      : {}),
  };
}

/** A step file for the link: the one asked for, or the newest cad plot wrote for this assembly. @returns {object|null} the compact form */
export function stepsData(s, asked) {
  const dir = paths.exports(s.project),
    base = `${s.name}-`;
  let file = typeof asked === 'string' ? asked : null;
  if (!file && asked !== false && fs.existsSync(dir))
    file =
      fs
        .readdirSync(dir)
        .filter((f) => f.startsWith(base) && f.endsWith('.steps.json'))
        .map((f) => path.join(dir, f))
        .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] ?? null;
  if (!file) return null;
  if (!host.exists(file)) throw new Error(`no step file "${file}": cad plot writes them to exports/`);
  const steps = compactSteps(JSON.parse(fs.readFileSync(file, 'utf8'))),
    names = chainOf(s).names;
  if (names.join() !== steps.names.join())
    throw new Error(
      `the step file ${path.basename(file)} is for joints ${steps.names.join(', ')}, and this machine's are ${names.join(', ')}: plot it again`,
    );
  return steps;
}

/** The build page. @param {object} s a built assembly */
export async function buildData(s) {
  const list = await guard(() => shoppingList(s));
  const wires = await guard(() => (s.wires?.length ? wiresFor(s).map(({ route, ...w }) => w) : null));
  const plates = await guard(() =>
    platesOf(s).then(({ bed, gap, plates: p, findings }) => ({ bed, gap, plates: p, findings })),
  );
  // (a frame inside this assembly is built by itself first: said at the step it goes on in, with the command for its steps)
  const told = (made) => withInside(made, buildsInside(s), () => `cad order ${s.project}/${s.name} gives the steps`);
  const order = isBuilt(s) ? await guard(() => told(withPreload(s, orderOf(s)))) : null; // (with the slot nuts to load before a join closes their slot)
  const machine = s.task ? await guard(() => machineOf(s)) : null;
  // each mark's cut-and-drill sheet, by its file in the exports (cad beams writes them), and whether it is there yet
  const beams = await guard(() => {
    const c = cutListOf(s);
    return c
      ? {
          sheets: c.marks.map((m) => ({
            mark: m.mark,
            items: m.items,
            file: ['exports', s.project, path.basename(sheetFile(s, m.mark))].join('/'),
            written: fs.existsSync(sheetFile(s, m.mark)),
          })),
        }
      : null;
  });
  const frame = s.joins?.length
    ? await guard(() => {
        const { steps, sides, notFlat, bays, torques, stuck } = told(frameBuild(s));
        return {
          steps,
          sides: sides.map((x) => ({ beams: x.beams, name: x.name })),
          notFlat,
          bays: bays.map((b) => ({
            beams: b.beams,
            name: b.name,
            width: b.width,
            height: b.height,
            diagonal: b.square.diagonal,
            accept: b.square.accept,
            rss: b.square.rss,
            lean: b.square.lean,
            terms: b.square.terms,
          })),
          torques,
          stuck,
        };
      })
    : null; // (from bars to a square frame)
  // a frame's build is its one sequence, from bars to square with the rest mounted: the assembly order is not shown beside it
  return {
    build: {
      list,
      wires,
      plates,
      order: frame && !frame.error ? null : order,
      machine,
      beams,
      ...(frame ? { frame } : {}),
    },
  };
}

// The ledger, in the rules sheet's own rows: each prediction the bench can measure, the measurement once it's in
export function ledgerRows(s, findings) {
  const entries = readLedger(s.project).filter((e) => e.assembly === s.name),
    rows = [],
    done = new Set();
  for (const e of entries) {
    done.add(e.name);
    rows.push([
      'Predicted against measured',
      e.name,
      fmt(e.measured),
      e.unit || '',
      `predicted ${e.predicted != null ? `${fmt(e.predicted)}${e.was ? ` (${e.was})` : ''}` : 'nothing'}${e.ratio != null ? `, ratio ${fmt(+e.ratio.toFixed(3))}` : ''}${e.figure ? `, ${e.figure}` : ''}`,
      '',
      'measured',
      e.source ?? '',
      e.date ?? '',
    ]);
  }
  for (const x of findings)
    if (x.predict && !done.has(x.predict.name ?? x.code))
      rows.push([
        'Predicted against measured',
        x.predict.name ?? x.code,
        fmt(x.predict.value),
        x.predict.unit ?? '',
        `${x.predict.figure}: nobody has measured it yet (cad measured ${s.project}/${s.name} ${x.predict.name ?? x.code}=<value>)`,
        '',
        'prediction',
      ]);
  return rows.map((row) => row.map(String));
}

/** The wiring sheet in the exports: <assembly>.wiring.md. @returns {string|null} the file */
export function writeWiring(s) {
  if (!s.wires?.length) return null;
  const file = paths.exports(s.project, `${s.name}.wiring.md`);
  writeOutput(file, `# ${s.project}/${s.name}: wiring\n\n${wiringSheet(wiresFor(s))}\n`);
  return file;
}
