/**
 * Build CLI fixture tests (ticket 02, seam S2).
 * Seam: `node tools/build-manifest.mjs [package-root]` run as a subprocess —
 * exit code, stderr and the bytes of the produced manifest. Fixtures live in
 * temporary directories; the real skills/ and i18n/ are only ever read.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { tempRoot, write, skillMd } from '../test-helpers/fixture.mjs'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const script = join(repoRoot, 'tools', 'build-manifest.mjs')

function runBuild(root) {
  return spawnSync(process.execPath, [script, root], { encoding: 'utf8' })
}

/** Temporary package root: package.json + i18n/zh.json + skills tree + optional previous manifest. */
function fixturePackage(t, { skills = {}, zh = { skills: {} }, manifest, packageName = 'fixture-bundle' } = {}) {
  const root = tempRoot(t, 'dsh-mattpocock-build-test-')
  write(root, 'package.json', JSON.stringify({ name: packageName }, null, 2) + '\n')
  write(root, 'i18n/zh.json', JSON.stringify(zh, null, 2) + '\n')
  for (const [rel, content] of Object.entries(skills)) write(root, `skills/${rel}`, content)
  if (manifest !== undefined) write(root, 'skills/index.json', JSON.stringify(manifest, null, 2) + '\n')
  return root
}

test('rebuilds the real repository manifest byte-for-byte (fixture copy, twice)', (t) => {
  const root = tempRoot(t, 'dsh-mattpocock-build-real-')
  cpSync(join(repoRoot, 'skills'), join(root, 'skills'), { recursive: true })
  cpSync(join(repoRoot, 'i18n'), join(root, 'i18n'), { recursive: true })
  cpSync(join(repoRoot, 'package.json'), join(root, 'package.json'))
  const expected = readFileSync(join(repoRoot, 'skills', 'index.json'))
  for (const pass of ['first', 'second']) {
    const result = runBuild(root)
    assert.equal(result.status, 0, `${pass}: ${result.stderr}`)
    assert.ok(result.stdout.includes(join(root, 'skills', 'index.json')), `${pass}: wrote the fixture manifest`)
    assert.ok(readFileSync(join(root, 'skills', 'index.json')).equals(expected), `${pass}: byte-identical to the committed manifest`)
  }
})

test('keeps the established order and appends new skills alphabetically', (t) => {
  const upstream = { repo: 'https://github.com/mattpocock/skills', version: '9.9.9', license: 'MIT', syncedFromCommit: 'abc123', syncedAt: '2020-01-01' }
  const root = fixturePackage(t, {
    skills: {
      'engineering/alpha/SKILL.md': skillMd('alpha'),
      'engineering/beta/SKILL.md': skillMd('beta'),
      'productivity/gamma/SKILL.md': skillMd('gamma'),
      'productivity/delta/SKILL.md': skillMd('delta'),
    },
    zh: { skills: { alpha: '阿尔法。', beta: '贝塔。', gamma: '伽马。', delta: '德尔塔。' } },
    manifest: { upstream, skills: [{ name: 'beta' }, { name: 'alpha' }] },
  })
  const result = runBuild(root)
  assert.equal(result.status, 0, result.stderr)
  const manifest = JSON.parse(readFileSync(join(root, 'skills', 'index.json'), 'utf8'))
  assert.deepEqual(manifest.skills.map((s) => s.name), ['beta', 'alpha', 'delta', 'gamma'])
  assert.equal(manifest.count, 4)
  assert.deepEqual(manifest.upstream, upstream)
})

test('fresh build emits the frozen manifest shape in bucket then alphabetical order', (t) => {
  const root = fixturePackage(t, {
    skills: {
      'productivity/zeta/SKILL.md': skillMd('zeta'),
      'engineering/alpha/SKILL.md': skillMd('alpha', { extra: 'disable-model-invocation: true\nargument-hint: <target>\n' }),
      'engineering/beta/SKILL.md': skillMd('beta'),
    },
    zh: { skills: { alpha: '阿尔法。', beta: '贝塔。', zeta: '泽塔。' } },
  })
  const result = runBuild(root)
  assert.equal(result.status, 0, result.stderr)
  const invocation = { modelInvocable: false, userInvocable: true }
  const expected = {
    name: 'fixture-bundle',
    upstream: { repo: 'https://github.com/mattpocock/skills', license: 'MIT' },
    invocationPolicy: {
      modelInvocable: false,
      userInvocable: true,
      note: 'Single-entry router: only ask-matt is model-invocable; every other skill is user-invocable (/name) and the router loads it on demand via read. Upstream disable-model-invocation is recorded in upstreamModelInvocable.',
    },
    count: 3,
    skills: [
      {
        name: 'alpha', bucket: 'engineering', dir: 'engineering/alpha',
        description: 'alpha English description.', descriptionZh: '阿尔法。',
        invocation, upstreamModelInvocable: false, argumentHint: '<target>',
      },
      {
        name: 'beta', bucket: 'engineering', dir: 'engineering/beta',
        description: 'beta English description.', descriptionZh: '贝塔。',
        invocation, upstreamModelInvocable: true,
      },
      {
        name: 'zeta', bucket: 'productivity', dir: 'productivity/zeta',
        description: 'zeta English description.', descriptionZh: '泽塔。',
        invocation, upstreamModelInvocable: true,
      },
    ],
  }
  assert.equal(readFileSync(join(root, 'skills', 'index.json'), 'utf8'), JSON.stringify(expected, null, 2) + '\n')
})

// Single-entry router policy (issue 01): literals from the spec, not the code.
const SINGLE_ENTRY_POLICY = {
  modelInvocable: false,
  userInvocable: true,
  note: 'Single-entry router: only ask-matt is model-invocable; every other skill is user-invocable (/name) and the router loads it on demand via read. Upstream disable-model-invocation is recorded in upstreamModelInvocable.',
}
const ROUTER_ZH = '工程技能路由器（Matt Pocock 流程）：实现功能、修疑难 bug、评审代码或 PR、写规格/拆工单、TDD、架构改进、访谈打磨方案、调研或复盘时，先加载它选出技能并按需读取正文。用户说「ask-matt」或问该用哪个流程时也用它。'

test('single-entry policy: only ask-matt is model-invocable and upstream flags are kept', (t) => {
  const root = fixturePackage(t, {
    skills: {
      'engineering/ask-matt/SKILL.md': skillMd('ask-matt', { extra: 'disable-model-invocation: true\n' }),
      'engineering/alpha/SKILL.md': skillMd('alpha'),
      'productivity/beta/SKILL.md': skillMd('beta', { extra: 'disable-model-invocation: true\n' }),
    },
    zh: { skills: { 'ask-matt': '路由器。', alpha: '阿尔法。', beta: '贝塔。' } },
  })
  const result = runBuild(root)
  assert.equal(result.status, 0, result.stderr)
  const manifest = JSON.parse(readFileSync(join(root, 'skills', 'index.json'), 'utf8'))
  assert.deepEqual(manifest.invocationPolicy, SINGLE_ENTRY_POLICY)
  const byName = new Map(manifest.skills.map((s) => [s.name, s]))
  assert.deepEqual(byName.get('ask-matt').invocation, { modelInvocable: true, userInvocable: true })
  assert.deepEqual(byName.get('alpha').invocation, { modelInvocable: false, userInvocable: true })
  assert.deepEqual(byName.get('beta').invocation, { modelInvocable: false, userInvocable: true })
  assert.equal(byName.get('ask-matt').upstreamModelInvocable, false)
  assert.equal(byName.get('alpha').upstreamModelInvocable, true)
  assert.equal(byName.get('beta').upstreamModelInvocable, false)
})

test('the real manifest carries the ask-matt router pointer from i18n/zh.json', () => {
  const zh = JSON.parse(readFileSync(join(repoRoot, 'i18n', 'zh.json'), 'utf8'))
  assert.equal(zh.skills['ask-matt'], ROUTER_ZH)
  const manifest = JSON.parse(readFileSync(join(repoRoot, 'skills', 'index.json'), 'utf8'))
  assert.equal(manifest.skills.find((s) => s.name === 'ask-matt').descriptionZh, ROUTER_ZH)
})

test('fails with readable errors for invalid skill metadata', async (t) => {
  const cases = [
    {
      label: 'missing Chinese description',
      skills: { 'engineering/alpha/SKILL.md': skillMd('alpha') },
      zh: { skills: {} },
      message: /missing Chinese description for: alpha/,
    },
    {
      label: 'Chinese description for a skill that does not ship',
      skills: { 'engineering/alpha/SKILL.md': skillMd('alpha') },
      zh: { skills: { alpha: '阿尔法。', ghost: '幽灵。' } },
      message: /entries for skills that do not ship: ghost/,
    },
    {
      label: 'frontmatter name differs from folder',
      skills: { 'engineering/alpha/SKILL.md': skillMd('other') },
      zh: { skills: { alpha: '阿尔法。' } },
      message: /name 'other' differs from folder 'alpha'/,
    },
    {
      label: 'missing leading frontmatter delimiter',
      skills: { 'engineering/alpha/SKILL.md': 'name: alpha\n' },
      zh: { skills: { alpha: '阿尔法。' } },
      message: /missing leading '---'/,
    },
    {
      label: 'missing closing frontmatter delimiter',
      skills: { 'engineering/alpha/SKILL.md': '---\nname: alpha\n' },
      zh: { skills: { alpha: '阿尔法。' } },
      message: /missing closing '---'/,
    },
    {
      label: 'unparseable frontmatter line',
      skills: { 'engineering/alpha/SKILL.md': '---\nname: alpha\nno colon here\n---\nbody\n' },
      zh: { skills: { alpha: '阿尔法。' } },
      message: /unparseable frontmatter line "no colon here"/,
    },
    {
      label: 'unexpected frontmatter key',
      skills: { 'engineering/alpha/SKILL.md': '---\nname: alpha\nbogus: x\n---\nbody\n' },
      zh: { skills: { alpha: '阿尔法。' } },
      message: /unexpected frontmatter key 'bogus'/,
    },
    {
      label: 'invalid folder name',
      skills: { 'engineering/Not_Valid/SKILL.md': skillMd('Not_Valid') },
      zh: { skills: { Not_Valid: '非法。' } },
      message: /folder name is not a valid skill name/,
    },
    {
      label: 'missing English description',
      skills: { 'engineering/alpha/SKILL.md': '---\nname: alpha\n---\nbody\n' },
      zh: { skills: { alpha: '阿尔法。' } },
      message: /missing description/,
    },
    {
      label: 'no skills found',
      skills: {},
      zh: { skills: {} },
      message: /no skills found/,
    },
  ]
  for (const c of cases) {
    await t.test(c.label, (t) => {
      const root = fixturePackage(t, { skills: c.skills, zh: c.zh })
      const result = runBuild(root)
      assert.equal(result.status, 1)
      assert.match(result.stderr, c.message)
      assert.ok(!existsSync(join(root, 'skills', 'index.json')), 'no manifest written on failure')
    })
  }
})

test('carries optional when-to-use frontmatter into the manifest as whenToUse', (t) => {
  const root = fixturePackage(t, {
    skills: { 'engineering/alpha/SKILL.md': skillMd('alpha', { extra: 'when-to-use: Use when driving tests first.\n' }) },
    zh: { skills: { alpha: '阿尔法。' } },
  })
  const result = runBuild(root)
  assert.equal(result.status, 0, result.stderr)
  const manifest = JSON.parse(readFileSync(join(root, 'skills', 'index.json'), 'utf8'))
  assert.equal(manifest.skills[0].whenToUse, 'Use when driving tests first.')
})

test('rejects an empty when-to-use with a readable error', (t) => {
  const root = fixturePackage(t, {
    skills: { 'engineering/alpha/SKILL.md': skillMd('alpha', { extra: 'when-to-use: ""\n' }) },
    zh: { skills: { alpha: '阿尔法。' } },
  })
  const result = runBuild(root)
  assert.equal(result.status, 1)
  assert.match(result.stderr, /empty when-to-use/)
})

test('fresh build recovers upstream metadata from NOTICE.md when no manifest survives', (t) => {
  const root = fixturePackage(t, {
    skills: { 'engineering/alpha/SKILL.md': skillMd('alpha') },
    zh: { skills: { alpha: '阿尔法。' } },
  })
  write(root, 'NOTICE.md', [
    '# NOTICE', '', '## Upstream skills', '',
    '- Repository: https://github.com/mattpocock/skills',
    '- Commit: f72828b1963140a33111a18bb3c4c64ebac305bc (2026-12-05)',
    '- Upstream plugin version: 1.3.2',
    '- License: MIT', '',
  ].join('\n'))
  const result = runBuild(root)
  assert.equal(result.status, 0, result.stderr)
  const manifest = JSON.parse(readFileSync(join(root, 'skills', 'index.json'), 'utf8'))
  assert.deepEqual(manifest.upstream, {
    repo: 'https://github.com/mattpocock/skills',
    version: '1.3.2',
    license: 'MIT',
    syncedFromCommit: 'f72828b1963140a33111a18bb3c4c64ebac305bc',
    syncedAt: '2026-12-05',
  })
})
