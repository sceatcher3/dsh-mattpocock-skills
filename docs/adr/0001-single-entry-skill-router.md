# Single-entry skill router

Shipping all 27 promoted skills as model-invocable made every request carry the full skill catalog (roughly 2-3k tokens) whether or not any skill fired. We ship a single-entry router instead: only ask-matt is model-invocable, the other 26 skills are user-invocable only (/name), and ask-matt's body — prepended at load time by index.js, never hand-edited into the vendored file — carries a protocol that loads hidden skills on demand with the read tool. The policy lives in the manifest generators (a shared rule in tools/skill-meta.mjs) so re-syncs cannot reset it.

## Considered Options

- Keep the permissive policy (all 27 model-invocable): maximum discoverability, permanent catalog cost on every request.
- Restore upstream's split (11 model-invocable at sync point 1.3.2): a cheaper catalog, but still 11 always-loaded pointers.
- Single-entry router (chosen): one short pointer; the human's /name reach is unchanged; cold branches may not auto-trigger, which is the deliberate price.

## Consequences

- Hidden skills cannot be loaded with the skill tool; the router protocol's read path is the only model route, and it bypasses the registry's <skill_content> wrapper and duplicate-load guard.
- Auto-triggering rests entirely on the wording of ask-matt's Chinese description; /name remains the fallback for every skill.
