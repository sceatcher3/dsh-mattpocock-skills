/**
 * Sync CLI fixture tests (ticket 03, seam S2) — the dedicated suite.
 * Seam: `node tools/sync-from-checkout.mjs <upstream-checkout> [package-root]`
 * as a subprocess. Covers what test/sync-meta.test.js (ticket 02) does not:
 * promoted-list exclusivity and stale-folder removal, the full upstream block,
 * relative-link warnings, and the structural failure paths. Fixtures live in
 * temporary directories; the real skills/ and i18n/ are never touched.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { tempRoot, write, writeTree, skillMd } from '../test-helpers/fixture.mjs'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const script = join(repoRoot, 'tools', 'sync-from-checkout.mjs')
const FIXTURE_COMMIT = '0123456789abcdef0123456789abcdef01234567'
const RECORDED_DEFAULT_COMMIT = '4ae2317ddb22b046e26455e4f9c9b3aaaf62212d'


/** Upstream fixture: promoted alpha+beta plus non-promoted material that must not ship. */
function upstreamFixture(t, { promoted = ['./skills/engineering/alpha/', './skills/productivity/beta/'], files = {} } = {}) {
  const root = tempRoot(t, 'dsh-mattpocock-syncfix-upstream-')
  write(root, '.claude-plugin/plugin.json', JSON.stringify({ version: '1.2.3', skills: promoted }))
  write(root, 'package.json', JSON.stringify({ name: 'upstream-skills', version: '0.0.1' }))
  const base = {
    'skills/engineering/alpha/SKILL.md': skillMd('alpha'),
    'skills/engineering/alpha/reference.md': 'Reference material.\n',
    'skills/engineering/alpha/agents/notes.md': 'Not shipped.\n',
    'skills/engineering/alpha/scripts/helper.sh': '#!/bin/sh\necho helper\n',
    'skills/productivity/beta/SKILL.md': skillMd('beta'),
    'skills/engineering/ghost/SKILL.md': skillMd('ghost'),
    'skills/in-progress/wip/SKILL.md': skillMd('wip'),
  }
  writeTree(root, { ...base, ...files })
  return root
}

function packageFixture(t, { zh = { skills: { alpha: '阿尔法。', beta: '贝塔。' } }, stale = false } = {}) {
  const root = tempRoot(t, 'dsh-mattpocock-syncfix-pkg-')
  write(root, 'package.json', JSON.stringify({ name: 'sync-suite-fixture' }))
  write(root, 'i18n/zh.json', JSON.stringify(zh))
  if (stale) write(root, 'skills/engineering/stale/SKILL.md', skillMd('stale'))
  return root
}

function runSync(upstream, pkg, env = {}) {
  const merged = { ...process.env, ...env }
  for (const [key, value] of Object.entries(env)) if (value === undefined) delete merged[key]
  return spawnSync(process.execPath, [script, upstream, pkg], { encoding: 'utf8', env: merged })
}

test('copies exactly the promoted list, verbatim, and drops stale folders', (t) => {
  const upstream = upstreamFixture(t)
  const pkg = packageFixture(t, { stale: true })
  const result = runSync(upstream, pkg, { UPSTREAM_COMMIT: FIXTURE_COMMIT })
  assert.equal(result.status, 0, result.stderr)
  for (const rel of ['SKILL.md', 'reference.md', 'scripts/helper.sh']) {
    assert.ok(readFileSync(join(pkg, 'skills/engineering/alpha', rel)).equals(readFileSync(join(upstream, 'skills/engineering/alpha', rel))), `${rel} copied byte-for-byte`)
  }
  assert.ok(existsSync(join(pkg, 'skills/productivity/beta/SKILL.md')))
  assert.ok(!existsSync(join(pkg, 'skills/engineering/alpha/agents')), 'agents/ is excluded')
  assert.ok(!existsSync(join(pkg, 'skills/engineering/ghost')), 'non-promoted skill in a promoted bucket is excluded')
  assert.ok(!existsSync(join(pkg, 'skills/in-progress')), 'non-promoted bucket is excluded')
  assert.ok(!existsSync(join(pkg, 'skills/engineering/stale')), 'folder absent from the promoted list is dropped on re-sync')
  const manifest = JSON.parse(readFileSync(join(pkg, 'skills/index.json'), 'utf8'))
  assert.deepEqual(manifest.skills.map((s) => s.name), ['alpha', 'beta'])
  assert.equal(manifest.count, 2)
})

test('the upstream block carries repo, plugin version, license, commit and today', (t) => {
  const upstream = upstreamFixture(t)
  const pkg = packageFixture(t)
  const today = new Date().toISOString().slice(0, 10)
  const withEnv = runSync(upstream, pkg, { UPSTREAM_COMMIT: FIXTURE_COMMIT })
  assert.equal(withEnv.status, 0, withEnv.stderr)
  assert.deepEqual(JSON.parse(readFileSync(join(pkg, 'skills/index.json'), 'utf8')).upstream, {
    repo: 'https://github.com/mattpocock/skills',
    version: '1.2.3',
    license: 'MIT',
    syncedFromCommit: FIXTURE_COMMIT,
    syncedAt: today,
  })
  const withoutEnv = runSync(upstream, pkg, { UPSTREAM_COMMIT: undefined })
  assert.equal(withoutEnv.status, 0, withoutEnv.stderr)
  const fallback = JSON.parse(readFileSync(join(pkg, 'skills/index.json'), 'utf8')).upstream
  assert.equal(fallback.syncedFromCommit, RECORDED_DEFAULT_COMMIT, 'without UPSTREAM_COMMIT the recorded packaging commit is kept')
  assert.equal(fallback.syncedAt, today)
})

test('warns about broken relative links and SKILL.md links without failing', (t) => {
  const body = 'Alpha body.\n[missing](missing.md) [ok](reference.md) [other skill](../beta/SKILL.md) [ext](https://example.com/a.md) [anchor](#sec) [abs](/root.md) [tpl](link)\n'
  const upstream = upstreamFixture(t, {
    promoted: ['./skills/engineering/alpha/'],
    files: {
      'skills/engineering/alpha/SKILL.md': skillMd('alpha', { body }),
      'skills/engineering/beta/SKILL.md': skillMd('beta'),
    },
  })
  const pkg = packageFixture(t, { zh: { skills: { alpha: '阿尔法。' } } })
  const result = runSync(upstream, pkg, { UPSTREAM_COMMIT: FIXTURE_COMMIT })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /2 link warning\(s\):/)
  assert.match(result.stdout, /skills\/engineering\/alpha: broken relative link missing\.md/)
  assert.match(result.stdout, /skills\/engineering\/alpha: link to a SKILL\.md \(\.\.\/beta\/SKILL\.md\)/)
  assert.ok(existsSync(join(pkg, 'skills/engineering/alpha/reference.md')), 'sync completes despite warnings')
  assert.equal(JSON.parse(readFileSync(join(pkg, 'skills/index.json'), 'utf8')).count, 1)
})

test('fails before copying on structural problems in the promoted list', async (t) => {
  const cases = [
    {
      label: 'missing SKILL.md',
      setup: (upstream) => rmSync(join(upstream, 'skills/productivity/beta/SKILL.md')),
      message: /missing SKILL\.md for plugin skill skills\/productivity\/beta/,
    },
    {
      label: 'unexpected bucket',
      promoted: ['./skills/misc/alpha/'],
      files: { 'skills/misc/alpha/SKILL.md': skillMd('alpha') },
      message: /skills\/misc\/alpha: unexpected bucket 'misc'/,
    },
    {
      label: 'frontmatter name does not match folder',
      files: { 'skills/engineering/alpha/SKILL.md': skillMd('other') },
      message: /name 'other' does not match folder 'alpha'/,
    },
    {
      label: 'path is not skills/<bucket>/<name>',
      promoted: ['./skills/alpha/'],
      files: { 'skills/alpha/SKILL.md': skillMd('alpha') },
      message: /skills\/alpha: expected skills\/<bucket>\/<name>/,
    },
  ]
  for (const c of cases) {
    await t.test(c.label, (t) => {
      const upstream = upstreamFixture(t, { promoted: c.promoted, files: c.files })
      c.setup?.(upstream)
      const pkg = packageFixture(t, { stale: true })
      const result = runSync(upstream, pkg, { UPSTREAM_COMMIT: FIXTURE_COMMIT })
      assert.equal(result.status, 1)
      assert.match(result.stderr, c.message)
      assert.ok(!existsSync(join(pkg, 'skills/index.json')), 'no manifest written on failure')
      assert.ok(existsSync(join(pkg, 'skills/engineering/stale/SKILL.md')), 'existing tree untouched on failure')
    })
  }
})

test('re-sync applies the single-entry policy and both generators emit identical policy bytes', (t) => {
  const upstream = upstreamFixture(t, {
    promoted: ['./skills/engineering/ask-matt/', './skills/engineering/alpha/'],
    files: {
      'skills/engineering/ask-matt/SKILL.md': skillMd('ask-matt', { extra: 'disable-model-invocation: true\n' }),
    },
  })
  const pkg = packageFixture(t, { zh: { skills: { 'ask-matt': '路由器。', alpha: '阿尔法。' } } })
  const synced = runSync(upstream, pkg, { UPSTREAM_COMMIT: FIXTURE_COMMIT })
  assert.equal(synced.status, 0, synced.stderr)
  const syncRaw = readFileSync(join(pkg, 'skills/index.json'), 'utf8')
  const manifest = JSON.parse(syncRaw)
  const byName = new Map(manifest.skills.map((s) => [s.name, s]))
  assert.deepEqual(byName.get('ask-matt').invocation, { modelInvocable: true, userInvocable: true })
  assert.deepEqual(byName.get('alpha').invocation, { modelInvocable: false, userInvocable: true })
  assert.equal(byName.get('ask-matt').upstreamModelInvocable, false)
  assert.equal(byName.get('alpha').upstreamModelInvocable, true)
  assert.deepEqual(manifest.invocationPolicy, {
    modelInvocable: false,
    userInvocable: true,
    note: 'Single-entry router: only ask-matt is model-invocable; every other skill is user-invocable (/name) and the router loads it on demand via read. Upstream disable-model-invocation is recorded in upstreamModelInvocable.',
  })
  // Rebuild over the synced tree: the invocationPolicy block bytes must not move.
  const rebuilt = spawnSync(process.execPath, [join(repoRoot, 'tools', 'build-manifest.mjs'), pkg], { encoding: 'utf8' })
  assert.equal(rebuilt.status, 0, rebuilt.stderr)
  const buildRaw = readFileSync(join(pkg, 'skills/index.json'), 'utf8')
  const policyBlock = (raw) => /"invocationPolicy": \{[^}]*\}/.exec(raw)?.[0]
  assert.ok(policyBlock(syncRaw), 'sync manifest carries a policy block')
  assert.equal(policyBlock(buildRaw), policyBlock(syncRaw))
})
