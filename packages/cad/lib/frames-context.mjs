// The workspace's own frame sets, read for a build and for cad's frame commands: what lib/frames.mjs binds v.frames to,
// and what beams, joins and fittings are given. Kept apart from lib/frames.mjs, which the sandbox's runner imports and
// which may therefore read no files: this module reads the workspace's rules/ folder, and its settings
// (lib/workspace.mjs) are read as it is imported.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readOwnText } from './host.mjs';
import { RULE_DIRS } from './workspace.mjs';

// The workspace's own sets of every part frames reads (cad measure --profile writes a draft profile there, with its
// outline in rules/outlines/; cad measured writes a measured figure into a copy there), read once per change to the
// folder: a beam's profile, slot, slot nuts, material and threads, a join's bought fitting and the joins set, and what a
// guide, its drive and its endstop read (rail, rods, linear bearings, the lead screw and its nut, the screw's bearings,
// the coupler, the motor, the switch). A set left out here is read from the kit by frames, never the user's copy
const FRAME_PARTS = [
  'profile',
  'slot',
  'slot_nut',
  'material',
  'thread',
  'fitting',
  'joins',
  'leadscrew',
  'rail',
  'rod',
  'linear_bearing',
  'nut',
  'bearing',
  'coupler',
  'motor',
  'switch',
];
let seen = null;
/**
 * What @rulecad/frames is handed from a workspace: its own rule sets by name, and the measured outlines beside them.
 * The one reader of them: lib/beams.mjs passes it on under the same name.
 * @param {string} [dir] the workspace's rules/ folder (this workspace's, RULE_DIRS[0], where none is given)
 * @returns {{ sets: Record<string, object>, outlines: Record<string, object>, hash: string, files: string[] }} files: the
 *   paths of the files those sets and outlines were read from
 */
export function framesContext(dir = RULE_DIRS[0]) {
  const out = path.join(dir, 'outlines');
  const stamp = (d) => {
    try {
      return fs
        .readdirSync(d)
        .filter((f) => f.endsWith('.json'))
        .sort()
        .map((f) => `${f}:${fs.statSync(path.join(d, f)).mtimeMs}`)
        .join('|');
    } catch {
      return '';
    }
  };
  const key = `${dir}|${stamp(dir)}|${stamp(out)}`;
  if (seen?.key === key) return seen.context;
  const sets = {},
    outlines = {},
    text = [],
    from = [];
  for (const [d, into] of [
    [dir, sets],
    [out, outlines],
  ]) {
    let files = [];
    try {
      files = fs
        .readdirSync(d)
        .filter((f) => f.endsWith('.json'))
        .sort();
    } catch {
      // (no such folder: no sets from it)
    }
    for (const f of files) {
      try {
        const raw = readOwnText(path.join(d, f)), // (a set linked in from outside the workspace is not read)
          s = JSON.parse(raw);
        // (a plastic's or a metal's set has no part: it is a material by its density, and the beam coupon measures into it)
        if (
          into === sets
            ? s?.rules &&
              typeof s.rules === 'object' &&
              (FRAME_PARTS.includes(s.part) || (s.part == null && typeof s.rules.density?.value === 'number'))
            : Array.isArray(s?.loops)
        ) {
          into[s.name ?? f.slice(0, -5)] = s;
          text.push(raw);
          from.push(path.join(d, f));
        }
      } catch {
        // (a broken set is cad rules check's to name)
      }
    }
  }
  const context = {
    sets,
    outlines,
    hash: crypto.createHash('sha256').update(text.join('\n')).digest('hex').slice(0, 24),
    files: from, // (the files of those sets and outlines: a release records them, lib/versions.mjs)
  };
  seen = { key, context };
  return context;
}
