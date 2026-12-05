/**
 * Sync wrapper CLI tests (ticket 03, seam S2).
 * Seam: `node tools/sync.mjs [--upstream <path>]` as a subprocess with cwd
 * set to a fixture package root — exit code, stderr, the copied skill trees,
 * the rebuilt manifest and the NOTICE.md sync point. Fully offline; the
 * default network clone path is dogfooded by ticket 05.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const wrapper = join(repoRoot, 'tools', 'sync.mjs')
const FIXTURE_COMMIT = '0123456789abcdef0123456789abcdef01234567'

function tempRoot(t, prefix) {
  const root = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}

function write(root, rel, content) {
  const file = join(root, rel)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
}

/** Upstream checkout fixture: two promoted skills plus material that must not ship. */
function fixtureUpstream(t) {
  const root = tempRoot(t, 'dsh-mattpocock-wrapper-upstream-')
  write(root, '.claude-plugin/plugin.json', JSON.stringify({ version: '1.2.3', skills: ['./skills/engineering/alpha/', './skills/productivity/beta/'] }))
  write(root, 'package.json', JSON.stringify({ name: 'upstream-skills', version: '0.0.1' }))
  write(root, 'skills/engineering/alpha/SKILL.md', '---\nname: alpha\ndescription: Alpha English description.\ndisable-model-invocation: true\nargument-hint: <target>\n---\nAlpha body. See [reference](reference.md).\n')
  write(root, 'skills/engineering/alpha/reference.md', 'Reference material.\n')
  write(root, 'skills/engineering/alpha/agents/notes.md', 'Not shipped.\n')
  write(root, 'skills/productivity/beta/SKILL.md', '---\nname: beta\ndescription: Beta English description.\n---\nBeta body.\n')
  write(root, 'skills/in-progress/gamma/SKILL.md', '---\nname: gamma\ndescription: Not promoted.\n---\nGamma body.\n')
  return root
}

/** Package root fixture: package.json, i18n and a copy of the real NOTICE.md. */
function fixturePackage(t) {
  const root = tempRoot(t, 'dsh-mattpocock-wrapper-pkg-')
  write(root, 'package.json', JSON.stringify({ name: 'sync-wrapper-fixture' }))
  write(root, 'i18n/zh.json', JSON.stringify({ skills: { alpha: '阿尔法。', beta: '贝塔。' } }))
  cpSync(join(repoRoot, 'NOTICE.md'), join(root, 'NOTICE.md'))
  return root
}

function runWrapper(pkgRoot, args, env = {}) {
  return spawnSync(process.execPath, [wrapper, ...args], { cwd: pkgRoot, encoding: 'utf8', env: { ...process.env, ...env } })
}

test('re-syncs from a local upstream and updates the NOTICE sync point', (t) => {
  const upstream = fixtureUpstream(t)
  const pkg = fixturePackage(t)
  const noticeBefore = readFileSync(join(pkg, 'NOTICE.md'), 'utf8')
  const result = runWrapper(pkg, ['--upstream', upstream], { UPSTREAM_COMMIT: FIXTURE_COMMIT })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(readFileSync(join(pkg, 'skills/engineering/alpha/SKILL.md'), 'utf8'), readFileSync(join(upstream, 'skills/engineering/alpha/SKILL.md'), 'utf8'))
  assert.ok(existsSync(join(pkg, 'skills/engineering/alpha/reference.md')))
  assert.ok(existsSync(join(pkg, 'skills/productivity/beta/SKILL.md')))
  assert.ok(!existsSync(join(pkg, 'skills/engineering/alpha/agents')), 'agents/ metadata is not shipped')
  assert.ok(!existsSync(join(pkg, 'skills/in-progress')), 'non-promoted buckets are not shipped')
  const manifest = JSON.parse(readFileSync(join(pkg, 'skills/index.json'), 'utf8'))
  const today = new Date().toISOString().slice(0, 10)
  assert.deepEqual(manifest.upstream, {
    repo: 'https://github.com/mattpocock/skills',
    version: '1.2.3',
    license: 'MIT',
    syncedFromCommit: FIXTURE_COMMIT,
    syncedAt: today,
  })
  const notice = readFileSync(join(pkg, 'NOTICE.md'), 'utf8')
  assert.ok(notice.includes(`- Commit: ${FIXTURE_COMMIT} (${today})`), 'NOTICE records the new sync point')
  assert.ok(!notice.includes('4ae2317ddb22b046e26455e4f9c9b3aaaf62212d'), 'old sync point is gone')
  assert.equal(notice.replace(/^- Commit: .*$/m, ''), noticeBefore.replace(/^- Commit: .*$/m, ''), 'only the Commit line changes')
})
/** Same upstream fixture as a real git checkout, so HEAD can be read offline. */
function gitFixtureUpstream(t) {
  const root = fixtureUpstream(t)
  const g = (...args) => {
    const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    return r.stdout.trim()
  }
  g('init', '-q')
  g('add', '-A')
  g('-c', 'user.name=fixture', '-c', 'user.email=fixture@example.com', 'commit', '-qm', 'fixture upstream')
  return { root, head: g('rev-parse', 'HEAD') }
}

test('records the upstream checkout HEAD as the sync point commit', (t) => {
  const { root, head } = gitFixtureUpstream(t)
  const pkg = fixturePackage(t)
  const result = runWrapper(pkg, ['--upstream', root], { UPSTREAM_COMMIT: 'stale-env-value' })
  assert.equal(result.status, 0, result.stderr)
  const manifest = JSON.parse(readFileSync(join(pkg, 'skills/index.json'), 'utf8'))
  assert.equal(manifest.upstream.syncedFromCommit, head)
  const notice = readFileSync(join(pkg, 'NOTICE.md'), 'utf8')
  assert.ok(notice.includes(`- Commit: ${head} (${manifest.upstream.syncedAt})`))
})
test('propagates a sync failure and leaves NOTICE untouched', (t) => {
  const upstream = fixtureUpstream(t)
  rmSync(join(upstream, 'skills/productivity/beta/SKILL.md'))
  const pkg = fixturePackage(t)
  const before = readFileSync(join(pkg, 'NOTICE.md'), 'utf8')
  const result = runWrapper(pkg, ['--upstream', upstream], { UPSTREAM_COMMIT: FIXTURE_COMMIT })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /missing SKILL\.md for plugin skill skills\/productivity\/beta/)
  assert.equal(readFileSync(join(pkg, 'NOTICE.md'), 'utf8'), before, 'NOTICE unchanged on failure')
  assert.ok(!existsSync(join(pkg, 'skills/index.json')), 'no manifest written on failure')
})

test('rejects bad arguments and missing upstream paths without touching NOTICE', async (t) => {
  const pkg = fixturePackage(t)
  const before = readFileSync(join(pkg, 'NOTICE.md'), 'utf8')
  const cases = [
    { label: '--upstream without a value', args: ['--upstream'], message: /--upstream requires a path/ },
    { label: '--upstream pointing nowhere', args: ['--upstream', join(pkg, 'does-not-exist')], message: /upstream path does not exist/ },
    { label: 'unknown flag', args: ['--bogus'], message: /unknown argument --bogus/ },
  ]
  for (const c of cases) {
    await t.test(c.label, () => {
      const result = runWrapper(pkg, c.args)
      assert.equal(result.status, 1)
      assert.match(result.stderr, c.message)
      assert.equal(readFileSync(join(pkg, 'NOTICE.md'), 'utf8'), before)
    })
  }
})
