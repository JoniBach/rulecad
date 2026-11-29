// frame-join-fit. Input: { a, b, face }, two profile sets by name and the face of b that a's end meets (back where none
// is given), for a blind join of a's end to b, as cad's frame sizing asks it of every profile pair it tries (joinFit in
// packages/cad/lib/framesize.mjs). Findings: join.fit (fail) with why the join does not go together, else join.fits
// (pass).

/** @param {any} input @returns {Promise<import('../checks.mjs').Finding[]>} */
export const check = async ({ a, b, face = 'back' }) => {
  const [{ profileModel, beamModel }, { joinFit }] = await Promise.all([
    import('@rulecad/frames'),
    import('../../../packages/cad/lib/framesize.mjs'),
  ]);
  const A = profileModel(a),
    Bm = profileModel(b),
    L = 300,
    drawn = beamModel(Bm, { length: L }),
    place = drawn.places.find((q) => q.face === face);
  // the join as frameModelOf gives it: b drawn in its own profile, lying along z with its section's axes the world's
  const x = {
    j: { kind: 'blind', model: { b: { place: place.name } } },
    B: { m: drawn, L, W: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] },
  };
  const why = joinFit(x, { model: A, roll: 0 }, { model: Bm, roll: 0 }, {});
  return [
    why
      ? { level: 'fail', code: 'join.fit', text: why }
      : { level: 'pass', code: 'join.fits', text: `a blind join of ${a} to ${b} goes together` },
  ];
};
