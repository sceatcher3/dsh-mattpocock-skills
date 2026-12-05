/**
 * Upstream drift check CLI fixture tests (ticket 06, seam S2).
 * Seam: `node tools/check-upstream-drift.mjs <ls-remote-file> [--manifest <path>] [--report <path>]`
 * run as a subprocess — exit code plus the JSON report on stdout, errors on
 * stderr. Fixtures: a copy of the real manifest with a pinned sync point,
 * plus simulated `git ls-remote <repo> HEAD` output. No network access.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const script = join(repoRoot, 'tools', 'check-upstream-drift.mjs')
const SYNC_COMMIT = '1111111111111111111111111111111111111111'
const HEAD_COMMIT = '2222222222222222222222222222222222222222'

function tempRoot(t) {
  const root = mkdtempSync(join(tmpdir(), 'dsh-mattpocock-drift-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}

/** Manifest copy with a pinned sync point plus a simulated ls-remote HEAD line. */
function fixture(t, { head = SYNC_COMMIT, mutateManifest } = {}) {
  const root = tempRoot(t)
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
