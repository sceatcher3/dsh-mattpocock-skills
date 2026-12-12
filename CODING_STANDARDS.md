# Coding standards

Judgment rules only. Mechanical rules are enforced by `tools/validate.mjs`, the test
suite, and CI; do not restate them here. See issue 10.

## Runtime

- Ship zero third-party runtime dependencies — `package.json` names no `dependencies`,
  and tools use only Node built-ins. Reason: the package installs by unpacking a
  tarball with no install step, so any dependency would be a runtime failure, not a
  late lint.

## Vendored skills

- Change vendored skill content only through the sync script — never hand-edit files
  under `skills/`. Reason: vendored copies are verbatim upstream, so a hand-edit either
  vanishes on the next sync or silently becomes our fork of someone else's skill.

## Tests

- Normalize platform-dependent state explicitly in fixtures (git index mode and
  executable bit, path separators, line endings) instead of relying on OS defaults.
  Reason: a fixture that assumed POSIX modes passed on Linux and failed on Windows;
  CI now runs both, and only explicit normalization keeps that green.

## Tool contracts

- Freeze each tool's error dialect (message shape and exit codes) once published —
  callers and tests match on it, so a reworded error is a breaking change. Reason:
  quiet rewording turns a fix into a surprise downstream break.

## Manifest

- Keep manifest rebuild byte-identical: same input, same bytes, no reordering or
  timestamps. Reason: CI asserts `git diff --exit-code` on the rebuild, so any
  nondeterminism surfaces as a false failure on every unrelated commit.

## Generated artifacts

- `skills/index.json`, `router/index.md` and `router/sections/*.md` are generated;
  never hand-edit them. Run `npm run manifest` / `npm run router` and commit the
  result. Reason: the validator rebuilds the router in memory and CI requires a
  clean diff, so a hand edit is either immediately rejected or silently lost on
  the next sync.

## Validator vs sync

- The validator and the sync script may check links differently — treat that
  difference as deliberate, not a bug to reconcile. Reason: they answer different
  questions (is the published tree sound, versus did this fetch resolve), and
  unifying them couples release checks to network behavior.
