// model-link. Input: { model }, a model for encode() of @rulecad/model-link, encoded then opened as the page opens
// it. Findings: link.refused (fail, decode()'s message as text) if the link is refused, else link.opened (pass, the
// model's title).
import { encode, decode } from '@rulecad/model-link';

/** @param {any} input @returns {Promise<import('../checks.mjs').Finding[]>} */
export const check = async ({ model }) => {
  try {
    const m = await decode(await encode(model));
    return [{ level: 'pass', code: 'link.opened', text: m.title ?? '' }];
  } catch (e) {
    return [{ level: 'fail', code: 'link.refused', text: e.message }];
  }
};
