/**
 * Provider contract tests (ticket 01, seam S1).
 *
 * Two observation points, both public:
 *  - apply(ctx) with a stub ctx, against the real vendored skills root;
 *  - createProvider(skillsRoot) against fixture trees in temporary directories.
 * Fixtures never touch the real skills/ content.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { apply, createProvider, inject, name as pluginName } from '../index.js'
import { tempRoot, write } from '../test-helpers/fixture.mjs'

/** Build a temporary skills root: manifest + one SKILL.md per entry. */
function fixtureRoot(t, manifest, bodies = {}) {
  const root = tempRoot(t, 'dsh-mattpocock-skills-test-')
  write(root, 'index.json', JSON.stringify(manifest, null, 2))
  for (const entry of manifest.skills ?? []) {
    write(root, join(entry.dir, 'SKILL.md'), bodies[entry.name] ?? `---\nname: ${entry.name}\n---\n${entry.name} body.\n`)
  }
  return root
}

const alphaEntry = {
  name: 'alpha',
  bucket: 'engineering',
  dir: 'engineering/alpha',
  description: 'Alpha English description.',
  descriptionZh: '阿尔法中文描述。',
  invocation: { modelInvocable: true, userInvocable: true },
}

test('createProvider builds a provider from a fixture skills root', async (t) => {
  const root = fixtureRoot(t, { skills: [alphaEntry] })
  const provider = createProvider(root)
  assert.equal(provider.name, 'mattpocock-skills')
  const candidates = await provider.list()
  assert.equal(candidates.length, 1)
  assert.equal(candidates[0].name, 'alpha')
})

test('apply registers the mattpocock-skills provider through the skills registry seam', async () => {
  const factories = []
  const logs = []
  const ctx = {
    skills: { registerProvider: (factory) => factories.push(factory) },
    logger: { info: (message) => logs.push(message) },
  }
  apply(ctx)
  assert.equal(factories.length, 1)
  assert.equal(pluginName, 'mattpocock-skills')
  assert.deepEqual(inject, ['skills'])
  const provider = factories[0]()
  assert.equal(provider.name, 'mattpocock-skills')
  assert.deepEqual(logs, ['[dsh-mattpocock-skills] registered 27 skills (upstream 1.3.2)'])
  assert.equal((await provider.list()).length, 27)
})

// The 27 promoted skills, in manifest order (known-good literal, ticket 01).
const PROMOTED_NAMES = [
  'ask-matt', 'diagnosing-bugs', 'grill-with-docs', 'triage',
  'improve-codebase-architecture', 'setup-matt-pocock-skills', 'tdd', 'to-spec',
  'to-tickets', 'wayfinder', 'implement', 'implement-spec', 'prototype',
  'research', 'domain-modeling', 'codebase-design', 'code-review', 'pr',
  'retro', 'wizard', 'grill-me', 'grilling', 'handoff', 'teach',
  'to-questionnaire', 'wait-what', 'writing-for-agents',
]

test('list returns the 27 promoted skills with the frozen candidate contract', async () => {
  const provider = createProvider()
  const candidates = await provider.list()
  assert.deepEqual(candidates.map((c) => c.name), PROMOTED_NAMES)
  const manifest = JSON.parse(readFileSync(new URL('../skills/index.json', import.meta.url), 'utf8'))
  const byName = new Map(manifest.skills.map((s) => [s.name, s]))
  for (const c of candidates) {
    const entry = byName.get(c.name)
    assert.equal(c.description, entry.descriptionZh) // Chinese description preferred
    assert.equal(c.rank, 600)
    assert.equal(c.source, 'mattpocock-skills')
    assert.equal(c.provider, 'mattpocock-skills')
    assert.deepEqual(c.invocation, { modelInvocable: true, userInvocable: true })
    assert.equal(c.locator, entry.dir)
    assert.equal(c.resourceBase.kind, 'directory')
    assert.equal(c.resourceBase.path, dirname(c.path))
    assert.ok(existsSync(c.path), `${c.name}: SKILL.md exists`)
  }
  const askMatt = candidates.find((c) => c.name === 'ask-matt')
  assert.equal(askMatt.description, '不确定该用哪个技能或流程时先问它：本仓库技能的路由器，按你当前的处境挑出合适的技能。')
})

test('list returns a thenable so the registry AbortSignal wrapper accepts it', async () => {
  const provider = createProvider()
  // The registry's waitWithAbort calls .then() on whatever list() returns whenever
  // the caller passes an AbortSignal; a plain array would be silently dropped.
  const returned = provider.list() // deliberately not awaited
  assert.equal(typeof returned?.then, 'function')
  const candidates = await returned.then((value) => value)
  assert.equal(candidates.length, 27)
})

test('get loads vendored bodies lazily, not at provider creation', async (t) => {
  const root = fixtureRoot(t, { skills: [alphaEntry] }, { alpha: '---\nname: alpha\n---\nFirst body.\n' })
  const provider = createProvider(root)
  // If bodies were read eagerly, the provider would still serve the first body.
  writeFileSync(join(root, 'engineering/alpha/SKILL.md'), '---\nname: alpha\n---\nRewritten body.\n')
  const skill = await provider.get({ name: 'alpha' })
  assert.equal(skill.content, 'Rewritten body.\n')
})

const betaEntry = {
  name: 'beta',
  bucket: 'productivity',
  dir: 'productivity/beta',
  description: 'Beta English description.',
}

test('get strips frontmatter, keeps plain bodies verbatim, and falls back to English descriptions', async (t) => {
  const root = fixtureRoot(t, { skills: [alphaEntry, betaEntry] }, {
    alpha: '---\nname: alpha\ndescription: Alpha English description.\n---\nAlpha instructions.\n',
    beta: 'Beta plain instructions.\n',
  })
  const provider = createProvider(root)
  const alpha = await provider.get({ name: 'alpha' })
  assert.equal(alpha.content, 'Alpha instructions.\n')
  assert.equal(alpha.description, '阿尔法中文描述。')
  const beta = await provider.get({ name: 'beta' })
  assert.equal(beta.content, 'Beta plain instructions.\n')
  assert.equal(beta.description, 'Beta English description.')
})

test('get caches bodies: a second call is a cache hit', async (t) => {
  const root = fixtureRoot(t, { skills: [alphaEntry] }, { alpha: '---\nname: alpha\n---\nCached body.\n' })
  const provider = createProvider(root)
  const first = await provider.get({ name: 'alpha' })
  assert.equal(first.content, 'Cached body.\n')
  writeFileSync(join(root, 'engineering/alpha/SKILL.md'), '---\nname: alpha\n---\nChanged on disk.\n')
  const second = await provider.get({ name: 'alpha' })
  assert.equal(second.content, 'Cached body.\n')
})

test('get serves the full vendored tdd body (README offline verification: 3440 characters)', async () => {
  const provider = createProvider()
  const skill = await provider.get({ name: 'tdd' })
  assert.equal(skill.name, 'tdd')
  assert.equal(skill.content.length, 3440)
  // The vendored body keeps its leading blank line verbatim after the frontmatter.
  assert.ok(skill.content.startsWith('\n# Test-Driven Development'))
  assert.ok(!skill.content.startsWith('---'))
})

test('get returns undefined for unknown candidates', async (t) => {
  const root = fixtureRoot(t, { skills: [alphaEntry] })
  const provider = createProvider(root)
  assert.equal(await provider.get({ name: 'not-in-manifest' }), undefined)
})

test('createProvider rejects bad manifests at load time', (t) => {
  const badName = fixtureRoot(t, { skills: [{ ...alphaEntry, name: 'Not_Valid' }] })
  assert.throws(() => createProvider(badName), /invalid name "Not_Valid"/)

  const missingDescription = fixtureRoot(t, { skills: [{ ...alphaEntry, description: '' }] })
  assert.throws(() => createProvider(missingDescription), /alpha: missing description/)

  const emptyList = fixtureRoot(t, { skills: [] })
  assert.throws(() => createProvider(emptyList), /dsh-mattpocock-skills: .*lists no skills/)

  const missingBody = fixtureRoot(t, { skills: [alphaEntry] })
  rmSync(join(missingBody, 'engineering/alpha/SKILL.md'))
  assert.throws(() => createProvider(missingBody), /missing engineering\/alpha\/SKILL\.md/)
})

test('whenToUse flows through list and get; blank values are rejected at load', async (t) => {
  const root = fixtureRoot(t, { skills: [{ ...alphaEntry, whenToUse: 'Use when alpha applies.' }] })
  const provider = createProvider(root)
  const [candidate] = await provider.list()
  assert.equal(candidate.whenToUse, 'Use when alpha applies.')
  const loaded = await provider.get(candidate)
  assert.equal(loaded.whenToUse, 'Use when alpha applies.')

  const blank = fixtureRoot(t, { skills: [{ ...alphaEntry, whenToUse: '   ' }] })
  assert.throws(() => createProvider(blank), /alpha: invalid whenToUse/)
})
