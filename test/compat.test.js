/**
 * Compatibility tests: the bundle intentionally declares no DSH version gate,
 * so apply() must probe the one service method it uses and stay inert when it
 * is absent. The manifest assertions pin that policy.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { apply } from '../index.js'

test('apply warns and stays inert without skills.registerProvider', () => {
  const warnings = []
  const ctx = { skills: {}, logger: { warn: (message) => warnings.push(message) } }
  apply(ctx)
  assert.deepEqual(warnings, ['[dsh-mattpocock-skills] skills.registerProvider is unavailable on this DSH runtime; plugin inactive'])
})

test('apply tolerates a missing skills service entirely', () => {
  assert.doesNotThrow(() => apply({ logger: { warn: () => {} } }))
})

test('apply registers the provider through a present registry', () => {
  const factories = []
  apply({ skills: { registerProvider: (factory) => factories.push(factory) }, logger: { info: () => {} } })
  assert.equal(factories.length, 1)
})

test('apply propagates a registry failure instead of silently disabling the plugin', () => {
  assert.throws(
    () => apply({ skills: { registerProvider: () => { throw new Error('boom') } }, logger: { warn: () => {} } }),
    /boom/,
  )
})

test('package.json carries no engines.dsh and no DSH peer dependency', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.engines?.dsh, undefined)
  const peerNames = Object.keys(pkg.peerDependencies ?? {})
  assert.ok(!peerNames.some((name) => name === '@deepseek-ai/dsh' || name.startsWith('@deepseek-ai/dsh-')))
})
