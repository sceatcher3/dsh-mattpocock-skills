/** Router generation tests: the compact router is derived, so coverage, link
 * rewriting and byte-idempotence are the contract. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildRouter, renderRouter } from '../tools/build-router.mjs'
import { tempRoot, write } from '../test-helpers/fixture.mjs'

const manifest = {
  name: 'router-fixture',
  count: 3,
  skills: [
    { name: 'ask-matt', bucket: 'engineering', dir: 'engineering/ask-matt', description: 'Router.', descriptionZh: '路由器。', invocation: { modelInvocable: true, userInvocable: true } },
    { name: 'alpha', bucket: 'engineering', dir: 'engineering/alpha', description: 'Alpha.', descriptionZh: '阿尔法。', invocation: { modelInvocable: false, userInvocable: true } },
    { name: 'beta', bucket: 'productivity', dir: 'productivity/beta', description: 'Beta.', descriptionZh: '贝塔。', invocation: { modelInvocable: false, userInvocable: true } },
  ],
}

const hints = { alpha: '阿尔法：动词', beta: '贝塔：动词' }
const flows = { flows: [{ name: 'fixture flow', primary: 'alpha', steps: ['alpha', 'beta'] }] }
const routerBody = [
  '---',
  'name: ask-matt',
  'description: Router.',
  '---',
  '',
  '# Ask Matt',
  '',
  'Pick a branch.',
  '',
  '## The main flow: idea → ship',
  '',
  'See [PHASE-BOUNDARIES.md](PHASE-BOUNDARIES.md).',
  '',
  '## On-ramps',
  '',
  'Triage first.',
  '',
  '## Standalone',
  '',
  'One-offs.',
  '',
].join('\n')

function render(root) {
  return renderRouter({ manifest, routerBody, hints, flows, root })
}

test('renders a compact index and rewrites router-relative links', (t) => {
  const root = tempRoot(t, 'dsh-mattpocock-router-')
  write(root, 'skills/engineering/ask-matt/PHASE-BOUNDARIES.md', 'Full phase tree.\n')
  const rendered = render(root)
  assert.ok(rendered.index.includes('- `alpha`: 阿尔法：动词'))
  assert.ok(rendered.index.includes('- `beta`: 贝塔：动词'))
  assert.ok(rendered.index.includes('- **fixture flow**: `alpha` → `beta`'))
  assert.deepEqual(rendered.sections.map((section) => section.slug), ['preamble', 'main-flow', 'on-ramps', 'standalone'])
  const phase = rendered.sections.find((section) => section.slug === 'phase-boundaries')
  assert.equal(phase, undefined)
  const main = rendered.sections.find((section) => section.slug === 'main-flow')
  assert.ok(main.content.includes('](../../skills/engineering/ask-matt/PHASE-BOUNDARIES.md)'))
  assert.equal(JSON.stringify(render(root)), JSON.stringify(rendered))
})

test('buildRouter writes index and section files under router/', (t) => {
  const root = tempRoot(t, 'dsh-mattpocock-router-build-')
  write(root, 'package.json', JSON.stringify({ name: 'fixture' }, null, 2) + '\n')
  write(root, 'skills/index.json', JSON.stringify(manifest, null, 2) + '\n')
  write(root, 'skills/engineering/ask-matt/SKILL.md', routerBody)
  write(root, 'skills/engineering/ask-matt/PHASE-BOUNDARIES.md', 'Full phase tree.\n')
  write(root, 'tools/router-hints.json', JSON.stringify(hints, null, 2) + '\n')
  write(root, 'tools/router-flows.json', JSON.stringify(flows, null, 2) + '\n')
  const summary = buildRouter(root)
  assert.ok(summary.indexTokens > 0)
  assert.equal(summary.sections, 4)
  assert.ok(existsSync(join(root, 'router', 'index.md')))
  assert.ok(existsSync(join(root, 'router', 'sections', 'main-flow.md')))
  assert.equal(readFileSync(join(root, 'router', 'index.md'), 'utf8'), render(root).index)
})

test('fails when a shipped skill has no hint', () => {
  assert.throws(() => renderRouter({ manifest, routerBody, hints: { alpha: 'x' }, flows, root: 'C:/tmp/router-fixture' }), /missing hint for beta/)
})

test('fails when a flow names an unknown skill', () => {
  const bad = { flows: [{ name: 'bad', primary: 'ghost', steps: ['ghost'] }] }
  assert.throws(() => renderRouter({ manifest, routerBody, hints, flows: bad, root: 'C:/tmp/router-fixture' }), /unknown skill ghost in flow bad/)
})
