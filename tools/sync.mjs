// One-command re-sync from upstream (ticket 03).
// Default: shallow-clone https://github.com/mattpocock/skills into a temporary
// directory. --upstream <path> re-syncs from an existing checkout instead
// (offline fixtures/tests). The clone/checkout HEAD becomes UPSTREAM_COMMIT;
// after sync-from-checkout.mjs rebuilds the manifest, the NOTICE.md sync point
// (commit + date) is updated from it. The package root is the current working
// directory, which is where `npm run sync` executes.
// Usage: npm run sync [-- --upstream <path>]
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const UPSTREAM_REPO = 'https://github.com/mattpocock/skills'
const pkgRoot = process.cwd()

// Throws an error carrying an exit code; the top-level catch reports it.
function throwWithExitCode(message, exitCode = 1) {
  const error = new Error(message)
  error.exitCode = exitCode
  throw error
}

function git(cwd, ...gitArgs) {
  const result = spawnSync('git', ['-C', cwd, ...gitArgs], { encoding: 'utf8' })
  return result.status === 0 ? result.stdout.trim() : undefined
}

function parseArgs(argv) {
  let upstream
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--upstream') {
      upstream = argv[i + 1]
      if (upstream === undefined) throwWithExitCode('--upstream requires a path')
      i += 1
    } else {
      throwWithExitCode(`unknown argument ${argv[i]} (usage: npm run sync [-- --upstream <path>])`)
    }
  }
  return upstream
}

let cloneDir
try {
  const upstreamArg = parseArgs(process.argv.slice(2))
  let upstreamRoot
  let commit
  if (upstreamArg !== undefined) {
    upstreamRoot = resolve(upstreamArg)
    if (!existsSync(upstreamRoot)) throwWithExitCode(`upstream path does not exist: ${upstreamRoot}`)
    // A real checkout carries .git; plain fixture directories fall back to the
    // environment's UPSTREAM_COMMIT (or the sync script's recorded default).
    if (existsSync(join(upstreamRoot, '.git'))) commit = git(upstreamRoot, 'rev-parse', 'HEAD')
  } else {
    cloneDir = mkdtempSync(join(tmpdir(), 'dsh-mattpocock-sync-'))
    upstreamRoot = cloneDir
    const clone = spawnSync('git', ['clone', '--depth', '1', UPSTREAM_REPO, cloneDir], { stdio: 'inherit' })
    if (clone.status !== 0) throwWithExitCode(`git clone --depth 1 ${UPSTREAM_REPO} failed`, clone.status ?? 1)
    commit = git(cloneDir, 'rev-parse', 'HEAD')
    if (commit === undefined) throwWithExitCode('could not read the clone HEAD')
  }

  const sync = spawnSync(process.execPath, [join(here, 'sync-from-checkout.mjs'), upstreamRoot, pkgRoot], {
    stdio: 'inherit',
    env: { ...process.env, ...(commit !== undefined ? { UPSTREAM_COMMIT: commit } : {}) },
  })
  if (sync.status !== 0) throwWithExitCode(`re-sync failed (sync-from-checkout exit ${sync.status})`, sync.status ?? 1)

  // The compact router is derived from the rebuilt manifest and the vendored
  // ask-matt body. Rebuild it here so a re-sync cannot leave router/ stale.
  if (existsSync(join(pkgRoot, 'tools', 'router-hints.json'))) {
    const router = spawnSync(process.execPath, [join(here, 'build-router.mjs'), pkgRoot], { stdio: 'inherit' })
    if (router.status !== 0) throwWithExitCode(`router rebuild failed (exit ${router.status})`, router.status ?? 1)
  }

  const { upstream } = JSON.parse(readFileSync(join(pkgRoot, 'skills', 'index.json'), 'utf8'))
  const noticePath = join(pkgRoot, 'NOTICE.md')
  if (!existsSync(noticePath)) throwWithExitCode(`NOTICE.md not found at ${noticePath}`)
  const notice = readFileSync(noticePath, 'utf8')
  const commitLine = /^- Commit: .*$/m
  if (!commitLine.test(notice)) throwWithExitCode(`${noticePath}: no "- Commit:" sync point line to update`)
  writeFileSync(noticePath, notice.replace(commitLine, `- Commit: ${upstream.syncedFromCommit} (${upstream.syncedAt})`))
  console.log(`NOTICE.md sync point: ${upstream.syncedFromCommit} (${upstream.syncedAt})`)
} catch (error) {
  if (typeof error?.exitCode === 'number') {
    console.error(`error: ${error.message}`)
    process.exitCode = error.exitCode
  } else {
    throw error
  }
} finally {
  if (cloneDir !== undefined) rmSync(cloneDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
}
