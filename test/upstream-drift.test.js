/**
 * Upstream drift check CLI fixture tests (ticket 06, seam S2).
 * Seam: `node tools/check-upstream-drift.mjs <ls-remote-file> [--manifest <path>] [--report <path>] [--commits <path>]`
 * run as a subprocess — exit code plus the JSON report on stdout, errors on
 * stderr. Fixtures: a copy of the real manifest with a pinned sync point,
 * plus simulated `git ls-remote <repo> HEAD` output. No network access.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { tempRoot } from '../test-helpers/fixture.mjs'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const script = join(repoRoot, 'tools', 'check-upstream-drift.mjs')
const SYNC_COMMIT = '1111111111111111111111111111111111111111'
const HEAD_COMMIT = '2222222222222222222222222222222222222222'


/** Manifest copy with a pinned sync point plus a simulated ls-remote HEAD line. */
function fixture(t, { head = SYNC_COMMIT, mutateManifest } = {}) {
  const root = tempRoot(t, 'dsh-mattpocock-drift-')
  const manifest = JSON.parse(readFileSync(join(repoRoot, 'skills', 'index.json'), 'utf8'))
  manifest.upstream.syncedFromCommit = SYNC_COMMIT
  if (mutateManifest) mutateManifest(manifest)
  const manifestPath = join(root, 'index.json')
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
  const lsRemotePath = join(root, 'upstream-head.txt')
  writeFileSync(lsRemotePath, `${head}\tHEAD\n`)
  return { root, manifest, manifestPath, lsRemotePath }
}

function runDrift(args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' })
}

test('reports no drift when upstream HEAD matches the sync point', (t) => {
  const f = fixture(t)
  const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath])
  assert.equal(result.status, 0, result.stderr)
  const report = JSON.parse(result.stdout)
  assert.equal(report.drift, false)
  assert.equal(report.syncedFromCommit, SYNC_COMMIT)
  assert.equal(report.upstreamHead, SYNC_COMMIT)
})
test('reports drift with a compare link and issue-ready title and body', (t) => {
  const f = fixture(t, { head: HEAD_COMMIT })
  const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath])
  assert.equal(result.status, 0, result.stderr)
  const report = JSON.parse(result.stdout)
  assert.equal(report.drift, true)
  assert.equal(report.syncedFromCommit, SYNC_COMMIT)
  assert.equal(report.upstreamHead, HEAD_COMMIT)
  const repo = f.manifest.upstream.repo
  assert.equal(report.compareUrl, `${repo}/compare/${SYNC_COMMIT}...${HEAD_COMMIT}`)
  assert.equal(report.title, 'Upstream drift: mattpocock/skills ahead of sync point')
  assert.ok(report.body.includes(SYNC_COMMIT), 'body names the sync point')
  assert.ok(report.body.includes(HEAD_COMMIT), 'body names upstream HEAD')
  assert.ok(report.body.includes(report.compareUrl), 'body links the commit summary')
  assert.ok(report.body.includes('npm run sync'), 'body points at the re-sync command')
  const other = fixture(t, { head: '3333333333333333333333333333333333333333' })
  const again = runDrift([other.lsRemotePath, '--manifest', other.manifestPath])
  assert.equal(JSON.parse(again.stdout).title, report.title, 'title stays stable so monthly issues dedupe')
})
test('--report writes the same JSON report to a file', (t) => {
  const f = fixture(t, { head: HEAD_COMMIT })
  const reportPath = join(f.root, 'drift-report.json')
  const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath, '--report', reportPath])
  assert.equal(result.status, 0, result.stderr)
  const fromFile = JSON.parse(readFileSync(reportPath, 'utf8'))
  assert.deepEqual(fromFile, JSON.parse(result.stdout))
  assert.equal(fromFile.drift, true)
})
test('fails with a readable error when ls-remote output has no HEAD line', async (t) => {
  const cases = [
    ['git error text', 'fatal: repository not found\n'],
    ['empty file', ''],
  ]
  for (const [label, content] of cases) {
    await t.test(label, (t) => {
      const f = fixture(t)
      writeFileSync(f.lsRemotePath, content)
      const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath])
      assert.equal(result.status, 1)
      assert.match(result.stderr, /drift: .*HEAD/)
      assert.equal(result.stdout.trim(), '')
    })
  }
})
test('fails with readable errors for a broken manifest', async (t) => {
  const cases = [
    ['missing upstream block', (m) => { delete m.upstream }, /upstream/],
    ['missing syncedFromCommit', (m) => { delete m.upstream.syncedFromCommit }, /syncedFromCommit/],
    ['malformed syncedFromCommit', (m) => { m.upstream.syncedFromCommit = 'not-a-sha' }, /syncedFromCommit/],
    ['missing repo', (m) => { delete m.upstream.repo }, /repo/],
  ]
  for (const [label, mutateManifest, message] of cases) {
    await t.test(label, (t) => {
      const f = fixture(t, { mutateManifest })
      const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath])
      assert.equal(result.status, 1)
      assert.match(result.stderr, new RegExp('drift: .*' + message.source))
      assert.equal(result.stdout.trim(), '')
    })
  }
  await t.test('invalid JSON', (t) => {
    const f = fixture(t)
    writeFileSync(f.manifestPath, '{ broken')
    const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath])
    assert.equal(result.status, 1)
    assert.match(result.stderr, /drift: .*index\.json/)
    assert.equal(result.stdout.trim(), '')
  })
  await t.test('missing manifest file', (t) => {
    const f = fixture(t)
    rmSync(f.manifestPath)
    const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath])
    assert.equal(result.status, 1)
    assert.match(result.stderr, /drift: .*manifest/)
    assert.equal(result.stdout.trim(), '')
  })
})
test('rejects bad arguments and missing input files', async (t) => {
  await t.test('no ls-remote file argument', (t) => {
    const f = fixture(t)
    const result = runDrift(['--manifest', f.manifestPath])
    assert.equal(result.status, 1)
    assert.match(result.stderr, /drift: .*ls-remote file/)
  })
  await t.test('unknown flag', (t) => {
    const f = fixture(t)
    const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath, '--bogus'])
    assert.equal(result.status, 1)
    assert.match(result.stderr, /unknown argument --bogus/)
  })
  await t.test('--manifest without a value', (t) => {
    const f = fixture(t)
    const result = runDrift([f.lsRemotePath, '--manifest'])
    assert.equal(result.status, 1)
    assert.match(result.stderr, /--manifest requires a path/)
  })
  await t.test('--report without a value', (t) => {
    const f = fixture(t)
    const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath, '--report'])
    assert.equal(result.status, 1)
    assert.match(result.stderr, /--report requires a path/)
  })
  await t.test('missing ls-remote file', (t) => {
    const f = fixture(t)
    rmSync(f.lsRemotePath)
    const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath])
    assert.equal(result.status, 1)
    assert.match(result.stderr, /drift: .*ls-remote/)
    assert.equal(result.stdout.trim(), '')
  })
})
// --- Commit summary (--commits, ticket 08 item 2) ---
// The workflow saves the GitHub compare API response inside github-script;
// the script only reads that file, so these fixtures stay offline. Expected
// summary lines are hand-written literals from the agreed body format.
const COMMITS_FIXTURE = {
  commits: [
    { sha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', commit: { message: 'Add feature\n\nLonger explanation.', author: { name: 'Alice', date: '2026-12-01T10:00:00Z' } } },
    { sha: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', commit: { message: 'Fix bug', author: { name: 'Bob', date: '2026-12-02T11:30:00Z' } } },
  ],
}

test('--commits adds a commit summary list and keeps the compare link', (t) => {
  const f = fixture(t, { head: HEAD_COMMIT })
  const commitsPath = join(f.root, 'commits.json')
  writeFileSync(commitsPath, JSON.stringify(COMMITS_FIXTURE))
  const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath, '--commits', commitsPath])
  assert.equal(result.status, 0, result.stderr)
  const report = JSON.parse(result.stdout)
  assert.equal(report.drift, true)
  assert.ok(report.body.includes('Commits since the sync point (2):'), 'body announces the summary list')
  assert.ok(report.body.includes('- `aaaaaaa` Add feature (Alice, 2026-12-01)'), 'first commit summary line')
  assert.ok(report.body.includes('- `bbbbbbb` Fix bug (Bob, 2026-12-02)'), 'second commit summary line')
  assert.ok(!report.body.includes('Longer explanation.'), 'only the subject line is listed')
  assert.ok(report.body.includes(report.compareUrl), 'compare link is kept')
})

test('without --commits the body stays link-only', (t) => {
  const f = fixture(t, { head: HEAD_COMMIT })
  const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath])
  assert.equal(result.status, 0, result.stderr)
  const report = JSON.parse(result.stdout)
  assert.ok(!report.body.includes('Commits since the sync point ('))
  assert.ok(report.body.includes(report.compareUrl))
})

test('an empty commit list falls back to the link-only body', (t) => {
  const f = fixture(t, { head: HEAD_COMMIT })
  const commitsPath = join(f.root, 'commits.json')
  writeFileSync(commitsPath, JSON.stringify({ commits: [] }))
  const withEmpty = runDrift([f.lsRemotePath, '--manifest', f.manifestPath, '--commits', commitsPath])
  assert.equal(withEmpty.status, 0, withEmpty.stderr)
  const plain = runDrift([f.lsRemotePath, '--manifest', f.manifestPath])
  assert.equal(JSON.parse(withEmpty.stdout).body, JSON.parse(plain.stdout).body)
})

test('a failed commits fetch falls back to the link-only body with a warning', async (t) => {
  const cases = [
    ['invalid JSON', (p) => writeFileSync(p, '{ broken')],
    ['missing commits array', (p) => writeFileSync(p, '{}')],
    ['missing file', () => {}],
  ]
  for (const [label, setup] of cases) {
    await t.test(label, (t) => {
      const f = fixture(t, { head: HEAD_COMMIT })
      const commitsPath = join(f.root, 'commits.json')
      setup(commitsPath)
      const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath, '--commits', commitsPath])
      assert.equal(result.status, 0, result.stderr)
      assert.match(result.stderr, /drift: warning: .*commits/)
      const report = JSON.parse(result.stdout)
      assert.ok(!report.body.includes('Commits since the sync point ('))
      assert.ok(report.body.includes(report.compareUrl))
    })
  }
})

test('--commits without a value is rejected', (t) => {
  const f = fixture(t)
  const result = runDrift([f.lsRemotePath, '--manifest', f.manifestPath, '--commits'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /--commits requires a path/)
})
