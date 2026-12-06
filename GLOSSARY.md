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
The operation that copies promoted skills from an upstream checkout and regenerates the manifest.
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
The single model-invocable skill, ask-matt: its map names every other skill and when to reach it, and its loading protocol tells the model how to read a hidden skill's body on demand.
_Avoid_: entry point, dispatcher
