// Upstream drift check (ticket 06). Compares the upstream HEAD captured by
// `git ls-remote <repo> HEAD` with the sync point recorded in the manifest.
// Offline by design: the caller captures ls-remote output into a file first;
// this script only reads files, so tests and dry runs never touch the network.
// Usage: node tools/check-upstream-drift.mjs <ls-remote-file> [--manifest <path>] [--report <path>] [--commits <path>]
// --commits reads a saved GitHub compare API response ({ commits: [...] },
// fetched by the drift workflow's github-script step) and lists commit
// summaries in the issue body. Unreadable, malformed or empty input falls
// back to the compare-link-only body with a warning; the script stays offline.
// Prints a JSON report; exit 0 when the comparison ran (drift or not).
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

// Prints the drift error dialect and exits 1 immediately.
function exitWithError(message) {
  console.error(`drift: ${message}`)
  process.exit(1)
}

const args = process.argv.slice(2)
let lsRemotePath
let reportPath
let commitsPath
let manifestPath = join(here, '..', 'skills', 'index.json')
for (let i = 0; i < args.length; i++) {
  const arg = args[i]
  if (arg === '--manifest' || arg === '--report' || arg === '--commits') {
    const value = args[i + 1]
    if (!value || value.startsWith('--')) exitWithError(`${arg} requires a path`)
    if (arg === '--manifest') manifestPath = value
    else if (arg === '--report') reportPath = value
    else commitsPath = value
    i++
  } else if (arg.startsWith('--')) {
    exitWithError(`unknown argument ${arg}`)
  } else if (lsRemotePath) {
    exitWithError(`unexpected argument ${arg}`)
  } else {
    lsRemotePath = arg
  }
}
if (!lsRemotePath) exitWithError('missing ls-remote file argument; usage: node tools/check-upstream-drift.mjs <ls-remote-file> [--manifest <path>] [--report <path>] [--commits <path>]')

let manifest
try {
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
} catch (error) {
  exitWithError(`cannot read manifest '${manifestPath}': ${error.message}`)
}
if (!manifest.upstream) exitWithError(`manifest '${manifestPath}' has no upstream block`)
const repo = manifest.upstream.repo
if (typeof repo !== 'string' || !/^https?:\/\//.test(repo)) exitWithError(`manifest '${manifestPath}' has missing or malformed upstream.repo`)
const syncedFromCommit = manifest.upstream.syncedFromCommit
if (typeof syncedFromCommit !== 'string' || !/^[0-9a-f]{40,64}$/.test(syncedFromCommit)) exitWithError(`manifest '${manifestPath}' has missing or malformed upstream.syncedFromCommit`)
let lsRemoteText
try {
  lsRemoteText = readFileSync(lsRemotePath, 'utf8')
} catch (error) {
  exitWithError(`cannot read ls-remote output '${lsRemotePath}': ${error.message}`)
}
const headLine = lsRemoteText.split('\n').find((line) => /\tHEAD\s*$/.test(line))
if (!headLine) exitWithError(`no HEAD line in ls-remote output '${lsRemotePath}' (expected '<sha>\tHEAD')`)
const upstreamHead = headLine.split('\t')[0].trim()

const repoBase = repo.replace(/\/+$/, '').replace(/\.git$/, '')
const repoName = new URL(repoBase).pathname.slice(1)
const compareUrl = `${repoBase}/compare/${syncedFromCommit}...${upstreamHead}`
const drift = upstreamHead !== syncedFromCommit
// Stable title: the monthly workflow dedupes open issues by exact title.
const title = `Upstream drift: ${repoName} ahead of sync point`
// Commit summaries come from a saved compare API response (see header).
// Any read/shape failure degrades to the compare-link-only body.
let commits
if (commitsPath) {
  try {
    const parsed = JSON.parse(readFileSync(commitsPath, 'utf8'))
    if (!Array.isArray(parsed?.commits)) throw new Error('expected a "commits" array')
    commits = parsed.commits
  } catch (error) {
    console.error(`drift: warning: cannot read commits file '${commitsPath}': ${error.message}; using the compare link only`)
  }
}

function commitSummaryLine(entry) {
  const sha = String(entry?.sha ?? '').slice(0, 7)
  const message = entry?.commit?.message
  const subject = typeof message === 'string' ? message.split('\n')[0] : ''
  const author = entry?.commit?.author?.name
  const date = entry?.commit?.author?.date
  const suffix = [author, typeof date === 'string' ? date.slice(0, 10) : undefined].filter(Boolean).join(', ')
  return `- \`${sha}\` ${subject}${suffix ? ` (${suffix})` : ''}`
}

const summary = commits && commits.length > 0
  ? ['', `Commits since the sync point (${commits.length}):`, '', ...commits.map(commitSummaryLine)]
  : []
const body = [
  `The monthly upstream drift check found new commits in ${repoName} since this bundle's sync point.`,
  '',
  `- Sync point (\`skills/index.json\` → \`upstream.syncedFromCommit\`): \`${syncedFromCommit}\``,
  `- Upstream HEAD (\`git ls-remote ${repo} HEAD\`): \`${upstreamHead}\``,
  `- Commit summary since the sync point: ${compareUrl}`,
  ...summary,
  '',
  'Review the compare link, then re-sync with `npm run sync` (or `npm run sync -- --upstream <path>` from an existing checkout) and follow RELEASING.md. A newly promoted skill needs a Chinese description in `i18n/zh.json` before the manifest rebuilds.',
  '',
  'Opened automatically by `.github/workflows/upstream-drift.yml`. No automatic PR is created; while an issue with this title stays open, later checks comment on it instead of opening duplicates.',
].join('\n')

const report = { repo, syncedFromCommit, upstreamHead, drift, compareUrl, title, body }
const json = JSON.stringify(report, null, 2)
if (reportPath) writeFileSync(reportPath, json + '\n')
console.log(json)