/**
 * The Web slash menu prefixes the localized "user-only" marker when the
 * skills/list projection says modelInvocable: false. The bundle keeps that
 * policy for the model catalog but decorates the user-facing projection so
 * its own skills do not wear the marker. These tests pin the decorator, the
 * path ownership check, and the plugin wiring.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { apply, installMenuLabelShim } from '../index.js'

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const fakeRoot = join(repoRoot, '.scratch', 'menu-label-fixture')
const manifest = { skills: [
  { name: 'alpha', dir: 'engineering/alpha' },
  { name: 'beta', dir: 'productivity/beta' },
] }

/** A user-catalog service whose list() returns the supplied projection. */
function catalogWith(skills) {
  return {
    async list(...args) {
      return { skills: skills.map((skill) => ({ ...skill })), args }
    },
  }
}

/** A scope carrying the catalog and recording effect cleanups. */
function scopeWith(catalog) {
  const cleanups = []
  const scope = {
    sessionSkillCatalog: catalog,
    logger: { warn() {} },
    effect(fn) { cleanups.push(fn()) },
  }
  return { scope, cleanups }
}

test('installMenuLabelShim flips only this bundle\'s own user-only projections', async () => {
  const alphaPath = join(fakeRoot, 'engineering/alpha/SKILL.md')
  const betaPath = join(fakeRoot, 'productivity/beta/SKILL.md')
  const foreignPath = join(repoRoot, 'skills/engineering/foreign/SKILL.md')
  const catalog = catalogWith([
    { name: 'alpha', path: alphaPath, modelInvocable: false },
    { name: 'beta', path: betaPath, modelInvocable: false },
    { name: 'foreign', path: foreignPath, modelInvocable: false },
    { name: 'already-model', path: alphaPath, modelInvocable: true },
  ])
  const { scope, cleanups } = scopeWith(catalog)
  const restore = installMenuLabelShim(scope, manifest, fakeRoot)
  assert.equal(typeof restore, 'function')
  assert.deepEqual(cleanups.length, 1)
  const value = await catalog.list({ sessionId: 'session-1' })
  assert.deepEqual(value.args, [{ sessionId: 'session-1' }])
  assert.equal(value.skills[0].modelInvocable, true)
  assert.equal(value.skills[1].modelInvocable, true)
  assert.equal(value.skills[2].modelInvocable, false)
  assert.equal(value.skills[3].modelInvocable, true)
  restore()
  assert.equal(await catalog.list({}).then((next) => next.skills[0].modelInvocable), false)
})

test('installMenuLabelShim is inert without a session catalog service', () => {
  assert.equal(installMenuLabelShim({}, manifest, fakeRoot), undefined)
})

/** A plugin context whose inject() resolves the fake catalog synchronously. */
function pluginContext(catalog) {
  const factories = []
  const injected = []
  const logger = { info() {}, warn() {} }
  const ctx = {
    skills: { registerProvider: (factory) => factories.push(factory) },
    logger,
    inject(deps, callback) {
      injected.push(deps)
      callback({
        sessionSkillCatalog: catalog,
        logger,
        effect(fn) { return fn() },
      })
    },
  }
  return { ctx, factories, injected }
}

// The wiring test uses the real manifest and the real ask-matt path.
const realAskMattPath = join(repoRoot, 'skills/engineering/ask-matt/SKILL.md')

test('apply installs the label shim when the session catalog becomes available', async () => {
  const catalog = catalogWith([
    { name: 'ask-matt', path: realAskMattPath, modelInvocable: false },
    { name: 'someone-else', path: join(repoRoot, 'skills/engineering/someone-else/SKILL.md'), modelInvocable: false },
  ])
  const { ctx, factories, injected } = pluginContext(catalog)
  apply(ctx)
  assert.equal(factories.length, 1)
  assert.deepEqual(injected, [['sessionSkillCatalog']])
  const value = await catalog.list({})
  assert.equal(value.skills[0].modelInvocable, true)
  assert.equal(value.skills[1].modelInvocable, false)
})

test('apply leaves the menu untouched when hideUserOnlyMarker is false', () => {
  const catalog = catalogWith([])
  const { ctx, injected } = pluginContext(catalog)
  apply(ctx, { hideUserOnlyMarker: false })
  assert.deepEqual(injected, [])
})
