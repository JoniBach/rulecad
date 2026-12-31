// The board checks on copper, each a function of the context (check-context.mjs), in the order BOARD_CHECKS runs them:
// tscircuit's design rules, routing, planes, kept tracks, repair, tracks and gaps, holes through the edge, rings and
// vias. The rest are in checks-make.mjs.
import { finding, measured, mm } from './board-finding.mjs';
import { r4, segmentsGap, traceNets } from './geometry.mjs';
import { leastDrill } from './board-basics.mjs';
import { leastCopper, ringOf, within } from './board-shape.mjs';
import { holeGaps } from './repair.mjs';

// tscircuit's own design checks: every error on the board or found by them, once each (but those judged in their
// place, and those the source has too: drc.found). A part whose courtyard alone passes the board's edge is no error, but
// where its body was not held to the edge, that is said
export function designRules({ json, board, drc: { found, unread, unjudged = [] } }) {
  const problems = [...json, ...found].filter((e) => /_error$/.test(e.type));
  const seen = new Set(),
    errors = problems.filter((e) => !seen.has(e.message) && seen.add(e.message));
  if (unread)
    return [
      finding(
        'fail',
        'pcb.drc.unread',
        `tscircuit's design checks couldn't read the board (${unread.message}): see below`,
      ),
    ];
  const body = bodyNotJudged(unjudged, !!board?.outline);
  if (errors.length)
    return [
      finding(
        'fail',
        'pcb.drc',
        `${errors.length} design-rule errors: ${errors
          .slice(0, 3)
          .map((e) => e.message)
          .join('; ')}`,
        { errors: errors.length },
      ),
      ...body,
    ];
  return [
    finding('pass', 'pcb.drc', "tscircuit's design checks: no errors (traces, clearances, holes, board edge)", {
      errors: 0,
    }),
    ...body,
  ];
}

// The parts past the edge by their courtyard whose body was not held to it (drc.unjudged, the farthest first), each with
// how far, NAMED of them at most by name. An edge connector passes by a little and by design; a part put in the wrong
// place passes by a lot
const NAMED = 8;
function bodyNotJudged(unjudged, shaped) {
  if (!unjudged.length) return [];
  const named = unjudged.slice(0, NAMED).map((u) => `${u.part} by ${u.past ? mm(u.past) : 'under 0.01'} mm`),
    more = unjudged.length > NAMED ? `, and ${unjudged.length - NAMED} more` : '';
  const why = shaped
    ? "the courtyard (the room kept round a part) or the body reaches past the board's edge. On a board with an outline only pads and holes are held to the edge, so look whether the body may stand there"
    : "the courtyard (the room kept round a part) reaches past the board's edge, as an edge connector's does, and the pads and holes don't. No body is given, so it isn't judged: give the part body: { w, h } to have it checked";
  return [finding('info', 'pcb.drc.body', `${named.join(', ')}${more}: ${why}`, { parts: unjudged })];
}

// Connections between pads: as many tracks as connections (the router names a net's pieces after its connections). To
// a plane: a track to a via, or the pad's own hole
export function routed({ json, traces }) {
  const toPlane = json.filter((e) => e.type === 'source_trace' && e.connected_source_net_ids?.length);
  const planeIds = new Set(toPlane.map((t) => t.source_trace_id)),
    tracked = new Set(traces.map((t) => t.source_trace_id));
  const holePorts = new Set(
    json
      .filter((e) => e.type === 'pcb_plated_hole')
      .map((e) => json.find((p) => p.type === 'pcb_port' && p.pcb_port_id === e.pcb_port_id)?.source_port_id),
  );
  const unrouted =
    json.filter((e) => e.type === 'source_trace').length -
    planeIds.size -
    traces.filter((t) => !planeIds.has(t.source_trace_id)).length +
    toPlane.filter((t) => !tracked.has(t.source_trace_id) && !holePorts.has(t.connected_source_port_ids?.[0])).length;
  const vias = json.filter((e) => e.type === 'pcb_via').length;
  return [
    unrouted > 0
      ? finding('fail', 'pcb.routed', `${unrouted} connections have no track`, { unrouted })
      : finding('pass', 'pcb.routed', `every connection is routed (${traces.length} tracks, ${vias} vias)`, {
          unrouted: 0,
          tracks: traces.length,
          vias,
        }),
  ];
}

// Each plane net's vias and holes inside its plane's copper
export function planeCopper({ json }) {
  return planeChecks(json);
}

// A clone's own routing, kept: every track and via of it on the board exactly as the source has it (smoothing and
// repair move only the router's tracks), but for escapes cut back where a routed track turned straight back on them:
// each of those a piece of the source's own track, named with how much went
export function keptRouting({ source, traces }) {
  const keptCu = source?.arranged?.kept;
  if (!keptCu?.tracks?.length) return [];
  const key = (x, y) => `${x.toFixed(4)},${y.toFixed(4)}`,
    seg = (layer, width, a, b) => `${layer} ${width} ${key(a.x, a.y)} ${key(b.x, b.y)}`;
  const tracksAt = new Set(
      keptCu.tracks.flatMap((g) => [seg(g.layer, g.width, g.a, g.b), seg(g.layer, g.width, g.b, g.a)]),
    ),
    viasAt = new Set(keptCu.vias.map((q) => key(q.x, q.y)));
  const theirs = (layer, width, a, b) => tracksAt.has(seg(layer, width, a, b));
  const laid = traces.filter((t) => t.rulecad_kept),
    isVia = (t) => t.route[1]?.route_type === 'via';
  const { moved, squared, cutBy } = keptTracksMoved(laid, isVia, theirs, viasAt, key);
  const gone = traces.flatMap((t) => (t.rulecad_trimmed || []).map((g) => ({ ...g, track: t })));
  const strays = gone.filter((g) => !theirs(g.a.layer, g.a.width, g.a, g.b));
  cutBy.push(...gone.map((g) => Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y)));
  const escapes = traces.reduce((n, t) => n + (t.rulecad_cut || 0), 0);
  const vias = laid.filter(isVia).length,
    short = laid.filter((t) => t.rulecad_shortened).length,
    total = cutBy.reduce((n, d) => n + d, 0);
  return [
    moved.length || strays.length
      ? finding(
          'fail',
          'pcb.kept',
          `${moved.length + strays.length} of the source's own tracks and vias aren't where the source has them`,
          { moved: moved.length + strays.length },
        )
      : finding(
          'pass',
          'pcb.kept',
          `the source's own routing as it was: ${laid.length - vias - short} tracks and ${vias} vias exactly where the source has them${cutBy.length ? `, but for ${escapes} escapes cut back where a routed track turned straight back on them (${gone.length} segments gone, ${short} shortened: ${mm(total)} mm of track in all)` : ''} ${squared ? `; ${squared} of them redrawn by the finish (to leave a pad square, or rejoined)` : ''} (only the router's tracks are tidied)`,
          {
            moved: 0,
            tracks: laid.length - vias - short,
            vias,
            escapes,
            gone: gone.length,
            shortened: short,
            cut: r4(total),
            squared,
          },
        ),
  ];
}

// The kept tracks and vias not where the source has them (moved), those redrawn by the finish to leave a pad square
// (squared, a count), and how much of each source segment cut back from one of its ends went (cutBy)
function keptTracksMoved(laid, isVia, theirs, viasAt, key) {
  const along = (o, p) => {
    const dx = o.b.x - o.a.x,
      dy = o.b.y - o.a.y,
      l = Math.hypot(dx, dy);
    return (
      Math.abs((p.x - o.a.x) * dy - (p.y - o.a.y) * dx) / l < 1e-4 &&
      ((p.x - o.a.x) * dx + (p.y - o.a.y) * dy) / l > -1e-4 &&
      ((p.x - o.a.x) * dx + (p.y - o.a.y) * dy) / l < l + 1e-4
    );
  };
  let squared = 0;
  const cutBy = [],
    moved = [];
  for (const t of laid) {
    if (isVia(t)) {
      if (!viasAt.has(key(t.route[0].x, t.route[0].y))) moved.push(t);
      continue;
    }
    const [p, q] = t.route,
      w = p.width,
      layer = p.layer;
    if (t.route.length === 2 && theirs(layer, w, p, q)) continue;
    const sq = t.rulecad_squared; // the source's segment, redrawn to leave its pad square: the same ends
    if (sq && theirs(sq.a.layer ?? layer, sq.a.width ?? w, sq.a, sq.b)) {
      squared++; // (its pad end left square, or joined to the next square, by the finish)
      continue;
    }
    const o = t.rulecad_shortened; // a piece of the source's segment, from one of its ends
    if (
      o &&
      t.route.length === 2 &&
      theirs(layer, w, o.a, o.b) &&
      along(o, p) &&
      along(o, q) &&
      [p, q].some((end) => [o.a, o.b].some((e) => key(e.x, e.y) === key(end.x, end.y)))
    ) {
      cutBy.push(Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y) - Math.hypot(q.x - p.x, q.y - p.y));
      continue;
    }
    moved.push(t);
  }
  return { moved, squared, cutBy };
}

// A repair after routing is held to a count of the router's steps, the same on every machine; the clock only stops
// one that runs far past that (router.mjs repairLimits). Where it did, this board may come out otherwise elsewhere
export function repairCut({ board }) {
  const cut = board?.rulecad_repair?.cut;
  if (!cut) return [];
  return [
    finding(
      'warn',
      'pcb.repair.cut',
      `routing: ${cut} ${cut === 1 ? 'repair was' : 'repairs were'} cut short by the clock (this machine was too slow to finish ${cut === 1 ? 'it' : 'them'} in time), so this board may come out otherwise on another machine: build it again on a less busy one`,
      { cut },
    ),
  ];
}

// What a fab's engineer flags in tracks: one leaving a surface-mount pad at an angle (a small part can tombstone, drawn
// up on one end as its solder melts) and acute corners between tracks of a net (acid traps). A board that asks for
// finishing (finish: true) fails on any left; others are told. Those the source's own routing has are told apart
export async function finish({ json, board }) {
  const { unfinished } = await import('@rulecad/smooth');
  const u = unfinished(json),
    asked = !!board?.rulecad_finish,
    at = (l) =>
      l
        .slice(0, 4)
        .map((x) => `${mm(x.at.x)}, ${mm(x.at.y)}`)
        .join('; ');
  const ours = { exits: u.exits.filter((l) => !l.kept), acute: u.acute.filter((l) => !l.kept) },
    theirs = { exits: u.exits.filter((l) => l.kept), acute: u.acute.filter((l) => l.kept) };
  const say = (x) =>
    [
      x.exits.length && `${x.exits.length} tracks leave an SMD pad at an angle (${at(x.exits)})`,
      x.acute.length && `${x.acute.length} acute corners between tracks (${at(x.acute)})`,
    ]
      .filter(Boolean)
      .join('; ');
  const counts = (x) => ({ exits: x.exits.length, acute: x.acute.length });
  const out = [
    !ours.exits.length && !ours.acute.length
      ? finding(
          'pass',
          'pcb.finish',
          `finish: every track leaves its SMD pad square to the pad's edge, and no tracks meet at an acute angle${theirs.exits.length || theirs.acute.length ? ", but where the source's own routing has them" : ''}`,
          { ...counts(ours), asked },
        )
      : finding(
          asked ? 'fail' : 'warn',
          'pcb.finish',
          `finish: ${say(ours)}${asked ? '' : ' (finish: true on the board squares and fills them)'}`,
          { ...counts(ours), asked },
        ),
  ];
  if (theirs.exits.length || theirs.acute.length)
    out.push(
      finding(
        'warn',
        'pcb.finish.source',
        `finish, as the source's own routing has them (no room to change without moving other copper): ${say(theirs)}`,
        counts(theirs),
      ),
    );
  return out;
}

// Tracks and the gaps between them, measured from the board as drawn (not the design's variables): the narrowest
// track, and the nearest two tracks of different connections come on one layer, edge to edge
export function tracksAndGaps({ json, traces, jlcpcb: jlc }) {
  const segs = traces
    .flatMap((t) =>
      t.route.slice(1).map((q, i) => ({
        a: t.route[i],
        b: q,
        id: t.source_trace_id ?? t.pcb_trace_id,
        w: Math.max(t.route[i].width ?? 0, q.width ?? 0),
        layer: q.layer ?? t.route[i].layer,
      })),
    )
    .filter((g) => g.a.route_type !== 'via' && g.b.route_type !== 'via' && g.a.layer === g.b.layer);
  const widths = segs.map((g) => g.w).filter((w) => w > 0),
    narrow = widths.length ? Math.min(...widths) : null;
  if (narrow == null) return [];
  const tight = nearestTracks(json, segs);
  const thinTrack = narrow < jlc.track_min - 1e-9,
    closeGap = tight && tight.d < jlc.gap_min - 1e-9;
  const values = {
    width: r4(narrow),
    gap: tight ? r4(tight.d) : null,
    track_min: jlc.track_min,
    gap_min: jlc.gap_min,
    ...(closeGap && { at: tight.at.map(r4) }),
  };
  return [
    thinTrack || closeGap
      ? finding(
          'fail',
          'pcb.tracks',
          [
            thinTrack && `a track ${mm(narrow)} mm wide, under JLCPCB's ${jlc.track_min} mm`,
            closeGap &&
              `two tracks ${mm(tight.d)} mm apart near (${mm(tight.at[0])}, ${mm(tight.at[1])}), under JLCPCB's ${jlc.gap_min} mm`,
          ]
            .filter(Boolean)
            .join('; '),
          values,
        )
      : finding(
          'pass',
          'pcb.tracks',
          `tracks ${mm(narrow)} mm or wider${tight ? `, ${mm(tight.d)} mm or more apart` : ''}, measured on the board: over JLCPCB's ${jlc.track_min} / ${jlc.gap_min} mm`,
          values,
        ),
  ];
}

// The nearest two track segments of different nets on one layer, edge to edge: { d, at } or null. Tracks of one net
// may run close or meet: connections are grouped into nets by the ports and nets they share
function nearestTracks(json, segs) {
  // edge to edge: crossing tracks (0 between their middle lines) come out below 0
  const segGap = (g, h) => segmentsGap(g.a, g.b, h.a, h.b) - (g.w + h.w) / 2;
  const nets = traceNets(json);
  const netOf = (id) => (nets.has(id) ? nets.find(id) : id);
  const byLayer = new Map();
  for (const g of segs) byLayer.set(g.layer, [...(byLayer.get(g.layer) || []), g]);
  let tight = null;
  for (const list of byLayer.values())
    for (let x = 0; x < list.length; x++)
      for (let y = x + 1; y < list.length; y++) {
        const g = list[x],
          h = list[y];
        if (g.id === h.id || netOf(g.id) === netOf(h.id)) continue;
        const d = segGap(g, h);
        if (d <= 1e-6) continue; // touching: two pieces of one net meeting at a pad (the design checks catch real shorts)
        if (!tight || d < tight.d) tight = { d, at: [(g.a.x + g.b.x) / 2, (g.a.y + g.b.y) / 2] };
      }
  return tight;
}

// A board that can't be made: no size, a hole through its edge (edgeHoles), two parts of one name. (A pin in two nets
// is refused as the board is built)
export function makeable({ json, board, edgeHoles, holeName }) {
  const named = json.filter((e) => e.type === 'source_component').map((e) => e.name),
    twice = named.filter((n, i) => named.indexOf(n) !== i);
  const holeSize = ({ s, copper }) =>
    s.kind === 'slot'
      ? `a ${mm(s.w)} × ${mm(s.h)} mm slot`
      : s.kind === 'rect'
        ? `${mm(s.w)} × ${mm(s.h)} mm`
        : `${mm(s.w)} mm${copper ? ' across its copper' : ''}`;
  const holeText = (h) =>
    `${holeName(h.e)} (${holeSize(h)}) ${h.outside ? "is outside the board's edge" : `breaks through the board's edge by ${mm(h.past)} mm`} at (${mm(h.x)}, ${mm(h.y)})`;
  const broken = [
    !(board.width > 0 && board.height > 0) && `the board is ${mm(board.width)} × ${mm(board.height)} mm`,
    edgeHoles.length &&
      (edgeHoles.length === 1
        ? holeText(edgeHoles[0])
        : `${edgeHoles.length} holes break through the board's edge: ${edgeHoles.slice(0, 3).map(holeText).join(', ')}${edgeHoles.length > 3 ? ', …' : ''}`),
    twice.length && `two parts named ${[...new Set(twice)].join(', ')}`,
  ].filter(Boolean);
  return broken.length
    ? [
        finding('fail', 'pcb.makeable', `the board can't be made as drawn: ${broken.join('; ')}`, {
          width: measured(board.width),
          height: measured(board.height),
          edge_holes: edgeHoles.length,
          named_twice: [...new Set(twice)],
        }),
      ]
    : [];
}

// Vias and plated holes against the fab's sizes, each measured from the board: the hole, the pad, and the ring
// between them (under the recommended ring a warning, under the least a failure). A via's ring and a plated hole's
// have their own figures (JLCPCB asks a via's pad only 0.1 mm wider than its hole). A clone's vias as its source
// has them are the source's design: said, not failed (asSourceVia)
export function ringsAndVias({ json, jlcpcb: jlc, asSourceVia }) {
  // (a plated hole sharing its pin with a surface pad of its part is a via in that pad, such as a chip's thermal vias
  // under its exposed pad: a via's figures. The bare land round a mounting hole makes it no via)
  const padPins = new Set(
    json
      .filter((e) => e.type === 'pcb_smtpad' && e.rulecad_paste !== false)
      .map((e) => `${e.pcb_component_id}:${e.port_hints?.[0]}`),
  );
  const inPad = (e) =>
    e.type === 'pcb_plated_hole' &&
    e.port_hints?.slice(1).some((h) => padPins.has(`${e.pcb_component_id}:${String(h).replace(/^pin/, '')}`));
  // every via's and plated hole's ring, by ringOf: slots and holes in rectangular or oval pads, off-centre or not, too
  // (it used to take only a round hole in a round pad). One with no size for its hole or its pad is refused by
  // undrillable
  const rings = json
    .filter((e) => e.type === 'pcb_via' || e.type === 'pcb_plated_hole')
    .map((e) => ({ e, ring: ringOf(e), via: e.type === 'pcb_via' || inPad(e) }))
    .filter((h) => h.ring != null);
  if (!rings.length) return [];
  const leastOf = (h) => (h.via ? (jlc.via_annular_min ?? jlc.annular_min ?? 0.18) : (jlc.annular_min ?? 0.18)),
    wantOf = (h) => (h.via ? (jlc.via_annular ?? jlc.annular) : jlc.annular);
  // (a via's hole by its narrowest drill and its pad by its smallest copper width, whatever their shapes: a slotted
  // via, or one in a rectangular or oval pad, has no hole_diameter or outer_diameter to read, and used to pass)
  // (1e-9: a width measured across a turned outline can come out a rounding under the figure it was drawn to)
  const badVias = rings.filter(
      (h) =>
        h.via && !asSourceVia(h.e) && (leastDrill(h.e) < jlc.via_hole - 1e-9 || leastCopper(h.e) < jlc.via_pad - 1e-9),
    ),
    thinRings = rings.filter((h) => !asSourceVia(h.e) && h.ring < leastOf(h) - 1e-9),
    smallRings = rings.filter((h) => !asSourceVia(h.e) && h.ring >= leastOf(h) - 1e-9 && h.ring < wantOf(h) - 1e-9);
  if (badVias.length)
    return [
      finding(
        'fail',
        'pcb.via.size',
        `${badVias.length} vias under JLCPCB's ${jlc.via_hole} mm hole in a ${jlc.via_pad} mm pad (${mm(leastDrill(badVias[0].e))} in ${mm(leastCopper(badVias[0].e))})`,
        {
          vias: badVias.length,
          hole: leastDrill(badVias[0].e),
          pad: leastCopper(badVias[0].e),
          via_hole: jlc.via_hole,
          via_pad: jlc.via_pad,
        },
      ),
    ];
  if (thinRings.length) return [thinRingsFinding(thinRings, jlc)];
  if (smallRings.length) return [smallRingsFinding(smallRings, jlc)];
  const inherited = rings.filter((h) => asSourceVia(h.e) && h.ring < wantOf(h)).length;
  const vias = rings.filter((h) => h.via),
    plated = rings.filter((h) => !h.via);
  return [
    finding(
      'pass',
      'pcb.ring',
      `${vias.length} vias (rings ${vias.length ? leastRing(vias) : '-'} mm or more) and ${plated.length} plated holes (${plated.length ? leastRing(plated) : '-'} mm or more): JLCPCB recommends ${jlc.via_annular ?? jlc.annular} and ${jlc.annular}${inherited ? `; ${inherited} as the source has them` : ''}`,
      {
        vias: vias.length,
        via_ring: vias.length ? leastRingOf(vias) : null,
        plated: plated.length,
        plated_ring: plated.length ? leastRingOf(plated) : null,
        as_source: inherited,
      },
    ),
  ];
}
const ringKind = (list) =>
  list.every((h) => h.via) ? 'vias' : list.every((h) => !h.via) ? 'plated holes' : 'vias and plated holes';
const leastRingOf = (list) => r4(Math.min(...list.map((h) => h.ring))),
  leastRing = (list) => mm(Math.min(...list.map((h) => h.ring)));
// Rings under JLCPCB's least (below 0 there is no ring: a hole set off its pad's centre, or wider than its pad, breaks
// out of it)
function thinRingsFinding(list, jlc) {
  const t = Math.min(...list.map((h) => h.ring)),
    thin = t < 0 ? `no ring (a hole breaks out of its pad by ${mm(-t)} mm)` : `a ${mm(t)} mm ring`,
    figures = [...new Set(list.map((h) => (h.via ? 'vias' : 'plated holes')))]
      .map((k) =>
        k === 'vias'
          ? `${jlc.via_annular_min ?? jlc.annular_min} mm for vias`
          : `${jlc.annular_min} mm for plated holes`,
      )
      .join(', ');
  return finding(
    'fail',
    'pcb.ring',
    `${list.length} ${ringKind(list)} with ${thin}, under JLCPCB's least (${figures})`,
    { holes: list.length, vias: list.filter((h) => h.via).length, ring: r4(t) },
  );
}
// Rings above JLCPCB's least, under what it recommends
function smallRingsFinding(list, jlc) {
  return finding(
    'warn',
    'pcb.ring',
    `${list.length} ${ringKind(list)} with a ${leastRing(list)} mm ring: above JLCPCB's least, under what it recommends (${[...new Set(list.map((h) => (h.via ? `${jlc.via_annular ?? jlc.annular} mm for vias` : `${jlc.annular} mm for plated holes`)))].join(', ')})`,
    { holes: list.length, vias: list.filter((h) => h.via).length, ring: leastRingOf(list) },
  );
}

// A via's hole to a track of another net (JLCPCB measures it from the hole's edge, not the via's pad: a small via's
// thin ring leaves less room than the copper clearance suggests). A clone's kept vias as the source has them are said
export function viaHoleToTrack({ json, jlcpcb: jlc, asSourceVia }) {
  if (!(jlc.via_hole_track && json.some((e) => e.type === 'pcb_via'))) return [];
  const close = holeGaps(json).filter((g) => g.gap < jlc.via_hole_track - 1e-6);
  const own = close.filter((g) => !(g.kept && asSourceVia(g.via)));
  return [
    own.length
      ? finding(
          'fail',
          'pcb.via.track',
          `${own.length} tracks closer than JLCPCB's ${jlc.via_hole_track} mm to a via's hole (${mm(Math.min(...own.map((g) => g.gap)))} mm at ${mm(own[0].at.x)}, ${mm(own[0].at.y)})`,
          {
            tracks: own.length,
            gap: r4(Math.min(...own.map((g) => g.gap))),
            at: [r4(own[0].at.x), r4(own[0].at.y)],
            least: jlc.via_hole_track,
          },
        )
      : finding(
          'pass',
          'pcb.via.track',
          `every via's hole ${jlc.via_hole_track} mm or more from tracks of other nets${close.length ? `, but ${close.length} as the source has them` : ''}`,
          { tracks: 0, least: jlc.via_hole_track, as_source: close.length },
        ),
  ];
}

// Each plane net's vias and holes inside its plane's copper (the pour leaves a clear ring round the others)
function planeChecks(json) {
  const nets = json.filter((e) => e.type === 'source_net'),
    out = [];
  if (!nets.length) return out;
  const inRing = (ring, p) => within(ring.vertices, p.x, p.y);
  const covered = (pours, p) =>
    pours.some((q) => inRing(q.brep_shape.outer_ring, p) && !q.brep_shape.inner_rings.some((r) => inRing(r, p)));
  const port = new Map(json.filter((e) => e.type === 'pcb_port').map((e) => [e.source_port_id, e.pcb_port_id]));
  for (const n of nets) {
    const pours = json.filter((e) => e.type === 'pcb_copper_pour' && e.source_net_id === n.source_net_id);
    const st = json.filter((e) => e.type === 'source_trace' && e.connected_source_net_ids?.includes(n.source_net_id));
    const ids = new Set(st.map((t) => t.source_trace_id)),
      pts = [];
    for (const t of json.filter((e) => e.type === 'pcb_trace' && ids.has(e.source_trace_id)))
      for (const v of json.filter((e) => e.type === 'pcb_via' && e.pcb_trace_id === t.pcb_trace_id)) pts.push(v);
    for (const t of st) {
      // a pin's hole (a castellated pin's header pad, not its half hole on the edge)
      const h = json.find(
        (e) =>
          e.type === 'pcb_plated_hole' &&
          e.pcb_port_id === port.get(t.connected_source_port_ids?.[0]) &&
          !e.port_hints?.includes('castellated'),
      );
      if (h) pts.push(h);
    }
    const miss = pts.filter((p) => !covered(pours, p));
    out.push(
      !pours.length
        ? finding('fail', 'pcb.plane.missing', `plane ${n.name}: no copper drawn`, { net: n.name })
        : miss.length
          ? finding(
              'fail',
              'pcb.plane',
              `plane ${n.name}: ${miss.length} of its vias and holes are outside its copper (first at ${mm(miss[0].x)}, ${mm(miss[0].y)} mm)`,
              { net: n.name, layer: pours[0].layer, outside: miss.length, at: [r4(miss[0].x), r4(miss[0].y)] },
            )
          : finding(
              'pass',
              'pcb.plane',
              `plane ${n.name} on ${pours[0].layer}: all ${st.length} pads reach it (${pts.length} vias and holes inside its copper)`,
              { net: n.name, layer: pours[0].layer, outside: 0, pads: st.length, holes: pts.length },
            ),
    );
  }
  return out;
}
