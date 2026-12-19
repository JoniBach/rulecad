// The link's fields, in one table (@rulecad/model-link): the model, its parts, and everything else a link may hold.
// The node kinds are in nodes.mjs, the motion and machine nodes in fields-machine.mjs, the reader in read.mjs.
import { LIMITS } from './model.mjs';
import { S, opt, slotNode, MODEL_GONE } from './nodes.mjs';
import { fabZipOk } from './fab-zip.mjs';
import { motionNode, taskNode, stepsNode, wiresNode, buildNode } from './fields-machine.mjs';

// The model itself: q, the grid (mm); p, the corners as whole multiples of q; t, the triangles as corners' indices
export const core = {
  q: S.num({ above: 0, says: 'bad grid size: {path} must be a number above 0' }),
  p: S.list(null, {
    says: 'broken model data: {path} {why}',
    test: (p, cx) => {
      if (p.length % 3) return 'must hold three numbers for each corner';
      if (p.length / 3 > LIMITS.vertices)
        return { why: '', says: `model too big for a link: more than ${LIMITS.vertices} corners` };
      const far = LIMITS.size / cx.up[cx.up.length - 1].q;
      for (let i = 0; i < p.length; i++) {
        if (!Number.isInteger(p[i])) return { at: [i], why: 'must be a whole number' };
        if (Math.abs(p[i]) > far)
          return {
            at: [i],
            says: `a corner is more than ${LIMITS.size / 1000} m from the origin: too far for a link (at {path})`,
          };
      }
      return '';
    },
  }),
  t: S.list(null, {
    says: 'broken model data: {path} {why}',
    test: (t, cx) => {
      if (t.length % 3) return 'must hold three corners for each triangle';
      if (t.length / 3 > LIMITS.triangles)
        return { why: '', says: `model too big for a link: more than ${LIMITS.triangles} triangles` };
      const n = cx.up[cx.up.length - 1].p.length / 3;
      for (let i = 0; i < t.length; i++)
        if (!Number.isInteger(t[i]) || t[i] < 0 || t[i] >= n)
          return { at: [i], why: `must be the number of one of the ${n} corners (0 to ${n - 1})` };
      return '';
    },
  }),
};

// parts: [[name, role, label, first, count, slot?]], runs of triangles in t. Parts may share triangles, but all of them
// together are held to the link's limit, and the list to an assembly's limit on places: a short list each naming
// every triangle, or a long list of empty parts, made the file writers write (and mend) for nothing.
export const partsNode = S.list(
  S.tuple([S.text(), S.text(), opt(S.text()), S.int({ min: 0 }), S.int({ min: 0 }), opt(slotNode)], {
    why: 'must be a part: its name, role, label, first triangle and count',
    test: (x, cx) =>
      x[3] + x[4] > cx.root.t.length / 3
        ? { at: [4], why: `runs past the model's last triangle (${cx.root.t.length / 3})` }
        : '',
  }),
  {
    test: (list) =>
      list.length > LIMITS.places || list.reduce((n, x) => n + x[4], 0) > LIMITS.triangles
        ? {
            why: '',
            says: `model too big for a link: its parts name more than ${LIMITS.triangles} triangles, or are more than ${LIMITS.places}`,
          }
        : '',
  },
);

// The rules card: [[label, value, unit?]], each label text, each value text or a number, each unit text if given
const RULES_PROBLEM =
  'broken rules card at {path}: each of its lines must be a name, a value and (if it has one) a unit';

// The fields of a link, top to bottom in the order they are checked; FIELD_NAMES are what the page calls them, for a
// message that says where the trouble is.
export const FIELD_NAMES = {
  rules: 'rules card',
  sheet: 'rules sheet',
  views: 'flat views',
  parts: 'parts list',
  motion: 'motion',
  build: 'build page',
  task: 'task',
  steps: 'step file',
  wires: 'wires',
  fab: 'fab files',
  shapes: 'shapes',
  place: 'placement',
};
const META = {
  'title?': S.text(),
  'version?': S.text(),
  'src?': S.text(),
  'set?': S.text(),
  'material?': S.text(),
  'orientation?': S.text(),
  'sheet?': S.list(S.list(S.text(), { most: 9 }), { most: LIMITS.sheet }),
  'views?': S.list(
    S.tuple([S.text(), S.text({ max: LIMITS.viewSize })], { why: 'must be a view: a name and a drawing' }),
    {
      most: LIMITS.views,
    },
  ),
  'fab?': S.list(
    S.obj(
      {
        name: S.text({
          test: (n) =>
            /^[\w@.+-]{1,200}\.zip$/.test(n) ? '' : "must be a zip file's name, letters, digits and . _ - @ +",
        }),
        zip: S.text({
          max: LIMITS.fabSize,
          test: (z) =>
            !/^[A-Za-z0-9+/]*={0,2}$/.test(z)
              ? "must be the zip's bytes, in base64"
              : fabZipOk(z)
                ? ''
                : {
                    says: "the link's fab file at {path} is not a board's zip (Gerbers, drill files, parts list and placement): the link may be damaged, or was not made by rulecad",
                  },
        }),
      },
      { why: 'must be a fab file: a name and a zip' },
    ),
    { most: LIMITS.fab },
  ),
  'motion?': motionNode,
  'task?': taskNode,
  'steps?': stepsNode,
  'wires?': wiresNode,
  'show?': S.one(['built']),
  'rules?': S.list(S.tuple([S.text(), S.any([S.text(), S.num()]), opt(S.text())]), {
    most: LIMITS.sheet,
    says: RULES_PROBLEM,
  }),
  'build?': buildNode,
};
// A link: the model, its parts, then everything else
export const LINK = S.obj({ ...core, 'parts?': partsNode, ...META }, { why: MODEL_GONE });
export const CORE = S.obj({ ...core, 'parts?': partsNode }, { skip: true });
// A placed shape: { role?, label?, slot?, q, p, t }, and a place: [shape, a, b, c, d, e, f, g, h, i, j, k, l, name?]
const SHAPE = S.obj({ 'role?': S.text(), 'label?': S.text(), 'slot?': slotNode, ...core });
const PLACE_ROW = S.tuple(
  [
    S.int({
      min: 0,
      test: (i, cx) => (i < cx.root.shapes.length ? '' : `must be one of the ${cx.root.shapes.length} shapes`),
    }),
    ...Array.from({ length: 12 }, () => S.num()),
    opt(S.text()),
  ],
  { says: 'broken placement at {path}: each copy must name one of the shapes, then give 12 numbers' },
);
// The placed-shapes form, before decode() expands it: its shapes and places in place of q, p, t and parts. Copies are
// counted before any is made: a few placements of a big shape would otherwise be built in full, then refused.
export const PLACED = S.obj(
  {
    shapes: S.list(SHAPE, { most: LIMITS.shapes, says: 'model too big for a link: more than {most} shapes' }),
    place: S.list(PLACE_ROW, {
      most: LIMITS.places,
      test: (place, cx) => {
        let count = 0;
        for (const [i] of place) count += cx.root.shapes[i].t.length / 3;
        return count > LIMITS.triangles
          ? { why: '', says: `model too big for a link: its copies hold more than ${LIMITS.triangles} triangles` }
          : '';
      },
    }),
    ...META,
  },
  { why: MODEL_GONE },
);
/** The names of a link's fields, from the table (the header comment and the Model typedef are held to it). @type {string[]} */
export const FIELDS = [...new Set([...Object.keys(LINK.fields), ...Object.keys(PLACED.fields)])].map((k) =>
  k.replace(/\?$/, ''),
);
