# Single-entry skill router

## Problem

All 27 promoted skills are model-invocable, so every request pays the full
skill catalog in context. Upstream's disable-model-invocation marker is only
recorded (upstreamModelInvocable), never applied.

## Design

1. Invocation policy: only ask-matt stays model-invocable; the other 26
   skills become user-invocable only (/name still works). The policy lives
   in the manifest generators (shared constant in tools/skill-meta.mjs, used
   by build-manifest.mjs and sync-from-checkout.mjs), never in hand edits to
   skills/index.json, so npm run sync cannot reset it.
2. Catalog pointer: replace ask-matt's Chinese description in i18n/zh.json
   with a router pointer that front-loads the trigger branches; regenerate
   skills/index.json with node tools/build-manifest.mjs.
3. Loading protocol: hidden skills cannot be loaded with the skill tool.
   index.js prepends a module-constant protocol section to ask-matt's body
   in get(), telling the model to read ../../<bucket>/<name>/SKILL.md
   resolved against the skill's resourceBase directory. Vendored SKILL.md
   files stay untouched (sync-immune).

## Acceptance

- skills/index.json: 27 entries; exactly ask-matt has modelInvocable true;
  all userInvocable true; upstreamModelInvocable values unchanged.
- ask-matt descriptionZh is the router pointer text.
- get('ask-matt').content begins with the protocol section followed by the
  verbatim upstream body; every other skill body is byte-identical.
- Manifest rebuild is byte-identical; npm test and npm run validate pass;
  README and GLOSSARY invocation-policy text updated.
