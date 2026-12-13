# Matt Pocock Skills Bundle

This context is the DeepSeek Harness plugin that redistributes Matt Pocock's agent skills. It exists to keep vendored skill content faithful to upstream while presenting it through one Harness skill provider.

## Language

**Upstream**:
The mattpocock/skills repository, the sole source of skill instruction content.
_Avoid_: source repo, origin

**Promoted skills**:
The 27 skills upstream lists in its own plugin manifest, across the engineering and productivity buckets.
_Avoid_: all upstream skills, shipped skills

**Vendored skills**:
Verbatim copies of the promoted skill folders kept in this package; instruction bodies are never edited here.
_Avoid_: forked skills, local skills

**Sync point**:
The upstream commit recorded in NOTICE.md from which the vendored skills were last copied.
_Avoid_: version pin, upstream version

**Re-sync**:
The operation that copies promoted skills from an upstream checkout, regenerates the manifest and rebuilds the compact router.
_Avoid_: update, upgrade

**Drift**:
Upstream commits touching promoted skills after the sync point.
_Avoid_: lag, delta

**Manifest**:
The generated skill index the provider reads at activation; one entry per vendored skill.
_Avoid_: registry, catalog

**Provider**:
The single skill provider this package registers with the Harness skill registry, at bundled precedence.
_Avoid_: plugin, skill source

**Bundle patch**:
The cordis patch file that inserts this package into a DSH profile.
_Avoid_: config, entry

**Invocation policy**:
Whether a skill is model-invocable, user-invocable, or both; this package ships a single-entry router: only the router is model-invocable, every other skill is user-invocable only.
_Avoid_: permissions, access

**Router**:
The single model-invocable skill, ask-matt. The model-visible body is the generated compact router (`router/index.md`), which names every other skill, gives short flow chains and points at on-demand section files; the vendored `skills/engineering/ask-matt/SKILL.md` remains the upstream source those files are generated from.
_Avoid_: entry point, dispatcher

**Router section**:
A generated copy of one upstream `##` section under `router/sections/`, read only when the current phase needs the detail.
_Avoid_: split skill, partial skill

**Token budget**:
The per-surface token ceilings in `tools/token-budget.json`, enforced by `tools/token-report.mjs --check` in CI and release.
_Avoid_: token target, context budget

**User-only marker**:
The client-side "仅用户" prefix DSH's `/` menu adds to a skill whose projection says `modelInvocable: false`.
_Avoid_: badge, tag

**Menu label shim**:
The host-side decorator over the user-facing `skills/list` projection that hides the user-only marker for this bundle's own `SKILL.md` paths; it changes neither the provider policy nor the model catalog.
_Avoid_: policy override, catalog filter
