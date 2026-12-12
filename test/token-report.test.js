/** Token budget tests: the estimator is pure and the real tree must stay inside
 * the committed budget, so a re-sync or router edit that inflates context fails
 * before release. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { checkBudgets, collectReport, estimateTokens } from '../tools/token-report.mjs'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))

test('estimateTokens counts CJK characters as one and other text at four per token', () => {
  assert.equal(estimateTokens(''), 0)
  assert.equal(estimateTokens('abcd'), 1)
  assert.equal(estimateTokens('abcde'), 2)
  assert.equal(estimateTokens('中文'), 2)
  assert.equal(estimateTokens('a中b'), 2)
})

test('the real tree stays inside the committed token budget', () => {
  const report = collectReport(repoRoot)
  const budget = JSON.parse(readFileSync(new URL('../tools/token-budget.json', import.meta.url), 'utf8'))
  assert.deepEqual(checkBudgets(report, budget), [])
  assert.match(report.catalogEntry.text, /ask-matt/)
  assert.ok(report.router.tokens > 0)
  assert.ok(report.skillBodyMax !== undefined)
  assert.ok(report.flowMax !== undefined)
  assert.ok(report.sectionsTotal > 0)
})

test('checkBudgets reports the first surface over its limit', () => {
  const report = collectReport(repoRoot)
  const failures = checkBudgets(report, {
    catalogEntry: report.catalogEntry.tokens,
    router: report.router.tokens,
    skillBody: report.skillBodyMax.tokens,
    flow: report.flowMax.tokens,
    sectionsTotal: report.sectionsTotal,
  })
  assert.deepEqual(failures, [])
  const tighter = checkBudgets(report, { router: report.router.tokens - 1 })
  assert.deepEqual(tighter, [{ key: 'router', actual: report.router.tokens, limit: report.router.tokens - 1 }])
})
