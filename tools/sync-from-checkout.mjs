// Re-sync this package from a checkout of https://github.com/mattpocock/skills.
// Copies the promoted skills (the upstream .claude-plugin/plugin.json list) and
// regenerates skills/index.json. The upstream commit is read from UPSTREAM_COMMIT
// when set; otherwise the packaging commit is recorded.
// Usage: node tools/sync-from-checkout.mjs <upstream-checkout> [package-root]
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  NAME_RE,
  PROMOTED_BUCKETS,
  SkillMetaError,
  parseFrontmatter as parseSharedFrontmatter,
  loadDescriptions as loadSharedDescriptions,
  requireDescriptions as requireSharedDescriptions,
} from './skill-meta.mjs'
import { walkFiles } from './walk.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const upstreamRoot = process.argv[2]
const pkgRoot = process.argv[3] ?? join(here, '..')
const i18nPath = join(pkgRoot, 'i18n', 'zh.json')
if (upstreamRoot === undefined) {
  console.error('usage: node tools/sync-from-checkout.mjs <upstream-checkout> [package-root]')
  process.exit(2)
}

const SKIP_DIRS = new Set(['agents', '.git', 'node_modules'])
const LINK_RE = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g

// Reports in the sync error dialect, sets exit code 1 and aborts by throwing.
function abort(message) {
  console.error(`error: ${message}`)
  process.exitCode = 1
  throw new Error(message)
}

// The shared library throws coded SkillMetaErrors; this script's frozen dialect
// reports them through abort() and names the delimiter explicitly.
function meta(fn) {
  try {
    return fn()
  } catch (error) {
    if (error instanceof SkillMetaError) {
      const delimiter = error.code === 'missing-leading-delimiter' || error.code === 'missing-closing-delimiter'
      abort(error.message + (delimiter ? ' frontmatter delimiter' : ''))
    }
    throw error
  }
}

function parseFrontmatter(file) {
  return meta(() => parseSharedFrontmatter(readFileSync(file, 'utf8'), file))
}

// Intentionally different from validate.mjs's checkLinks (review ruling, ticket 08):
// sync does not skip fenced code and warns on links to other SKILL.md files
// (plugin skills are separate entries); warnings are non-fatal here by design.
function checkLinks(skillFile, skillDir, entriesInPlugin) {
  const { body } = parseFrontmatter(skillFile)
  const problems = []
  for (const match of body.matchAll(LINK_RE)) {
    const target = match[1]
    if (/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(target)) continue
    if (target === 'link') continue // markdown template placeholder, not a real link
    const pathPart = decodeURI(target.split('#')[0])
    if (!pathPart) continue
    const resolved = join(skillDir, pathPart)
    if (!existsSync(resolved)) problems.push(`broken relative link ${target}`)
    else if (pathPart.endsWith('SKILL.md')) problems.push(`link to a SKILL.md (${target}): plugin skills are separate entries`)
  }
  // Non-fatal note: links that escape the skill dir would not ship.
  return problems
}

const pluginJson = JSON.parse(readFileSync(join(upstreamRoot, '.claude-plugin', 'plugin.json'), 'utf8'))
const repoPkg = JSON.parse(readFileSync(join(upstreamRoot, 'package.json'), 'utf8'))
const skillRels = pluginJson.skills.map((s) => s.replace(/^\.\//, '').replace(/\/$/, ''))
const entries = []
const warnings = []

for (const rel of skillRels) {
  const skillDir = join(upstreamRoot, rel)
  const skillFile = join(skillDir, 'SKILL.md')
  if (!existsSync(skillFile)) abort(`missing SKILL.md for plugin skill ${rel}`)
  const { fields } = parseFrontmatter(skillFile)
  const name = fields.get('name')
  const description = fields.get('description')
  if (!name || !NAME_RE.test(name)) abort(`${skillFile}: invalid skill name ${JSON.stringify(name)}`)

  if (!description) abort(`${skillFile}: missing description`)
  const disable = fields.get('disable-model-invocation') === 'true'
  const argumentHint = fields.get('argument-hint')
  const parts = rel.split('/')
  if (parts[0] !== 'skills' || parts.length !== 3) abort(`${rel}: expected skills/<bucket>/<name>`)
  const bucket = parts[1]
  if (name !== parts[2]) abort(`${skillFile}: name '${name}' does not match folder '${parts[2]}'`)
  if (!PROMOTED_BUCKETS.includes(bucket)) abort(`${rel}: unexpected bucket '${bucket}'`)
  entries.push({ name, bucket, dir: bucket + "/" + name, description, disableModelInvocation: disable, argumentHint: argumentHint || undefined })
  warnings.push(...checkLinks(skillFile, skillDir, skillRels).map((p) => `${rel}: ${p}`))
}

// Copy skill trees (dropping agents/ metadata and other non-shipped folders).
rmSync(join(pkgRoot, 'skills'), { recursive: true, force: true })
mkdirSync(join(pkgRoot, 'skills'), { recursive: true })
let fileCount = 0
let bytes = 0
for (const entry of entries) {
  const from = join(upstreamRoot, "skills", entry.dir)
  const to = join(pkgRoot, 'skills', entry.dir)
  mkdirSync(to, { recursive: true })
  for (const file of walkFiles(from, { skip: new Set(['.DS_Store']), skipDirs: SKIP_DIRS, sort: true, filesOnly: true })) {
    const source = join(from, file)
    const target = join(to, file)
    mkdirSync(dirname(target), { recursive: true })
    cpSync(source, target)
    fileCount += 1
    bytes += statSync(target).size
  }
}

function loadDescriptions() {
  return meta(() => loadSharedDescriptions(i18nPath))
}

function requireDescriptions(entries, descriptions) {
  return meta(() => requireSharedDescriptions(entries, descriptions, i18nPath))
}

const descriptions = requireDescriptions(entries, loadDescriptions())

const manifest = {
  name: JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')).name,
  upstream: {
    repo: 'https://github.com/mattpocock/skills',
    version: pluginJson.version,
    license: 'MIT',
    syncedFromCommit: process.env.UPSTREAM_COMMIT ?? '4ae2317ddb22b046e26455e4f9c9b3aaaf62212d',
    syncedAt: new Date().toISOString().slice(0, 10),
  },
  invocationPolicy: {
    modelInvocable: true,
    userInvocable: true,
    note: 'All shipped skills are both model- and user-invocable; upstream disable-model-invocation is recorded in upstreamModelInvocable.',
  },
  count: entries.length,
  skills: entries.map((entry) => ({
    name: entry.name,
    bucket: entry.bucket,
    dir: entry.dir,
    description: entry.description,
    descriptionZh: descriptions.get(entry.name),
    invocation: { modelInvocable: true, userInvocable: true },
    upstreamModelInvocable: !entry.disableModelInvocation,
    ...(entry.argumentHint ? { argumentHint: entry.argumentHint } : {}),
  })),
}

writeFileSync(join(pkgRoot, 'skills', 'index.json'), `${JSON.stringify(manifest, null, 2)}\n`)

console.log(`upstream: ${upstreamRoot} (plugin version ${pluginJson.version}, package ${repoPkg.version})`)
console.log(`skills:   ${entries.length} (${entries.filter((e) => e.bucket === 'engineering').length} engineering, ${entries.filter((e) => e.bucket === 'productivity').length} productivity)`)
console.log(`files:    ${fileCount} copied, ${(bytes / 1024).toFixed(1)} KiB of skill material`)
console.log(`model-invocable upstream: ${entries.filter((e) => !e.disableModelInvocation).map((e) => e.name).join(', ')}`)
console.log(`upstream user-only: ${entries.filter((e) => e.disableModelInvocation).map((e) => e.name).join(', ')}`)
if (warnings.length) {
  console.log(`\n${warnings.length} link warning(s):`)
  for (const warning of warnings) console.log(`  - ${warning}`)
}
