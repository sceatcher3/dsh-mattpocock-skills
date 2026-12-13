# Hide the user-only marker in the Web skill menu

## Context

DSH renders the user-invocable `skills/list` projection in the Web `/` menu. For every entry with `modelInvocable: false`, `@deepseek-ai/dsh-client-ui-skill` prefixes the localized `menu.userOnly` string ("仅用户" in Chinese) to the description. The single-entry router deliberately sets 26 skills to user-only so the model catalog carries one pointer (37 tokens) instead of 27 entries (about 1,229 tokens). The marker therefore appears on 26 rows, although the policy is intentional and documented.

There is no client or server configuration that suppresses only this prefix: the client computes it from the projection field, and the registry keeps the same field for model filtering.

## Decision

Keep the provider invocation policy and the model catalog unchanged. In `index.js`, `installMenuLabelShim` decorates the host-side `sessionSkillCatalog.list` method, which backs the user-facing `skills/list` Remote. It maps `modelInvocable` to `true` only for entries whose `path` is one of this bundle's own `SKILL.md` files; skills from other providers, including same-name project overrides, keep their real flag. The decorator restores the original method when the plugin fiber disposes, stays inert when the service is absent, and can be disabled with `hideUserOnlyMarker: false`.

## Considered Options

- Make all 27 skills model-invocable: removes the marker at the source, but adds about 1,229 tokens to every session catalog and reverses ADR-0001.
- Patch the Web client: requires a client bundle and either a fork or monkey-patching an unsupported UI hook.
- Hide the marker in the user projection (chosen): display-only, preserves the token budget, and leaves the model catalog honest about the real policy.

## Consequences

- The `/` menu no longer says "仅用户" for this bundle's skills; the underlying skills are still user-only and the model cannot auto-invoke them.
- `skills/list` reports `modelInvocable: true` for these rows, which differs from the registry. The field is currently used only for that prefix, but a future client that uses it for behavior would see the display value.
- The shim depends on the `sessionSkillCatalog` service and its `list` method. A DSH upgrade that removes or renames either leaves the menu unchanged rather than failing plugin activation.
