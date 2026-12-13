# NOTICE

## Upstream skills

The skill instructions in `skills/` are redistributed from:

- Repository: https://github.com/mattpocock/skills
- Commit: 8497ce434abe59d36dc159ef47d46b4f84912c4f (2026-12-13)
- Upstream plugin version: 1.3.2
- License: MIT
- Copyright: Copyright (c) 2026 Matt Pocock

The upstream MIT license text is reproduced in `LICENSE`.

`skills/engineering/pr/CREDITS.md` credits the `show-me` pattern to Dex Horthy (Humanlayer). That file is preserved unchanged.

## Changes made by this package

- Copied the 27 skill folders listed in the upstream `.claude-plugin/plugin.json` (`skills/engineering` and `skills/productivity`).
- Excluded the `in-progress`, `misc` and `deprecated` buckets, which upstream does not ship in its plugin, and each skill's `agents/` folder, which holds other agents' display metadata.
- Moved skill metadata into `skills/index.json` at build time. The `SKILL.md` files themselves are unmodified, including their YAML frontmatter.
- Ships a single-entry router in the Harness registry: only `ask-matt` is model-invocable; the other 26 skills are user-invocable only. Upstream's original `disable-model-invocation` flag is recorded per entry as `upstreamModelInvocable`.
- Decorated the user-facing `skills/list` projection so the Web `/` menu hides DSH's localized "user-only" marker for this bundle's own skills. The provider invocation policy and the model-visible catalog are unchanged; see `docs/adr/0005-hide-user-only-menu-marker.md`.
- Synced upstream's removal of the orphaned `productivity/teach/GLOSSARY-FORMAT.md` and its reference in `LEARNING-RECORD-FORMAT.md`.
- Added the Harness packaging: `index.js`, `cordis.patch.yml`, `package.json` exports, locale display metadata, icon, and build tools. These are original contributions.

No skill instruction text was edited.
