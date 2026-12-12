# Remove the DSH version gate

## Context

`package.json` declared `engines.dsh: "^0.2.3-alpha.3"`. That gate was stricter than the code: the only runtime surface this bundle uses is `ctx.skills.registerProvider` with the provider contract (`name`, async `list`/`get`, candidate `rank`/`locator`, summary `invocation`/`resourceBase`). The `@deepseek-ai/dsh-skill` declarations for that contract are identical from `0.0.1-rc.5` through `0.3.0-rc.1`, and the service name is still `skills` in each of those releases.

The gate rejected real, working runtimes: the running desktop core is `0.2.3-alpha.4` (accepted), but the local CLI is `0.2.2-rc.5` and the newest published skill package is `0.3.0-rc.1` (both rejected). ADR-0001's single-entry router was already behavior-neutral with respect to DSH versions; the manifest range was the only version policy in the repository.

## Decision

Ship no `engines.dsh` and no `@deepseek-ai/dsh-*` peer dependencies, so DSH does not preflight a version. In exchange, `apply()` probes `ctx.skills.registerProvider`: a missing method produces one warning and leaves the plugin inert; a present method that throws propagates the real incompatibility.

## Considered Options

- Keep `^0.2.3-alpha.3`: rejects `0.2.2` and every future `0.3.x`, despite a compatible provider contract.
- Widen to `>=0.0.1-rc.5 <0.4.0`: admits the known range but still gates `0.4.x`; the contract evidence stops at `0.3.0-rc.1`, so the upper bound would be a guess.
- Remove both declarations and probe at runtime (chosen): matches DSH's documented no-declaration behavior and replaces a guessed range with a tested probe.

## Consequences

- `dsh` 0.2.2, 0.3.x and future versions attempt activation. A future API break now fails at activation rather than installation; the warning names the missing method and the failed registration rethrows the underlying error.
- The real remaining floor is the plugin manager understanding `dsh.bundle.patch`, not the skill registry. `RELEASING.md` keeps a scratch-profile install check so that floor is tested rather than assumed.
- `test/compat.test.js` pins the absence of the gate, the missing-method warning and the rethrow path. Reintroducing a version range requires revisiting this ADR.
