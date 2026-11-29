// pcb. Input: { board }, a board as render() of @rulecad/pcb takes it, drawn and checked against JLCPCB's rules.
// Findings: the board check gives no codes of its own, so each of its findings is pcb.check at its own level (pass,
// info, warn, fail), told apart by its text. (Loaded when asked for, not at the top: the board engine is big, and
// only these cases need it.)

/** @param {any} input @returns {Promise<import('../checks.mjs').Finding[]>} */
export const check = async ({ board }) => {
  const { render, checks: boardChecks } = await import('@rulecad/pcb');
  const rules = (await import('@rulecad/rules/jlcpcb.json', { with: { type: 'json' } })).default.rules;
  const jlcpcb = Object.fromEntries(Object.entries(rules).map(([k, r]) => [k, r.value]));
  return (await boardChecks(await render(board), { jlcpcb })).map((f) => ({
    level: f.level,
    code: 'pcb.check',
    text: f.text,
  }));
};
