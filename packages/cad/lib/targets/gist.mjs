// Short links through a secret GitHub Gist (unlisted: only people with the link find it), made with the gh command
// (found on PATH, never in the workspace: ../programs.mjs).
import { runProgram, programLimit } from '../programs.mjs';

export async function shorten(data, { desc }) {
  const out = runProgram(
    'gh',
    ['gist', 'create', '--filename', 'model.txt', '--desc', desc, '-'],
    { input: data, encoding: 'utf8', timeout: programLimit('network') }, // (it waits on GitHub: the longer limit)
    "gh, GitHub's command that makes the short link's Gist,",
    "storing the link's data in a Gist (gh gist create)",
  ).trim();
  return out.split('/').pop();
}
