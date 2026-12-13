# dsh-mattpocock-skills

Matt Pocock's agent skills, packaged for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness).

This bundle ships the 27 skills that upstream [mattpocock/skills](https://github.com/mattpocock/skills) promotes in its own plugin manifest (`skills/engineering` and `skills/productivity`), keeps every skill body and companion resource file intact, and registers them in the Harness skill registry under one provider named `mattpocock-skills`. The model-visible router is generated: `router/index.md` is a compact map (about 730 tokens) plus on-demand section files, so routing a workflow no longer pulls the 12.6k-character upstream body into context. Every skill body stays in its upstream English; `/` menu and catalog descriptions are Chinese, and the `ask-matt` pointer is a deliberately short Chinese line.

## What it registers

- One skill provider: `mattpocock-skills`, source label `mattpocock-skills`, bundled precedence (rank 600).
- 27 skills, each under its upstream name, each with its own folder as the resource base directory; `ask-matt` uses the package root so its generated `router/` paths resolve.
- Only `ask-matt` is model-invocable (the `skill` tool and the session skill catalog); it is the single-entry router over the other 26 skills. Its catalog entry is 37 tokens and its loaded body 727 tokens under the repository's token budget.
- The upstream `skills/engineering/ask-matt/SKILL.md` stays verbatim; `router/index.md` and `router/sections/` are generated from it at build time.
- Every skill is user-invocable (`/skill-name` in the Web composer), including the 26 hidden from the model catalog.

Because the provider sits at bundled precedence, a project skill (`.dsh/skills/<name>`) or user skill (`~/.dsh/skills/<name>`) with the same name takes priority. That is the supported way to override one skill without forking the package.

## Skills

Upstream marks user-invoked skills with `disable-model-invocation: true`. This port ships a single-entry router: only `ask-matt` is model-invocable, and every other skill is user-invocable only. The upstream marker is recorded per entry as `upstreamModelInvocable`; it does not drive the shipped policy.

### Engineering

| Skill | Upstream |
| --- | --- |
| `ask-matt` | user |
| `diagnosing-bugs` | model |
| `grill-with-docs` | user |
| `triage` | user |
| `improve-codebase-architecture` | user |
| `setup-matt-pocock-skills` | user |
| `tdd` | model |
| `to-spec` | user |
| `to-tickets` | user |
| `wayfinder` | user |
| `implement` | user |
| `implement-spec` | user |
| `prototype` | model |
| `research` | model |
| `domain-modeling` | model |
| `codebase-design` | model |
| `code-review` | model |
| `pr` | model |
| `retro` | user |
| `wizard` | model |

### Productivity

| Skill | Upstream |
| --- | --- |
| `grill-me` | user |
| `grilling` | model |
| `handoff` | user |
| `teach` | user |
| `to-questionnaire` | user |
| `wait-what` | user |
| `writing-for-agents` | model |

Full descriptions live in each `skills/<bucket>/<name>/SKILL.md` frontmatter and in `skills/index.json`; the Chinese text shown in the `/` menu and the skill catalog is stored in `i18n/zh.json` and carried in the manifest as `descriptionZh`.

The Chinese summary is shown regardless of the UI language: the skill registry takes one description string per skill and exposes no locale parameter, so this port deliberately ships Chinese summaries for the `/` menu and the model catalog. The `ask-matt` pointer is shortened to keep the catalog line small while retaining the main trigger words (implementation, debugging, review, spec/tickets, TDD, architecture, research, interviews). The upstream English description stays in each `SKILL.md` frontmatter. An optional `when-to-use` frontmatter key is carried into the manifest as `whenToUse` and passed to the registry as extra routing guidance; no shipped skill sets it today.

## Install

The repository is public, so the bundle installs straight from its URL. No npm account and no release asset are involved.

In the Web UI, open Settings, then Plugins, then Add plugin, and paste the repository URL:

```
https://github.com/sceatcher3/dsh-mattpocock-skills
```

From a terminal, the same URL goes straight to the plugin command:

```sh
dsh plugin --profile web add https://github.com/sceatcher3/dsh-mattpocock-skills
```

The plugin manager reads `dsh.bundle.patch` from the repository, installs the package into the profile, and lists the row as `dsh-mattpocock-skills`; enable it if the install leaves it off.

The skill catalog is rebuilt on the next agent step, so a bundle that activates cleanly shows its skills in the session's available-skills list and in the `/` menu without a restart.

If the install answers `restart-required` with `module-comparison`, the running process could not compare loaded plugin modules with their files. The bundle is still written to the profile; restart DSH once and the new module loads. That is the expected path when installing this package into an already running profile.

Two details keep the provider visible after a restart:

- `list()` is async on purpose. The registry wraps each `provider.list()` call with an abort-aware helper that calls `.then()` on the result whenever the caller passes an `AbortSignal` (the `skill` tool always does). A synchronous array is silently dropped with `skill provider "mattpocock-skills" skipped`.
- Registration already invalidates the catalog cache, so `apply()` only calls `ctx.skills.registerProvider()`.

The test suite covers the provider against fixture trees and the shipped tree: 27 skills registered, only `ask-matt` model-invocable, the generated compact router served for `ask-matt`, and the protocol fallback for fixture roots that have no generated router.

To remove it:

```sh
dsh plugin --profile web remove dsh-mattpocock-skills
```

## Compatibility

The bundle declares no `engines.dsh` and no `@deepseek-ai/dsh-*` peer dependencies, so DSH does not preflight a version. The only runtime API used is `ctx.skills.registerProvider` with the provider contract (`name`, async `list`/`get`, candidate `rank`/`locator`, summary `invocation`/`resourceBase`); that contract is unchanged in `@deepseek-ai/dsh-skill` from `0.0.1-rc.5` through `0.3.0-rc.1`.

`apply()` probes the method: a runtime without `skills.registerProvider` gets one warning and the plugin stays inert; a registry method that throws fails activation with the real error. Removing the gate means `dsh` 0.2.2, 0.3.x and future versions attempt the load. The remaining real floor is an older plugin manager that does not understand `dsh.bundle.patch`; verify such a profile with `npm pack` and a scratch install before relying on it. `RELEASING.md` carries the exact commands.

## Invoking a skill

- Model: `skill({ name: "ask-matt" })` — the only skill in the model catalog. It returns the generated compact router: a skill list, flow chains and `router/sections/` pointers. Load a hidden skill with `read` at `skills/<bucket>/<name>/SKILL.md` relative to the package-root resource base; the skill tool refuses the hidden names.
- User: type `/tdd` (or any skill name) in the composer; every skill stays user-invocable and arrives as a `<skill_content>` block.
- `/ask-matt` shows the same compact router: the provider cannot distinguish a model load from a user invocation, so the full upstream body is reached through `skills/engineering/ask-matt/SKILL.md` and `router/sections/` rather than a second body.
- Relative references inside a skill (`tests.md`, `scripts/hitl-loop.template.sh`) resolve against that skill's resource base directory. For `ask-matt` the base is the package root, so section paths are `router/sections/...`; the upstream detail directory is `skills/engineering/ask-matt/`.

## Layout

```
dsh-mattpocock-skills/
  index.js                 provider registration + compact-router loading
  cordis.patch.yml         bundle patch (one insert row)
  package.json             dsh.bundle.patch, exports, icon
  icon.svg                 package artwork
  docs/                    detail-page documents and preview images
  locale/en.json, zh.json  display title and description
  i18n/zh.json             Chinese skill descriptions for the / menu
  skills/index.json        generated skill manifest (27 entries)
  skills/engineering/...   upstream skill folders, verbatim
  skills/productivity/...  upstream skill folders, verbatim
  router/index.md          generated compact model-visible router
  router/sections/...      generated on-demand detail split from upstream ask-matt
  tools/                   manifest/router generators, token report, sync and validator
```

## Invocation policy

The bundle ships a single-entry router. Only `ask-matt` is model-invocable, so the session skill catalog carries one pointer instead of 27; the other 26 skills are user-invocable only (`/name`), and the router loads their bodies on demand with the `read` tool. Each entry in `skills/index.json` still records upstream's original flag as `upstreamModelInvocable`.

The policy is generated, not hand-maintained: `tools/skill-meta.mjs` exports the shared rule (`ROUTER_SKILL`, `invocationFor`, `INVOCATION_POLICY`), and both `tools/build-manifest.mjs` and `tools/sync-from-checkout.mjs` apply it, so `npm run sync` cannot reset it. To widen or narrow the model-visible set, edit that shared rule and regenerate the manifest.

### Slash-menu label

DSH's `/` menu prefixes the localized "user-only" marker to every skill whose `modelInvocable` is false. This bundle intentionally keeps that policy, so `index.js` decorates the user-facing `skills/list` projection instead: only this bundle's own `SKILL.md` paths report `modelInvocable: true`, while the registry and the model catalog keep the real 26 user-only skills. The decorator changes no invocation behavior and is guarded to stay inert when the API service is absent. Set `hideUserOnlyMarker: false` on the bundle row in a profile patch to restore the marker. See [ADR-0005](docs/adr/0005-hide-user-only-menu-marker.md).

`tools/build-router.mjs` generates `router/index.md` from the manifest, `tools/router-hints.json`, `tools/router-flows.json` and the vendored `ask-matt` body; `index.js` serves that generated body for `ask-matt`. The old protocol constant remains only as the fallback for fixture roots and package layouts without `router/index.md`. The vendored `skills/engineering/ask-matt/SKILL.md` stays verbatim upstream, and syncs cannot clobber the generated router because it lives outside `skills/`.

## Token budget

`npm run tokens` prints the model-visible surfaces; `npm run budget` fails when a surface exceeds `tools/token-budget.json`. The estimator is zero-dependency and CJK-aware (one token per CJK character, four other characters per token). DSH's own meter uses a flat four characters per token, which undercounts Chinese.

Current measurements (CJK-aware estimate):

| Surface | Tokens |
| --- | ---: |
| Catalog pointer (marginal) | 37 |
| Router load (with wrapper) | 727 |
| Largest skill body (`wayfinder`) | 3,162 |
| Largest single-skill flow (router + `wayfinder`) | 3,889 |
| Router sections total, loaded on demand | 3,125 |

The old all-model-invocable catalog was 955 tokens; the single-pointer catalog was 92, and the shortened pointer is 37. A literal 100x cut is not reachable end-to-end: the router floor is a loading protocol plus 27 names (about 220 tokens) and a selected skill body is a few hundred to a few thousand tokens. The enforced budget above is the acceptance target. The largest single win is that every engineering flow loads the 727-token router instead of the 3,290-token upstream body.

## Upstream content: kept and dropped

Kept:

- Every `SKILL.md` exactly as published, including the `pr` skill's nested `metadata.credits` and `CREDITS.md`.
- All companion resources referenced by skill bodies: formats, templates, scripts, and pattern documents.

Dropped:

- The `in-progress` (9 skills) and `misc` (4 skills) buckets. Upstream does not promote them in its own plugin manifest; its README calls `in-progress` beta material.
- Each skill's `agents/openai.yaml`. That file carries Codex and Claude Code display and invocation metadata; the Harness registry receives the same information from this package's manifest.
- Upstream `docs/`, marketplace manifests, and install instructions for other agents.

Where a skill mentions Claude Code conventions (`CLAUDE.md`, `.claude/`, sub-agents), the text is preserved as published. Several skills already read or write `AGENTS.md`, and `setup-matt-pocock-skills` explicitly accepts either file.

## Updating from upstream

```sh
npm run sync
```

One command re-syncs the vendored skills: it shallow-clones `https://github.com/mattpocock/skills` into a temporary directory, records the clone HEAD as the sync-point commit, copies the promoted skill folders (minus `agents/`), regenerates `skills/index.json`, and updates the sync point (commit and date) in `NOTICE.md`. The temporary clone is removed when the command finishes.

The wrapper also rebuilds `router/` from the new manifest and the vendored `ask-matt` body. A newly promoted skill needs both a Chinese description in `i18n/zh.json` and a short hint in `tools/router-hints.json`; otherwise the sync fails and names the missing skill. `npm run router` regenerates the router alone after a manifest-only change.

To re-sync from an existing checkout instead of cloning — an offline copy, for example — pass `--upstream`:

```sh
npm run sync -- --upstream /path/to/mattpocock-skills
```

The sync reads the promoted skill list from the upstream `.claude-plugin/plugin.json` and reads `i18n/zh.json` before writing the manifest. To regenerate only the manifest from the folders already present, run `npm run manifest`; then run `npm run router` and `npm run budget`.

Review the diff, confirm that `skills/index.json` lists the expected skills and `router/` reflects the same skill set, then reinstall or restart the bundle.

## License and attribution

MIT. The skill instructions are Copyright (c) 2026 Matt Pocock, redistributed from [mattpocock/skills](https://github.com/mattpocock/skills) under the MIT License. The packaging code and icon are original contributions under the same license. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).

## CI and upstream drift checks

Two GitHub Actions workflows live in `.github/workflows/`:

- `ci.yml` runs on every push and pull request: `npm test`, `npm run validate`, a manifest rebuild that must leave `skills/index.json` byte-identical (`node tools/build-manifest.mjs` then `git diff --exit-code -- skills/index.json`), a router rebuild that must leave `router/` byte-identical, `npm run budget`, and an `npm pack` smoke test that checks the tarball contains the manifest, the router, the provider entry and `package.json`. It uses Node 24; the package has zero dependencies and no lockfile, so no install step runs. `release.yml` repeats the router and budget gates before creating the GitHub Release.
- `upstream-drift.yml` runs monthly (1st of the month, 06:00 UTC) and can be triggered manually via `workflow_dispatch`. It captures `git ls-remote <upstream> HEAD` and compares it with `upstream.syncedFromCommit` in `skills/index.json` using `tools/check-upstream-drift.mjs`. On drift it opens an issue listing the sync point, upstream HEAD, a commit summary list fetched from the GitHub compare API (read-only against the public upstream repo, no clone) and a compare link; if the API is unavailable, the issue falls back to the compare link alone. If an open issue with the same title already exists, it comments there instead of opening a duplicate. It never opens a pull request: re-syncing stays a human-reviewed `npm run sync`. Permissions are minimal: `contents: read` for CI, `contents: read` plus `issues: write` for the drift workflow.

The comparison itself is offline and unit-tested (`test/upstream-drift.test.js`, fixture files only). To dry-run it locally:

```sh
git ls-remote https://github.com/mattpocock/skills HEAD > upstream-head.txt
node tools/check-upstream-drift.mjs upstream-head.txt
```

The command prints a JSON report (`drift`, sync point, upstream HEAD, compare URL, issue title and body) and exits 0 whether or not drift was found; bad input exits 1 with a readable error. `--manifest <path>` and `--report <path>` override the manifest location and write the report to a file. `--commits <path>` adds a commit summary list read from a saved GitHub compare API response (the workflow fetches it in github-script); unreadable, malformed or empty input falls back to the compare-link-only body with a warning.
