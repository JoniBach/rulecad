// Short links through a secret GitHub Gist (unlisted: only people with the link find it), made with the gh command
// (found on PATH, never in the workspace: ../programs.mjs).
import { runProgram } from '../programs.mjs';

export async function shorten(data, { desc }) {
  const out = runProgram(
    'gh',
    ['gist', 'create', '--filename', 'model.txt', '--desc', desc, '-'],
    { input: data, encoding: 'utf8' },
    "gh, GitHub's command that makes the short link's Gist,",
  ).trim();
  return out.split('/').pop();
}
