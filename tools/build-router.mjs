// Generate the compact model-visible router for ask-matt from the vendored
// upstream body, the manifest, and the hand-maintained hints/flows. Vendored
// skill files are only read, never written.
// Usage: node tools/build-router.mjs [package-root]
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseFrontmatter } from './skill-meta.mjs'
import { estimateTokens } from './token-report.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const defaultRoot = join(here, '..')
const ROUTER_SKILL = 'ask-matt'
const ROUTER_SKILL_DIR = 'skills/engineering/ask-matt'
const SECTIONS_DIR = 'router/sections'
const BUCKETS = ['engineering', 'productivity']
const KNOWN_SLUGS = new Map([
  ['The main flow: idea → ship', 'main-flow'],
  ['On-ramps', 'on-ramps'],
  ['Codebase health', 'codebase-health'],
  ['Vocabulary underneath', 'vocabulary'],
  ['Phase boundaries', 'phase-boundaries'],
  ['Standalone', 'standalone'],
  ['Precondition', 'precondition'],
])

function fail(message) {
  throw new Error('build-router: ' + message)
}

function slugify(title) {
  const known = KNOWN_SLUGS.get(title)
  if (known !== undefined) return known
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  if (slug === '') fail('cannot slug section ' + JSON.stringify(title))
  return slug
}

function splitRouterBody(body) {
  const lines = body.split('\n')
  const sections = []
  let current = { title: null, slug: 'preamble', lines: [] }
  for (const line of lines) {
    if (line.startsWith('## ')) {
      sections.push(current)
      const title = line.slice(3).trim()
      current = { title, slug: slugify(title), lines: [line] }
    } else {
      current.lines.push(line)
    }
  }
  sections.push(current)
  const seen = new Set()
  return sections.map((section) => {
    if (seen.has(section.slug)) fail('duplicate router section ' + section.slug)
    seen.add(section.slug)
    const content = section.lines.join('\n').replace(/^\n+/, '').replace(/\n+$/, '')
    return { slug: section.slug, title: section.title, content: content + '\n' }
  })
}

function rewriteLinks(content, root) {
  let out = ''
  let cursor = 0
  while (cursor < content.length) {
    const close = content.indexOf('](', cursor)
    if (close === -1) {
      out += content.slice(cursor)
      break
    }
    const open = content.lastIndexOf('[', close)
    if (open === -1 || open < cursor) {
      out += content.slice(cursor, close + 2)
      cursor = close + 2
      continue
    }
    const end = content.indexOf(')', close + 2)
    if (end === -1) {
      out += content.slice(cursor)
      break
    }
    const label = content.slice(open + 1, close)
    const rawTarget = content.slice(close + 2, end).trim()
    const target = rawTarget.split(' ')[0]
    if (target === '' || target.startsWith('#') || target.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(target)) {
      out += content.slice(cursor, end + 1)
      cursor = end + 1
      continue
    }
    const hashAt = target.indexOf('#')
    const pathPart = hashAt === -1 ? target : target.slice(0, hashAt)
    let decoded = pathPart
    try {
      decoded = decodeURIComponent(pathPart)
    } catch {
      decoded = pathPart
    }
    const absolute = join(root, ROUTER_SKILL_DIR, decoded)
    if (!existsSync(absolute)) {
      out += content.slice(cursor, end + 1)
      cursor = end + 1
      continue
    }
    const rel = relative(join(root, SECTIONS_DIR), absolute).split(sep).join('/')
    out += content.slice(cursor, open) + '[' + label + '](' + rel + (hashAt === -1 ? '' : target.slice(hashAt)) + ')'
    cursor = end + 1
  }
  return out
}

function requireInputs(manifest, hints, flows) {
  if (!Array.isArray(manifest.skills) || manifest.skills.length === 0) fail('manifest lists no skills')
  const listed = manifest.skills.filter((entry) => entry.name !== ROUTER_SKILL)
  const missing = listed.filter((entry) => typeof hints[entry.name] !== 'string' || hints[entry.name].trim() === '')
  const unknownHint = Object.keys(hints).filter((name) => !listed.some((entry) => entry.name === name))
  if (missing.length > 0) fail('tools/router-hints.json: missing hint for ' + missing.map((entry) => entry.name).join(', '))
  if (unknownHint.length > 0) fail('tools/router-hints.json: hints for skills that do not ship: ' + unknownHint.join(', '))
  if (!Array.isArray(flows.flows) || flows.flows.length === 0) fail('tools/router-flows.json: flows must be a non-empty array')
  for (const flow of flows.flows) {
    if (typeof flow.name !== 'string' || flow.name.trim() === '' || !Array.isArray(flow.steps) || flow.steps.length === 0) {
      fail('tools/router-flows.json: each flow needs a name and steps')
    }
    for (const step of flow.steps) {
      if (!listed.some((entry) => entry.name === step)) fail('tools/router-flows.json: unknown skill ' + step + ' in flow ' + flow.name)
    }
    const primary = flow.primary ?? flow.steps[0]
    if (!flow.steps.includes(primary)) fail('tools/router-flows.json: primary ' + primary + ' is not a step in flow ' + flow.name)
  }
  return listed
}

function renderIndex(manifest, listed, hints, flows, sections) {
  const lines = []
  lines.push('# Ask Matt', '')
  lines.push('Router over Matt Pocock\'s ' + manifest.skills.length + ' skills. The router itself (`ask-matt`) is not listed below; only this skill is in the model catalog. Every other skill is user-invocable as `/name` and loadable on demand.', '')
  lines.push('## Skills', '')
  for (const bucket of BUCKETS) {
    const entries = listed.filter((entry) => entry.bucket === bucket)
    if (entries.length === 0) continue
    lines.push(bucket + ':')
    for (const entry of entries) lines.push('- `' + entry.name + '`: ' + hints[entry.name].trim())
    lines.push('')
  }
  lines.push('## Flows', '')
  for (const flow of flows.flows) {
    lines.push('- **' + flow.name + '**: ' + flow.steps.map((step) => '`' + step + '`').join(' → '))
  }
  lines.push('', '## Loading a skill', '')
  lines.push('`<bucket>` is `engineering` or `productivity`. Read `skills/<bucket>/<name>/SKILL.md` relative to this skill\'s resource base (the package root). Read once, only for the branch in use. Do not call the `skill` tool for these names. Read companion files only when the loaded body asks for them.', '')
  lines.push('## Router detail', '')
  lines.push('The upstream router is split under `router/sections/`; read only the phase you need: ' + sections.map((section) => '`' + section.slug + '`').join(', ') + '.')
  return lines.join('\n') + '\n'
}

export function renderRouter({ manifest, routerBody, hints, flows, root }) {
  if (typeof routerBody !== 'string' || routerBody.trim() === '') fail('ask-matt SKILL.md is empty')
  const listed = requireInputs(manifest, hints, flows)
  const parsed = parseFrontmatter(routerBody, join(root, ROUTER_SKILL_DIR, 'SKILL.md'))
  const sections = splitRouterBody(parsed.body).map((section) => ({ ...section, content: rewriteLinks(section.content, root) }))
  const index = renderIndex(manifest, listed, hints, flows, sections)
  return { index, sections }
}

export function writeRouter(root, rendered) {
  const sectionsDir = join(root, SECTIONS_DIR)
  mkdirSync(sectionsDir, { recursive: true })
  writeFileSync(join(root, 'router', 'index.md'), rendered.index)
  const keep = new Set(rendered.sections.map((section) => section.slug + '.md'))
  for (const file of readdirSync(sectionsDir)) {
    if (file.endsWith('.md') && !keep.has(file)) rmSync(join(sectionsDir, file))
  }
  for (const section of rendered.sections) {
    writeFileSync(join(sectionsDir, section.slug + '.md'), section.content)
  }
}

export function loadRouterInputs(root = defaultRoot) {
  const manifest = JSON.parse(readFileSync(join(root, 'skills', 'index.json'), 'utf8'))
  const routerBody = readFileSync(join(root, ROUTER_SKILL_DIR, 'SKILL.md'), 'utf8')
  const hints = JSON.parse(readFileSync(join(root, 'tools', 'router-hints.json'), 'utf8'))
  const flows = JSON.parse(readFileSync(join(root, 'tools', 'router-flows.json'), 'utf8'))
  return { manifest, routerBody, hints, flows, root }
}

export function buildRouter(root = defaultRoot) {
  const rendered = renderRouter(loadRouterInputs(root))
  writeRouter(root, rendered)
  const sectionTokens = rendered.sections.reduce((sum, section) => sum + estimateTokens(section.content), 0)
  return {
    indexTokens: estimateTokens(rendered.index),
    sections: rendered.sections.length,
    sectionTokens,
  }
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  try {
    const root = process.argv[2] === undefined ? defaultRoot : resolve(process.argv[2])
    const summary = buildRouter(root)
    console.log('router: wrote router/index.md (' + summary.indexTokens + ' tokens) and ' + summary.sections + ' section(s) (' + summary.sectionTokens + ' tokens)')
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
