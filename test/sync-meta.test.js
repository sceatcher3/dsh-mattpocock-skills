/**
 * Sync CLI metadata characterization tests (ticket 02).
 * Seam: `node tools/sync-from-checkout.mjs <upstream-checkout> [package-root]`
 * as a subprocess. These pin the metadata/error dialect that the shared-library
 * refactor must preserve; the dedicated sync suite belongs to ticket 03.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { tempRoot, write } from '../test-helpers/fixture.mjs'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const script = join(repoRoot, 'tools', 'sync-from-checkout.mjs')


function fixtureUpstream(t, alphaSkill) {
  const root = tempRoot(t, 'dsh-mattpocock-sync-upstream-')
  write(root, '.claude-plugin/plugin.json', JSON.stringify({ version: '1.2.3', skills: ['./skills/engineering/alpha/', './skills/productivity/beta/'] }))
  write(root, 'package.json', JSON.stringify({ name: 'upstream-skills', version: '0.0.1' }))
  write(root, 'skills/engineering/alpha/SKILL.md', alphaSkill ?? '---\nname: alpha\ndescription: Alpha English description.\ndisable-model-invocation: true\nargument-hint: <target>\n---\nAlpha body.\n')
  write(root, 'skills/engineering/alpha/reference.md', 'Reference material.\n')
  write(root, 'skills/engineering/alpha/agents/notes.md', 'Not shipped.\n')
  write(root, 'skills/productivity/beta/SKILL.md', '---\nname: beta\ndescription: Beta English description.\n---\nBeta body.\n')
  return root
}

function fixturePackage(t, zh = { skills: { alpha: '阿尔法。', beta: '贝塔。' } }) {
  const root = tempRoot(t, 'dsh-mattpocock-sync-pkg-')
  write(root, 'package.json', JSON.stringify({ name: 'sync-fixture-bundle' }))
  write(root, 'i18n/zh.json', JSON.stringify(zh))
  return root
}

function runSync(upstream, pkg, env = {}) {
  return spawnSync(process.execPath, [script, upstream, pkg], { encoding: 'utf8', env: { ...process.env, ...env } })
}

test('sync copies promoted skills and writes the manifest through the shared metadata rules', (t) => {
  const upstream = fixtureUpstream(t)
  const pkg = fixturePackage(t)
  const result = runSync(upstream, pkg, { UPSTREAM_COMMIT: 'deadbeef' })
  assert.equal(result.status, 0, result.stderr)
  assert.ok(existsSync(join(pkg, 'skills/engineering/alpha/SKILL.md')))
  assert.ok(existsSync(join(pkg, 'skills/engineering/alpha/reference.md')))
  assert.ok(!existsSync(join(pkg, 'skills/engineering/alpha/agents')), 'agents/ metadata is not shipped')
  const manifest = JSON.parse(readFileSync(join(pkg, 'skills/index.json'), 'utf8'))
  assert.equal(manifest.name, 'sync-fixture-bundle')
  assert.equal(manifest.count, 2)
  assert.equal(manifest.upstream.version, '1.2.3')
  assert.equal(manifest.upstream.syncedFromCommit, 'deadbeef')
  assert.match(manifest.upstream.syncedAt, /^\d{4}-\d{2}-\d{2}$/)
  assert.deepEqual(manifest.skills.map((s) => s.name), ['alpha', 'beta'])
  const alpha = manifest.skills[0]
  assert.equal(alpha.descriptionZh, '阿尔法。')
  assert.equal(alpha.upstreamModelInvocable, false)
  assert.equal(alpha.argumentHint, '<target>')
  assert.deepEqual(alpha.invocation, { modelInvocable: false, userInvocable: true })
  assert.equal(manifest.skills[1].upstreamModelInvocable, true)
  assert.deepEqual(manifest.skills[1].invocation, { modelInvocable: false, userInvocable: true })
  assert.deepEqual(manifest.invocationPolicy, {
    modelInvocable: false,
    userInvocable: true,
    note: 'Single-entry router: only ask-matt is model-invocable; every other skill is user-invocable (/name) and the router loads it on demand via read. Upstream disable-model-invocation is recorded in upstreamModelInvocable.',
  })
  assert.ok(!('argumentHint' in manifest.skills[1]))
  assert.match(result.stdout, /plugin version 1\.2\.3/)
  assert.match(result.stdout, /skills:\s+2 \(1 engineering, 1 productivity\)/)
})

test('sync reports frontmatter delimiter errors in its own dialect', (t) => {
  const upstream = fixtureUpstream(t, 'name: alpha\ndescription: no frontmatter\n')
  const pkg = fixturePackage(t)
  const result = runSync(upstream, pkg)
  assert.equal(result.status, 1)
  const skillFile = join(upstream, 'skills/engineering/alpha/SKILL.md')
  assert.ok(result.stderr.includes(`error: ${skillFile}: missing leading '---' frontmatter delimiter`))
})

test('sync fails on missing Chinese descriptions with the error prefix', (t) => {
  const upstream = fixtureUpstream(t)
  const pkg = fixturePackage(t, { skills: { beta: '贝塔。' } })
  const result = runSync(upstream, pkg)
  assert.equal(result.status, 1)
  assert.ok(result.stderr.includes(`error: ${join(pkg, 'i18n', 'zh.json')}: missing Chinese description for: alpha`))
})
