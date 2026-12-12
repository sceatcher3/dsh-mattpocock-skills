# Releasing

The bundle ships through its public repository. Users install it by pasting the repository URL into DeepSeek Harness; there is no npm publish step and no release asset to upload.

## 1. Regenerate the manifest and router

```sh
npm run manifest
npm run router
```

`tools/build-manifest.mjs` reads `i18n/zh.json` and stops if a shipped skill has no Chinese description or if the file names a skill that no longer ships. `tools/build-router.mjs` reads the manifest, `tools/router-hints.json`, `tools/router-flows.json` and the vendored `ask-matt` body, and stops if a shipped skill has no hint or a flow names an unknown skill. Commit the regenerated `skills/index.json` and `router/` with the skill change.

## 2. Check and pack

Run the in-repo validator, then pack:

```sh
npm run validate
npm run budget
mkdir -p ../.build
npm pack --pack-destination ../.build
```

`tools/validate.mjs` checks that every file declared in `package.json` `files`/`exports` exists, that `skills/index.json` matches the skill folders on disk and `i18n/zh.json`, that every `SKILL.md` frontmatter parses, that relative links in skill bodies resolve, that `router/` matches a fresh in-memory rebuild, and that both shell helpers carry mode `100755` in the git index. Executable bits are read from `git ls-files -s`, never from the working tree, so the development workspace's FUSE mount cannot cause false reports. `npm run budget` enforces the token ceilings in `tools/token-budget.json`. Any failure exits non-zero with readable errors.

Install the packed tarball in a scratch profile and confirm all 27 skills load before tagging. Also install the same tarball into a scratch profile of the oldest available `dsh` CLI (currently 0.2.2-rc.5): the bundle declares no `engines.dsh`, so this verifies that the plugin manager, not a guessed version range, is the real floor:

```sh
dsh plugin --profile scratch add ../.build/<tarball>
```

## 3. Version and push

Bump `version` in `package.json` (the repository is self-contained; no file outside it names the version), commit, then:

```sh
git tag vX.Y.Z
git push origin main --tags
```

Pushing the `v*` tag triggers `.github/workflows/release.yml`, which runs `npm test`, `npm run validate`, a byte-identical router rebuild and `npm run budget`, then creates the GitHub Release automatically with generated notes (`gh release create --generate-notes --verify-tag`). No manual release creation is needed; if any gate fails, no release is created.

## 4. Verify the install path users take

```sh
dsh plugin --profile web add https://github.com/sceatcher3/dsh-mattpocock-skills
```

The plugin manager installs the repository, selects its `dsh.bundle.patch`, and the row appears as `dsh-mattpocock-skills`. Open `/tdd` in the composer or call `skill({ name: "tdd" })` to confirm. If the profile already has the bundle, remove it first:

```sh
dsh plugin --profile web remove dsh-mattpocock-skills
```

## Notes

- npm publishing is not used. The package is not on the npm registry, and the install documentation points only at the repository URL.
- `npm run sync` re-syncs the vendored skills in one command: it shallow-clones upstream, copies the promoted skill folders, rebuilds `skills/index.json`, rebuilds `router/`, and updates the `NOTICE.md` sync point (commit and date). Use `npm run sync -- --upstream <path>` to sync from an existing checkout instead. Review the diff before tagging.
- The repository is public, so installs need no credentials.
