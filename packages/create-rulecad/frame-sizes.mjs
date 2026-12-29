// The sizes `npm create rulecad -- --machine frame` makes a box in: each profile with the join and feet its box checks
// clean with on a fresh install, the inside sizes it checks clean in, and what refuses a size outside them. index.mjs
// reads it, and test/sizes-stand.test.mjs checks every corner of the sizes offered against frame.tip.
//
// A box is asked for by its inside width, depth and height. Each profile offers width and depth (sides) and height
// from its least to its most, and one bound more: the box must stand. It stands on four feet under its uprights, and
// a side push at its top (frame.push, 20 N: a hand steadying it) tips it over two of them where the push's moment
// passes its weight's (frame.tip): the narrower the box and the taller, the less tips it. So the height may be at most
// twice the narrower side, less `stand` mm. Found by the frame solve with the box's 5 kg load (2.5 kg on the middle of
// each of the top's front and back beams), each push solved: a 2020 box 200 x 200 x 280 tips at 21.4 N, 300 x 300 x 480
// at 21.7, 100 x 100 x 80 at 26.2; a 3030 box on printed brackets 100 x 100 x 150 at 22.2, 175 x 175 x 300 at 22.9. Just
// over the bound, 2020 at 200 x 200 x 303 tips at 20.1 N and 3030 at 100 x 100 x 174 at 20.0.
//
// A box only gets worse elsewhere as a side grows (the top front beam sags with the width, and the push racks it more
// as it gets taller), so the largest sizes offered are the largest checked clean, by the create-rulecad test: 2020 at
// 1400 x 1400 x 600 sways 1.33 mm against 1.62 (its height, 648.5 mm, over 400), 3030 at 800 x 800 x 290 sways 0.83
// against 0.84, its brackets printed in PLA (at 300 mm tall it sways 0.88 against 0.86). The least are set by the fittings (a 3030 box under 100 mm crowds its brackets) and by standing.
// rise: how much longer an upright is than the inside height (two profile widths, and with blind joins the 18.5 mm
// the bottom ring rises to clear the feet's tapped ends); its cut length beside the width's and the depth's must be one
// length or 1 mm apart or more (two cuts at the profile's ±0.5 mm, cad check's frame.cut)

/** Each profile a box is made in: its join, feet, the sides and height it takes (mm), the stand bound and the rise. */
export const FRAME_PROFILES = {
  '2020-misumi-hfs5': {
    join: 'blind',
    feet: 'levelling',
    sides: [50, 1400],
    height: [50, 600],
    stand: 120,
    rise: 58.5,
    why: "blind joins (a screw in each end, its head in the other beam's slot), printed levelling feet",
  },
  '2020-openbuilds': {
    join: 'blind',
    feet: 'levelling',
    sides: [50, 1400],
    height: [50, 600],
    stand: 120,
    rise: 58.5,
    why: 'blind joins, printed levelling feet',
  },
  '3030-misumi-hfs6': {
    join: { kind: 'bracket', fitting: 'printed' },
    feet: 'foot',
    sides: [100, 800],
    height: [100, 290],
    stand: 50,
    rise: 60,
    why: 'printed corner brackets on drop-in nuts, printed feet',
  },
};
export const CUT_APART = 1; // mm: two cuts at ±0.5 mm (the profiles' cut_tolerance, MISUMI's "L Dimension Tolerance ±0.5mm")

/** The tallest inside height a box of this profile stands at, for its narrower side. @param {{ stand: number }} p @param {number} side mm */
export const tallest = (p, side) => 2 * side - p.stand;

/**
 * Why a box of this inside size is not made in this profile, in words, or null where it is. @param {number[]} inside
 * width, depth and height in mm @param {string} profile @param {string} size as asked, for the message
 * @returns {string | null}
 */
export function refusal([w, d, h], profile, size = `${w}x${d}x${h}`) {
  const p = FRAME_PROFILES[profile];
  if (!p)
    return `--profile is ${Object.keys(FRAME_PROFILES).join(', ')}: the profiles this box checks clean in (got "${profile}"; for another, make the box and change its "profile", "join" and "feet" by hand)`;
  const within = ([lo, hi], x) => x >= lo && x <= hi;
  if (!within(p.sides, w) || !within(p.sides, d) || !within(p.height, h))
    return `--size in ${profile} is width and depth ${p.sides.join(' to ')} mm, height ${p.height.join(' to ')} mm, and the height at most twice the narrower side less ${p.stand} mm: the sizes its box checks clean in (got "${size}"; for another size, make one in range and change its "inside" by hand: cad check says what it needs)`;
  const narrow = Math.min(w, d);
  if (h > tallest(p, narrow) + 1e-9)
    return `--size ${size} in ${profile} would tip over: ${h} mm tall on a ${narrow} mm side, a 20 N push at its top tips it over its feet (cad check fails frame.tip). Its height may be at most twice the narrower side less ${p.stand} mm, ${tallest(p, narrow) >= p.height[0] ? `here ${tallest(p, narrow)} mm` : `so no height offered stands on a ${narrow} mm side`}; or make the narrower side at least ${(h + p.stand) / 2} mm`;
  // the beams' cut lengths: the width's and the depth's beams are the inside, the uprights the height and the rise
  const cuts = [
    ['width', w],
    ['depth', d],
    ['upright', +(h + p.rise).toFixed(3)],
  ];
  for (const [i, [n1, a]] of cuts.entries())
    for (const [n2, b] of cuts.slice(i + 1)) {
      const gap = Math.abs(a - b);
      if (gap > 1e-6 && gap < CUT_APART - 1e-9)
        return `--size ${size} in ${profile} cuts the ${n1}'s beams at ${a} mm and the ${n2}'s at ${b} mm, ${+gap.toFixed(3)} mm apart: two cuts at ±0.5 mm cannot hold them apart (cad check warns frame.cut). Make them one length or ${CUT_APART} mm apart or more${n2 === 'upright' ? ` (the uprights are the height and ${p.rise} mm)` : ''}`;
    }
  return null;
}

/**
 * The corners of the sizes a profile offers, each [width, depth, height]: the least and the largest box, and along
 * the standing bound the tallest at the least side that stands at the least height and at the most height, each
 * square and with one side the largest. @param {string} profile @returns {number[][]}
 */
export function corners(profile) {
  const p = FRAME_PROFILES[profile],
    [slo, shi] = p.sides,
    [hlo, hhi] = p.height;
  const least = Math.max(slo, (hlo + p.stand) / 2), // the narrowest side that stands at the least height
    atTop = Math.max(slo, (hhi + p.stand) / 2), // and at the most
    tall = (s) => Math.min(hhi, tallest(p, s));
  return [
    [least, least, hlo],
    [least, least, tall(least)],
    [least, shi, tall(least)],
    [atTop, atTop, hhi],
    [shi, shi, hhi],
  ];
}
