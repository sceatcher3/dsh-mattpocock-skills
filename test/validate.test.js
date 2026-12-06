/**
 * Validator CLI fixture tests (ticket 04, seam S2).
 * Seam: `node tools/validate.mjs [package-root]` run as a subprocess —
 * exit code plus stdout/stderr. Fixtures are temporary copies of this
 * repository with a fresh git index; the real skills/ and i18n/ are only
 * ever read. No network access.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { tempRoot } from '../test-helpers/fixture.mjs'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const script = join(repoRoot, 'tools', 'validate.mjs')

function runValidate(root) {
  return spawnSync(process.execPath, [script, root], { encoding: 'utf8' })
}

function git(root, args) {
  const result = spawnSync('git', ['-C', root, '-c', 'core.autocrlf=false', ...args], { encoding: 'utf8' })
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`)
  return result.stdout
}

function walkFiles(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walkFiles(full, base, out)
    else out.push(relative(base, full).split(sep).join('/'))
  }
  return out
}

/** Temporary repository copy with a fresh git index; shell helpers get mode 100755 unless execBits is false. The mode is normalised explicitly in both branches, so the fixture behaves the same on every platform. */
function repoCopy(t, { mutate, execBits = true } = {}) {
  const root = tempRoot(t, 'dsh-mattpocock-validate-')
  cpSync(repoRoot, root, { recursive: true, filter: (src) => !['.git', 'node_modules', '.scratch'].includes(basename(src)) })
  if (mutate) mutate(root)
  git(root, ['init', '-q'])
  git(root, ['add', '-A'])
  const sh = walkFiles(root).filter((file) => file.endsWith('.sh'))
  if (sh.length > 0) git(root, ['update-index', execBits ? '--chmod=+x' : '--chmod=-x', '--', ...sh])
  return root
}

test('fails when a file declared in package.json files/exports is missing', (t) => {
  const root = repoCopy(t, { mutate: (r) => rmSync(join(r, 'icon.svg')) })
  const result = runValidate(root)
  assert.equal(result.status, 1)
  assert.match(result.stderr, /icon\.svg/)
})

test('passes on a copy of the real repository structure', (t) => {
  const root = repoCopy(t)
  const result = runValidate(root)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /validate: OK/)
})

test('fails when the manifest drifts from the skill folders on disk', async (t) => {
  await t.test('entry without a skill folder', (t) => {
    const root = repoCopy(t, { mutate: (r) => rmSync(join(r, 'skills', 'engineering', 'tdd'), { recursive: true, force: true }) })
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /entry 'tdd' has no skill folder on disk/)
  })
  await t.test('wrong dir in an entry', (t) => {
    const root = repoCopy(t, {
      mutate: (r) => {
        const file = join(r, 'skills', 'index.json')
        const manifest = JSON.parse(readFileSync(file, 'utf8'))
        manifest.skills.find((s) => s.name === 'tdd').dir = 'engineering/elsewhere'
        writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n')
      },
    })
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /dir 'engineering\/elsewhere' does not match disk 'engineering\/tdd'/)
  })
  await t.test('count mismatch', (t) => {
    const root = repoCopy(t, {
      mutate: (r) => {
        const file = join(r, 'skills', 'index.json')
        const manifest = JSON.parse(readFileSync(file, 'utf8'))
        manifest.count = manifest.count - 1
        writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n')
      },
    })
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /count 26 does not match 27 skills on disk/)
  })
})

test('fails with readable errors for broken skill frontmatter', async (t) => {
  await t.test('missing closing delimiter', (t) => {
    const root = repoCopy(t, { mutate: (r) => writeFileSync(join(r, 'skills', 'engineering', 'tdd', 'SKILL.md'), '---\nname: tdd\ndescription: broken\n') })
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /skills\/engineering\/tdd\/SKILL\.md: missing closing '---'/)
  })
  await t.test('name differs from folder', (t) => {
    const root = repoCopy(t, { mutate: (r) => writeFileSync(join(r, 'skills', 'engineering', 'tdd', 'SKILL.md'), '---\nname: other\ndescription: x\n---\nbody\n') })
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /name 'other' differs from folder 'tdd'/)
  })
  await t.test('missing description', (t) => {
    const root = repoCopy(t, { mutate: (r) => writeFileSync(join(r, 'skills', 'engineering', 'tdd', 'SKILL.md'), '---\nname: tdd\n---\nbody\n') })
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /skills\/engineering\/tdd\/SKILL\.md: missing description/)
  })
})

test('fails when Chinese descriptions are missing or unknown', async (t) => {
  await t.test('missing Chinese description', (t) => {
    const root = repoCopy(t, {
      mutate: (r) => {
        const file = join(r, 'i18n', 'zh.json')
        const zh = JSON.parse(readFileSync(file, 'utf8'))
        delete zh.skills['tdd']
        writeFileSync(file, JSON.stringify(zh, null, 2) + '\n')
      },
    })
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /missing Chinese description for: tdd/)
  })
  await t.test('description for a skill that does not ship', (t) => {
    const root = repoCopy(t, {
      mutate: (r) => {
        const file = join(r, 'i18n', 'zh.json')
        const zh = JSON.parse(readFileSync(file, 'utf8'))
        zh.skills['ghost'] = '幽灵。'
        writeFileSync(file, JSON.stringify(zh, null, 2) + '\n')
      },
    })
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /entries for skills that do not ship: ghost/)
  })
})

test('fails when manifest descriptions are stale', async (t) => {
  await t.test('English description drift', (t) => {
    const root = repoCopy(t, {
      mutate: (r) => {
        const file = join(r, 'skills', 'index.json')
        const manifest = JSON.parse(readFileSync(file, 'utf8'))
        manifest.skills.find((s) => s.name === 'tdd').description = 'stale description'
        writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n')
      },
    })
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /entry 'tdd' description differs from SKILL\.md frontmatter/)
  })
  await t.test('Chinese description drift', (t) => {
    const root = repoCopy(t, {
      mutate: (r) => {
        const file = join(r, 'skills', 'index.json')
        const manifest = JSON.parse(readFileSync(file, 'utf8'))
        manifest.skills.find((s) => s.name === 'tdd').descriptionZh = '过时的描述。'
        writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n')
      },
    })
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /entry 'tdd' descriptionZh differs from i18n\/zh\.json/)
  })
})

test('fails on broken relative links in skill bodies', async (t) => {
  await t.test('missing link target', (t) => {
    const root = repoCopy(t, {
      mutate: (r) => {
        const file = join(r, 'skills', 'engineering', 'tdd', 'SKILL.md')
        writeFileSync(file, readFileSync(file, 'utf8').replace('(tests.md)', '(missing-doc.md)'))
      },
    })
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /skills\/engineering\/tdd\/SKILL\.md:\d+: broken relative link 'missing-doc\.md'/)
  })
  await t.test('link into a missing subdirectory', (t) => {
    const root = repoCopy(t, {
      mutate: (r) => {
        const file = join(r, 'skills', 'engineering', 'tdd', 'SKILL.md')
        writeFileSync(file, readFileSync(file, 'utf8').replace('(mocking.md)', '(guides/mocking.md)'))
      },
    })
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /broken relative link 'guides\/mocking\.md'/)
  })
})

test('fails when shell helpers are not executable in the git index', async (t) => {
  await t.test('mode 100644 in the index', (t) => {
    const root = repoCopy(t, { execBits: false })
    const modes = git(root, ['ls-files', '-s'])
    assert.match(modes, /100644 [0-9a-f]+ 0\tskills\/engineering\/wizard\/template\.sh/)
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /skills\/engineering\/wizard\/template\.sh: git index mode 100644, expected 100755/)
    assert.match(result.stderr, /hitl-loop\.template\.sh: git index mode 100644, expected 100755/)
  })
  await t.test('shell helper not tracked', (t) => {
    const root = repoCopy(t)
    git(root, ['rm', '--cached', '-q', 'skills/engineering/wizard/template.sh'])
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /skills\/engineering\/wizard\/template\.sh: shell helper is not tracked in the git index/)
  })
  await t.test('git index unavailable', (t) => {
    const root = repoCopy(t)
    rmSync(join(root, '.git'), { recursive: true, force: true })
    const result = runValidate(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /git ls-files -s failed/)
  })
})

test('fails when a preview SVG carries a WPF fill-rule prefix in path data', (t) => {
  const root = repoCopy(t, { mutate: (r) => {
    const file = join(r, 'docs', 'preview.zh.svg')
    writeFileSync(file, readFileSync(file, 'utf8').replace('d="M', 'd="F1M'))
  } })
  const result = runValidate(root)
  assert.equal(result.status, 1)
  assert.match(result.stderr, /docs\/preview\.zh\.svg: path data contains non-SVG characters/)
})
