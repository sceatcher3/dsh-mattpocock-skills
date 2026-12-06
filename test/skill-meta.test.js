/**
 * Shared skill metadata library unit tests (ticket 02).
 * Seam: the public exports of tools/skill-meta.mjs — parseFrontmatter,
 * loadDescriptions, requireDescriptions. Expected values are hand-written
 * literals from the frozen parser contract, not derived from the code.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { parseFrontmatter, SkillMetaError, loadDescriptions, requireDescriptions, PROMOTED_BUCKETS, ROUTER_SKILL, invocationFor, INVOCATION_POLICY } from '../tools/skill-meta.mjs'
import { tempRoot, write } from '../test-helpers/fixture.mjs'

// The promoted buckets per GLOSSARY.md / upstream plugin manifest (known-good literal).
test('PROMOTED_BUCKETS is the promoted-bucket whitelist shared by build, validate and sync', () => {
  assert.deepEqual([...PROMOTED_BUCKETS], ['engineering', 'productivity'])
})

// Single-entry router policy (issue 01): known-good literals from the spec.
const POLICY_NOTE = 'Single-entry router: only ask-matt is model-invocable; every other skill is user-invocable (/name) and the router loads it on demand via read. Upstream disable-model-invocation is recorded in upstreamModelInvocable.'

test('ROUTER_SKILL is ask-matt, the single model-invocable entry', () => {
  assert.equal(ROUTER_SKILL, 'ask-matt')
})

test('invocationFor keeps only the router model-invocable; everyone stays user-invocable', () => {
  assert.deepEqual(invocationFor('ask-matt'), { modelInvocable: true, userInvocable: true })
  assert.deepEqual(invocationFor('tdd'), { modelInvocable: false, userInvocable: true })
  assert.deepEqual(invocationFor('grilling'), { modelInvocable: false, userInvocable: true })
})

test('INVOCATION_POLICY is the frozen single-entry policy block', () => {
  assert.deepEqual(INVOCATION_POLICY, { modelInvocable: false, userInvocable: true, note: POLICY_NOTE })
  assert.ok(Object.isFrozen(INVOCATION_POLICY))
})

test('parseFrontmatter returns fields and the verbatim body', () => {
  const text = '---\nname: alpha\ndescription: Alpha skill.\n---\n\n# Alpha\nBody line.\n'
  const { fields, body } = parseFrontmatter(text, 'SKILL.md')
  assert.ok(fields instanceof Map)
  assert.equal(fields.get('name'), 'alpha')
  assert.equal(fields.get('description'), 'Alpha skill.')
  assert.equal(body, '\n# Alpha\nBody line.\n')
})

test('parseFrontmatter unquotes values, skips comments, blanks and nested lines', () => {
  const text = [
    '---',
    'name: "quoted-name"',
    "description: 'It''s quoted.'",
    '# a comment',
    '',
    'metadata:',
    '  credits: someone',
    'argument-hint: <thing>',
    '---',
    'body',
  ].join('\n')
  const { fields, body } = parseFrontmatter(text, 'f')
  assert.equal(fields.get('name'), 'quoted-name')
  assert.equal(fields.get('description'), "It's quoted.")
  assert.equal(fields.get('metadata'), '')
  assert.equal(fields.get('argument-hint'), '<thing>')
  assert.equal(fields.has('credits'), false)
  assert.equal(body, 'body')
})

test('parseFrontmatter rejects malformed frontmatter with coded errors', () => {
  const expectError = (code, message) => (error) => {
    assert.ok(error instanceof SkillMetaError)
    assert.equal(error.code, code)
    assert.equal(error.message, message)
    return true
  }
  assert.throws(() => parseFrontmatter('name: alpha\n', 'f.md'),
    expectError('missing-leading-delimiter', "f.md: missing leading '---'"))
  assert.throws(() => parseFrontmatter('---\nname: alpha\n', 'f.md'),
    expectError('missing-closing-delimiter', "f.md: missing closing '---'"))
  assert.throws(() => parseFrontmatter('---\nno colon here\n---\n', 'f.md'),
    expectError('unparseable-line', 'f.md: unparseable frontmatter line "no colon here"'))
  assert.throws(() => parseFrontmatter('---\nbogus: x\n---\n', 'f.md'),
    expectError('unexpected-key', "f.md: unexpected frontmatter key 'bogus'"))
  // Frozen edge: CRLF delimiters are not accepted (both legacy parsers agreed).
  assert.throws(() => parseFrontmatter('---\r\nname: x\r\n---\r\n', 'f.md'),
    expectError('missing-leading-delimiter', "f.md: missing leading '---'"))
})

function tempFile(t, content) {
  const root = tempRoot(t, 'dsh-mattpocock-meta-test-')
  if (content !== undefined) write(root, 'zh.json', content)
  return join(root, 'zh.json')
}

test('loadDescriptions returns the skills object from a valid i18n file', (t) => {
  const file = tempFile(t, JSON.stringify({ meta: {}, skills: { alpha: '阿尔法。' } }))
  assert.deepEqual(loadDescriptions(file), { alpha: '阿尔法。' })
})

test('loadDescriptions reports unreadable or malformed i18n files', (t) => {
  const missing = tempFile(t, undefined)
  assert.throws(() => loadDescriptions(missing), (error) => {
    assert.ok(error instanceof SkillMetaError)
    assert.equal(error.code, 'i18n-unreadable')
    assert.ok(error.message.startsWith(`${missing}: ENOENT`))
    return true
  })
  const badJson = tempFile(t, '{ not json')
  assert.throws(() => loadDescriptions(badJson), (error) => {
    assert.equal(error.code, 'i18n-unreadable')
    assert.ok(error.message.startsWith(`${badJson}: `))
    return true
  })
  for (const shape of ['{"skills": []}', '{"skills": null}', '{}', 'null']) {
    const file = tempFile(t, shape)
    assert.throws(() => loadDescriptions(file), (error) => {
      assert.equal(error.code, 'i18n-shape')
      assert.equal(error.message, `${file}: "skills" must be an object keyed by skill name`)
      return true
    })
  }
})

test('requireDescriptions returns trimmed Chinese descriptions keyed by name', () => {
  const entries = [{ name: 'alpha' }, { name: 'beta' }]
  const map = requireDescriptions(entries, { alpha: ' 阿尔法。 ', beta: '贝塔。' }, 'zh.json')
  assert.ok(map instanceof Map)
  assert.equal(map.get('alpha'), '阿尔法。')
  assert.equal(map.get('beta'), '贝塔。')
})

test('requireDescriptions fails on missing or unknown Chinese descriptions', () => {
  const entries = [{ name: 'alpha' }, { name: 'beta' }]
  assert.throws(() => requireDescriptions(entries, { alpha: '阿尔法。', beta: '   ' }, 'zh.json'), (error) => {
    assert.ok(error instanceof SkillMetaError)
    assert.equal(error.code, 'missing-zh')
    assert.equal(error.message, 'zh.json: missing Chinese description for: beta')
    return true
  })
  assert.throws(() => requireDescriptions(entries, { alpha: '阿尔法。' }, 'zh.json'), (error) => {
    assert.equal(error.message, 'zh.json: missing Chinese description for: beta')
    return true
  })
  assert.throws(() => requireDescriptions([{ name: 'alpha' }], { alpha: 42 }, 'zh.json'), (error) => {
    assert.equal(error.message, 'zh.json: missing Chinese description for: alpha')
    return true
  })
  assert.throws(() => requireDescriptions(entries, { alpha: '阿尔法。', beta: '贝塔。', ghost: '幽灵。' }, 'zh.json'), (error) => {
    assert.equal(error.code, 'unknown-zh')
    assert.equal(error.message, 'zh.json: entries for skills that do not ship: ghost')
    return true
  })
  // Missing descriptions are reported before unknown entries (frozen order).
  assert.throws(() => requireDescriptions(entries, { ghost: '幽灵。' }, 'zh.json'), (error) => {
    assert.equal(error.code, 'missing-zh')
    assert.equal(error.message, 'zh.json: missing Chinese description for: alpha, beta')
    return true
  })
})
