<!-- Thank you. The rules below are in CONTRIBUTING.md (Code); tick each that applies, or say why it does not. -->

## What this changes

<!-- What was wrong or missing, and what this does about it, in a few plain sentences.
Link the issue: `Fixes #123` when this finishes it, `Part of #123` when it does not, and say what is left. Never put
close, fix or resolve just before an issue's number in any other sentence, in this text or in a commit message: GitHub
closes the issue on merge, whatever the sentence says. -->

## Checklist

- [ ] A fix comes with a test that fails without the fix and passes with it; new behaviour comes with a test.
- [ ] New tests are in a file of their own (`packages/<name>/test/<topic>.test.mjs`, or `test/<topic>.test.mjs`), not
      added to the end of an existing one.
- [ ] Each package changed has a change note, a new file in `packages/<name>/changes/`, saying what someone upgrading
      needs to know and whether any printed size moves. `bump: minor` for anything new, and for any change that newly
      fails a design that passed or refuses input that was taken, even when it is the fix for a fault; `bump: patch`
      for any other fix. Where an issue names another bump, STABILITY.md decides: say so here.
      Tests-only and CI-only changes need none. The `change-notes` check fails without one; for a change nobody
      installing the package would notice (a comment, a typo), label the pull request `no change note` instead.
- [ ] No `version` in a package.json, no CHANGELOG and no `package-lock.json` is edited (a release pull request does those).
- [ ] `npm run format` has been run, and `npm run format:check` and `npm run lint` pass.
- [ ] Exported functions carry JSDoc, and `npm run types` passes.
- [ ] It does one thing, small enough to review in one sitting (CONTRIBUTING.md, "Pull requests").
- [ ] The small packages still run in a browser: nothing from `node:` in what they ship, and no new dependency.
- [ ] Messages and documents are in plain words, for people who are not programmers.

See [CONTRIBUTING.md](https://github.com/JoniBach/rulecad/blob/main/CONTRIBUTING.md) for the whole of it.
A security problem goes through [SECURITY.md](https://github.com/JoniBach/rulecad/blob/main/SECURITY.md), not a pull request.
