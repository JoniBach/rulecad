// A node:test reporter that scripts/test.mjs adds beside the usual one: it writes, as one line of JSON, the seconds each
// test file's tests took, from the file's path to the sum of its top-level tests' times (the measure of the table of
// times, MINUTES, in scripts/test.mjs). scripts/test.mjs reads it after the run, to warn of a quick file grown slow and
// to list the slower files' times in the run's summary.

/** @param {AsyncIterable<{ type: string, data: any }>} source */
export default async function* times(source) {
  /** @type {Record<string, number>} */
  const seconds = {};
  for await (const { type, data } of source) {
    if ((type === 'test:pass' || type === 'test:fail') && data.nesting === 0 && data.file)
      seconds[data.file] = (seconds[data.file] ?? 0) + (data.details?.duration_ms ?? 0) / 1000;
  }
  yield `${JSON.stringify(seconds)}\n`;
}
