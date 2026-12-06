# dsh-mattpocock-skills

Matt Pocock's agent skills, packaged for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness).

This bundle ships the 27 skills that upstream [mattpocock/skills](https://github.com/mattpocock/skills) promotes in its own plugin manifest (`skills/engineering` and `skills/productivity`), keeps every skill body and companion resource file intact, and registers them in the Harness skill registry under one provider named `mattpocock-skills`. Skill descriptions in the `/` menu and in the model's skill catalog are Chinese; every skill body stays in its upstream English.

## What it registers

- One skill provider: `mattpocock-skills`, source label `mattpocock-skills`, bundled precedence (rank 600).
- 27 skills, each under its upstream name, each with its own folder as the resource base directory.
- Only `ask-matt` is model-invocable (the `skill` tool and the session skill catalog); it is the single-entry router over the other 26 skills.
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

The Chinese summary is shown regardless of the UI language: the skill registry takes one description string per skill and exposes no locale parameter, so this port deliberately ships Chinese summaries for the `/` menu and the model catalog. The upstream English description stays in each `SKILL.md` frontmatter. An optional `when-to-use` frontmatter key is carried into the manifest as `whenToUse` and passed to the registry as extra routing guidance; no shipped skill sets it today.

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

The test suite covers the provider against fixture trees and the shipped manifest: 27 skills registered, only `ask-matt` model-invocable, and `ask-matt` loads its body with the loading protocol prepended.

To remove it:

```sh
dsh plugin --profile web remove dsh-mattpocock-skills
```

## Invoking a skill

- Model: `skill({ name: "ask-matt" })` — the only skill in the model catalog. Its body opens with a loading protocol: pick a skill from the map, then `read` its `SKILL.md` at `../../<bucket>/<name>/SKILL.md` resolved against the resource base directory. The skill tool refuses the hidden skills.
- User: type `/tdd` (or any skill name) in the composer; every skill stays user-invocable and arrives as a `<skill_content>` block.
- Relative references inside a skill (`tests.md`, `scripts/hitl-loop.template.sh`) resolve against that skill's resource base directory.

## Layout

```
dsh-mattpocock-skills/
  index.js                 provider registration + ask-matt loading protocol
  cordis.patch.yml         bundle patch (one insert row)
  package.json             dsh.bundle.patch, exports, icon
  icon.svg                 package artwork
  docs/                    detail-page documents and preview images
  locale/en.json, zh.json  display title and description
  i18n/zh.json             Chinese skill descriptions for the / menu
  skills/index.json        generated skill manifest (27 entries)
  skills/engineering/...   upstream skill folders, verbatim
  skills/productivity/...  upstream skill folders, verbatim
  tools/                   manifest generator and upstream re-sync script
```

## Invocation policy

The bundle ships a single-entry router. Only `ask-matt` is model-invocable, so the session skill catalog carries one pointer instead of 27; the other 26 skills are user-invocable only (`/name`), and the router loads their bodies on demand with the `read` tool. Each entry in `skills/index.json` still records upstream's original flag as `upstreamModelInvocable`.

The policy is generated, not hand-maintained: `tools/skill-meta.mjs` exports the shared rule (`ROUTER_SKILL`, `invocationFor`, `INVOCATION_POLICY`), and both `tools/build-manifest.mjs` and `tools/sync-from-checkout.mjs` apply it, so `npm run sync` cannot reset it. To widen or narrow the model-visible set, edit that shared rule and regenerate the manifest.

The loading protocol lives in `index.js` as a module constant and is prepended to `ask-matt`'s body at load time. The vendored `skills/engineering/ask-matt/SKILL.md` stays verbatim upstream, so re-syncs cannot clobber the protocol.

## Upstream content: kept and dropped

Kept:

- Every `SKILL.md` exactly as published, including the `pr` skill's nested `metadata.credits` and `CREDITS.md`.
- All companion resources referenced by skill bodies: formats, templates, scripts, and pattern documents.

Dropped:

- The `in-progress` (7 skills) and `misc` (4 skills) buckets. Upstream does not promote them in its own plugin manifest; its README calls `in-progress` beta material.
- Each skill's `agents/openai.yaml`. That file carries Codex and Claude Code display and invocation metadata; the Harness registry receives the same information from this package's manifest.
- Upstream `docs/`, marketplace manifests, and install instructions for other agents.

Where a skill mentions Claude Code conventions (`CLAUDE.md`, `.claude/`, sub-agents), the text is preserved as published. Several skills already read or write `AGENTS.md`, and `setup-matt-pocock-skills` explicitly accepts either file.

## Updating from upstream

```sh
npm run sync
```

One command re-syncs the vendored skills: it shallow-clones `https://github.com/mattpocock/skills` into a temporary directory, records the clone HEAD as the sync-point commit, copies the promoted skill folders (minus `agents/`), regenerates `skills/index.json`, and updates the sync point (commit and date) in `NOTICE.md`. The temporary clone is removed when the command finishes.

To re-sync from an existing checkout instead of cloning — an offline copy, for example — pass `--upstream`:

```sh
npm run sync -- --upstream /path/to/mattpocock-skills
```

The sync reads the promoted skill list from the upstream `.claude-plugin/plugin.json` and reads `i18n/zh.json` before writing the manifest, so a newly promoted skill needs a Chinese description there; otherwise the command fails and names the missing skill. To regenerate only the manifest from the folders already present, run `npm run manifest`.

Review the diff, confirm that `skills/index.json` lists the expected skills, then reinstall or restart the bundle.

## License and attribution

MIT. The skill instructions are Copyright (c) 2026 Matt Pocock, redistributed from [mattpocock/skills](https://github.com/mattpocock/skills) under the MIT License. The packaging code and icon are original contributions under the same license. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).

## CI and upstream drift checks

Two GitHub Actions workflows live in `.github/workflows/`:

- `ci.yml` runs on every push and pull request: `npm test`, `npm run validate`, a manifest rebuild that must leave `skills/index.json` byte-identical (`node tools/build-manifest.mjs` then `git diff --exit-code -- skills/index.json`), and an `npm pack` smoke test that checks the tarball contains the manifest, the provider entry and `package.json`. It uses Node 24; the package has zero dependencies and no lockfile, so no install step runs.
- `upstream-drift.yml` runs monthly (1st of the month, 06:00 UTC) and can be triggered manually via `workflow_dispatch`. It captures `git ls-remote <upstream> HEAD` and compares it with `upstream.syncedFromCommit` in `skills/index.json` using `tools/check-upstream-drift.mjs`. On drift it opens an issue listing the sync point, upstream HEAD, a commit summary list fetched from the GitHub compare API (read-only against the public upstream repo, no clone) and a compare link; if the API is unavailable, the issue falls back to the compare link alone. If an open issue with the same title already exists, it comments there instead of opening a duplicate. It never opens a pull request: re-syncing stays a human-reviewed `npm run sync`. Permissions are minimal: `contents: read` for CI, `contents: read` plus `issues: write` for the drift workflow.

The comparison itself is offline and unit-tested (`test/upstream-drift.test.js`, fixture files only). To dry-run it locally:

```sh
git ls-remote https://github.com/mattpocock/skills HEAD > upstream-head.txt
node tools/check-upstream-drift.mjs upstream-head.txt
```

The command prints a JSON report (`drift`, sync point, upstream HEAD, compare URL, issue title and body) and exits 0 whether or not drift was found; bad input exits 1 with a readable error. `--manifest <path>` and `--report <path>` override the manifest location and write the report to a file. `--commits <path>` adds a commit summary list read from a saved GitHub compare API response (the workflow fetches it in github-script); unreadable, malformed or empty input falls back to the compare-link-only body with a warning.
