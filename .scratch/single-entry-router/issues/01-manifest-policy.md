# 01: Single-entry invocation policy in the manifest generators

Status: resolved

## Scope

tools/skill-meta.mjs, tools/build-manifest.mjs, tools/sync-from-checkout.mjs,
i18n/zh.json, regenerated skills/index.json, manifest-side tests.

## Steps

1. skill-meta.mjs: export ROUTER_SKILL = 'ask-matt', invocationFor(name)
   returning { modelInvocable: name === ROUTER_SKILL, userInvocable: true },
   and a frozen INVOCATION_POLICY block (modelInvocable: false,
   userInvocable: true, note explaining the single-entry router).
2. Both generators use invocationFor(name) per entry and INVOCATION_POLICY
   for the manifest invocationPolicy block (identical bytes).
3. i18n/zh.json: ask-matt description becomes the router pointer text.
4. Regenerate skills/index.json; verify 27 entries, one model-invocable.
5. Update tests asserting the old permissive policy; add single-entry
   assertions. Run the manifest-side test files green.

## Completion criteria

- Only ask-matt is modelInvocable; all 27 userInvocable; upstream flags kept.
- Re-running build-manifest leaves skills/index.json byte-identical.
- Manifest-side tests pass; provider tests are owned by issue 02.
