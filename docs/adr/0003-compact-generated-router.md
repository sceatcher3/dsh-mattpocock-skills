# Generate a compact model-visible router

## Context

Only `ask-matt` is model-invocable, but its vendored body is 12,607 characters: loading it cost about 3,290 tokens on every engineering flow, 54-71% of a typical flow's total. The model-visible catalog line was already down to 92 tokens from the old 27-entry catalog's 955, so the router body, not the catalog, was the dominant cost.

Editing the vendored body is forbidden by the glossary. The upstream router is however cleanly divisible at `##` headings, and only one relative link (`PHASE-BOUNDARIES.md`) needs its target rewritten for the generated location.

## Decision

`tools/build-router.mjs` reads the vendored `ask-matt` body, `skills/index.json`, `tools/router-hints.json` and `tools/router-flows.json`, and writes:

- `router/index.md`: a compact map (skill hints, flow chains, loading paths, section names), about 640 tokens unwrapped and 727 with the registry wrapper.
- `router/sections/*.md`: one file per upstream `##` section, generated so detail is loaded only when a phase needs it.

`index.js` serves `router/index.md` for `get('ask-matt')` and sets that skill's `resourceBase` to the package root, so its paths (`skills/<bucket>/<name>/SKILL.md`, `router/sections/...`) resolve directly. The vendored body is only read, never written; `tools/validate.mjs` regenerates the router in memory and fails when the committed files are stale. `tools/sync.mjs` rebuilds it after every re-sync.

The catalog pointer stays Chinese and trigger-oriented (37 tokens: implementation, debugging, review, spec/tickets, TDD, architecture, research, interviews). An 8-token label (`skill router`) would have reached about 119x against the old 955-token catalog, but it removes the trigger words that make automatic routing work and saves only about 29 tokens per session, so it was rejected as a behavior-for-noise trade.

## Considered Options

- Keep the full upstream body (status quo): 3,290 tokens on every engineering flow.
- Hand-edit the vendored body: violates the vendored-skills invariant and disappears on re-sync.
- Split the body in place under `skills/engineering/ask-matt/`: sync copies folders and would clobber the generated files; it also makes a vendored folder no longer verbatim.
- Generate outside `skills/` and serve the generated body (chosen): sync-safe, validator-checked, and the upstream source remains verbatim.

## Consequences

- Router load drops from 3,290 to 727 tokens (about 4.5x) and the largest single-skill flow to 3,886 tokens; selected skill bodies remain the cost of fidelity.
- `/ask-matt` shows the compact router too: the provider's `get()` has no model/user channel argument, so the full upstream body is available through the section files rather than through a second body.
- The generated router is a committed artifact: CI rebuilds it and requires a clean diff; a new skill without a hint fails generation with the skill name.
- Section files are derived copies. They stay under `router/`, outside the vendored tree, and are regenerated on every sync.
